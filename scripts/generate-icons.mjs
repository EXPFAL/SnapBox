import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, '../src-tauri/icons');

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA (required by Tauri v2)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function roundedRectSdf(px, py, hw, hh, r) {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

function renderIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const aa = 1.6 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const px = u - 0.5;
      const py = v - 0.5;

      // Rounded dark background tile
      const bgDist = roundedRectSdf(px, py, 0.46, 0.46, 0.21);
      const bgAlpha = 1 - smoothstep(-aa, aa, bgDist);

      // Base dark gradient (#161E29 -> #0D1117)
      let r = 13 + (1 - v) * 10;
      let g = 17 + (1 - v) * 14;
      let b = 23 + (1 - v) * 18;

      // Subtle Xbox green inner radial glow
      const centerDist = Math.hypot(px, py + 0.03);
      const glow = Math.max(0, 1 - centerDist / 0.46);
      const glowStrength = glow * glow * 0.42;
      r += 20 * glowStrength;
      g += 195 * glowStrength;
      b += 92 * glowStrength;

      // Crisp green border highlight
      const borderBand = Math.max(0, 1 - Math.abs(bgDist + 0.018) / 0.018);
      r += 34 * borderBand * 0.55;
      g += 197 * borderBand * 0.55;
      b += 94 * borderBand * 0.55;

      // SnapBox emblem: stylized glowing Xbox-green ring + lightning/snap cross
      const ringDist = Math.abs(Math.hypot(px, py) - 0.265) - 0.042;
      const ringAlpha = 1 - smoothstep(-aa, aa, ringDist);

      // Stylized "X" snap arcs inside ring
      const d1 = Math.abs(px * 0.85 - py * 0.95) - 0.036;
      const d2 = Math.abs(px * 0.85 + py * 0.95) - 0.036;
      const insideCircle = Math.hypot(px, py) - 0.255;
      const xShapeDist = Math.max(Math.min(d1, d2), insideCircle);
      const xAlpha = 1 - smoothstep(-aa, aa, xShapeDist);

      const emblemAlpha = Math.max(ringAlpha, xAlpha);
      if (emblemAlpha > 0) {
        // Vertical gradient from bright #4ADE80 to #16A34A
        const er = 34 + (1 - v) * 42;
        const eg = 175 + (1 - v) * 52;
        const eb = 84 + (1 - v) * 46;
        r = r * (1 - emblemAlpha) + er * emblemAlpha;
        g = g * (1 - emblemAlpha) + eg * emblemAlpha;
        b = b * (1 - emblemAlpha) + eb * emblemAlpha;
      }

      const idx = (y * size + x) * 4;
      pixels[idx] = Math.round(clamp(r, 0, 255));
      pixels[idx + 1] = Math.round(clamp(g, 0, 255));
      pixels[idx + 2] = Math.round(clamp(b, 0, 255));
      pixels[idx + 3] = Math.round(clamp(bgAlpha * 255, 0, 255));
    }
  }

  return encodeRgbaPng(size, size, pixels);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // image type: icon
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette count
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

mkdirSync(iconsDir, { recursive: true });

const png32 = renderIcon(32);
const png128 = renderIcon(128);
const png256 = renderIcon(256);

writeFileSync(resolve(iconsDir, '32x32.png'), png32);
writeFileSync(resolve(iconsDir, '128x128.png'), png128);
writeFileSync(resolve(iconsDir, '128x128@2x.png'), png256);
writeFileSync(
  resolve(iconsDir, 'icon.ico'),
  buildIco([
    { size: 32, png: png32 },
    { size: 128, png: png128 },
    { size: 256, png: png256 },
  ]),
);

console.log('Generated SnapBox icons in', iconsDir);

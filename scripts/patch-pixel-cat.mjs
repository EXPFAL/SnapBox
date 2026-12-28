import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRATCH_DIR = 'C:/Users/Administrator/.gemini/antigravity/brain/5bcfbfba-f521-4c01-8e69-359cd7afe1c3/scratch';

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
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
function decodePng(filePath) {
  const buf = readFileSync(filePath);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const idats = [];
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idats.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const stride = w * 4;
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const o = y * stride + x;
      const a = x >= 4 ? px[o - 4] : 0;
      const b = y > 0 ? px[o - stride] : 0;
      const c = x >= 4 && y > 0 ? px[o - stride - 4] : 0;
      let v = raw[y * (stride + 1) + 1 + x];
      if (f === 1) v = (v + a) & 255;
      else if (f === 2) v = (v + b) & 255;
      else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      px[o] = v;
    }
  }
  return { w, h, px };
}
function encodePng(w, h, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    px.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}

function hex(h) {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255];
}
function setPx(img, x, y, rgba) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  const alpha = rgba[3] / 255;
  img.px[i] = Math.round(img.px[i] * (1 - alpha) + rgba[0] * alpha);
  img.px[i + 1] = Math.round(img.px[i + 1] * (1 - alpha) + rgba[1] * alpha);
  img.px[i + 2] = Math.round(img.px[i + 2] * (1 - alpha) + rgba[2] * alpha);
  img.px[i + 3] = 255;
}

// Seamless background healing: for each row, interpolate smoothly from a clean
// sample immediately left of the box without wrapping distinctive silhouettes/wedges.
function healSeamless(img, x0, x1, y0, y1) {
  const src = { w: img.w, h: img.h, px: Buffer.from(img.px) };
  for (let y = y0; y <= y1; y++) {
    // Average a 6px clean strip left of the box (no repeating patterns)
    let lr = 0, lg = 0, lb = 0, ln = 0;
    for (let sx = Math.max(0, x0 - 8); sx <= Math.max(0, x0 - 3); sx++) {
      const si = (y * src.w + sx) * 4;
      lr += src.px[si]; lg += src.px[si + 1]; lb += src.px[si + 2]; ln++;
    }
    lr /= ln; lg /= ln; lb /= ln;
    for (let x = x0; x <= x1; x++) {
      const dx = x - x0;
      const progress = dx / Math.max(1, x1 - x0);
      const darken = 1 - progress * 0.18;
      // Subtle 1px horizontal lake texture variation
      const ripple = ((x * 5 + y * 11) % 3) - 1;
      const edgeY = Math.min(y - y0, y1 - y);
      const edgeX = Math.min(x - x0, x1 - x);
      const blend = Math.min(1, (Math.min(edgeX, edgeY) + 1) / 3);
      const oi = (y * img.w + x) * 4;
      img.px[oi] = Math.max(0, Math.min(255, Math.round(src.px[oi] * (1 - blend) + (lr * darken + ripple) * blend)));
      img.px[oi + 1] = Math.max(0, Math.min(255, Math.round(src.px[oi + 1] * (1 - blend) + (lg * darken + ripple * 0.6) * blend)));
      img.px[oi + 2] = Math.max(0, Math.min(255, Math.round(src.px[oi + 2] * (1 - blend) + (lb * darken + ripple) * blend)));
      img.px[oi + 3] = 255;
    }
  }
}

// Clean, unmistakable cozy sitting cat (24x19) — TWO crisp pointed ears, soft round head,
// calm face looking left at the sunset/moonlit lake, plump chest, curled tail.
// ZERO middle spike, ZERO harsh black outline, ZERO bucket-handle headphones.
const CAT_SPRITE = [
  '..RL........RM..........', // 0: two clean pointed ear tips
  '.RILR......RMIS.........', // 1: inner ear triangles
  '.RLLLRMMMMRMMMS.........', // 2: clean smooth crown between ears
  '.RLLLLMMMMMMMMS.........', // 3: rounded forehead
  'RLLLELLLLMMMMMSS........', // 4: calm eye facing left
  'RNLLLLLLMMMMMMSS........', // 5: soft muzzle & tiny pink nose
  '.RLLLLLLMMMMMMSS........', // 6: rounded cheek
  '..RLLCCMMLMMMMSS........', // 7: tiny glowing lime collar charm
  '..RLLLLMMMMMMMMS........', // 8: neck / chest
  '.RLLLLLLMMMMMMSS........', // 9: soft front chest curve
  '.RLLLLLLMMMMMMSS....RM..', // 10: curled tail tip
  '.RLLLLLLMMMMMMMMS..RMMS.', // 11: smooth curved back + tail
  '.RLLLLLLMMMMMMMMS..MMSS.', // 12: sitting haunch + tail
  '.RLLLLLLMMMMMMMMS..MMSS.', // 13: lower body + tail
  '..RLLLLMMMMMMMMMS.RMSS..', // 14: curve toward tail base
  '..RLLLLMMSSMMMMMSMMSS...', // 15: paw crease + tail base
  '..RLLLLMMSSMMMMMMMMS....', // 16: seated legs
  '..RLLMLM..RMMMMMMMS.....', // 17: neat front paws on grass
  '..xxxxx...xxxxxxxxx.....', // 18: soft contact shadow
];

// Tiny 8x4 pixel gamepad resting on the grass right beside the cat
const GAMEPAD_SPRITE = [
  '.GG..GG.',
  'GgGGGGgG',
  'GGGGgGGG',
  'xxxxxxxx',
];

function drawSprite(img, sprite, ox, oy, palette) {
  for (let sy = 0; sy < sprite.length; sy++) {
    const row = sprite[sy];
    for (let sx = 0; sx < row.length; sx++) {
      const ch = row[sx];
      if (ch === '.' || !palette[ch]) continue;
      setPx(img, ox + sx, oy + sy, palette[ch]);
    }
  }
}

const SUNSET_PALETTE = {
  R: hex('#ffe4b8'), // golden-peach sunset rim light
  L: hex('#caa4b8'), // warm lavender-rose lit fur
  M: hex('#7b5f8c'), // twilight plum midtone
  S: hex('#37274a'), // deep twilight shadow
  I: hex('#e8a3a8'), // warm soft inner ear
  E: hex('#21152e'), // calm dark eye
  N: hex('#f2b6b0'), // tiny warm nose
  C: hex('#bdff62'), // SnapBox lime collar charm
  G: hex('#201730'), // dark pixel gamepad
  g: [189, 255, 98, 225],
  x: [18, 14, 30, 110],
};

const NIGHT_PALETTE = {
  R: hex('#b9b1dd'), // cool moonlit silver-lavender rim
  L: hex('#7c73a6'), // moonlit slate-violet lit fur
  M: hex('#4a426e'), // night indigo midtone
  S: hex('#221c38'), // deep night shadow
  I: hex('#8f6f99'), // muted dusky inner ear
  E: hex('#130f22'), // calm dark eye
  N: hex('#b593a8'), // muted nose
  C: hex('#9de04d'), // subtle night lime collar charm
  G: hex('#151127'), // dark pixel gamepad
  g: [157, 224, 77, 195],
  x: [10, 8, 18, 125],
};

function patchImage({ origPath, outPath, healBox, catPos, padPos, palette }) {
  const img = decodePng(origPath);
  healSeamless(img, healBox.x0, healBox.x1, healBox.y0, healBox.y1);
  drawSprite(img, CAT_SPRITE, catPos.x, catPos.y, palette);
  drawSprite(img, GAMEPAD_SPRITE, padPos.x, padPos.y, palette);
  writeFileSync(outPath, encodePng(img.w, img.h, img.px));
  return img;
}

function makeZoomCrop(imgA, boxA, imgB, boxB, scale, outPath) {
  const wA = boxA.x1 - boxA.x0 + 1;
  const hA = boxA.y1 - boxA.y0 + 1;
  const wB = boxB.x1 - boxB.x0 + 1;
  const hB = boxB.y1 - boxB.y0 + 1;
  const gap = 4;
  const outW = (wA + gap + wB) * scale;
  const outH = Math.max(hA, hB) * scale;
  const px = Buffer.alloc(outW * outH * 4, 24);
  const blit = (src, box, destX) => {
    for (let y = box.y0; y <= box.y1; y++) {
      for (let x = box.x0; x <= box.x1; x++) {
        const si = (y * src.w + x) * 4;
        const r = src.px[si], g = src.px[si + 1], b = src.px[si + 2];
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const dx = (destX + (x - box.x0)) * scale + sx;
            const dy = (y - box.y0) * scale + sy;
            const di = (dy * outW + dx) * 4;
            px[di] = r; px[di + 1] = g; px[di + 2] = b; px[di + 3] = 255;
          }
        }
      }
    }
  };
  blit(imgA, boxA, 0);
  blit(imgB, boxB, wA + gap);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, encodePng(outW, outH, px));
}

const sunsetImg = patchImage({
  origPath: `${SCRATCH_DIR}/sunset.orig.png`,
  outPath: resolve(__dirname, '../apps/desktop/src/sunset.png'),
  healBox: { x0: 400, x1: 438, y0: 68, y1: 98 },
  catPos: { x: 409, y: 79 },
  padPos: { x: 398, y: 94 },
  palette: SUNSET_PALETTE,
});

const nightImg = patchImage({
  origPath: `${SCRATCH_DIR}/night.orig.png`,
  outPath: resolve(__dirname, '../apps/controller/src/night.png'),
  healBox: { x0: 287, x1: 328, y0: 139, y1: 171 },
  catPos: { x: 296, y: 151 },
  padPos: { x: 285, y: 166 },
  palette: NIGHT_PALETTE,
});

makeZoomCrop(
  sunsetImg,
  { x0: 388, x1: 448, y0: 66, y1: 108 },
  nightImg,
  { x0: 276, x1: 336, y0: 138, y1: 180 },
  6,
  `${SCRATCH_DIR}/cat-preview.png`,
);

console.log('Refined pixel cat and background healing');

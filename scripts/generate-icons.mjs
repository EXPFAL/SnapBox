import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '@tauri-apps/cli';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'apps/public/snapbox.svg');
const icons = join(root, 'src-tauri/icons');
const temp = mkdtempSync(join(tmpdir(), 'snapbox-icons-'));

try {
  // Tauri produces a full cross-platform set. Keep only the sizes we ship.
  await run(['icon', source, '--output', temp]);
  mkdirSync(icons, { recursive: true });
  for (const name of ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.ico']) {
    copyFileSync(join(temp, name), join(icons, name));
  }
  copyFileSync(join(temp, 'ios/AppIcon-60x60@3x.png'), join(root, 'apps/public/apple-touch-icon.png'));
} finally {
  rmSync(temp, { recursive: true, force: true });
}

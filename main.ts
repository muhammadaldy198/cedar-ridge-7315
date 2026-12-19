// FIRELINE hand-in: stage game/ + screenshots/, then write the dossier.
import { cpSync, mkdirSync, writeFileSync, chmodSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function stage(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).sort()) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) stage(src, dst);
    else { cpSync(src, dst); chmodSync(dst, 0o644); }
  }
}

mkdirSync(out, { recursive: true });
stage(join(here, 'game'), join(out, 'game'));
stage(join(here, 'screenshots'), join(out, 'screenshots'));
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('FIRELINE dossier:', dossier.length, 'bytes');

// Take the 4 BotArena screenshots with headless Chrome: serve game/ locally,
// screenshot each ?shot= scene at 1280x480, then shrink to JPEG if a PNG is
// over the 256 KiB dossier cap. Usage: node tools/shots.mjs
import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, renameSync, readFileSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = join(here, '..');
const shots = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));
const outDir = join(repo, 'screenshots');
mkdirSync(outDir, { recursive: true });

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const PORT = 8931;

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'inherit' });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

const server = spawn('node', [join(repo, 'serve.ts'), '--port', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
try {
  for (const shot of shots) {
    const png = join(outDir, shot.name);
    const url = `http://127.0.0.1:${PORT}/${shot.query}`;
    await run(CHROME, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--force-device-scale-factor=1', '--window-size=1280,480',
      '--virtual-time-budget=8000', `--screenshot=${png}`, url,
    ]);
    console.log(shot.name, statSync(png).size, 'bytes');
  }
} finally {
  server.kill();
}

// Convert any PNG over 256 KiB to JPEG quality 85 (same name, .jpg) via Python PIL.
for (const shot of shots) {
  const png = join(outDir, shot.name);
  if (statSync(png).size > 262144) {
    const jpg = png.replace(/\.png$/, '.jpg');
    execSync(`python3 -c "from PIL import Image; Image.open('${png}').convert('RGB').save('${jpg}', 'JPEG', quality=85)"`, { stdio: 'inherit' });
    unlinkSync(png);
    shot.name = jpg.split('/').pop();
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(repo, 'shots.json'), JSON.stringify(shots, null, 2) + '\n');
    console.log(shot.name, '->', jpg.split('/').pop(), statSync(jpg).size, 'bytes');
  }
}
console.log('done');

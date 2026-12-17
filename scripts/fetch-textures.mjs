// Downloads original texture sources into .cache/raw (skips files already present).
// Usage: node scripts/fetch-textures.mjs [id ...]
import { createWriteStream, existsSync, mkdirSync, statSync, renameSync, rmSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { TEXTURES } from './textures.manifest.mjs';

const RAW = path.resolve('.cache/raw');
mkdirSync(RAW, { recursive: true });

const only = process.argv.slice(2);
const list = TEXTURES.filter((t) => only.length === 0 || only.includes(t.id));

export function rawPath(t) {
  return path.join(RAW, t.id + path.extname(new URL(t.url).pathname));
}

async function download(t, attempt = 1) {
  const dest = rawPath(t);
  if (existsSync(dest) && statSync(dest).size > 0) {
    console.log(`= ${t.id} (cached)`);
    return true;
  }
  const tmp = dest + '.part';
  try {
    const res = await fetch(t.url, { headers: { 'User-Agent': 'Mozilla/5.0 (SOLAR texture fetcher)' }, redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length') || 0);
    let got = 0;
    let lastLog = 0;
    const body = Readable.fromWeb(res.body);
    body.on('data', (c) => {
      got += c.length;
      const now = Date.now();
      if (total && now - lastLog > 15000) {
        lastLog = now;
        console.log(`  … ${t.id} ${(got / 1e6).toFixed(0)}/${(total / 1e6).toFixed(0)} MB`);
      }
    });
    await pipeline(body, createWriteStream(tmp));
    renameSync(tmp, dest);
    console.log(`✓ ${t.id} ${(got / 1e6).toFixed(1)} MB`);
    return true;
  } catch (e) {
    rmSync(tmp, { force: true });
    if (attempt < 3) {
      console.warn(`! ${t.id} attempt ${attempt} failed: ${e.message}; retrying`);
      return download(t, attempt + 1);
    }
    console.error(`✗ ${t.id}: ${e.message}`);
    return false;
  }
}

// Small files first so the site becomes usable early; three parallel downloads.
const queue = [...list];
let failed = 0;
async function worker() {
  for (let t = queue.shift(); t; t = queue.shift()) if (!(await download(t)) && !t.optional) failed++;
}
await Promise.all([worker(), worker(), worker()]);
if (failed) {
  console.error(`${failed} required texture(s) failed. convert-textures will use procedural fallbacks for them.`);
  process.exitCode = 1;
}

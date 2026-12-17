// Converts raw sources in .cache/raw into web-ready WebP tiers:
//   public/textures/{1k,2k,4k,8k}/<id>.webp, public/textures/thumbs/<id>.webp,
//   public/textures/stars.json, public/textures/manifest.json
// Usage: node scripts/convert-textures.mjs [id ...]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { FloatType } from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { TEXTURES, TIERS } from './textures.manifest.mjs';

sharp.cache(false);
sharp.concurrency(4);
const RAW = path.resolve('.cache/raw');
const OUT = path.resolve('public/textures');
const only = process.argv.slice(2);
const manifestPath = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : { textures: {} };

for (const k of TIERS) fs.mkdirSync(path.join(OUT, `${k}k`), { recursive: true });
fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });

const rawFile = (t) => path.join(RAW, t.id + path.extname(new URL(t.url).pathname));
const SHARP_IN = { limitInputPixels: false };

// ---------- procedural helpers (seamless on the sphere) ----------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(xf), v = s(yf), w = s(zf);
  let r = 0;
  for (let dz = 0; dz < 2; dz++)
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const wgt = (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
        r += wgt * hash3(xi + dx, yi + dy, zi + dz);
      }
  return r;
}
function fbm(x, y, z, oct = 5) {
  let a = 0.5, f = 1, s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s / (1 - Math.pow(0.5, oct));
}
const lerp = (a, b, t) => a + (b - a) * t;
function gradient(stops, t) {
  t = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(t));
  const f = t - i;
  return [0, 1, 2].map((c) => lerp(stops[i][c], stops[i + 1][c], f));
}

async function writeTiers(t, rgb, w, h, channels, opts = {}) {
  const tiers = [];
  for (const k of TIERS) {
    const tw = k * 1024;
    if (k > t.maxK) continue;
    if (tw > w * 1.05 && k !== 1) continue; // never upscale beyond the source
    const th = opts.height ?? tw / 2;
    const file = path.join(OUT, `${k}k`, `${t.id}.webp`);
    await sharp(rgb, { raw: { width: w, height: h, channels }, ...SHARP_IN })
      .resize(tw, th, { fit: 'fill', kernel: 'lanczos3' })
      .webp({ quality: opts.quality ?? 84, alphaQuality: 90, effort: 5, smartSubsample: true })
      .toFile(file);
    tiers.push(k);
  }
  return tiers;
}

// ---------- equirect colour / data maps ----------
async function convertMap(t) {
  const src = rawFile(t);
  const meta = await sharp(src, SHARP_IN).metadata();
  const W = Math.min(meta.width, t.maxK * 1024);
  const H = W / 2;
  const isGrey = meta.channels === 1 || t.kind === 'data';
  let base = sharp(src, SHARP_IN).resize(W, H, { fit: 'fill', kernel: 'lanczos3' });
  let buf;
  if (isGrey) buf = await base.toColourspace('b-w').raw().toBuffer();
  else buf = await base.removeAlpha().toColourspace('srgb').raw().toBuffer();
  const ch = isGrey ? 1 : 3;

  if (t.kind === 'data') {
    const tiers = await writeTiers(t, buf, W, H, 1, { quality: 82 });
    return { tiers, w: W, h: H };
  }

  // Validity mask: non-zero pixels in the source (no-data = 0), resized the same way.
  let mask = null;
  if (t.fill) {
    mask = await sharp(src, SHARP_IN)
      .toColourspace('b-w')
      .threshold(1)
      .resize(W, H, { fit: 'fill', kernel: 'cubic' })
      .blur(1.5)
      .raw()
      .toBuffer();
  }

  // Contrast stretch on valid pixels for greyscale mosaics.
  let lo = 0, hi = 255;
  if (isGrey && t.colorize) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < buf.length; i++) if (!mask || mask[i] > 250) hist[buf[i]]++;
    const total = hist.reduce((a, b) => a + b, 0);
    let acc = 0;
    lo = -1;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (lo < 0 && acc > total * 0.005) lo = v;
      if (acc > total * 0.998) { hi = v; break; }
    }
    if (hi <= lo) hi = lo + 1;
  }

  const out = Buffer.alloc(W * H * 3);
  const fillPal = Array.isArray(t.fill) ? t.fill : t.colorize ? [t.colorize[1], t.colorize[2]] : null;
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let r, g, b;
      if (isGrey) {
        const v = (buf[i] - lo) / (hi - lo);
        [r, g, b] = t.colorize ? gradient(t.colorize, v) : [buf[i], buf[i], buf[i]];
      } else {
        r = buf[i * ch]; g = buf[i * ch + 1]; b = buf[i * ch + 2];
        if (t.recolor) {
          // Voyager false-colour → natural tint: colourise luminance, keep part of the chroma.
          const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          const c = gradient(t.recolor.palette, l);
          const k = t.recolor.keep;
          r = c[0] + (r - l * 255) * k; g = c[1] + (g - l * 255) * k; b = c[2] + (b - l * 255) * k;
        }
      }
      if (t.redCap && lat > 0.9) {
        // Charon's reddish north polar cap (Mordor Macula), tholin-tinted.
        const k = Math.min(1, (lat - 0.9) / 0.35) * 0.55;
        r = lerp(r, r * 1.05 + 30, k); g = lerp(g, g * 0.78, k); b = lerp(b, b * 0.62, k);
      }
      if (mask && mask[i] < 255 && fillPal) {
        const lon = ((x + 0.5) / W) * Math.PI * 2;
        const px = cl * Math.cos(lon) * 3, py = sl * 3, pz = cl * Math.sin(lon) * 3;
        const n = fbm(px + 11.3, py + 4.1, pz + 7.7, 5);
        const n2 = fbm(px * 4 + 1, py * 4 + 2, pz * 4 + 3, 3);
        const c = gradient([fillPal[0], fillPal[1]], n * 0.8 + n2 * 0.35 - 0.05);
        const m = mask[i] / 255;
        r = lerp(c[0], r, m); g = lerp(c[1], g, m); b = lerp(c[2], b, m);
      }
      out[i * 3] = Math.max(0, Math.min(255, r));
      out[i * 3 + 1] = Math.max(0, Math.min(255, g));
      out[i * 3 + 2] = Math.max(0, Math.min(255, b));
    }
  }
  const tiers = await writeTiers(t, out, W, H, 3);
  if (!['earth_night'].includes(t.id)) await makeThumb(t.id, out, W, H);
  return { tiers, w: W, h: H, filled: !!t.fill };
}

// ---------- dock thumbnails: orthographic sphere with a terminator ----------
const THUMB_CENTER_LON = { earth_day: 15, pluto: 175, jupiter: 20, mars: -60, moon: 0, io: 0 };
let ringStrip = null;
async function makeThumb(id, rgb, W, H) {
  const S = 128;
  const thumbId = id === 'earth_day' ? 'earth' : id;
  const isSaturn = id === 'saturn';
  const R = isSaturn ? 0.4 : 0.92; // planet radius in [-1,1] units
  const out = Buffer.alloc(S * S * 4);
  const L = normalize([0.78, 0.32, 0.54]);
  const lc = ((THUMB_CENTER_LON[id] ?? 0) * Math.PI) / 180;
  const tilt = (20 * Math.PI) / 180;
  const ss = 3; // supersampling
  for (let py = 0; py < S; py++)
    for (let px = 0; px < S; px++) {
      let acc = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const x = ((px + (sx + 0.5) / ss) / S) * 2 - 1;
          const y = 1 - ((py + (sy + 0.5) / ss) / S) * 2;
          let col = null;
          const d2 = (x * x + y * y) / (R * R);
          let zPlanet = -Infinity;
          if (d2 <= 1) {
            const nx = x / R, ny = y / R, nz = Math.sqrt(1 - d2);
            zPlanet = nz * R;
            const lat = Math.asin(ny);
            const lon = lc + Math.atan2(nx, nz);
            let u = lon / (2 * Math.PI) + 0.5;
            u -= Math.floor(u);
            const v = 0.5 - lat / Math.PI;
            const ix = Math.min(W - 1, Math.floor(u * W)), iy = Math.min(H - 1, Math.floor(v * H));
            const j = (iy * W + ix) * 3;
            const ndl = nx * L[0] + ny * L[1] + nz * L[2];
            const lit = id === 'sun' ? 1.0 : Math.max(0.04, smooth(-0.15, 0.35, ndl) * (0.25 + 0.75 * Math.max(ndl, 0)));
            col = [rgb[j] * lit, rgb[j + 1] * lit, rgb[j + 2] * lit, 255];
          }
          if (isSaturn && ringStrip) {
            // Ring plane tilted toward the viewer.
            const zr = (-y * Math.cos(tilt)) / Math.sin(tilt);
            const rho = Math.sqrt(x * x + y * y + zr * zr) / R;
            if (rho > 1.17 && rho < 2.339 && zr > zPlanet) {
              const u = (rho - 1.17) / (2.339 - 1.17);
              const k = Math.min(ringStrip.w - 1, Math.floor(u * ringStrip.w)) * 4;
              const a = ringStrip.d[k + 3] / 255;
              const shade = zr < 0 && Math.hypot(x, zr) < R ? 0.25 : 0.9;
              const rc = [ringStrip.d[k] * shade, ringStrip.d[k + 1] * shade, ringStrip.d[k + 2] * shade];
              col = col ? [lerp(col[0], rc[0], a), lerp(col[1], rc[1], a), lerp(col[2], rc[2], a), 255] : [rc[0], rc[1], rc[2], a * 255];
            }
          }
          if (col) for (let c = 0; c < 4; c++) acc[c] += col[c] * (c < 3 ? col[3] / 255 : 1);
        }
      const n = ss * ss;
      const a = acc[3] / n;
      const o = (py * S + px) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = a > 0 ? Math.min(255, acc[c] / n / (a / 255)) : 0;
      out[o + 3] = a;
    }
  await sharp(out, { raw: { width: S, height: S, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 100 })
    .toFile(path.join(OUT, 'thumbs', `${thumbId}.webp`));
}
function normalize(v) {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
}
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------- Saturn rings: radial strip with alpha ----------
async function convertRings(t) {
  const src = rawFile(t);
  const tiers = [];
  for (const k of TIERS) {
    if (k > t.maxK) continue;
    await sharp(src)
      .resize(k * 1024, 8, { fit: 'fill', kernel: 'lanczos3' })
      .webp({ quality: 90, alphaQuality: 100, lossless: k === 1 })
      .toFile(path.join(OUT, `${k}k`, `${t.id}.webp`));
    tiers.push(k);
  }
  return {
    tiers, w: t.maxK * 1024, h: 8,
    // Calibrated from ring features (B outer edge 1.951, Encke gap 2.217, A outer 2.269 R_eq).
    innerRadius: 1.17, outerRadius: 2.339,
  };
}
async function loadRingStrip() {
  const t = TEXTURES.find((x) => x.id === 'saturn_rings');
  if (!fs.existsSync(rawFile(t))) return;
  const { data, info } = await sharp(rawFile(t)).resize(512, 1, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  ringStrip = { d: data, w: info.width };
}

// ---------- Sky: NASA SVS Deep Star Maps EXR → tone-mapped sRGB WebP + bright-star list ----------
async function convertSky(t) {
  const buf = fs.readFileSync(rawFile(t));
  const loader = new EXRLoader();
  loader.setDataType(FloatType);
  const exr = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const { width: W, height: H, data } = exr;
  const out = Buffer.alloc(W * H * 3);
  const E = 9.0; // exposure
  const black = 0.0004; // lifts the black point so the unresolved background stays deep
  const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  // EXRLoader returns bottom-up rows → flip so north is at the top.
  for (let y = 0; y < H; y++) {
    const sy = H - 1 - y;
    for (let x = 0; x < W; x++) {
      const si = (sy * W + x) * 4, o = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, data[si + c] - black);
        out[o + c] = Math.round(255 * enc(1 - Math.exp(-v * E)));
      }
    }
  }
  const tiers = [];
  for (const k of [2, 4, 8]) {
    await sharp(out, { raw: { width: W, height: H, channels: 3 }, ...SHARP_IN })
      .resize(k * 1024, k * 512, { kernel: 'lanczos3' })
      .webp({ quality: k === 8 ? 80 : 84, effort: 5 })
      .toFile(path.join(OUT, `${k}k`, `sky.webp`));
    tiers.push(k);
  }
  // Bright stars: local maxima on a 4096×2048 luminance grid.
  const SW = 4096, SH = 2048, f = W / SW;
  const lum = new Float32Array(SW * SH);
  const rgbSum = new Float32Array(SW * SH * 3);
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < f; dy++)
        for (let dx = 0; dx < f; dx++) {
          const si = ((H - 1 - (y * f + dy)) * W + (x * f + dx)) * 4;
          r += data[si]; g += data[si + 1]; b += data[si + 2];
        }
      const i = y * SW + x;
      rgbSum[i * 3] = r; rgbSum[i * 3 + 1] = g; rgbSum[i * 3 + 2] = b;
      lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
  const cand = [];
  for (let y = 2; y < SH - 2; y++)
    for (let x = 2; x < SW - 2; x++) {
      const i = y * SW + x, v = lum[i];
      if (v < 0.6) continue;
      let isMax = true;
      for (let dy = -2; dy <= 2 && isMax; dy++)
        for (let dx = -2; dx <= 2; dx++) if ((dx || dy) && lum[i + dy * SW + dx] > v) { isMax = false; break; }
      if (!isMax) continue;
      let flux = 0, r = 0, g = 0, b = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const j = i + dy * SW + dx;
          flux += lum[j]; r += rgbSum[j * 3]; g += rgbSum[j * 3 + 1]; b += rgbSum[j * 3 + 2];
        }
      const m = Math.max(r, g, b) || 1;
      cand.push([(x + 0.5) / SW, (y + 0.5) / SH, flux, r / m, g / m, b / m]);
    }
  cand.sort((a, b) => b[2] - a[2]);
  // Non-maximum suppression: saturated star cores form plateaus with several equal maxima.
  const stars = [];
  const minD = 4 / SW;
  for (const c of cand) {
    if (stars.length >= 700) break;
    if (stars.some((s) => Math.abs(s[1] - c[1]) < minD && Math.min(Math.abs(s[0] - c[0]), 1 - Math.abs(s[0] - c[0])) < minD / Math.max(0.05, Math.sin(Math.PI * c[1])))) continue;
    stars.push(c);
  }
  const maxFlux = stars[0]?.[2] ?? 1;
  fs.writeFileSync(
    path.join(OUT, 'stars.json'),
    JSON.stringify(stars.map((s) => [+s[0].toFixed(5), +s[1].toFixed(5), +(s[2] / maxFlux).toFixed(4), +s[3].toFixed(2), +s[4].toFixed(2), +s[5].toFixed(2)])),
  );
  return { tiers, w: W, h: H, stars: stars.length };
}

// ---------- main ----------
await loadRingStrip();
const list = TEXTURES.filter((t) => (only.length === 0 || only.includes(t.id)) && !t.optional);
for (const t of list) {
  const t0 = Date.now();
  if (!fs.existsSync(rawFile(t))) {
    console.warn(`! ${t.id}: raw source missing — the app falls back to a procedural texture`);
    delete manifest.textures[t.id];
    continue;
  }
  try {
    let info;
    if (t.kind === 'sky') info = await convertSky(t);
    else if (t.kind === 'rings') info = await convertRings(t);
    else info = await convertMap(t);
    manifest.textures[t.id] = info;
    console.log(`✓ ${t.id} tiers=${info.tiers.join(',')} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    console.error(`✗ ${t.id}: ${e.stack || e.message}`);
  }
}
manifest.generated = new Date().toISOString();
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

// Size report per tier.
const sizes = {};
for (const dir of fs.readdirSync(OUT)) {
  const p = path.join(OUT, dir);
  if (!fs.statSync(p).isDirectory()) continue;
  sizes[dir] = fs.readdirSync(p).reduce((s, f) => s + fs.statSync(path.join(p, f)).size, 0);
}
console.log('Sizes (MB):', Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, +(v / 1e6).toFixed(2)])));

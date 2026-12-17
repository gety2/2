// Progressive texture streaming.
//  1. load the 1K tier of every texture (the loader screen waits only for these),
//  2. in the background, upgrade to the best tier allowed by the quality level,
//     the focused body first. Swaps are flicker-free (initTexture before swap)
//     and the replaced texture is disposed.
import {
  CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, ClampToEdgeWrapping,
  SRGBColorSpace, Texture, TextureLoader, type WebGLRenderer,
} from 'three';

export type TexId =
  | 'sun' | 'mercury' | 'venus' | 'earth_day' | 'earth_night' | 'earth_clouds' | 'earth_specular' | 'moon' | 'mars'
  | 'jupiter' | 'saturn' | 'saturn_rings' | 'uranus' | 'neptune' | 'io' | 'europa' | 'ganymede' | 'callisto'
  | 'titan' | 'triton' | 'pluto' | 'charon' | 'sky';

const DATA_TEX: ReadonlySet<TexId> = new Set(['earth_clouds', 'earth_specular']);

interface ManifestEntry {
  tiers: number[];
  innerRadius?: number;
  outerRadius?: number;
}
interface Manifest {
  textures: Partial<Record<TexId, ManifestEntry>>;
}

/** Palettes for procedural fallbacks (used only if a file is missing / offline build without textures). */
const FALLBACK: Partial<Record<TexId, [string, string, string]>> = {
  sun: ['#ff8a1c', '#ffc35a', '#fff0b0'], mercury: ['#5b5552', '#8d8782', '#b8b2ad'], venus: ['#b88a4a', '#dcbc82', '#f1dfb0'],
  earth_day: ['#0b2a5a', '#2d6a3b', '#d9cfb0'], earth_night: ['#000000', '#020204', '#2a1e08'], earth_clouds: ['#000000', '#303030', '#ffffff'],
  earth_specular: ['#ffffff', '#ffffff', '#000000'], moon: ['#4d4b48', '#7d7a76', '#b1aea9'], mars: ['#6e2f18', '#b45a30', '#dd9a6a'],
  jupiter: ['#8a6a4a', '#d2b48c', '#efe3cf'], saturn: ['#a88c5c', '#d8c08e', '#efe2c2'], saturn_rings: ['#6d6355', '#b5a68a', '#e0d4ba'],
  uranus: ['#79b8c4', '#9fd6de', '#c3eef0'], neptune: ['#28449c', '#3f68c8', '#7ea0e8'], io: ['#8a6d1a', '#d6c25a', '#f2eab0'],
  europa: ['#7a5b3e', '#c2a585', '#efe6da'], ganymede: ['#3e3730', '#7a6e62', '#cbc3b8'], callisto: ['#241e18', '#544a3c', '#9a8e7c'],
  titan: ['#7a4a14', '#c08640', '#e9c27c'], triton: ['#7e746c', '#c7b6aa', '#eee2d8'], pluto: ['#3a2216', '#9a6a46', '#efe2d0'],
  charon: ['#353333', '#7d7a77', '#c9c6c2'], sky: ['#000000', '#020208', '#0a0a14'],
};

export class TextureStore {
  private manifest: Manifest = { textures: {} };
  private readonly loader = new TextureLoader();
  private readonly tex = new Map<TexId, Texture>();
  private readonly tier = new Map<TexId, number>();
  private readonly subs = new Map<TexId, Set<(t: Texture) => void>>();
  private queue: Array<{ id: TexId; k: number }> = [];
  private active = 0;
  private maxK = 2;
  private skyK = 4;
  private priority: TexId[] = [];
  private anisotropy = 4;
  stars: number[][] = [];
  ringRadii = { inner: 1.17, outer: 2.339 };

  constructor(private readonly renderer: WebGLRenderer, private readonly base = './textures/') {
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  /** Loads the manifest, the 1K tier of all textures (sky: 2K) and the bright-star list. */
  async loadCritical(onProgress: (f: number) => void): Promise<void> {
    try {
      const res = await fetch(this.base + 'manifest.json');
      if (res.ok) this.manifest = (await res.json()) as Manifest;
    } catch {
      /* offline build without textures → procedural fallbacks */
    }
    const rings = this.manifest.textures.saturn_rings;
    if (rings?.innerRadius && rings.outerRadius) this.ringRadii = { inner: rings.innerRadius, outer: rings.outerRadius };

    const ids = Object.keys(FALLBACK) as TexId[];
    let done = 0;
    const total = ids.length + 1;
    const bump = () => onProgress(++done / total);
    const jobs = ids.map(async (id) => {
      const k = id === 'sky' ? this.smallestTier(id, 2) : this.smallestTier(id, 1);
      let t: Texture;
      try {
        t = k ? await this.loadFile(id, k) : this.procedural(id);
      } catch {
        t = this.procedural(id);
      }
      this.tex.set(id, t);
      this.tier.set(id, k ?? 0);
      bump();
    });
    const starsJob = fetch(this.base + 'stars.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((s: number[][]) => (this.stars = s))
      .catch(() => (this.stars = []))
      .finally(bump);
    await Promise.all([...jobs, starsJob]);
  }

  get(id: TexId): Texture {
    const t = this.tex.get(id);
    if (!t) throw new Error(`texture ${id} not loaded`);
    return t;
  }

  /** Subscribe to upgrades of a texture (called with the new texture; the old one is disposed after). */
  onUpgrade(id: TexId, cb: (t: Texture) => void): void {
    let s = this.subs.get(id);
    if (!s) this.subs.set(id, (s = new Set()));
    s.add(cb);
  }

  setLimits(maxK: number, skyK: number): void {
    this.maxK = maxK;
    this.skyK = skyK;
    this.rebuildQueue();
  }

  /** Textures of these ids are upgraded first (focused body). */
  prioritize(ids: TexId[]): void {
    this.priority = ids;
    this.rebuildQueue();
  }

  startStreaming(): void {
    this.rebuildQueue();
  }

  private smallestTier(id: TexId, preferred: number): number | null {
    const tiers = this.manifest.textures[id]?.tiers;
    if (!tiers?.length) return null;
    return tiers.includes(preferred) ? preferred : Math.min(...tiers);
  }

  private targetTier(id: TexId): number {
    const tiers = this.manifest.textures[id]?.tiers ?? [];
    const cap = id === 'sky' ? this.skyK : this.maxK;
    const maxTex = this.renderer.capabilities.maxTextureSize;
    const ok = tiers.filter((k) => k <= cap && k * 1024 <= maxTex);
    return ok.length ? Math.max(...ok) : 0;
  }

  private rebuildQueue(): void {
    const ids = Object.keys(FALLBACK) as TexId[];
    const want: Array<{ id: TexId; k: number }> = [];
    for (const id of ids) {
      const target = this.targetTier(id);
      const have = this.tier.get(id) ?? 0;
      if (target > have) {
        // Step through intermediate tiers only for large jumps (gives early improvement).
        const tiers = (this.manifest.textures[id]?.tiers ?? []).filter((k) => k > have && k <= target);
        const next = tiers.length > 1 && target >= 8 ? tiers[tiers.length - 2] : target;
        want.push({ id, k: next });
      }
    }
    const pr = (id: TexId) => {
      const i = this.priority.indexOf(id);
      return i < 0 ? 100 : i;
    };
    want.sort((a, b) => pr(a.id) - pr(b.id) || a.k - b.k);
    this.queue = want;
    this.pump();
  }

  private pump(): void {
    while (this.active < 2 && this.queue.length) {
      const job = this.queue.shift()!;
      if ((this.tier.get(job.id) ?? 0) >= job.k) continue;
      this.active++;
      this.loadFile(job.id, job.k)
        .then((t) => this.swap(job.id, t, job.k))
        .catch(() => {
          /* keep the current tier */
        })
        .finally(() => {
          this.active--;
          // Re-evaluate: may enqueue the next tier for 8K targets.
          if (this.queue.length === 0) this.rebuildQueue();
          else this.pump();
        });
    }
  }

  private swap(id: TexId, t: Texture, k: number): void {
    if ((this.tier.get(id) ?? 0) >= k) {
      t.dispose();
      return;
    }
    this.renderer.initTexture(t); // upload now → no flicker on first use
    const old = this.tex.get(id);
    this.tex.set(id, t);
    this.tier.set(id, k);
    for (const cb of this.subs.get(id) ?? []) cb(t);
    if (old && old !== t) old.dispose();
  }

  private loadFile(id: TexId, k: number): Promise<Texture> {
    return new Promise((resolve, reject) => {
      this.loader.load(
        `${this.base}${k}k/${id}.webp`,
        (t) => resolve(this.configure(id, t)),
        undefined,
        reject,
      );
    });
  }

  private configure(id: TexId, t: Texture): Texture {
    t.colorSpace = DATA_TEX.has(id) ? NoColorSpace : SRGBColorSpace;
    t.anisotropy = id === 'saturn_rings' ? 4 : this.anisotropy;
    t.wrapS = id === 'saturn_rings' ? ClampToEdgeWrapping : RepeatWrapping;
    t.wrapT = ClampToEdgeWrapping;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }

  /** Artistic procedural fallback (noise + body palette) — never a flat-coloured ball. */
  private procedural(id: TexId): Texture {
    const pal = FALLBACK[id] ?? ['#444', '#888', '#ccc'];
    const w = 512, h = id === 'saturn_rings' ? 8 : 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const cols = pal.map((p) => {
      const n = parseInt(p.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    });
    const seed = id.length * 17.3;
    const banded = ['jupiter', 'saturn', 'uranus', 'neptune', 'venus', 'sun'].includes(id);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const lon = (x / w) * Math.PI * 2, lat = (y / h - 0.5) * Math.PI;
        const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
        let n = 0, a = 0.5, f = 2.5;
        for (let o = 0; o < 5; o++) {
          n += a * (Math.sin(px * f + seed) * Math.sin(py * f * 1.3 + seed * 0.7) * Math.sin(pz * f * 0.9 + 1.7) * 0.5 + 0.5);
          f *= 2.1;
          a *= 0.5;
        }
        if (banded) n = 0.55 * n + 0.45 * (Math.sin(py * 18 + n * 4) * 0.5 + 0.5);
        if (id === 'saturn_rings') n = 0.3 + 0.7 * (Math.sin((x / w) * 60) * 0.5 + 0.5);
        const t = Math.min(1, Math.max(0, n));
        const i0 = t < 0.5 ? 0 : 1, f0 = t < 0.5 ? t * 2 : (t - 0.5) * 2;
        const o = (y * w + x) * 4;
        for (let k = 0; k < 3; k++) img.data[o + k] = cols[i0][k] + (cols[i0 + 1][k] - cols[i0][k]) * f0;
        img.data[o + 3] = id === 'saturn_rings' ? (x / w > 0.05 && x / w < 0.95 ? 200 * t : 0) : 255;
      }
    ctx.putImageData(img, 0, 0);
    const t = new CanvasTexture(c);
    return this.configure(id, t);
  }
}

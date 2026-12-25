/* A small baseline JPEG transcoder written for one job: blending a watermark
   into a page on the server. Only the 8x8 blocks that the watermark touches are
   decoded to pixels and compressed again. All other blocks pass through
   unchanged, so equations and diagrams lose no quality. No dependencies. */

const ZIG = new Uint8Array([0,1,8,16,9,2,3,10,17,24,32,25,18,11,4,5,12,19,26,33,40,48,41,34,27,20,13,6,7,14,21,28,35,42,49,56,57,50,43,36,29,22,15,23,30,37,44,51,58,59,52,45,38,31,39,46,53,60,61,54,47,55,62,63]);

export interface Component {
  id: number; h: number; v: number; tq: number;
  bw: number; bh: number;          // stored blocks per row / column (padded to whole MCUs)
  coefs: Int16Array;               // quantised, natural order, 64 per block
}
export interface Jpeg { width: number; height: number; hmax: number; vmax: number; qt: Uint16Array[]; comps: Component[] }

export class JpegError extends Error {}

/* Reads the size without decoding. Throws when the file is not a baseline JPEG. */
export function inspect(b: Uint8Array): { width: number; height: number; components: number } {
  if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) throw new JpegError('Not a JPEG image');
  let p = 2;
  while (p + 9 < b.length) {
    if (b[p] !== 0xff) throw new JpegError('Damaged JPEG image');
    const m = b[p + 1];
    if (m === 0xff) { p++; continue; }
    const len = (b[p + 2] << 8) | b[p + 3];
    if (m === 0xc0 || m === 0xc1) return { height: (b[p + 5] << 8) | b[p + 6], width: (b[p + 7] << 8) | b[p + 8], components: b[p + 9] };
    if ((m >= 0xc2 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) || m === 0xda) throw new JpegError('Only baseline JPEG is supported');
    p += 2 + len;
  }
  throw new JpegError('Damaged JPEG image');
}

/* 16-bit lookup would be 128 KB per table; a 9-bit fast table plus a slow path is enough. */
interface Huff { fast: Int16Array; maxcode: Int32Array; delta: Int32Array; vals: Uint8Array }
function buildDecoder(counts: Uint8Array, vals: Uint8Array): Huff {
  const fast = new Int16Array(512).fill(-1), maxcode = new Int32Array(18).fill(-1), delta = new Int32Array(17);
  let code = 0, k = 0;
  for (let l = 1; l <= 16; l++) {
    delta[l] = k - code;
    for (let i = 0; i < counts[l - 1]; i++, k++, code++) {
      if (l <= 9) { const s = code << (9 - l); for (let j = 0; j < 1 << (9 - l); j++) fast[s + j] = (l << 8) | vals[k]; }
    }
    maxcode[l] = code << (16 - l);
    code <<= 1;
  }
  maxcode[17] = 0x7fffffff;
  return { fast, maxcode, delta, vals };
}

export function decode(b: Uint8Array): Jpeg {
  inspect(b);
  const qt: Uint16Array[] = [], dc: Huff[] = [], ac: Huff[] = [];
  let p = 2, width = 0, height = 0, hmax = 1, vmax = 1, restart = 0;
  const comps: Component[] = [];
  for (;;) {
    if (p + 4 > b.length) throw new JpegError('Damaged JPEG image');
    if (b[p] !== 0xff) throw new JpegError('Damaged JPEG image');
    const m = b[p + 1];
    if (m === 0xff) { p++; continue; }
    const len = (b[p + 2] << 8) | b[p + 3], end = p + 2 + len;
    let q = p + 4;
    if (m === 0xdb) {
      while (q < end) {
        const pq = b[q] >> 4, tq = b[q++] & 15, t = new Uint16Array(64);
        for (let i = 0; i < 64; i++) { t[ZIG[i]] = pq ? (b[q] << 8) | b[q + 1] : b[q]; q += pq ? 2 : 1; }
        qt[tq] = t;
      }
    } else if (m === 0xc0 || m === 0xc1) {
      height = (b[q + 1] << 8) | b[q + 2]; width = (b[q + 3] << 8) | b[q + 4];
      const n = b[q + 5]; q += 6;
      if (!width || !height || width * height > 12e6 || (n !== 1 && n !== 3)) throw new JpegError('Unsupported JPEG image');
      for (let i = 0; i < n; i++, q += 3) {
        const h = b[q + 1] >> 4, v = b[q + 1] & 15;
        if (h < 1 || h > 2 || v < 1 || v > 2) throw new JpegError('Unsupported JPEG sampling');
        comps.push({ id: b[q], h, v, tq: b[q + 2], bw: 0, bh: 0, coefs: null as unknown as Int16Array });
      }
      if (n === 1) { comps[0].h = 1; comps[0].v = 1; }
      for (const c of comps) { hmax = Math.max(hmax, c.h); vmax = Math.max(vmax, c.v); }
    } else if (m === 0xc4) {
      while (q < end) {
        const tc = b[q] >> 4, th = b[q++] & 15, counts = b.subarray(q, q + 16);
        let n = 0; for (let i = 0; i < 16; i++) n += counts[i];
        q += 16;
        (tc ? ac : dc)[th] = buildDecoder(counts, b.subarray(q, q + n)); q += n;
      }
    } else if (m === 0xdd) restart = (b[q] << 8) | b[q + 1];
    else if (m === 0xda) {
      if (!comps.length || b[q] !== comps.length) throw new JpegError('Unsupported JPEG scan');
      const sel: [Huff, Huff][] = []; q++;
      for (let i = 0; i < comps.length; i++, q += 2) sel.push([dc[b[q + 1] >> 4], ac[b[q + 1] & 15]]);
      p = end;
      const mw = Math.ceil(width / (8 * hmax)), mh = Math.ceil(height / (8 * vmax));
      for (const c of comps) { c.bw = mw * c.h; c.bh = mh * c.v; c.coefs = new Int16Array(c.bw * c.bh * 64); if (!qt[c.tq]) throw new JpegError('Damaged JPEG image'); }
      readScan(b, p, comps, sel, mw, mh, restart);
      return { width, height, hmax, vmax, qt, comps };
    }
    p = end;
  }
}

function readScan(b: Uint8Array, p: number, comps: Component[], sel: [Huff, Huff][], mw: number, mh: number, restart: number) {
  let acc = 0, bits = 0, left = restart;
  const n = b.length, pred = new Int32Array(comps.length);
  const fill = () => {
    while (bits <= 16) {
      let v = 0;
      if (p < n) {
        v = b[p];
        if (v === 0xff) { if (b[p + 1] === 0) p += 2; else v = 0; /* a marker: feed zeros */ } else p++;
      }
      acc = ((acc << 8) | v) & 0xffffff | 0; bits += 8;
    }
  };
  const sym = (h: Huff): number => {
    if (bits < 16) fill();
    const look = (acc >> (bits - 9)) & 511, f = h.fast[look];
    if (f >= 0) { bits -= f >> 8; return f & 255; }
    const w = (acc >> (bits - 16)) & 0xffff;
    let l = 10; while (w >= h.maxcode[l]) l++;
    if (l > 16) throw new JpegError('Damaged JPEG data');
    bits -= l;
    return h.vals[(w >> (16 - l)) + h.delta[l]];
  };
  const recv = (s: number): number => {
    if (!s) return 0;
    if (bits < s) fill();
    bits -= s;
    const v = (acc >> bits) & ((1 << s) - 1);
    return v < 1 << (s - 1) ? v - (1 << s) + 1 : v;
  };
  for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) {
    if (restart && left === 0) {
      bits = 0; acc = 0; pred.fill(0); left = restart;
      while (p < n - 1 && !(b[p] === 0xff && b[p + 1] >= 0xd0 && b[p + 1] <= 0xd7)) p++;
      p += 2;
    }
    left--;
    for (let ci = 0; ci < comps.length; ci++) {
      const c = comps[ci], hd = sel[ci][0], ha = sel[ci][1], out = c.coefs;
      for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) {
        const o = ((my * c.v + v) * c.bw + mx * c.h + h) * 64;
        pred[ci] += recv(sym(hd));
        out[o] = pred[ci];
        for (let k = 1; k < 64;) {
          const rs = sym(ha), r = rs >> 4, s = rs & 15;
          if (!s) { if (r === 15) { k += 16; continue; } break; }
          k += r;
          if (k > 63) throw new JpegError('Damaged JPEG data');
          out[o + ZIG[k++]] = recv(s);
        }
      }
    }
  }
}

/* ---------- DCT: separable, using even/odd symmetry ---------- */
const C = new Float32Array(64);                       // C[u*8+x] = c(u)/2 * cos((2x+1)uπ/16)
for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) C[u * 8 + x] = (u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * x + 1) * u * Math.PI) / 16);
const T = new Float32Array(64);
const [c0, c1, c2, c3, c5, c6, c7] = [C[0], C[8], C[16], C[24], C[40], C[48], C[56]];

function idct(s: Float32Array) {
  for (let i = 0; i < 8; i++) {                       // columns
    const a = s[i], b = s[8 + i], c = s[16 + i], d = s[24 + i], e = s[32 + i], f = s[40 + i], g = s[48 + i], h = s[56 + i];
    const p = (a + e) * c0, q = (a - e) * c0, r = c * c2 + g * c6, t = c * c6 - g * c2;
    const e0 = p + r, e3 = p - r, e1 = q + t, e2 = q - t;
    const o0 = b * c1 + d * c3 + f * c5 + h * c7, o1 = b * c3 - d * c7 - f * c1 - h * c5, o2 = b * c5 - d * c1 + f * c7 + h * c3, o3 = b * c7 - d * c5 + f * c3 - h * c1;
    T[i] = e0 + o0; T[56 + i] = e0 - o0; T[8 + i] = e1 + o1; T[48 + i] = e1 - o1; T[16 + i] = e2 + o2; T[40 + i] = e2 - o2; T[24 + i] = e3 + o3; T[32 + i] = e3 - o3;
  }
  for (let j = 0; j < 64; j += 8) {                   // rows
    const a = T[j], b = T[j + 1], c = T[j + 2], d = T[j + 3], e = T[j + 4], f = T[j + 5], g = T[j + 6], h = T[j + 7];
    const p = (a + e) * c0, q = (a - e) * c0, r = c * c2 + g * c6, t = c * c6 - g * c2;
    const e0 = p + r, e3 = p - r, e1 = q + t, e2 = q - t;
    const o0 = b * c1 + d * c3 + f * c5 + h * c7, o1 = b * c3 - d * c7 - f * c1 - h * c5, o2 = b * c5 - d * c1 + f * c7 + h * c3, o3 = b * c7 - d * c5 + f * c3 - h * c1;
    s[j] = e0 + o0; s[j + 7] = e0 - o0; s[j + 1] = e1 + o1; s[j + 6] = e1 - o1; s[j + 2] = e2 + o2; s[j + 5] = e2 - o2; s[j + 3] = e3 + o3; s[j + 4] = e3 - o3;
  }
}
function fdct(s: Float32Array) {
  for (let i = 0; i < 8; i++) {
    const s0 = s[i] + s[56 + i], d0 = s[i] - s[56 + i], s1 = s[8 + i] + s[48 + i], d1 = s[8 + i] - s[48 + i], s2 = s[16 + i] + s[40 + i], d2 = s[16 + i] - s[40 + i], s3 = s[24 + i] + s[32 + i], d3 = s[24 + i] - s[32 + i];
    const a = s0 + s3, b = s1 + s2, c = s0 - s3, d = s1 - s2;
    T[i] = (a + b) * c0; T[32 + i] = (a - b) * c0; T[16 + i] = c * c2 + d * c6; T[48 + i] = c * c6 - d * c2;
    T[8 + i] = d0 * c1 + d1 * c3 + d2 * c5 + d3 * c7; T[24 + i] = d0 * c3 - d1 * c7 - d2 * c1 - d3 * c5; T[40 + i] = d0 * c5 - d1 * c1 + d2 * c7 + d3 * c3; T[56 + i] = d0 * c7 - d1 * c5 + d2 * c3 - d3 * c1;
  }
  for (let j = 0; j < 64; j += 8) {
    const s0 = T[j] + T[j + 7], d0 = T[j] - T[j + 7], s1 = T[j + 1] + T[j + 6], d1 = T[j + 1] - T[j + 6], s2 = T[j + 2] + T[j + 5], d2 = T[j + 2] - T[j + 5], s3 = T[j + 3] + T[j + 4], d3 = T[j + 3] - T[j + 4];
    const a = s0 + s3, b = s1 + s2, c = s0 - s3, d = s1 - s2;
    s[j] = (a + b) * c0; s[j + 4] = (a - b) * c0; s[j + 2] = c * c2 + d * c6; s[j + 6] = c * c6 - d * c2;
    s[j + 1] = d0 * c1 + d1 * c3 + d2 * c5 + d3 * c7; s[j + 3] = d0 * c3 - d1 * c7 - d2 * c1 - d3 * c5; s[j + 5] = d0 * c5 - d1 * c1 + d2 * c7 + d3 * c3; s[j + 7] = d0 * c7 - d1 * c5 + d2 * c3 - d3 * c1;
  }
}

export interface Mask { width: number; height: number; data: Uint8Array; b64?: string }

/* Blends one colour into the picture. alpha = mask/255 * opacity. */
export function blend(j: Jpeg, mask: Mask, rgb: [number, number, number], opacity: number) {
  const [r, g, bl] = rgb;
  const target = [0.299 * r + 0.587 * g + 0.114 * bl - 128, -0.168736 * r - 0.331264 * g + 0.5 * bl, 0.5 * r - 0.418688 * g - 0.081312 * bl];
  const px = new Float32Array(64), al = new Float32Array(64), W = mask.width, H = mask.height, md = mask.data, k = opacity / 255;
  for (let ci = 0; ci < j.comps.length; ci++) {
    const c = j.comps[ci], q = j.qt[c.tq], sx = j.hmax / c.h, sy = j.vmax / c.v, tone = target[ci], co = c.coefs, kk = k / (sx * sy);
    for (let by = 0; by < c.bh; by++) for (let bx = 0; bx < c.bw; bx++) {
      const x0 = bx * 8 * sx, y0 = by * 8 * sy;
      if (x0 >= W || y0 >= H) continue;
      let any = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        let s = 0;
        for (let dy = 0; dy < sy; dy++) { const yy = y0 + y * sy + dy; if (yy >= H) break; const row = yy * W; for (let dx = 0; dx < sx; dx++) { const xx = x0 + x * sx + dx; if (xx < W) s += md[row + xx]; } }
        al[y * 8 + x] = s * kk; any += s;
      }
      if (!any) continue;
      const o = (by * c.bw + bx) * 64;
      for (let i = 0; i < 64; i++) px[i] = co[o + i] * q[i];
      idct(px);
      for (let i = 0; i < 64; i++) { let v = px[i]; if (v < -128) v = -128; else if (v > 127) v = 127; px[i] = v + (tone - v) * al[i]; }
      fdct(px);
      for (let i = 0; i < 64; i++) co[o + i] = Math.round(px[i] / q[i]);
    }
  }
}

/* ---------- Encoding with Huffman tables fitted to this page ---------- */
interface Enc { code: Uint16Array; size: Uint8Array; counts: Uint8Array; vals: Uint8Array }
function buildEncoder(freqIn: Uint32Array): Enc {
  const freq = new Float64Array(257), size = new Int32Array(257), other = new Int32Array(257).fill(-1);
  for (let i = 0; i < 256; i++) freq[i] = freqIn[i];
  freq[256] = 1;                                       // reserves the all-ones code
  for (;;) {
    let a = -1, b = -1;
    for (let i = 0; i < 257; i++) if (freq[i]) { if (a < 0 || freq[i] <= freq[a]) { b = a; a = i; } else if (b < 0 || freq[i] <= freq[b]) b = i; }
    if (b < 0) break;
    freq[a] += freq[b]; freq[b] = 0;
    size[a]++; while (other[a] >= 0) { a = other[a]; size[a]++; }
    other[a] = b;
    size[b]++; while (other[b] >= 0) { b = other[b]; size[b]++; }
  }
  const bits = new Int32Array(64);
  for (let i = 0; i < 257; i++) if (size[i]) bits[size[i]]++;
  for (let i = 63; i > 16; i--) while (bits[i] > 0) { let k = i - 2; while (!bits[k]) k--; bits[i] -= 2; bits[i - 1]++; bits[k + 1] += 2; bits[k]--; }
  let i = 16; while (!bits[i]) i--; bits[i]--;
  const vals: number[] = [], counts = new Uint8Array(16);
  for (let l = 1; l <= 63; l++) for (let s = 0; s < 256; s++) if (size[s] === l) vals.push(s);
  const code = new Uint16Array(256), len = new Uint8Array(256);
  let c = 0, k = 0;
  for (let l = 1; l <= 16; l++) { counts[l - 1] = bits[l]; for (let n = 0; n < bits[l]; n++, k++, c++) { code[vals[k]] = c; len[vals[k]] = l; } c <<= 1; }
  return { code, size: len, counts, vals: Uint8Array.from(vals) };
}

export function encode(j: Jpeg): Uint8Array {
  const mw = Math.ceil(j.width / (8 * j.hmax)), mh = Math.ceil(j.height / (8 * j.vmax));
  const fdc = [new Uint32Array(256), new Uint32Array(256)], fac = [new Uint32Array(256), new Uint32Array(256)];
  const walk = (emit: (t: number, dcTable: boolean, sym: number, value: number, bits: number) => void) => {
    const pred = new Int32Array(j.comps.length);
    for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) for (let ci = 0; ci < j.comps.length; ci++) {
      const c = j.comps[ci], t = ci ? 1 : 0, co = c.coefs;
      for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) {
        const o = ((my * c.v + v) * c.bw + mx * c.h + h) * 64;
        const d = co[o] - pred[ci]; pred[ci] = co[o];
        let s = d ? 32 - Math.clz32(d < 0 ? -d : d) : 0;
        emit(t, true, s, d < 0 ? d + (1 << s) - 1 : d, s);
        let run = 0;
        for (let k = 1; k < 64; k++) {
          const a = co[o + ZIG[k]];
          if (!a) { run++; continue; }
          while (run > 15) { emit(t, false, 0xf0, 0, 0); run -= 16; }
          s = 32 - Math.clz32(a < 0 ? -a : a);
          emit(t, false, (run << 4) | s, a < 0 ? a + (1 << s) - 1 : a, s); run = 0;
        }
        if (run) emit(t, false, 0, 0, 0);
      }
    }
  };
  let total = 0;
  walk((t, isDc, s, _v, n) => { (isDc ? fdc : fac)[t][s]++; total += n + 16; });
  const nT = j.comps.length > 1 ? 2 : 1, ed = [buildEncoder(fdc[0]), buildEncoder(fdc[1])], ea = [buildEncoder(fac[0]), buildEncoder(fac[1])];
  let out = new Uint8Array(Math.ceil(total / 8) + 4096), p = 0;
  const put = (...v: number[]) => { for (const x of v) out[p++] = x; };
  put(0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0);
  for (const tq of new Set(j.comps.map(c => c.tq))) {
    const t = j.qt[tq]; let wide = false; for (let i = 0; i < 64; i++) if (t[i] > 255) wide = true;
    put(0xff, 0xdb, 0, wide ? 131 : 67, (wide ? 16 : 0) | tq);
    for (let i = 0; i < 64; i++) { if (wide) put(t[ZIG[i]] >> 8); put(t[ZIG[i]] & 255); }
  }
  put(0xff, 0xc0, 0, 8 + 3 * j.comps.length, 8, j.height >> 8, j.height & 255, j.width >> 8, j.width & 255, j.comps.length);
  for (const c of j.comps) put(c.id, (c.h << 4) | c.v, c.tq);
  for (let t = 0; t < nT; t++) for (const [cls, e] of [[0, ed[t]], [1, ea[t]]] as [number, Enc][]) {
    const len = 19 + e.vals.length; put(0xff, 0xc4, len >> 8, len & 255, (cls << 4) | t, ...e.counts, ...e.vals);
  }
  put(0xff, 0xda, 0, 6 + 2 * j.comps.length, j.comps.length);
  j.comps.forEach((c, i) => put(c.id, i ? 0x11 : 0));
  put(0, 63, 0);
  let acc = 0, bits = 0;
  const push = (v: number, n: number) => {
    acc = (acc << n) | v; bits += n;
    while (bits >= 8) { const x = (acc >> (bits - 8)) & 255; out[p++] = x; if (x === 255) out[p++] = 0; bits -= 8; }
    acc &= (1 << bits) - 1;
  };
  walk((t, isDc, s, v, n) => {
    const e = (isDc ? ed : ea)[t];
    if (p > out.length - 16) { const g = new Uint8Array(out.length * 2); g.set(out); out = g; }
    push(e.code[s], e.size[s]); if (n) push(v & ((1 << n) - 1), n);
  });
  if (bits) push((1 << (8 - bits)) - 1, 8 - bits);
  put(0xff, 0xd9);
  return out.subarray(0, p);
}

/* Compresses raw pixels. Used in the admin browser when it cannot make a baseline JPEG itself. */
export function encodePixels(rgba: Uint8ClampedArray, width: number, height: number, quality = 82): Uint8Array {
  const LQ = [16,11,10,16,24,40,51,61,12,12,14,19,26,58,60,55,14,13,16,24,40,57,69,56,14,17,22,29,51,87,80,62,18,22,37,56,68,109,103,77,24,35,55,64,81,104,113,92,49,64,78,87,103,121,120,101,72,92,95,98,112,100,103,99];
  const CQ = new Array(64).fill(99); [17,18,24,47,18,21,26,66,24,26,56,99,47,66].forEach((v, i) => { CQ[[0,1,2,3,8,9,10,11,16,17,18,19,24,25][i]] = v; });
  const sc = quality < 50 ? 5000 / quality : 200 - 2 * quality;
  const qt = [LQ, CQ].map(t => Uint16Array.from(t, v => Math.min(255, Math.max(1, Math.floor((v * sc + 50) / 100)))));
  const mw = Math.ceil(width / 16), mh = Math.ceil(height / 16), px = new Float32Array(64);
  const comps: Component[] = [[1, 2, 0], [2, 1, 1], [3, 1, 1]].map(([id, s, tq]) => ({ id, h: s, v: s, tq, bw: mw * s, bh: mh * s, coefs: new Int16Array(mw * s * mh * s * 64) }));
  const W = [[0.299, 0.587, 0.114, -128], [-0.168736, -0.331264, 0.5, 0], [0.5, -0.418688, -0.081312, 0]];
  comps.forEach((c, ci) => {
    const st = 2 / c.h, w = W[ci], q = qt[c.tq];
    for (let by = 0; by < c.bh; by++) for (let bx = 0; bx < c.bw; bx++) {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        let s = 0;
        for (let dy = 0; dy < st; dy++) for (let dx = 0; dx < st; dx++) {
          const o = (Math.min(height - 1, (by * 8 + y) * st + dy) * width + Math.min(width - 1, (bx * 8 + x) * st + dx)) * 4;
          s += rgba[o] * w[0] + rgba[o + 1] * w[1] + rgba[o + 2] * w[2];
        }
        px[y * 8 + x] = s / (st * st) + w[3];
      }
      fdct(px);
      const o = (by * c.bw + bx) * 64;
      for (let i = 0; i < 64; i++) c.coefs[o + i] = Math.round(px[i] / q[i]);
    }
  });
  return encode({ width, height, hmax: 2, vmax: 2, qt, comps });
}

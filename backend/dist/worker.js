/* AURA STUDIO: the private backend in one file, built from backend/src. Paste it into the Cloudflare code editor (worker.js). Nothing here is secret. */

// backend/src/schema.ts
var V1 = `
CREATE TABLE admins (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pw_salt TEXT NOT NULL, pw_hash TEXT NOT NULL, totp TEXT, totp_on INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_login INTEGER);
CREATE TABLE admin_sessions (id_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE, pubkey TEXT NOT NULL, browser TEXT, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE categories (id TEXT PRIMARY KEY, parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE documents (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', category_id TEXT REFERENCES categories(id) ON DELETE SET NULL, status TEXT NOT NULL CHECK(status IN ('uploading','draft','active','inactive','archived')), version_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, number INTEGER NOT NULL, filename TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL, pages INTEGER NOT NULL, image_bytes INTEGER NOT NULL DEFAULT 0, upload_id TEXT, publish TEXT NOT NULL DEFAULT 'active', ready INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX versions_doc ON document_versions(document_id);
CREATE INDEX versions_sha ON document_versions(sha256);
CREATE TABLE upload_parts (version_id TEXT NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE, part INTEGER NOT NULL, etag TEXT NOT NULL, size INTEGER NOT NULL, PRIMARY KEY(version_id, part)) WITHOUT ROWID;
CREATE TABLE document_pages (version_id TEXT NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE, n INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY(version_id, n)) WITHOUT ROWID;
CREATE TABLE packages (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')), expires_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE package_documents (package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, sort INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(package_id, document_id)) WITHOUT ROWID;
CREATE TABLE customers (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')), payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','partial','paid','free')), notes TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE links (id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, token_enc TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','revoked')), mode TEXT NOT NULL DEFAULT 'auto' CHECK(mode IN ('auto','approval')), max_devices INTEGER NOT NULL DEFAULT 1, max_views INTEGER NOT NULL DEFAULT 0, expires_from TEXT NOT NULL DEFAULT 'creation' CHECK(expires_from IN ('creation','activation')), duration INTEGER, expires_at INTEGER, first_activated_at INTEGER, last_active_at INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX links_customer ON links(customer_id);
CREATE TABLE link_packages (link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE CASCADE, PRIMARY KEY(link_id, package_id)) WITHOUT ROWID;
CREATE TABLE link_documents (link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, PRIMARY KEY(link_id, document_id)) WITHOUT ROWID;
CREATE TABLE link_excluded (link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, PRIMARY KEY(link_id, document_id)) WITHOUT ROWID;
CREATE VIEW link_access AS
 SELECT x.link_id, x.document_id FROM (
  SELECT link_id, document_id FROM link_documents
  UNION
  SELECT lp.link_id, pd.document_id FROM link_packages lp JOIN packages p ON p.id=lp.package_id JOIN package_documents pd ON pd.package_id=p.id
   WHERE p.status='active' AND (p.expires_at IS NULL OR p.expires_at > CAST(unixepoch('subsec')*1000 AS INTEGER))
 ) x JOIN documents d ON d.id=x.document_id
 WHERE d.status='active' AND d.version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM link_excluded e WHERE e.link_id=x.link_id AND e.document_id=x.document_id);
`;
var V2 = `
CREATE TABLE devices (id TEXT PRIMARY KEY, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, pubkey TEXT NOT NULL, secret_hash TEXT, status TEXT NOT NULL CHECK(status IN ('pending','active','rejected','removed')), browser TEXT NOT NULL, os TEXT NOT NULL, reference TEXT NOT NULL, created_at INTEGER NOT NULL, activated_at INTEGER, last_active_at INTEGER, rekeyed_at INTEGER);
CREATE INDEX devices_link ON devices(link_id, status);
CREATE TABLE sessions (id_hash TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, net TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX sessions_link ON sessions(link_id);
CREATE INDEX sessions_device ON sessions(device_id);
CREATE TABLE codes (code_hash TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE, purpose TEXT NOT NULL, expires_at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE views (id TEXT PRIMARY KEY, code TEXT NOT NULL, link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE, customer_id TEXT NOT NULL, device_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, started_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, seconds INTEGER NOT NULL DEFAULT 0, last_page INTEGER NOT NULL DEFAULT 1);
CREATE INDEX views_link ON views(link_id, document_id);
CREATE INDEX views_time ON views(started_at);
CREATE INDEX views_customer ON views(customer_id);
CREATE TABLE progress (customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, last_page INTEGER NOT NULL DEFAULT 0, max_page INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, favourite INTEGER NOT NULL DEFAULT 0, opened_at INTEGER, PRIMARY KEY(customer_id, document_id)) WITHOUT ROWID;
CREATE TABLE bookmarks (customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, page INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(customer_id, document_id, page)) WITHOUT ROWID;
CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, type TEXT NOT NULL, actor TEXT NOT NULL DEFAULT 'customer', customer_id TEXT, link_id TEXT, document_id TEXT, device_id TEXT, detail TEXT NOT NULL DEFAULT '');
CREATE INDEX activity_at ON activity(at);
CREATE INDEX activity_customer ON activity(customer_id, at);
CREATE TABLE payments (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, amount INTEGER NOT NULL, method TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', paid_at INTEGER NOT NULL);
CREATE INDEX payments_customer ON payments(customer_id);
CREATE TABLE strips (text TEXT PRIMARY KEY, w INTEGER NOT NULL, h INTEGER NOT NULL, data TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE usage (month TEXT PRIMARY KEY, pages INTEGER NOT NULL, bytes INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE rate (key TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE page_rate (device_id TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE, m INTEGER NOT NULL, mn INTEGER NOT NULL, h INTEGER NOT NULL, hn INTEGER NOT NULL, d INTEGER NOT NULL, dn INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE drive_files (key TEXT PRIMARY KEY, file_id TEXT NOT NULL, size INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE TABLE thumbs (version_id TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
INSERT INTO counters VALUES('customer',0);
`;
var V3 = `
CREATE TABLE bills (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, items TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, issued_at INTEGER NOT NULL, due_at INTEGER, note TEXT NOT NULL DEFAULT '', void INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX bills_issued ON bills(issued_at);
CREATE TABLE bill_payments (id TEXT PRIMARY KEY, bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE, amount INTEGER NOT NULL, method TEXT NOT NULL DEFAULT '', paid_at INTEGER NOT NULL);
CREATE INDEX bill_payments_bill ON bill_payments(bill_id);
CREATE INDEX bill_payments_at ON bill_payments(paid_at);
CREATE TABLE expenses (id TEXT PRIMARY KEY, amount INTEGER NOT NULL, category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', spent_at INTEGER NOT NULL);
CREATE INDEX expenses_at ON expenses(spent_at);
`;
var V4 = `
CREATE TABLE other_income (id TEXT PRIMARY KEY, amount INTEGER NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', received_at INTEGER NOT NULL);
CREATE INDEX other_income_at ON other_income(received_at);
`;
var V5 = `
CREATE TABLE quotes (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, items TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, issued_at INTEGER NOT NULL, valid_until INTEGER, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','accepted','declined')), bill_id TEXT, created_at INTEGER NOT NULL);
CREATE TABLE monthly (id TEXT PRIMARY KEY, name TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, items TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, day INTEGER NOT NULL, due_days INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, next_month TEXT NOT NULL, created_at INTEGER NOT NULL);
`;
var MIGRATIONS = [V1, V2, V3, V4, V5];
var CAN_READ = (link, doc) => `(EXISTS(SELECT 1 FROM documents cd WHERE cd.id=${doc} AND cd.status='active' AND cd.version_id IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM link_excluded ce WHERE ce.link_id=${link} AND ce.document_id=${doc})
 AND (EXISTS(SELECT 1 FROM link_documents cl WHERE cl.link_id=${link} AND cl.document_id=${doc}) OR EXISTS(SELECT 1 FROM link_packages cp JOIN packages ck ON ck.id=cp.package_id JOIN package_documents cx ON cx.package_id=ck.id AND cx.document_id=${doc} WHERE cp.link_id=${link} AND ck.status='active' AND (ck.expires_at IS NULL OR ck.expires_at > CAST(unixepoch('subsec')*1000 AS INTEGER)))))`;
var BACKUP_TABLES = ["settings", "counters", "strips", "categories", "documents", "document_versions", "document_pages", "drive_files", "thumbs", "packages", "package_documents", "customers", "links", "link_packages", "link_documents", "link_excluded", "devices", "views", "progress", "bookmarks", "payments", "bills", "bill_payments", "expenses", "other_income", "quotes", "monthly", "usage", "activity"];

// backend/src/atlas.ts
var ATLAS = { size: 40, width: 2813, height: 54, glyphs: [[0, 11], [17, 13], [36, 21], [63, 26], [95, 27], [128, 41], [175, 27], [208, 14], [228, 15], [249, 15], [270, 22], [298, 27], [331, 13], [350, 19], [375, 13], [394, 16], [416, 27], [449, 17], [472, 25], [503, 26], [535, 27], [568, 26], [600, 26], [632, 24], [662, 26], [694, 26], [726, 13], [745, 14], [765, 27], [798, 27], [831, 27], [864, 22], [892, 40], [938, 30], [974, 27], [1007, 30], [1043, 29], [1078, 25], [1109, 24], [1139, 30], [1175, 30], [1211, 12], [1229, 24], [1259, 29], [1294, 23], [1323, 37], [1366, 31], [1403, 31], [1440, 26], [1472, 31], [1509, 27], [1542, 27], [1575, 27], [1608, 30], [1644, 30], [1680, 41], [1727, 29], [1762, 29], [1797, 27], [1830, 15], [1851, 16], [1873, 15], [1894, 20], [1920, 19], [1945, 15], [1966, 23], [1995, 25], [2026, 24], [2056, 25], [2087, 24], [2117, 16], [2139, 26], [2171, 25], [2202, 11], [2219, 11], [2236, 23], [2265, 11], [2282, 37], [2325, 25], [2356, 25], [2387, 25], [2418, 25], [2449, 16], [2471, 22], [2499, 15], [2520, 25], [2551, 24], [2581, 34], [2621, 23], [2650, 24], [2680, 23], [2709, 19], [2734, 15], [2755, 19], [2780, 27]], gz: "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" };

// backend/src/jpeg.ts
var ZIG = new Uint8Array([0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63]);
var JpegError = class extends Error {
};
function inspect(b) {
  if (b.length < 100 || b[0] !== 255 || b[1] !== 216) throw new JpegError("Not a JPEG image");
  let p = 2;
  while (p + 9 < b.length) {
    if (b[p] !== 255) throw new JpegError("Damaged JPEG image");
    const m = b[p + 1];
    if (m === 255) {
      p++;
      continue;
    }
    const len = b[p + 2] << 8 | b[p + 3];
    if (m === 192 || m === 193) return { height: b[p + 5] << 8 | b[p + 6], width: b[p + 7] << 8 | b[p + 8], components: b[p + 9] };
    if (m >= 194 && m <= 207 && m !== 196 && m !== 200 && m !== 204 || m === 218) throw new JpegError("Only baseline JPEG is supported");
    p += 2 + len;
  }
  throw new JpegError("Damaged JPEG image");
}
function buildDecoder(counts, vals) {
  const fast = new Int16Array(512).fill(-1), maxcode = new Int32Array(18).fill(-1), delta = new Int32Array(17);
  let code = 0, k = 0;
  for (let l = 1; l <= 16; l++) {
    delta[l] = k - code;
    for (let i = 0; i < counts[l - 1]; i++, k++, code++) {
      if (l <= 9) {
        const s = code << 9 - l;
        for (let j = 0; j < 1 << 9 - l; j++) fast[s + j] = l << 8 | vals[k];
      }
    }
    maxcode[l] = code << 16 - l;
    code <<= 1;
  }
  maxcode[17] = 2147483647;
  return { fast, maxcode, delta, vals };
}
function decode(b) {
  inspect(b);
  const qt = [], dc = [], ac = [];
  let p = 2, width = 0, height = 0, hmax = 1, vmax = 1, restart = 0;
  const comps = [];
  for (; ; ) {
    if (p + 4 > b.length) throw new JpegError("Damaged JPEG image");
    if (b[p] !== 255) throw new JpegError("Damaged JPEG image");
    const m = b[p + 1];
    if (m === 255) {
      p++;
      continue;
    }
    const len = b[p + 2] << 8 | b[p + 3], end = p + 2 + len;
    let q = p + 4;
    if (m === 219) {
      while (q < end) {
        const pq = b[q] >> 4, tq = b[q++] & 15, t = new Uint16Array(64);
        for (let i = 0; i < 64; i++) {
          t[ZIG[i]] = pq ? b[q] << 8 | b[q + 1] : b[q];
          q += pq ? 2 : 1;
        }
        qt[tq] = t;
      }
    } else if (m === 192 || m === 193) {
      height = b[q + 1] << 8 | b[q + 2];
      width = b[q + 3] << 8 | b[q + 4];
      const n = b[q + 5];
      q += 6;
      if (!width || !height || width * height > 12e6 || n !== 1 && n !== 3) throw new JpegError("Unsupported JPEG image");
      for (let i = 0; i < n; i++, q += 3) {
        const h = b[q + 1] >> 4, v = b[q + 1] & 15;
        if (h < 1 || h > 2 || v < 1 || v > 2) throw new JpegError("Unsupported JPEG sampling");
        comps.push({ id: b[q], h, v, tq: b[q + 2], bw: 0, bh: 0, coefs: null });
      }
      if (n === 1) {
        comps[0].h = 1;
        comps[0].v = 1;
      }
      for (const c of comps) {
        hmax = Math.max(hmax, c.h);
        vmax = Math.max(vmax, c.v);
      }
    } else if (m === 196) {
      while (q < end) {
        const tc = b[q] >> 4, th = b[q++] & 15, counts = b.subarray(q, q + 16);
        let n = 0;
        for (let i = 0; i < 16; i++) n += counts[i];
        q += 16;
        (tc ? ac : dc)[th] = buildDecoder(counts, b.subarray(q, q + n));
        q += n;
      }
    } else if (m === 221) restart = b[q] << 8 | b[q + 1];
    else if (m === 218) {
      if (!comps.length || b[q] !== comps.length) throw new JpegError("Unsupported JPEG scan");
      const sel = [];
      q++;
      for (let i = 0; i < comps.length; i++, q += 2) sel.push([dc[b[q + 1] >> 4], ac[b[q + 1] & 15]]);
      p = end;
      const mw = Math.ceil(width / (8 * hmax)), mh = Math.ceil(height / (8 * vmax));
      for (const c of comps) {
        c.bw = mw * c.h;
        c.bh = mh * c.v;
        c.coefs = new Int16Array(c.bw * c.bh * 64);
        if (!qt[c.tq]) throw new JpegError("Damaged JPEG image");
      }
      readScan(b, p, comps, sel, mw, mh, restart);
      return { width, height, hmax, vmax, qt, comps };
    }
    p = end;
  }
}
function readScan(b, p, comps, sel, mw, mh, restart) {
  let acc = 0, bits = 0, left = restart;
  const n = b.length, pred = new Int32Array(comps.length);
  const fill = () => {
    while (bits <= 16) {
      let v = 0;
      if (p < n) {
        v = b[p];
        if (v === 255) {
          if (b[p + 1] === 0) p += 2;
          else v = 0;
        } else p++;
      }
      acc = (acc << 8 | v) & 16777215 | 0;
      bits += 8;
    }
  };
  const sym = (h) => {
    if (bits < 16) fill();
    const look = acc >> bits - 9 & 511, f = h.fast[look];
    if (f >= 0) {
      bits -= f >> 8;
      return f & 255;
    }
    const w = acc >> bits - 16 & 65535;
    let l = 10;
    while (w >= h.maxcode[l]) l++;
    if (l > 16) throw new JpegError("Damaged JPEG data");
    bits -= l;
    return h.vals[(w >> 16 - l) + h.delta[l]];
  };
  const recv = (s) => {
    if (!s) return 0;
    if (bits < s) fill();
    bits -= s;
    const v = acc >> bits & (1 << s) - 1;
    return v < 1 << s - 1 ? v - (1 << s) + 1 : v;
  };
  for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) {
    if (restart && left === 0) {
      bits = 0;
      acc = 0;
      pred.fill(0);
      left = restart;
      while (p < n - 1 && !(b[p] === 255 && b[p + 1] >= 208 && b[p + 1] <= 215)) p++;
      p += 2;
    }
    left--;
    for (let ci = 0; ci < comps.length; ci++) {
      const c = comps[ci], hd = sel[ci][0], ha = sel[ci][1], out = c.coefs;
      for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) {
        const o = ((my * c.v + v) * c.bw + mx * c.h + h) * 64;
        pred[ci] += recv(sym(hd));
        out[o] = pred[ci];
        for (let k = 1; k < 64; ) {
          const rs = sym(ha), r = rs >> 4, s = rs & 15;
          if (!s) {
            if (r === 15) {
              k += 16;
              continue;
            }
            break;
          }
          k += r;
          if (k > 63) throw new JpegError("Damaged JPEG data");
          out[o + ZIG[k++]] = recv(s);
        }
      }
    }
  }
}
var C = new Float32Array(64);
for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) C[u * 8 + x] = (u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos((2 * x + 1) * u * Math.PI / 16);
var T = new Float32Array(64);
var [c0, c1, c2, c3, c5, c6, c7] = [C[0], C[8], C[16], C[24], C[40], C[48], C[56]];
function idct(s) {
  for (let i = 0; i < 8; i++) {
    const a = s[i], b = s[8 + i], c = s[16 + i], d = s[24 + i], e = s[32 + i], f = s[40 + i], g = s[48 + i], h = s[56 + i];
    const p = (a + e) * c0, q = (a - e) * c0, r = c * c2 + g * c6, t = c * c6 - g * c2;
    const e0 = p + r, e3 = p - r, e1 = q + t, e2 = q - t;
    const o0 = b * c1 + d * c3 + f * c5 + h * c7, o1 = b * c3 - d * c7 - f * c1 - h * c5, o2 = b * c5 - d * c1 + f * c7 + h * c3, o3 = b * c7 - d * c5 + f * c3 - h * c1;
    T[i] = e0 + o0;
    T[56 + i] = e0 - o0;
    T[8 + i] = e1 + o1;
    T[48 + i] = e1 - o1;
    T[16 + i] = e2 + o2;
    T[40 + i] = e2 - o2;
    T[24 + i] = e3 + o3;
    T[32 + i] = e3 - o3;
  }
  for (let j = 0; j < 64; j += 8) {
    const a = T[j], b = T[j + 1], c = T[j + 2], d = T[j + 3], e = T[j + 4], f = T[j + 5], g = T[j + 6], h = T[j + 7];
    const p = (a + e) * c0, q = (a - e) * c0, r = c * c2 + g * c6, t = c * c6 - g * c2;
    const e0 = p + r, e3 = p - r, e1 = q + t, e2 = q - t;
    const o0 = b * c1 + d * c3 + f * c5 + h * c7, o1 = b * c3 - d * c7 - f * c1 - h * c5, o2 = b * c5 - d * c1 + f * c7 + h * c3, o3 = b * c7 - d * c5 + f * c3 - h * c1;
    s[j] = e0 + o0;
    s[j + 7] = e0 - o0;
    s[j + 1] = e1 + o1;
    s[j + 6] = e1 - o1;
    s[j + 2] = e2 + o2;
    s[j + 5] = e2 - o2;
    s[j + 3] = e3 + o3;
    s[j + 4] = e3 - o3;
  }
}
function fdct(s) {
  for (let i = 0; i < 8; i++) {
    const s0 = s[i] + s[56 + i], d0 = s[i] - s[56 + i], s1 = s[8 + i] + s[48 + i], d1 = s[8 + i] - s[48 + i], s2 = s[16 + i] + s[40 + i], d2 = s[16 + i] - s[40 + i], s3 = s[24 + i] + s[32 + i], d3 = s[24 + i] - s[32 + i];
    const a = s0 + s3, b = s1 + s2, c = s0 - s3, d = s1 - s2;
    T[i] = (a + b) * c0;
    T[32 + i] = (a - b) * c0;
    T[16 + i] = c * c2 + d * c6;
    T[48 + i] = c * c6 - d * c2;
    T[8 + i] = d0 * c1 + d1 * c3 + d2 * c5 + d3 * c7;
    T[24 + i] = d0 * c3 - d1 * c7 - d2 * c1 - d3 * c5;
    T[40 + i] = d0 * c5 - d1 * c1 + d2 * c7 + d3 * c3;
    T[56 + i] = d0 * c7 - d1 * c5 + d2 * c3 - d3 * c1;
  }
  for (let j = 0; j < 64; j += 8) {
    const s0 = T[j] + T[j + 7], d0 = T[j] - T[j + 7], s1 = T[j + 1] + T[j + 6], d1 = T[j + 1] - T[j + 6], s2 = T[j + 2] + T[j + 5], d2 = T[j + 2] - T[j + 5], s3 = T[j + 3] + T[j + 4], d3 = T[j + 3] - T[j + 4];
    const a = s0 + s3, b = s1 + s2, c = s0 - s3, d = s1 - s2;
    s[j] = (a + b) * c0;
    s[j + 4] = (a - b) * c0;
    s[j + 2] = c * c2 + d * c6;
    s[j + 6] = c * c6 - d * c2;
    s[j + 1] = d0 * c1 + d1 * c3 + d2 * c5 + d3 * c7;
    s[j + 3] = d0 * c3 - d1 * c7 - d2 * c1 - d3 * c5;
    s[j + 5] = d0 * c5 - d1 * c1 + d2 * c7 + d3 * c3;
    s[j + 7] = d0 * c7 - d1 * c5 + d2 * c3 - d3 * c1;
  }
}
function blend(j, mask, rgb, opacity) {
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
        for (let dy = 0; dy < sy; dy++) {
          const yy = y0 + y * sy + dy;
          if (yy >= H) break;
          const row = yy * W;
          for (let dx = 0; dx < sx; dx++) {
            const xx = x0 + x * sx + dx;
            if (xx < W) s += md[row + xx];
          }
        }
        al[y * 8 + x] = s * kk;
        any += s;
      }
      if (!any) continue;
      const o = (by * c.bw + bx) * 64;
      for (let i = 0; i < 64; i++) px[i] = co[o + i] * q[i];
      idct(px);
      for (let i = 0; i < 64; i++) {
        let v = px[i];
        if (v < -128) v = -128;
        else if (v > 127) v = 127;
        px[i] = v + (tone - v) * al[i];
      }
      fdct(px);
      for (let i = 0; i < 64; i++) co[o + i] = Math.round(px[i] / q[i]);
    }
  }
}
function buildEncoder(freqIn) {
  const freq = new Float64Array(257), size = new Int32Array(257), other = new Int32Array(257).fill(-1);
  for (let i2 = 0; i2 < 256; i2++) freq[i2] = freqIn[i2];
  freq[256] = 1;
  for (; ; ) {
    let a = -1, b = -1;
    for (let i2 = 0; i2 < 257; i2++) if (freq[i2]) {
      if (a < 0 || freq[i2] <= freq[a]) {
        b = a;
        a = i2;
      } else if (b < 0 || freq[i2] <= freq[b]) b = i2;
    }
    if (b < 0) break;
    freq[a] += freq[b];
    freq[b] = 0;
    size[a]++;
    while (other[a] >= 0) {
      a = other[a];
      size[a]++;
    }
    other[a] = b;
    size[b]++;
    while (other[b] >= 0) {
      b = other[b];
      size[b]++;
    }
  }
  const bits = new Int32Array(64);
  for (let i2 = 0; i2 < 257; i2++) if (size[i2]) bits[size[i2]]++;
  for (let i2 = 63; i2 > 16; i2--) while (bits[i2] > 0) {
    let k2 = i2 - 2;
    while (!bits[k2]) k2--;
    bits[i2] -= 2;
    bits[i2 - 1]++;
    bits[k2 + 1] += 2;
    bits[k2]--;
  }
  let i = 16;
  while (!bits[i]) i--;
  bits[i]--;
  const vals = [], counts = new Uint8Array(16);
  for (let l = 1; l <= 63; l++) for (let s = 0; s < 256; s++) if (size[s] === l) vals.push(s);
  const code = new Uint16Array(256), len = new Uint8Array(256);
  let c = 0, k = 0;
  for (let l = 1; l <= 16; l++) {
    counts[l - 1] = bits[l];
    for (let n = 0; n < bits[l]; n++, k++, c++) {
      code[vals[k]] = c;
      len[vals[k]] = l;
    }
    c <<= 1;
  }
  return { code, size: len, counts, vals: Uint8Array.from(vals) };
}
function encode(j) {
  const mw = Math.ceil(j.width / (8 * j.hmax)), mh = Math.ceil(j.height / (8 * j.vmax));
  const fdc = [new Uint32Array(256), new Uint32Array(256)], fac = [new Uint32Array(256), new Uint32Array(256)];
  const walk = (emit) => {
    const pred = new Int32Array(j.comps.length);
    for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) for (let ci = 0; ci < j.comps.length; ci++) {
      const c = j.comps[ci], t = ci ? 1 : 0, co = c.coefs;
      for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) {
        const o = ((my * c.v + v) * c.bw + mx * c.h + h) * 64;
        const d = co[o] - pred[ci];
        pred[ci] = co[o];
        let s = d ? 32 - Math.clz32(d < 0 ? -d : d) : 0;
        emit(t, true, s, d < 0 ? d + (1 << s) - 1 : d, s);
        let run = 0;
        for (let k = 1; k < 64; k++) {
          const a = co[o + ZIG[k]];
          if (!a) {
            run++;
            continue;
          }
          while (run > 15) {
            emit(t, false, 240, 0, 0);
            run -= 16;
          }
          s = 32 - Math.clz32(a < 0 ? -a : a);
          emit(t, false, run << 4 | s, a < 0 ? a + (1 << s) - 1 : a, s);
          run = 0;
        }
        if (run) emit(t, false, 0, 0, 0);
      }
    }
  };
  let total = 0;
  walk((t, isDc, s, _v, n) => {
    (isDc ? fdc : fac)[t][s]++;
    total += n + 16;
  });
  const nT = j.comps.length > 1 ? 2 : 1, ed = [buildEncoder(fdc[0]), buildEncoder(fdc[1])], ea = [buildEncoder(fac[0]), buildEncoder(fac[1])];
  let out = new Uint8Array(Math.ceil(total / 8) + 4096), p = 0;
  const put = (...v) => {
    for (const x of v) out[p++] = x;
  };
  put(255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0);
  for (const tq of new Set(j.comps.map((c) => c.tq))) {
    const t = j.qt[tq];
    let wide = false;
    for (let i = 0; i < 64; i++) if (t[i] > 255) wide = true;
    put(255, 219, 0, wide ? 131 : 67, (wide ? 16 : 0) | tq);
    for (let i = 0; i < 64; i++) {
      if (wide) put(t[ZIG[i]] >> 8);
      put(t[ZIG[i]] & 255);
    }
  }
  put(255, 192, 0, 8 + 3 * j.comps.length, 8, j.height >> 8, j.height & 255, j.width >> 8, j.width & 255, j.comps.length);
  for (const c of j.comps) put(c.id, c.h << 4 | c.v, c.tq);
  for (let t = 0; t < nT; t++) for (const [cls, e] of [[0, ed[t]], [1, ea[t]]]) {
    const len = 19 + e.vals.length;
    put(255, 196, len >> 8, len & 255, cls << 4 | t, ...e.counts, ...e.vals);
  }
  put(255, 218, 0, 6 + 2 * j.comps.length, j.comps.length);
  j.comps.forEach((c, i) => put(c.id, i ? 17 : 0));
  put(0, 63, 0);
  let acc = 0, bits = 0;
  const push = (v, n) => {
    acc = acc << n | v;
    bits += n;
    while (bits >= 8) {
      const x = acc >> bits - 8 & 255;
      out[p++] = x;
      if (x === 255) out[p++] = 0;
      bits -= 8;
    }
    acc &= (1 << bits) - 1;
  };
  walk((t, isDc, s, v, n) => {
    const e = (isDc ? ed : ea)[t];
    if (p > out.length - 16) {
      const g = new Uint8Array(out.length * 2);
      g.set(out);
      out = g;
    }
    push(e.code[s], e.size[s]);
    if (n) push(v & (1 << n) - 1, n);
  });
  if (bits) push((1 << 8 - bits) - 1, 8 - bits);
  put(255, 217);
  return out.subarray(0, p);
}

// backend/src/stamp.ts
var WATERMARK_DEFAULTS = {
  brand: "AURA STUDIO",
  note: "For Personal Use Only",
  showBrand: true,
  showName: true,
  showId: true,
  showPhone: false,
  showEmail: false,
  showDate: false,
  showAccessId: true,
  showNote: true,
  opacity: 0.15,
  size: 1,
  rotation: -28,
  density: 3,
  color: "#3C096C",
  center: false,
  footer: true
};
var atlas = null;
async function loadAtlas() {
  if (!atlas) {
    const raw = Uint8Array.from(atob(ATLAS.gz), (c) => c.charCodeAt(0));
    atlas = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  }
}
var isPlain = (s) => /^[\x20-\x7e]*$/.test(s);
var maskPhone = (p) => {
  const d = p.replace(/\D/g, "");
  return d.length < 6 ? "" : "+" + d.slice(0, 4) + "*".repeat(d.length - 7) + d.slice(-3);
};
function lines(w, who) {
  const out = [];
  if (w.showBrand && w.brand) out.push({ text: w.brand, scale: 1.25 });
  if (w.showName && who.name) out.push({ text: "Licensed to: " + who.name, scale: 1 });
  if (w.showId && who.code) out.push({ text: "Customer ID: " + who.code, scale: 1 });
  if (w.showPhone && maskPhone(who.phone)) out.push({ text: maskPhone(who.phone), scale: 1 });
  if (w.showEmail && who.email) out.push({ text: who.email, scale: 1 });
  if (w.showDate && who.date) out.push({ text: who.date, scale: 0.85 });
  if (w.showAccessId && who.accessId) out.push({ text: "Access " + who.accessId, scale: 0.85 });
  if (w.showNote && w.note) out.push({ text: w.note, scale: 0.85 });
  if (!out.length) out.push({ text: who.code || "AURA STUDIO", scale: 1 });
  return out;
}
function drawLine(a, text, strips) {
  const parts = [];
  const plain = (s) => {
    for (const ch of s) {
      const g = ATLAS.glyphs[ch.charCodeAt(0) - 32];
      if (g) parts.push({ x: g[0], w: g[1], h: ATLAS.height, stride: ATLAS.width, data: a });
    }
  };
  if (isPlain(text)) plain(text);
  else {
    const at = text.search(/[^\x20-\x7e]/), label = text.startsWith("Licensed to: ") ? 13 : 0, body = text.slice(label), strip = strips.get(body);
    plain(text.slice(0, label));
    if (strip) parts.push({ x: 0, w: strip.width, h: strip.height, stride: strip.width, data: strip.data });
    else plain(at > label ? text.slice(label).replace(/[^\x20-\x7e]/g, "") : "");
  }
  const width = Math.max(1, parts.reduce((s, p) => s + p.w, 0)), out = new Uint8Array(width * ATLAS.height);
  let x = 0;
  for (const p of parts) {
    for (let y = 0; y < Math.min(p.h, ATLAS.height); y++) out.set(p.data.subarray(y * p.stride + p.x, y * p.stride + p.x + p.w), y * width + x);
    x += p.w;
  }
  return { width, height: ATLAS.height, data: out };
}
function makeStamp(rows, strips) {
  const a = atlas, imgs = rows.map((r) => ({ m: drawLine(a, r.text, strips), s: r.scale }));
  const width = Math.ceil(Math.max(...imgs.map((i) => i.m.width * i.s))) + 4, height = Math.ceil(imgs.reduce((s, i) => s + i.m.height * i.s, 0)) + 4;
  const out = new Uint8Array(width * height);
  let y0 = 2;
  for (const { m, s } of imgs) {
    const w = Math.floor(m.width * s), h = Math.floor(m.height * s), x0 = width - w >> 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(y0 + y) * width + x0 + x] = sample(m, x / s, y / s);
    y0 += Math.ceil(m.height * s);
  }
  return { width, height, data: out };
}
function sample(m, u, v) {
  const x = u | 0, y = v | 0;
  if (x < 0 || y < 0 || x + 1 >= m.width || y + 1 >= m.height) return 0;
  const fx = u - x, fy = v - y, i = y * m.width + x, d = m.data;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + m.width] * (1 - fx) + d[i + m.width + 1] * fx) * fy;
}
function pageMask(stamp, footer, w, W, H) {
  const out = new Uint8Array(W * H), base = Math.min(W, H);
  const k = ATLAS.size / (base * 0.0185 * w.size);
  const a = w.rotation * Math.PI / 180, cos = Math.cos(a) * k, sin = Math.sin(a) * k;
  const gap = [3, 2.1, 1.5, 1.05, 0.65][Math.min(5, Math.max(1, Math.round(w.density))) - 1];
  const cw = stamp.width * (1 + 0.35 * gap), ch = stamp.height * (1 + gap), sw = stamp.width, sh = stamp.height;
  for (let y = 0; y < H; y++) {
    let u = -W / 2 * cos + (y - H / 2) * sin, v = W / 2 * sin + (y - H / 2) * cos;
    for (let x = 0, i = y * W; x < W; x++, i++, u += cos, v -= sin) {
      const row = Math.floor((v + ch / 2) / ch), lv = v + ch / 2 - row * ch - (ch - sh) / 2;
      if (lv < 0 || lv >= sh) continue;
      const uu = u + cw / 2 + (row & 1 ? cw / 2 : 0), lu = uu - Math.floor(uu / cw) * cw - (cw - sw) / 2;
      if (lu >= 0 && lu < sw) out[i] = sample(stamp, lu, lv);
    }
  }
  const place = (m, scale, cx, cy, rot, strength) => {
    const c = Math.cos(rot) / scale, s = Math.sin(rot) / scale, rad = Math.hypot(m.width, m.height) * scale / 2;
    for (let y = Math.max(0, cy - rad | 0); y < Math.min(H, cy + rad); y++) for (let x = Math.max(0, cx - rad | 0); x < Math.min(W, cx + rad); x++) {
      const dx = x - cx, dy = y - cy, q = sample(m, dx * c + dy * s + m.width / 2, -dx * s + dy * c + m.height / 2) * strength;
      if (q > out[y * W + x]) out[y * W + x] = q;
    }
  };
  if (w.center) place(stamp, Math.min(W * 0.72 / stamp.width, H * 0.5 / stamp.height), W / 2, H / 2, a, 0.7);
  if (w.footer && footer) {
    const s = Math.min(base * 0.0135 / ATLAS.size, W * 0.9 / footer.width);
    place(footer, s, W / 2, H - footer.height * s * 0.75, 0, 1);
  }
  return { width: W, height: H, data: out };
}
var cache = /* @__PURE__ */ new Map();
async function stampPage(jpeg, w, who, strips) {
  await loadAtlas();
  return stampNow(jpeg, w, who, strips);
}
function stampNow(jpeg, w, who, strips) {
  const j = decode(jpeg), rows = lines(w, who), key = JSON.stringify([rows, w.size, w.rotation, w.density, w.center, w.footer, j.width, j.height, strips.size]);
  let mask = cache.get(key);
  if (!mask) {
    const foot = w.footer ? makeStamp([{ text: rows.map((r) => r.text).filter(isPlain).slice(0, 4).join("   |   "), scale: 1 }], strips) : null;
    mask = pageMask(makeStamp(rows, strips), foot, w, j.width, j.height);
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    cache.set(key, mask);
  }
  const rgb = [1, 3, 5].map((i) => parseInt(w.color.slice(i, i + 2), 16));
  blend(j, mask, rgb, w.opacity);
  return encode(j);
}

// backend/src/core.ts
var HttpError = class extends Error {
  status;
  code;
  extra;
  constructor(status, code, message = "", extra = {}) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
};
var bad = (m) => new HttpError(400, "bad_request", m);
var str = (v, max, name = "Text", min = 0) => {
  if (v == null) v = "";
  if (typeof v !== "string") throw bad(name + " is not valid.");
  const s = v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  if (s.length < min) throw bad(name + " is required.");
  if (s.length > max) throw bad(`${name} is too long (up to ${max} characters).`);
  return s;
};
var int = (v, min, max, name = "Number") => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > max) throw bad(name + " is not valid.");
  return v;
};
var pick = (v, list, name = "Choice") => {
  if (!list.includes(v)) throw bad(name + " is not valid.");
  return v;
};
var id = (v) => {
  if (typeof v !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) throw bad("That item was not found.");
  return v;
};
var ids = (v, max = 1e3) => {
  if (!Array.isArray(v) || v.length > max) throw bad("The selection is not valid.");
  return [...new Set(v.map(id))];
};
var enc = new TextEncoder();
var dec = new TextDecoder();
var b64u = (b) => {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
var unb64u = (s) => {
  try {
    return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  } catch {
    throw bad("Damaged request.");
  }
};
var hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
var sha = async (v) => hex(await crypto.subtle.digest("SHA-256", typeof v === "string" ? enc.encode(v) : v));
var secret = (bytes = 32) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));
var newId = () => secret(12);
var shortCode = (n) => {
  const a = "23456789ABCDEFGHJKMNPQRSTVWXYZ", out = [];
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 240 && out.length < n) out.push(a[b % 30]);
  return out.join("");
};
var safeEqual = (a, b) => {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
};
var keys = /* @__PURE__ */ new Map();
function subKey(env, use) {
  const k = use + env.APP_SECRET;
  if (!keys.has(k)) keys.set(k, (async () => {
    const base = await crypto.subtle.importKey("raw", enc.encode(env.APP_SECRET), "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode("aura-hub-" + use) },
      base,
      use === "aes" ? { name: "AES-GCM", length: 256 } : { name: "HMAC", hash: "SHA-256", length: 256 },
      false,
      use === "aes" ? ["encrypt", "decrypt"] : ["sign"]
    );
  })());
  return keys.get(k);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64u(iv) + "." + b64u(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await subKey(env, "aes"), enc.encode(text))));
}
async function open(env, sealed) {
  const [iv, ct] = sealed.split(".");
  try {
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await subKey(env, "aes"), unb64u(ct)));
  } catch {
    return null;
  }
}
var mac = async (env, text) => hex(await crypto.subtle.sign("HMAC", await subKey(env, "mac"), enc.encode(text)));
async function hashPassword(env, stretched) {
  if (typeof stretched !== "string" || !/^[0-9a-f]{64}$/.test(stretched)) throw bad("The password could not be read.");
  return mac(env, "pw:" + stretched);
}
var B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
var base32 = (b) => {
  let bits = 0, v = 0, s = "";
  for (const x of b) {
    v = (v << 8 | x) & 65535;
    bits += 8;
    while (bits >= 5) {
      s += B32[v >> bits - 5 & 31];
      bits -= 5;
    }
  }
  return bits ? s + B32[v << 5 - bits & 31] : s;
};
async function totpOk(secret32, code, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return false;
  const raw = [];
  let bits = 0, v = 0;
  for (const c of secret32) {
    v = (v << 5 | B32.indexOf(c)) & 65535;
    bits += 5;
    if (bits >= 8) {
      raw.push(v >> bits - 8 & 255);
      bits -= 8;
    }
  }
  const key = await crypto.subtle.importKey("raw", Uint8Array.from(raw), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  let ok = false;
  for (let d = -1; d <= 1; d++) {
    const msg = new DataView(new ArrayBuffer(8));
    msg.setUint32(4, Math.floor(now / 3e4) + d);
    const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg.buffer)), o = h[19] & 15;
    const n = ((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6;
    if (safeEqual(String(n).padStart(6, "0"), code)) ok = true;
  }
  return ok;
}
async function readCall(req, env, ctx, path, maxBytes) {
  if (Number(req.headers.get("content-length") || 0) > maxBytes) throw new HttpError(413, "too_large", "The upload is too large.");
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > maxBytes) throw new HttpError(413, "too_large", "The upload is too large.");
  let head, bytes = new Uint8Array(0), text;
  try {
    if (raw[0] === 0) {
      const n = new DataView(raw.buffer).getUint32(0);
      text = dec.decode(raw.subarray(4, 4 + n));
      bytes = raw.subarray(4 + n);
    } else text = dec.decode(raw);
    head = JSON.parse(text);
  } catch {
    throw bad("Damaged request.");
  }
  if (!head || typeof head !== "object" || typeof head.d !== "string") throw bad("Damaged request.");
  let data;
  try {
    data = JSON.parse(head.d);
  } catch {
    throw bad("Damaged request.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw bad("Damaged request.");
  const ip = req.headers.get("cf-connecting-ip") || "0.0.0.0", prefix = ip.includes(":") ? ip.split(":").slice(0, 3).join(":") : ip.split(".").slice(0, 3).join(".");
  const auth = head.a && typeof head.a === "object" ? head.a : {};
  return { path, data, bytes, auth, signed: `${path}
${auth.t}
${await sha(head.d)}
${bytes.length ? await sha(bytes) : ""}`, req, env, ctx, ip, net: (await mac(env, "net:" + prefix)).slice(0, 16), now: Date.now() };
}
function publicKey(v) {
  const k = v;
  if (!k || k.kty !== "EC" || k.crv !== "P-256" || !/^[\w-]{43}$/.test(k.x) || !/^[\w-]{43}$/.test(k.y)) throw bad("This browser did not send a valid key.");
  return JSON.stringify({ kty: "EC", crv: "P-256", x: k.x, y: k.y });
}
async function checkSignature(c, pubkey) {
  if (typeof c.auth.t !== "number" || typeof c.auth.s !== "string") throw new HttpError(401, "signature");
  if (Math.abs(c.now - c.auth.t) > 9e4) throw new HttpError(401, "clock");
  let ok = false;
  try {
    const key = await crypto.subtle.importKey("jwk", JSON.parse(pubkey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, unb64u(c.auth.s), enc.encode(c.signed));
  } catch {
  }
  if (!ok) throw new HttpError(401, "signature");
}
async function hits(env, key, windowMs, now) {
  const r = await env.DB.prepare("INSERT INTO rate(key,n,reset_at) VALUES(?1,1,?2) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN reset_at<=?3 THEN 1 ELSE n+1 END, reset_at=CASE WHEN reset_at<=?3 THEN ?2 ELSE reset_at END RETURNING n").bind(key, now + windowMs, now).first();
  return r.n;
}
async function limit(env, key, max, windowMs, now) {
  if (await hits(env, key, windowMs, now) > max) throw new HttpError(429, "rate", "Too many attempts. Please wait a few minutes and try again.", { retry: windowMs });
}
var DEFAULTS = {
  general: {
    brand: "AURA STUDIO",
    whatsapp: "94743679781",
    duration: 30 * 864e5,
    devices: 1,
    mode: "auto",
    expiresFrom: "creation",
    welcome: "This private document collection will be linked to this browser. Please continue using your preferred personal device.",
    template: "Hello {name},\n\nYour educational documents are ready.\n\nPackage: {package}\nDocuments: {count}\nValid until: {expiry}\n\nAccess your documents here:\n{link}\n\nOpen the link in Chrome or Safari on your own phone or computer, then tap Activate Access. It will work only in that browser.\n\nThis access is for personal use only.\n\nAURA STUDIO"
  },
  security: { perMinute: 40, perHour: 500, perDay: 2500, sessionHours: 12, adminHours: 12, hideOnBlur: false, logDays: 180, allowRestore: true },
  watermark: WATERMARK_DEFAULTS
};
var cached = null;
async function settings(env, fresh = false) {
  if (!fresh && cached && cached.env === env.DB && Date.now() - cached.at < 2e4) return cached.v;
  const v = structuredClone(DEFAULTS);
  for (const r of (await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('general','security','watermark')").all()).results) Object.assign(v[r.key], JSON.parse(r.value));
  cached = { env: env.DB, at: Date.now(), v };
  return v;
}
var forgetSettings = () => {
  cached = null;
};
var logStmt = (env, now, r) => env.DB.prepare("INSERT INTO activity(at,type,actor,customer_id,link_id,document_id,device_id,detail) VALUES(?,?,?,?,?,?,?,?)").bind(now, r.type, r.actor || "customer", r.customer ?? null, r.link ?? null, r.document ?? null, r.device ?? null, (r.detail || "").slice(0, 300));
var log = (c, r) => logStmt(c.env, c.now, r).run();
async function logDenied(c, r) {
  if (await hits(c.env, `log:${r.type}:${r.link || ""}:${c.net}`, 36e5, c.now) <= 10) await log(c, r);
}
function describeBrowser(ua) {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Unknown";
  const browser = /EdgA?\/|EdgiOS\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  return { browser, os };
}
var ready = /* @__PURE__ */ new WeakSet();
async function migrate(env) {
  if (ready.has(env.DB)) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS schema_version (v INTEGER PRIMARY KEY)").run();
  const now = async () => (await env.DB.prepare("SELECT COALESCE(MAX(v),0) v FROM schema_version").first()).v;
  let v = await now();
  if (v < MIGRATIONS.length) {
    const parts = MIGRATIONS[v].split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
    try {
      await env.DB.batch([env.DB.prepare("INSERT INTO schema_version VALUES(?)").bind(v + 1), ...parts.map((s) => env.DB.prepare(s))]);
    } catch (e) {
      if (await now() <= v) throw e;
    }
    v = await now();
  }
  if (v < MIGRATIONS.length) throw new HttpError(503, "server", "The database is being prepared. Please try again now.");
  ready.add(env.DB);
}

// backend/src/store.ts
var mode = (env) => env.FILES ? "r2" : "drive";
var partSize = (env) => env.FILES ? 8 * 1024 * 1024 : 786432;
var r2 = (env) => env.FILES;
var origKey = (v) => `originals/${v}.pdf`;
var pageKey = (v, n) => `pages/${v}/${n || "thumb"}.jpg`;
var jpegHead = { "content-type": "image/jpeg", "content-disposition": "inline" };
var SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/;
var known = null;
async function driveLink(env) {
  if (known && known.env === env.DB && Date.now() - known.at < 6e4 && known.v) return known.v;
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='drive'").first(), s = r && await open(env, r.value);
  known = { env: env.DB, at: Date.now(), v: s ? JSON.parse(s) : null };
  return known.v;
}
async function saveDriveLink(env, l) {
  await env.DB.prepare("INSERT INTO settings VALUES('drive',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(await seal(env, JSON.stringify(l))).run();
  known = null;
}
async function ask(env, head, body = new Uint8Array(0), link) {
  const l = link || await driveLink(env);
  if (!l) throw new HttpError(503, "drive_missing", "Google Drive is not connected yet. Connect it in Storage Management.");
  const h = new TextEncoder().encode(JSON.stringify({ k: l.key, ...head }) + "\n"), all = new Uint8Array(h.length + body.length);
  all.set(h);
  all.set(body, h.length);
  let r;
  try {
    r = await fetch(l.url, { method: "POST", headers: { "content-type": "text/plain" }, body: all });
  } catch {
    throw new HttpError(503, "busy", "Google Drive did not answer. Please try again.");
  }
  if (!r.ok) throw new HttpError(503, "busy", "Google Drive is busy. Please try again in a moment.");
  return r;
}
async function driveJson(env, head, body, link) {
  const t = await (await ask(env, head, body, link)).text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    throw new HttpError(503, "busy", "Google Drive is busy. Please try again in a moment.");
  }
  if (j.error === "key") throw new HttpError(503, "drive_key", "Google Drive refused the connection key. Connect it again in Storage Management.");
  if (j.error) throw new HttpError(503, "busy", "Google Drive: " + String(j.error).slice(0, 160));
  return j;
}
var pass = (r) => new Response(r.body, { headers: { "content-type": "text/plain" } });
var fileId = async (env, key) => (await env.DB.prepare("SELECT file_id FROM drive_files WHERE key=? AND gone=0").bind(key).first())?.file_id;
async function drivePut(env, key, b64, type) {
  const { id: id2 } = await driveJson(env, { op: "put", name: key.replace(/\//g, "_"), type }, b64), old = await fileId(env, key);
  if (old) await env.DB.prepare("INSERT OR IGNORE INTO drive_files VALUES('old/'||?1,?1,0,1)").bind(old).run();
  await env.DB.prepare("INSERT OR REPLACE INTO drive_files VALUES(?,?,?,0)").bind(key, id2, Math.floor(b64.length * 0.75)).run();
}
async function savePage(env, v, n, b) {
  if (env.FILES) await r2(env).put(pageKey(v, n), b, { httpMetadata: { contentType: "image/jpeg" } });
  else if (n) await drivePut(env, pageKey(v, n), b, "image/jpeg");
  else await env.DB.prepare("INSERT OR REPLACE INTO thumbs VALUES(?,?)").bind(v, new TextDecoder().decode(b)).run();
}
async function savePart(env, v, part, b) {
  if (!env.FILES) {
    await drivePut(env, `${origKey(v.id)}/${part}`, b, "application/octet-stream");
    return "drive";
  }
  if (v.upload_id) return (await r2(env).resumeMultipartUpload(origKey(v.id), v.upload_id).uploadPart(part, b)).etag;
  await r2(env).put(origKey(v.id), b, { httpMetadata: { contentType: "application/pdf" } });
  return "whole";
}
var beginOriginal = async (env, v, size) => env.FILES && size > partSize(env) ? (await r2(env).createMultipartUpload(origKey(v), { httpMetadata: { contentType: "application/pdf" } })).uploadId : null;
async function finishOriginal(env, v, parts) {
  if (env.FILES && v.upload_id) await r2(env).resumeMultipartUpload(origKey(v.id), v.upload_id).complete(parts.map((x) => ({ partNumber: x.part, etag: x.etag })));
}
var hasThumb = async (env, v) => !!(env.FILES ? await r2(env).get(pageKey(v, 0)) : await env.DB.prepare("SELECT 1 x FROM thumbs WHERE version_id=?").bind(v).first());
async function cleanPage(env, v, n) {
  if (env.FILES) {
    const o = await r2(env).get(pageKey(v, n));
    if (o) return new Response(o.body, { headers: jpegHead });
  } else if (!n) {
    const t = await env.DB.prepare("SELECT data FROM thumbs WHERE version_id=?").bind(v).first();
    if (t) return new Response("B64:" + t.data, { headers: { "content-type": "text/plain" } });
  } else {
    const id2 = await fileId(env, pageKey(v, n));
    if (id2) return pass(await ask(env, { op: "get", id: id2 }));
  }
  throw new HttpError(404, "not_found", "This page is missing.");
}
async function original(env, v, part) {
  if (env.FILES) {
    const o = await r2(env).get(origKey(v));
    if (!o) throw new HttpError(404, "not_found", "The original file is missing.");
    return new Response(o.body, { headers: { "content-type": "application/pdf" } });
  }
  if (!part) return { parts: (await env.DB.prepare("SELECT COUNT(*) n FROM drive_files WHERE key>=?1||'/' AND key<?1||'0' AND gone=0").bind(origKey(v)).first()).n };
  const id2 = await fileId(env, `${origKey(v)}/${part}`);
  if (!id2) throw new HttpError(404, "not_found", "The original file is missing.");
  return pass(await ask(env, { op: "get", id: id2 }));
}
async function markedPage(env, v, n, w, who, strips) {
  if (env.FILES) {
    const o = await r2(env).get(pageKey(v, n));
    if (!o) throw new HttpError(404, "not_found", "This page is missing.");
    return new Response(await stampPage(new Uint8Array(await o.arrayBuffer()), w, who, strips), { headers: jpegHead });
  }
  const id2 = await fileId(env, pageKey(v, n));
  if (!id2) throw new HttpError(404, "not_found", "This page is missing.");
  return pass(await ask(env, { op: "mark", id: id2, w, who, strips: [...strips].map(([t, m]) => [t, m.width, m.height, m.b64]) }));
}
async function forgetFiles(env, versions) {
  if (env.FILES) for (const v of versions) {
    if (v.upload_id && !v.ready) await r2(env).resumeMultipartUpload(origKey(v.id), v.upload_id).abort().catch(() => {
    });
    const keys2 = [origKey(v.id)];
    for (let n = 0; n <= v.pages; n++) keys2.push(pageKey(v.id, n));
    for (let i = 0; i < keys2.length; i += 1e3) await r2(env).delete(keys2.slice(i, i + 1e3));
  }
  else for (const v of versions) await env.DB.batch([env.DB.prepare("DELETE FROM thumbs WHERE version_id=?").bind(v.id), env.DB.prepare("UPDATE drive_files SET gone=1 WHERE (key>='pages/'||?1||'/' AND key<'pages/'||?1||'0') OR (key>='originals/'||?1||'.pdf/' AND key<'originals/'||?1||'.pdf0')").bind(v.id)]);
}
async function sweepDrive(env, max = 25) {
  if (env.FILES) return 0;
  const l = (await env.DB.prepare("SELECT key,file_id FROM drive_files WHERE gone=1 LIMIT ?").bind(max).all()).results;
  if (!l.length) return 0;
  await driveJson(env, { op: "del", ids: l.map((x) => x.file_id) });
  await env.DB.prepare("DELETE FROM drive_files WHERE gone=1 AND key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(l.map((x) => x.key))).run();
  return l.length;
}
async function orphans(env, cursor) {
  const have = async (ids2) => new Set((await env.DB.prepare("SELECT id FROM document_versions WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids2)).all()).results.map((r) => r.id)), ver = (k) => k.split("/")[1]?.replace(".pdf", "");
  if (!env.FILES) {
    await env.DB.batch([env.DB.prepare("DELETE FROM thumbs WHERE version_id NOT IN (SELECT id FROM document_versions)"), env.DB.prepare("UPDATE drive_files SET gone=1 WHERE gone=0 AND substr(key,instr(key,'/')+1,16) NOT IN (SELECT id FROM document_versions)")]);
    const n = await sweepDrive(env, 40);
    return { removed: n, cursor: n === 40 ? "more" : void 0 };
  }
  const l = await r2(env).list({ cursor, limit: 1e3 }), ok = await have([...new Set(l.objects.map((o) => ver(o.key)))]), gone = l.objects.filter((o) => /^(pages|originals)\//.test(o.key) && !ok.has(ver(o.key))).map((o) => o.key);
  if (gone.length) await r2(env).delete(gone);
  return { removed: gone.length, cursor: l.truncated ? l.cursor : void 0 };
}

// backend/src/reader.ts
var HOUR = 36e5;
var IDLE = 30 * 6e4;
function blocked(l, now) {
  if (l.status === "revoked") return "revoked";
  if (l.status === "suspended" || l.customer_status === "suspended") return "suspended";
  if (l.expires_at && l.expires_at <= now) return "expired";
  return null;
}
var LINK = `SELECT l.*, c.status customer_status, c.name customer_name, c.code customer_code, c.whatsapp, c.email FROM links l JOIN customers c ON c.id=l.customer_id`;
async function linkByToken(c) {
  const token = c.data.token;
  await limit(c.env, "link:" + c.net, 600, 10 * 6e4, c.now);
  const l = typeof token === "string" && /^[\w-]{43}$/.test(token) ? await c.env.DB.prepare(LINK + " WHERE l.token_hash=?").bind(await sha(token)).first() : null;
  if (!l) {
    await logDenied(c, { type: "denied_invalid" });
    throw new HttpError(404, "invalid");
  }
  return l;
}
var usedSlots = (env, link) => env.DB.prepare("SELECT COUNT(*) n FROM devices WHERE link_id=? AND status='active'").bind(link).first();
async function welcome(c) {
  const l = await linkByToken(c), why = blocked(l, c.now);
  if (why) {
    await logDenied(c, { type: "denied_" + why, customer: l.customer_id, link: l.id });
    throw new HttpError(403, why);
  }
  if (l.max_devices && (await usedSlots(c.env, l.id)).n >= l.max_devices) {
    await logDenied(c, { type: "denied_device", customer: l.customer_id, link: l.id, detail: Object.values(describeBrowser(c.req.headers.get("user-agent") || "")).join(" on ") });
    throw new HttpError(403, "other_browser", "", { ref: l.ref, restore: (await settings(c.env)).security.allowRestore });
  }
  const n = await c.env.DB.prepare("SELECT COUNT(*) n FROM link_access WHERE link_id=?").bind(l.id).first(), g = (await settings(c.env)).general;
  return { title: l.title, count: n.n, expiresAt: l.expires_at, duration: l.expires_at ? null : l.duration, mode: l.mode, maxDevices: l.max_devices, brand: g.brand, notice: g.welcome };
}
var markActivated = (env, link, now) => env.DB.prepare("UPDATE links SET first_activated_at=COALESCE(first_activated_at,?1), last_active_at=?1, expires_at=CASE WHEN expires_from='activation' AND expires_at IS NULL AND duration IS NOT NULL THEN ?1+duration ELSE expires_at END WHERE id=?2").bind(now, link);
async function activate(c) {
  const l = await linkByToken(c), pub = publicKey(c.data.key);
  await checkSignature(c, pub);
  await limit(c.env, "act:" + l.id + c.net, 8, HOUR, c.now);
  const why = blocked(l, c.now);
  if (why) throw new HttpError(403, why);
  const b = describeBrowser(c.req.headers.get("user-agent") || ""), dev = newId(), sec = secret(), reference = shortCode(3) + "-" + shortCode(3), pending = l.mode === "approval";
  const r = await c.env.DB.prepare(`INSERT INTO devices(id,link_id,pubkey,secret_hash,status,browser,os,reference,created_at,activated_at,last_active_at)
    SELECT ?1,l.id,?2,?3,?4,?5,?6,?7,?8,?9,?8 FROM links l WHERE l.id=?10 AND l.status='active' AND l.token_hash=?11 AND (l.expires_at IS NULL OR l.expires_at>?8)
    AND (l.max_devices=0 OR (SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='active')<l.max_devices)
    AND (?4='active' OR (SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='pending')<5)`).bind(dev, pub, await sha(sec), pending ? "pending" : "active", b.browser, b.os, reference, c.now, pending ? null : c.now, l.id, l.token_hash).run();
  if (r.meta.changes !== 1) {
    await logDenied(c, { type: "denied_device", customer: l.customer_id, link: l.id, detail: b.browser + " on " + b.os });
    throw new HttpError(403, "other_browser", "", { ref: l.ref, restore: false });
  }
  const code = secret();
  await c.env.DB.batch([
    ...pending ? [] : [markActivated(c.env, l.id, c.now)],
    c.env.DB.prepare("INSERT INTO codes VALUES(?,?,'bind',?)").bind(await sha(code), dev, c.now + 12e4),
    logStmt(c.env, c.now, { type: pending ? "activation_requested" : "activated", customer: l.customer_id, link: l.id, device: dev, detail: `${b.browser} on ${b.os}, reference ${reference}` })
  ]);
  return { device: dev, ref: l.ref, state: pending ? "pending" : "active", reference, bind: code };
}
async function startSession(c) {
  await limit(c.env, "ses:" + c.net, 1200, 10 * 6e4, c.now);
  const d = await c.env.DB.prepare(`SELECT d.*, l.status link_status, l.expires_at, l.customer_id, cu.status customer_status FROM devices d JOIN links l ON l.id=d.link_id JOIN customers cu ON cu.id=l.customer_id WHERE d.id=?`).bind(id(c.data.device)).first();
  if (!d) throw new HttpError(403, "removed");
  await checkSignature(c, d.pubkey);
  if (d.status === "removed") throw new HttpError(403, "removed");
  if (d.status === "rejected") throw new HttpError(403, "rejected");
  const why = blocked({ status: d.link_status, customer_status: d.customer_status, expires_at: d.expires_at }, c.now);
  if (why) {
    await logDenied(c, { type: "denied_" + why, customer: d.customer_id, link: d.link_id, device: d.id });
    throw new HttpError(403, why);
  }
  if (d.status === "pending") throw new HttpError(403, "pending", "", { reference: d.reference });
  const s = secret(), until = Math.min(c.now + (await settings(c.env)).security.sessionHours * HOUR, d.expires_at || Infinity);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM sessions WHERE device_id=? AND (expires_at<? OR last_seen<?)").bind(d.id, c.now, c.now - 2 * HOUR),
    c.env.DB.prepare("INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?)").bind(await sha(s), d.id, d.link_id, c.net, c.req.headers.get("cf-ipcountry") || "", c.now, c.now, until),
    c.env.DB.prepare("UPDATE devices SET last_active_at=? WHERE id=?").bind(c.now, d.id),
    logStmt(c.env, c.now, { type: "session", customer: d.customer_id, link: d.link_id, device: d.id })
  ]);
  return { session: s, expiresAt: until };
}
async function guard(c) {
  if (typeof c.auth.i !== "string") throw new HttpError(401, "session");
  const s = await c.env.DB.prepare(`SELECT s.id_hash, s.expires_at session_expires, s.last_seen, d.id device_id, d.pubkey, d.status device_status, l.*, cu.status customer_status, cu.name customer_name, cu.code customer_code, cu.whatsapp, cu.email
    FROM sessions s JOIN devices d ON d.id=s.device_id JOIN links l ON l.id=s.link_id JOIN customers cu ON cu.id=l.customer_id WHERE s.id_hash=?`).bind(await sha(c.auth.i)).first();
  if (!s) throw new HttpError(401, "session");
  await checkSignature(c, s.pubkey);
  if (s.device_status !== "active") throw new HttpError(403, "removed");
  const why = blocked(s, c.now);
  if (why) throw new HttpError(403, why);
  if (s.session_expires <= c.now || s.last_seen < c.now - 2 * HOUR) throw new HttpError(401, "session");
  return s;
}
async function assigned(c, link, doc) {
  if (!await c.env.DB.prepare("SELECT 1 x WHERE " + CAN_READ("?1", "?2")).bind(link, doc).first()) throw new HttpError(404, "not_found", "This document is not available.");
}
async function library(c) {
  const l = await guard(c), db = c.env.DB;
  const [docs, cats, marks, pkgs] = await db.batch([
    db.prepare(`SELECT d.id,d.title,d.description,d.category_id category,v.pages,d.updated_at updated,p.last_page lastPage,p.max_page maxPage,p.favourite,p.opened_at openedAt,(SELECT COUNT(*) FROM views w WHERE w.link_id=?1 AND w.document_id=d.id) views
      FROM link_access a JOIN documents d ON d.id=a.document_id JOIN document_versions v ON v.id=d.version_id LEFT JOIN progress p ON p.document_id=d.id AND p.customer_id=?2 WHERE a.link_id=?1 ORDER BY d.title COLLATE NOCASE`).bind(l.id, l.customer_id),
    db.prepare("SELECT id,parent_id parent,name,sort FROM categories ORDER BY sort,name"),
    db.prepare("SELECT b.document_id doc,b.page FROM bookmarks b JOIN link_access a ON a.document_id=b.document_id AND a.link_id=?1 WHERE b.customer_id=?2 ORDER BY b.page").bind(l.id, l.customer_id),
    db.prepare(`SELECT p.id,p.name,(SELECT json_group_array(pd.document_id) FROM package_documents pd JOIN link_access a ON a.document_id=pd.document_id AND a.link_id=?1 WHERE pd.package_id=p.id) docs FROM link_packages lp JOIN packages p ON p.id=lp.package_id WHERE lp.link_id=?1 AND p.status='active' AND (p.expires_at IS NULL OR p.expires_at>?2)`).bind(l.id, c.now)
  ]);
  const used = new Set(docs.results.map((d) => d.category)), all = new Map(cats.results.map((x) => [x.id, x]));
  for (const u of [...used]) for (let x = all.get(u); x && x.parent && !used.has(x.parent); x = all.get(x.parent)) used.add(x.parent);
  const g = await settings(c.env);
  return {
    name: l.customer_name,
    code: l.customer_code,
    title: l.title,
    ref: l.ref,
    expiresAt: l.expires_at,
    maxViews: l.max_views,
    contact: g.general.whatsapp,
    hideOnBlur: g.security.hideOnBlur,
    files: mode(c.env),
    docs: docs.results,
    categories: cats.results.filter((x) => used.has(x.id)),
    bookmarks: marks.results,
    packages: pkgs.results.map((p) => ({ ...p, docs: JSON.parse(p.docs) }))
  };
}
async function openDoc(c) {
  const l = await guard(c), doc = id(c.data.doc), db = c.env.DB;
  await assigned(c, l.id, doc);
  let v = await db.prepare("SELECT id,code FROM views WHERE link_id=? AND document_id=? AND device_id=? AND last_seen>? ORDER BY last_seen DESC LIMIT 1").bind(l.id, doc, l.device_id, c.now - IDLE).first();
  if (!v) {
    v = { id: newId(), code: shortCode(4) + "-" + shortCode(4) };
    const r = await db.prepare("INSERT INTO views(id,code,link_id,customer_id,device_id,document_id,started_at,last_seen) SELECT ?1,?2,?3,?4,?5,?6,?7,?7 WHERE ?8=0 OR (SELECT COUNT(*) FROM views WHERE link_id=?3 AND document_id=?6)<?8").bind(v.id, v.code, l.id, l.customer_id, l.device_id, doc, c.now, l.max_views).run();
    if (r.meta.changes !== 1) {
      await logDenied(c, { type: "denied_views", customer: l.customer_id, link: l.id, document: doc, device: l.device_id });
      throw new HttpError(403, "views", "You have used all the views for this document.");
    }
    await log(c, { type: "open", customer: l.customer_id, link: l.id, document: doc, device: l.device_id, detail: "Access " + v.code });
  } else await db.prepare("UPDATE views SET last_seen=? WHERE id=?").bind(c.now, v.id).run();
  await db.batch([
    db.prepare("INSERT INTO progress(customer_id,document_id,opened_at) VALUES(?1,?2,?3) ON CONFLICT DO UPDATE SET opened_at=?3").bind(l.customer_id, doc, c.now),
    db.prepare("UPDATE links SET last_active_at=? WHERE id=?").bind(c.now, l.id)
  ]);
  const pages = await db.prepare("SELECT p.w,p.h FROM documents d JOIN document_pages p ON p.version_id=d.version_id WHERE d.id=? ORDER BY p.n").bind(doc).all();
  const pr = await db.prepare("SELECT last_page,favourite FROM progress WHERE customer_id=? AND document_id=?").bind(l.customer_id, doc).first();
  return { view: v.id, pages: pages.results.map((p) => [p.w, p.h]), lastPage: pr.last_page || 1 };
}
async function getStrips(env, texts) {
  const out = /* @__PURE__ */ new Map();
  for (const t of new Set(texts.filter((t2) => t2 && !isPlain(t2)))) {
    const r = await env.DB.prepare("SELECT w,h,data FROM strips WHERE text=?").bind(t).first();
    if (r) out.set(t, { width: r.w, height: r.h, b64: r.data, data: env.FILES ? Uint8Array.from(atob(r.data), (ch) => ch.charCodeAt(0)) : new Uint8Array(0) });
  }
  return out;
}
var colombo = (t) => new Date(t + 198e5).toISOString().slice(0, 16).replace("T", " ");
async function page(c) {
  const l = await guard(c), db = c.env.DB, n = int(c.data.n, 1, 5e3, "Page"), view = id(c.data.view);
  const p = await db.prepare(`SELECT v.code,v.started_at,v.document_id,d.version_id,p.bytes FROM views v JOIN documents d ON d.id=v.document_id JOIN document_pages p ON p.version_id=d.version_id AND p.n=?1
    WHERE v.id=?2 AND v.device_id=?3 AND v.link_id=?4 AND v.last_seen>?5 AND ${CAN_READ("v.link_id", "v.document_id")}`).bind(n, view, l.device_id, l.id, c.now - IDLE).first();
  if (!p) throw new HttpError(403, "view_closed", "Open the document again to continue reading.");
  const set = await settings(c.env), S = set.security, m = Math.floor(c.now / 6e4), h = Math.floor(c.now / HOUR), day = Math.floor((c.now + 198e5) / 864e5);
  const q = await db.prepare(`INSERT INTO page_rate VALUES(?1,?2,1,?3,1,?4,1) ON CONFLICT(device_id) DO UPDATE SET mn=CASE WHEN m=?2 THEN mn+1 ELSE 1 END,m=?2,hn=CASE WHEN h=?3 THEN hn+1 ELSE 1 END,h=?3,dn=CASE WHEN d=?4 THEN dn+1 ELSE 1 END,d=?4 RETURNING mn,hn,dn`).bind(l.device_id, m, h, day).first();
  if (q.mn > S.perMinute || q.hn > S.perHour || q.dn > S.perDay) {
    const slow = q.hn > S.perHour || q.dn > S.perDay;
    await logDenied(c, { type: "fast_reading", customer: l.customer_id, link: l.id, document: p.document_id, device: l.device_id, detail: `${q.mn} pages this minute, ${q.hn} this hour, ${q.dn} today` });
    throw new HttpError(429, "pages", slow ? "You have opened a very large number of pages. Please take a break and try again later." : "Please wait a moment.", { retry: slow ? HOUR - c.now % HOUR : 6e4 - c.now % 6e4 + 500 });
  }
  const w = set.watermark, out = await markedPage(c.env, p.version_id, n, w, { name: l.customer_name, code: l.customer_code, phone: l.whatsapp, email: l.email, accessId: p.code, date: colombo(p.started_at) }, await getStrips(c.env, [l.customer_name, w.brand, w.note]));
  c.ctx.waitUntil(db.prepare("INSERT INTO usage VALUES(?1,1,?2) ON CONFLICT(month) DO UPDATE SET pages=pages+1,bytes=bytes+?2").bind(colombo(c.now).slice(0, 7), Math.round(p.bytes * 1.2)).run());
  return out;
}
async function thumb(c) {
  const l = await guard(c), doc = id(c.data.doc);
  await assigned(c, l.id, doc);
  await limit(c.env, "th:" + l.device_id, 1500, HOUR, c.now);
  const d = await c.env.DB.prepare("SELECT version_id FROM documents WHERE id=?").bind(doc).first(), set = await settings(c.env), w = { ...set.watermark, size: 2.2, density: 4, center: false, footer: false, showNote: false, showAccessId: false, showDate: false };
  return markedPage(c.env, d.version_id, 0, w, { name: l.customer_name, code: l.customer_code, phone: "", email: "", accessId: "", date: "" }, await getStrips(c.env, [l.customer_name, w.brand]));
}
async function thumbs(c) {
  const l = await guard(c), list = ids(c.data.docs, 60);
  if (mode(c.env) !== "drive") throw new HttpError(404, "not_found");
  const r = await c.env.DB.prepare("SELECT d.id,t.data FROM link_access a JOIN documents d ON d.id=a.document_id JOIN thumbs t ON t.version_id=d.version_id WHERE a.link_id=? AND d.id IN (SELECT value FROM json_each(?))").bind(l.id, JSON.stringify(list)).all();
  return { covers: r.results };
}
async function beat(c) {
  const l = await guard(c), db = c.env.DB, view = id(c.data.view), n = int(c.data.page, 1, 5e3, "Page"), max = int(c.data.max, 1, 5e3, "Page");
  const v = await db.prepare(`SELECT v.document_id,v.last_seen,dv.pages FROM views v JOIN documents d ON d.id=v.document_id JOIN document_versions dv ON dv.id=d.version_id WHERE v.id=? AND v.device_id=? AND v.link_id=? AND ${CAN_READ("v.link_id", "v.document_id")}`).bind(view, l.device_id, l.id).first();
  if (!v) throw new HttpError(403, "view_closed", "This document is no longer available.");
  const sec = Math.max(0, Math.min(int(c.data.seconds, 0, 86400, "Time"), 120, Math.ceil((c.now - v.last_seen) / 1e3) + 5));
  await db.batch([
    db.prepare("UPDATE views SET last_seen=?,seconds=seconds+?,last_page=? WHERE id=?").bind(c.now, sec, Math.min(n, v.pages), view),
    db.prepare("UPDATE progress SET last_page=?,max_page=MAX(max_page,?),seconds=seconds+? WHERE customer_id=? AND document_id=?").bind(Math.min(n, v.pages), Math.min(max, v.pages), sec, l.customer_id, v.document_id),
    db.prepare("UPDATE sessions SET last_seen=?,net=? WHERE id_hash=?").bind(c.now, c.net, l.id_hash),
    db.prepare("UPDATE devices SET last_active_at=? WHERE id=?").bind(c.now, l.device_id)
  ]);
  const nets = await db.prepare("SELECT COUNT(DISTINCT net) n FROM sessions WHERE link_id=? AND last_seen>?").bind(l.id, c.now - 9e4).first();
  if (nets.n > 1 && !await db.prepare("SELECT 1 x FROM activity WHERE type='simultaneous' AND link_id=? AND at>?").bind(l.id, c.now - HOUR).first())
    await log(c, { type: "simultaneous", customer: l.customer_id, link: l.id, device: l.device_id, detail: `${nets.n} networks reading at the same time` });
  return { ok: true };
}
async function ping(c) {
  await guard(c);
  return { ok: true };
}
async function mark(c) {
  const l = await guard(c), doc = id(c.data.doc), db = c.env.DB;
  await assigned(c, l.id, doc);
  if (c.data.page == null) await db.prepare("INSERT INTO progress(customer_id,document_id,favourite) VALUES(?1,?2,?3) ON CONFLICT DO UPDATE SET favourite=?3").bind(l.customer_id, doc, c.data.on ? 1 : 0).run();
  else {
    const n = int(c.data.page, 1, 5e3, "Page");
    if (c.data.on) await db.prepare("INSERT OR IGNORE INTO bookmarks SELECT ?1,?2,?3,?4 WHERE (SELECT COUNT(*) FROM bookmarks WHERE customer_id=?1)<2000").bind(l.customer_id, doc, n, c.now).run();
    else await db.prepare("DELETE FROM bookmarks WHERE customer_id=? AND document_id=? AND page=?").bind(l.customer_id, doc, n).run();
  }
  return { ok: true };
}
async function report(c) {
  const l = await guard(c);
  await logDenied(c, { type: pick(c.data.type, ["print_attempt", "save_attempt"]), customer: l.customer_id, link: l.id, device: l.device_id, document: c.data.doc ? id(c.data.doc) : null });
  return { ok: true };
}
var go = (env, hash, cookie) => new Response(null, { status: 302, headers: { location: env.SITE_URL.replace(/\/+$/, "") + "/view/#" + hash, ...cookie ? { "set-cookie": cookie } : {} } });
async function bind(req, env, now) {
  const code = new URL(req.url).searchParams.get("c") || "", back = "ready";
  if (!/^[\w-]{43}$/.test(code)) return go(env, back);
  const r = await env.DB.prepare("DELETE FROM codes WHERE code_hash=? AND purpose='bind' AND expires_at>? RETURNING device_id").bind(await sha(code), now).first();
  if (!r) return go(env, back);
  const sec = secret(), d = await env.DB.prepare("UPDATE devices SET secret_hash=? WHERE id=? RETURNING link_id").bind(await sha(sec), r.device_id).first();
  const l = await env.DB.prepare("SELECT ref FROM links WHERE id=?").bind(d.link_id).first();
  return go(env, back, `__Host-aura_${l.ref.replace("-", "")}=${sec}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax`);
}
async function restore(req, env, now) {
  const ref = new URL(req.url).searchParams.get("r") || "";
  if (!/^[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(ref)) return go(env, "norestore");
  const m = (req.headers.get("cookie") || "").match(new RegExp("__Host-aura_" + ref.replace("-", "") + "=([\\w-]{43})"));
  if (!m || !(await settings(env)).security.allowRestore) return go(env, "norestore");
  const b = describeBrowser(req.headers.get("user-agent") || "");
  const d = await env.DB.prepare("SELECT d.id FROM devices d JOIN links l ON l.id=d.link_id WHERE l.ref=? AND d.secret_hash=? AND d.status='active' AND d.browser=? AND d.os=? AND COALESCE(d.rekeyed_at,0)<?").bind(ref, await sha(m[1]), b.browser, b.os, now - 3 * 864e5).first();
  if (!d) return go(env, "norestore");
  const code = secret();
  await env.DB.prepare("INSERT INTO codes VALUES(?,?,'rekey',?)").bind(await sha(code), d.id, now + 12e4).run();
  return go(env, "restore=" + code);
}
async function rekey(c) {
  const pub = publicKey(c.data.key);
  await checkSignature(c, pub);
  await limit(c.env, "rekey:" + c.net, 10, HOUR, c.now);
  if (typeof c.data.code !== "string") throw bad("Damaged request.");
  const r = await c.env.DB.prepare("DELETE FROM codes WHERE code_hash=? AND purpose='rekey' AND expires_at>? RETURNING device_id").bind(await sha(c.data.code), c.now).first();
  if (!r) throw new HttpError(403, "invalid");
  const d = await c.env.DB.prepare("UPDATE devices SET pubkey=?,rekeyed_at=? WHERE id=? AND status='active' RETURNING id,link_id").bind(pub, c.now, r.device_id).first();
  if (!d) throw new HttpError(403, "removed");
  const l = await c.env.DB.prepare("SELECT ref,customer_id FROM links WHERE id=?").bind(d.link_id).first();
  await c.env.DB.batch([c.env.DB.prepare("DELETE FROM sessions WHERE device_id=?").bind(d.id), logStmt(c.env, c.now, { type: "browser_restored", customer: l.customer_id, link: d.link_id, device: d.id })]);
  return { device: d.id, ref: l.ref, state: "active" };
}

// backend/src/admin.ts
var HOUR2 = 36e5;
var DAY = 864e5;
var MAX_PDF = 100 * 1024 * 1024;
var adminLog = (c, a, type, detail = "", x = {}) => logStmt(c.env, c.now, { type, actor: a.name, detail, ...x });
var IN = "IN (SELECT value FROM json_each(?))";
async function newSession(c, adminId, pub) {
  const s = secret(), until = c.now + (await settings(c.env)).security.adminHours * HOUR2, b = describeBrowser(c.req.headers.get("user-agent") || "");
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at<?").bind(c.now),
    c.env.DB.prepare("INSERT INTO admin_sessions VALUES(?,?,?,?,?,?,?)").bind(await sha(s), adminId, pub, b.browser + " on " + b.os, c.now, c.now, until),
    c.env.DB.prepare("UPDATE admins SET last_login=? WHERE id=?").bind(c.now, adminId)
  ]);
  return { session: s, expiresAt: until };
}
var email = (v, need = true) => {
  const e = str(v, 200, "Email", need ? 3 : 0).toLowerCase();
  if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw bad("Enter a valid email address.");
  return e;
};
var saltOf = (v) => {
  if (typeof v !== "string" || !/^[\w-]{22}$/.test(v)) throw bad("The password could not be read.");
  return v;
};
var open_ops = {
  async state(c) {
    return { needsSetup: !await c.env.DB.prepare("SELECT 1 x FROM admins LIMIT 1").first() };
  },
  async setup(c) {
    const pub = publicKey(c.data.key);
    await checkSignature(c, pub);
    await limit(c.env, "setup:" + c.net, 10, HOUR2, c.now);
    await limit(c.env, "setup:all", 40, HOUR2, c.now);
    if (typeof c.data.secret !== "string" || await sha("s" + c.data.secret.trim()) !== await sha("s" + c.env.APP_SECRET)) throw new HttpError(403, "setup_secret", "The setup key does not match the APP_SECRET saved in Cloudflare.");
    const a = { id: newId(), email: email(c.data.email), name: str(c.data.name, 80, "Name", 1) }, salt = saltOf(c.data.salt), hash = await hashPassword(c.env, c.data.password);
    const r = await c.env.DB.prepare("INSERT INTO admins(id,email,name,pw_salt,pw_hash,created_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM admins)").bind(a.id, a.email, a.name, salt, hash, c.now).run();
    if (r.meta.changes !== 1) throw new HttpError(403, "setup_done", "Setup is already complete. Please sign in.");
    await logStmt(c.env, c.now, { type: "admin_setup", actor: a.name }).run();
    return newSession(c, a.id, pub);
  },
  /* The salt is not secret. An unknown email gets a made-up one, so this does not show who is an administrator. */
  async salt(c) {
    const e = email(c.data.email);
    await limit(c.env, "salt:" + c.net, 60, 15 * 6e4, c.now);
    const a = await c.env.DB.prepare("SELECT pw_salt FROM admins WHERE email=?").bind(e).first();
    return { salt: a ? a.pw_salt : (await mac(c.env, "salt:" + e)).slice(0, 22) };
  },
  async login(c) {
    const pub = publicKey(c.data.key);
    await checkSignature(c, pub);
    const e = email(c.data.email);
    await limit(c.env, "login:" + c.net, 12, 15 * 6e4, c.now);
    await limit(c.env, "login:" + (await sha(e)).slice(0, 20) + c.net, 6, 15 * 6e4, c.now);
    const a = await c.env.DB.prepare("SELECT * FROM admins WHERE email=?").bind(e).first();
    const given = await hashPassword(c.env, c.data.password);
    if (!a || !safeEqual(given, a.pw_hash)) {
      await logStmt(c.env, c.now, { type: "admin_login_failed", actor: "unknown", detail: e }).run();
      throw new HttpError(403, "login", "The email or password is not correct.");
    }
    if (a.totp_on) {
      if (!c.data.code) throw new HttpError(403, "totp", "Enter the 6-digit code from your authenticator app.");
      const s = await open(c.env, a.totp);
      if (!s || !await totpOk(s, String(c.data.code), c.now)) throw new HttpError(403, "totp", "That code is not correct. Check the time on your phone and try again.");
    }
    await logStmt(c.env, c.now, { type: "admin_login", actor: a.name }).run();
    return newSession(c, a.id, pub);
  }
};
async function adminGuard(c) {
  if (typeof c.auth.i !== "string") throw new HttpError(401, "session");
  const h = await sha(c.auth.i), s = await c.env.DB.prepare("SELECT s.pubkey,s.expires_at,s.last_seen,a.id,a.name,a.email,a.totp_on FROM admin_sessions s JOIN admins a ON a.id=s.admin_id WHERE s.id_hash=?").bind(h).first();
  if (!s || s.expires_at <= c.now) throw new HttpError(401, "session");
  await checkSignature(c, s.pubkey);
  if (s.last_seen < c.now - 6e4) c.ctx.waitUntil(c.env.DB.prepare("UPDATE admin_sessions SET last_seen=? WHERE id_hash=?").bind(c.now, h).run());
  return { id: s.id, name: s.name, email: s.email, session: h, totp_on: s.totp_on };
}
async function confirmPassword(c, a) {
  await limit(c.env, "confirm:" + a.id, 8, 15 * 6e4, c.now);
  const r = await c.env.DB.prepare("SELECT pw_hash FROM admins WHERE id=?").bind(a.id).first();
  if (!safeEqual(await hashPassword(c.env, c.data.password), r.pw_hash)) throw new HttpError(403, "password", "Your password is not correct.");
}
var LINKS = `SELECT l.id,l.ref,l.title,l.status,l.mode,l.max_devices,l.max_views,l.expires_from,l.duration,l.expires_at,l.first_activated_at,l.last_active_at,l.created_at,c.id customer_id,c.name customer,c.code,c.whatsapp,c.status customer_status,
 (SELECT COUNT(*) FROM link_access a WHERE a.link_id=l.id) docs,(SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='active') devices,(SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='pending') pending,
 (SELECT COUNT(*) FROM views v WHERE v.link_id=l.id) views,(SELECT group_concat(p.name,', ') FROM link_packages lp JOIN packages p ON p.id=lp.package_id WHERE lp.link_id=l.id) packages
 FROM links l JOIN customers c ON c.id=l.customer_id`;
function linkState(l, now) {
  if (l.status === "revoked") return "revoked";
  if (l.status === "suspended" || l.customer_status === "suspended") return "suspended";
  if (l.expires_at && l.expires_at <= now) return "expired";
  if (l.devices) return "active";
  if (l.pending) return "pending";
  return "not_activated";
}
var withState = (rows, now) => rows.map((l) => ({ ...l, state: linkState(l, now) }));
var oneLink = async (c, link) => {
  const l = await c.env.DB.prepare(LINKS + " WHERE l.id=?").bind(link).first();
  if (!l) throw new HttpError(404, "not_found", "This link was not found.");
  return withState([l], c.now)[0];
};
function linkFields(c) {
  const d = c.data, from = pick(d.expiresFrom, ["creation", "activation"], "Expiry"), duration = d.duration == null ? null : int(d.duration, 6e4, 50 * 366 * DAY, "Access time");
  const fixed = d.expiresAt == null ? null : int(d.expiresAt, c.now - 1e3, c.now + 50 * 366 * DAY, "Expiry date");
  return { title: str(d.title, 120, "Title", 1), mode: pick(d.mode, ["auto", "approval"], "Activation"), devices: int(d.maxDevices, 0, 20, "Browser limit"), views: int(d.maxViews, 0, 1e4, "View limit"), from: fixed ? "creation" : from, duration: fixed ? null : duration, fixed };
}
function linkSets(env, link, c) {
  const s = [env.DB.prepare("DELETE FROM link_packages WHERE link_id=?").bind(link), env.DB.prepare("DELETE FROM link_documents WHERE link_id=?").bind(link), env.DB.prepare("DELETE FROM link_excluded WHERE link_id=?").bind(link)];
  for (const [t, col, v] of [["link_packages", "packages", c.data.packages], ["link_documents", "documents", c.data.documents], ["link_excluded", "documents", c.data.excluded || []]])
    s.push(env.DB.prepare(`INSERT INTO ${t} SELECT ?,id FROM ${col} WHERE id ${IN}`).bind(link, JSON.stringify(ids(v))));
  return s;
}
var endSessions = (env, link) => env.DB.prepare("DELETE FROM sessions WHERE link_id=?").bind(link);
var start = (b, n) => {
  try {
    return Uint8Array.from(atob(new TextDecoder().decode(b.subarray(0, n))), (x) => x.charCodeAt(0));
  } catch {
    throw bad("Damaged upload.");
  }
};
async function versionOf(c) {
  const v = await c.env.DB.prepare("SELECT * FROM document_versions WHERE id=? AND ready=0").bind(id(c.data.version)).first();
  if (!v) throw new HttpError(404, "not_found", "This upload was not found. Start it again.");
  return v;
}
function customerFields(d) {
  return { name: str(d.name, 120, "Name", 1), email: email(d.email, false), whatsapp: phone(d.whatsapp), notes: str(d.notes, 2e3, "Notes"), payment: pick(d.payment_status || "unpaid", ["unpaid", "partial", "paid", "free"], "Payment status") };
}
function phone(v) {
  let d = str(v, 40, "WhatsApp number").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 && d[0] === "0") d = "94" + d.slice(1);
  if (d.length === 9 && d[0] === "7") d = "94" + d;
  if (d.length < 9 || d.length > 15) throw bad("Enter a valid WhatsApp number, such as 077 123 4567.");
  return d;
}
async function addCustomer(c, d) {
  const f = customerFields(d), n = (await c.env.DB.prepare("UPDATE counters SET value=value+1 WHERE name='customer' RETURNING value").first()).value;
  const row = { id: newId(), code: "AS-" + String(n).padStart(4, "0"), name: f.name };
  const s = [c.env.DB.prepare("INSERT INTO customers(id,code,name,email,whatsapp,payment_status,notes,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(row.id, row.code, f.name, f.email, f.whatsapp, f.payment, f.notes, c.now)];
  const paid = d.amount ? int(d.amount, 0, 1e8, "Amount") : 0;
  if (paid) s.push(c.env.DB.prepare("INSERT INTO payments VALUES(?,?,?,?,?,?)").bind(newId(), row.id, paid, str(d.method, 60, "Method"), "", c.now));
  await c.env.DB.batch(s);
  return row;
}
var COLOR = /^#[0-9a-fA-F]{6}$/;
var num = (v, min, max, n) => {
  if (typeof v !== "number" || !(v >= min && v <= max)) throw bad(n + " is not valid.");
  return v;
};
function watermark(d) {
  if (typeof d?.color !== "string" || !COLOR.test(d.color)) throw bad("Choose a valid colour.");
  const b = (k) => d[k] === true;
  return {
    brand: str(d.brand, 40, "Brand"),
    note: str(d.note, 60, "Note"),
    showBrand: b("showBrand"),
    showName: b("showName"),
    showId: b("showId"),
    showPhone: b("showPhone"),
    showEmail: b("showEmail"),
    showDate: b("showDate"),
    showAccessId: b("showAccessId"),
    showNote: b("showNote"),
    opacity: num(d.opacity, 0.04, 0.5, "Opacity"),
    size: num(d.size, 0.5, 2.5, "Size"),
    rotation: num(d.rotation, -90, 90, "Rotation"),
    density: num(d.density, 1, 5, "Density"),
    color: d.color,
    center: b("center"),
    footer: b("footer")
  };
}
var ops = {
  /* ----- account ----- */
  async me(c, a) {
    const f = mode(c.env);
    return { files: f, drive: f === "drive" && !!await driveLink(c.env), salt: (await c.env.DB.prepare("SELECT pw_salt FROM admins WHERE id=?").bind(a.id).first()).pw_salt, name: a.name, email: a.email, totp: !!a.totp_on, settings: await settings(c.env, true), site: c.env.SITE_URL.replace(/\/+$/, "") };
  },
  async logout(c, a) {
    await c.env.DB.prepare("DELETE FROM admin_sessions WHERE id_hash=?").bind(a.session).run();
    return {};
  },
  async "account.password"(c, a) {
    await confirmPassword(c, a);
    await c.env.DB.batch([c.env.DB.prepare("UPDATE admins SET pw_salt=?,pw_hash=? WHERE id=?").bind(saltOf(c.data.nextSalt), await hashPassword(c.env, c.data.next), a.id), c.env.DB.prepare("DELETE FROM admin_sessions WHERE admin_id=? AND id_hash<>?").bind(a.id, a.session), adminLog(c, a, "admin_password")]);
    return {};
  },
  async "account.totp"(c, a) {
    if (c.data.step === "begin") {
      const s = base32(crypto.getRandomValues(new Uint8Array(20)));
      await c.env.DB.prepare("UPDATE admins SET totp=? WHERE id=? AND totp_on=0").bind(await seal(c.env, s), a.id).run();
      return { secret: s, uri: `otpauth://totp/Aura%20Studio:${encodeURIComponent(a.email)}?secret=${s}&issuer=Aura%20Studio` };
    }
    if (c.data.step === "enable") {
      await limit(c.env, "totp:" + a.id, 10, 15 * 6e4, c.now);
      const r = await c.env.DB.prepare("SELECT totp FROM admins WHERE id=?").bind(a.id).first(), s = r?.totp && await open(c.env, r.totp);
      if (!s || !await totpOk(s, String(c.data.code), c.now)) throw bad("That code is not correct. Check the time on your phone and try again.");
      await c.env.DB.batch([c.env.DB.prepare("UPDATE admins SET totp_on=1 WHERE id=?").bind(a.id), adminLog(c, a, "admin_two_step", "on")]);
      return {};
    }
    await confirmPassword(c, a);
    await c.env.DB.batch([c.env.DB.prepare("UPDATE admins SET totp=NULL,totp_on=0 WHERE id=?").bind(a.id), adminLog(c, a, "admin_two_step", "off")]);
    return {};
  },
  async "admins.list"(c, a) {
    const [x, s] = await c.env.DB.batch([c.env.DB.prepare("SELECT id,name,email,totp_on,last_login,created_at FROM admins ORDER BY created_at"), c.env.DB.prepare("SELECT id_hash,browser,created_at,last_seen FROM admin_sessions WHERE admin_id=? AND expires_at>? ORDER BY last_seen DESC").bind(a.id, c.now)]);
    return { me: a.id, admins: x.results, sessions: s.results.map((r) => ({ browser: r.browser, created_at: r.created_at, last_seen: r.last_seen, current: r.id_hash === a.session })) };
  },
  async "admins.add"(c, a) {
    await confirmPassword(c, a);
    const e = email(c.data.email);
    if (await c.env.DB.prepare("SELECT 1 x FROM admins WHERE email=?").bind(e).first()) throw bad("That email already has an administrator account.");
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO admins(id,email,name,pw_salt,pw_hash,created_at) VALUES(?,?,?,?,?,?)").bind(newId(), e, str(c.data.name, 80, "Name", 1), saltOf(c.data.nextSalt), await hashPassword(c.env, c.data.next), c.now), adminLog(c, a, "admin_added", e)]);
    return {};
  },
  async "admins.remove"(c, a) {
    await confirmPassword(c, a);
    if (id(c.data.id) === a.id) throw bad("You cannot remove your own account.");
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM admins WHERE id=?").bind(c.data.id), adminLog(c, a, "admin_removed")]);
    return {};
  },
  async "admins.signout"(c, a) {
    await c.env.DB.prepare("DELETE FROM admin_sessions WHERE admin_id=? AND id_hash<>?").bind(a.id, a.session).run();
    return {};
  },
  /* ----- dashboard ----- */
  async dashboard(c) {
    const db = c.env.DB, now = c.now, month = colombo(now).slice(0, 7), since = now - 14 * DAY;
    const r = await db.batch([
      db.prepare("SELECT COUNT(*) docs, SUM(status='active') active FROM documents WHERE status<>'uploading'"),
      db.prepare("SELECT COUNT(*) all_, SUM(status='active') active FROM customers"),
      db.prepare("SELECT SUM(l.status='revoked') revoked, SUM(l.status='active' AND l.expires_at IS NOT NULL AND l.expires_at<=?1) expired, SUM(l.status='active' AND c.status='active' AND (l.expires_at IS NULL OR l.expires_at>?1)) active FROM links l JOIN customers c ON c.id=l.customer_id").bind(now),
      db.prepare("SELECT COUNT(*) views FROM views"),
      db.prepare("SELECT COALESCE(SUM(size),0) originals, COALESCE(SUM(image_bytes),0) images FROM document_versions"),
      db.prepare("SELECT pages,bytes FROM usage WHERE month=?").bind(month),
      db.prepare("SELECT d.id,d.title,v.pages,d.created_at FROM documents d JOIN document_versions v ON v.id=d.version_id ORDER BY d.created_at DESC LIMIT 5"),
      db.prepare("SELECT a.id,a.at,a.type,a.detail,c.name customer,c.code,d.title document FROM activity a LEFT JOIN customers c ON c.id=a.customer_id LEFT JOIN documents d ON d.id=a.document_id WHERE a.customer_id IS NOT NULL AND a.actor='customer' ORDER BY a.id DESC LIMIT 8"),
      db.prepare("SELECT date((started_at+19800000)/1000,'unixepoch') day, COUNT(*) n FROM views WHERE started_at>? GROUP BY day").bind(since),
      db.prepare(LINKS + " WHERE l.status='active' AND l.expires_at>?1 AND l.expires_at<?2 ORDER BY l.expires_at LIMIT 6").bind(now, now + 7 * DAY),
      db.prepare(`SELECT d.id,d.browser,d.os,d.reference,d.created_at,l.id link_id,l.ref,c.name customer,c.code FROM devices d JOIN links l ON l.id=d.link_id JOIN customers c ON c.id=l.customer_id WHERE d.status='pending' AND l.status='active' ORDER BY d.created_at LIMIT 20`)
    ]);
    const x = r.map((q) => q.results);
    return { documents: x[0][0].docs, activeDocuments: x[0][0].active || 0, customers: x[1][0].all_, activeCustomers: x[1][0].active || 0, links: { active: x[2][0].active || 0, expired: x[2][0].expired || 0, revoked: x[2][0].revoked || 0 }, views: x[3][0].views, storage: x[4][0], usage: x[5][0] || { pages: 0, bytes: 0 }, recentDocuments: x[6], activity: x[7], daily: x[8], expiring: withState(x[9], now), pending: x[10] };
  },
  async analytics(c) {
    const from = int(c.data.from, 0, 1e14, "Date"), to = int(c.data.to, 0, 1e14, "Date"), db = c.env.DB, W = "started_at>=?1 AND started_at<?2";
    const r = await db.batch([
      db.prepare(`SELECT date((started_at+19800000)/1000,'unixepoch') day, COUNT(*) views, COUNT(DISTINCT customer_id) customers, SUM(seconds) seconds FROM views WHERE ${W} GROUP BY day ORDER BY day`).bind(from, to),
      db.prepare(`SELECT d.title,COUNT(*) views,SUM(v.seconds) seconds,COUNT(DISTINCT v.customer_id) customers FROM views v JOIN documents d ON d.id=v.document_id WHERE v.${W.replace("AND ", "AND v.")} GROUP BY d.id ORDER BY views DESC LIMIT 10`).bind(from, to),
      db.prepare(`SELECT c.name,c.code,COUNT(*) views,SUM(v.seconds) seconds FROM views v JOIN customers c ON c.id=v.customer_id WHERE v.${W.replace("AND ", "AND v.")} GROUP BY c.id ORDER BY views DESC LIMIT 10`).bind(from, to),
      db.prepare(`SELECT CAST(strftime('%H',(started_at+19800000)/1000,'unixepoch') AS INTEGER) hour, COUNT(*) views FROM views WHERE ${W} GROUP BY hour`).bind(from, to),
      db.prepare("SELECT type,COUNT(*) n FROM activity WHERE at>=? AND at<? AND (type LIKE 'denied_%' OR type IN ('print_attempt','save_attempt','fast_reading','simultaneous')) GROUP BY type ORDER BY n DESC").bind(from, to),
      db.prepare(`SELECT COUNT(*) views,COUNT(DISTINCT customer_id) customers,COALESCE(SUM(seconds),0) seconds,COUNT(DISTINCT document_id) documents FROM views WHERE ${W}`).bind(from, to),
      db.prepare("SELECT month,pages,bytes FROM usage ORDER BY month DESC LIMIT 12")
    ]);
    return { daily: r[0].results, documents: r[1].results, customers: r[2].results, hours: r[3].results, blocked: r[4].results, total: r[5].results[0], usage: r[6].results.reverse() };
  },
  /* ----- categories ----- */
  async "categories.list"(c) {
    return { categories: (await c.env.DB.prepare("SELECT g.id,g.parent_id,g.name,g.sort,(SELECT COUNT(*) FROM documents d WHERE d.category_id=g.id) docs FROM categories g ORDER BY g.sort,g.name").all()).results };
  },
  async "categories.save"(c, a) {
    const name = str(c.data.name, 80, "Name", 1), parent = c.data.parent ? id(c.data.parent) : null, db = c.env.DB;
    if (c.data.id) {
      const me = id(c.data.id);
      for (let p = parent, i = 0; p && i < 50; i++) {
        if (p === me) throw bad("A category cannot be inside itself.");
        p = (await db.prepare("SELECT parent_id FROM categories WHERE id=?").bind(p).first())?.parent_id || null;
      }
      await db.prepare("UPDATE categories SET name=?,parent_id=? WHERE id=?").bind(name, parent, me).run();
      return { id: me };
    }
    const n = newId();
    await db.batch([db.prepare("INSERT INTO categories SELECT ?,?,?,COALESCE(MAX(sort),0)+1 FROM categories").bind(n, parent, name), adminLog(c, a, "category_added", name)]);
    return { id: n };
  },
  async "categories.order"(c) {
    await c.env.DB.prepare(`UPDATE categories SET sort=(SELECT j.key+1 FROM json_each(?1) j WHERE j.value=categories.id) WHERE id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(ids(c.data.ids))).run();
    return {};
  },
  async "categories.delete"(c, a) {
    const x = id(c.data.id);
    await c.env.DB.batch([c.env.DB.prepare("UPDATE categories SET parent_id=(SELECT parent_id FROM categories WHERE id=?1) WHERE parent_id=?1").bind(x), c.env.DB.prepare("DELETE FROM categories WHERE id=?").bind(x), adminLog(c, a, "category_deleted")]);
    return {};
  },
  /* ----- documents ----- */
  async "documents.list"(c) {
    const r = await c.env.DB.prepare(`SELECT d.id,d.title,d.description,d.category_id,d.status,d.created_at,d.updated_at,v.id version,v.number,v.pages,v.size,v.image_bytes,v.filename,(SELECT COUNT(*) FROM document_versions x WHERE x.document_id=d.id AND x.ready=1) versions,(SELECT COUNT(*) FROM views w WHERE w.document_id=d.id) views
      FROM documents d LEFT JOIN document_versions v ON v.id=d.version_id WHERE d.status<>'uploading' ORDER BY d.created_at DESC,d.title`).all();
    return { documents: r.results };
  },
  async "documents.check"(c) {
    const list = c.data.hashes;
    if (!Array.isArray(list) || list.length > 500 || list.some((h) => !/^[0-9a-f]{64}$/.test(h))) throw bad("The files could not be checked.");
    return { found: (await c.env.DB.prepare(`SELECT v.sha256,d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.ready=1 AND v.sha256 ${IN} GROUP BY v.sha256`).bind(JSON.stringify(list)).all()).results };
  },
  async "upload.begin"(c, a) {
    const d = c.data, db = c.env.DB, size = int(d.size, 100, MAX_PDF, "File size"), pages = int(d.pages, 1, 500, "Page count"), file = str(d.filename, 200, "File name", 1), hash = String(d.sha256);
    if (!/^[0-9a-f]{64}$/.test(hash)) throw bad("The file could not be checked.");
    const v = newId(), doc = d.replace ? id(d.replace) : newId(), publish = pick(d.publish, ["active", "draft", "inactive"], "Status");
    if (d.replace) {
      if (!await db.prepare("SELECT 1 x FROM documents WHERE id=?").bind(doc).first()) throw new HttpError(404, "not_found", "This document was not found.");
    } else if (!d.allowDuplicate) {
      const same = await db.prepare("SELECT d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.sha256=? AND v.ready=1").bind(hash).first();
      if (same) throw new HttpError(409, "duplicate", `This file is already uploaded as "${same.title}".`);
    }
    if (mode(c.env) === "drive" && !await driveLink(c.env)) throw new HttpError(409, "drive_missing", "Connect Google Drive first, in Storage Management.");
    const multi = await beginOriginal(c.env, v, size);
    await db.batch([
      ...d.replace ? [] : [db.prepare("INSERT INTO documents(id,title,description,category_id,status,created_at,updated_at) VALUES(?,?,?,?,'uploading',?,?)").bind(doc, str(d.title, 200, "Title", 1), str(d.description, 2e3, "Description"), d.category ? id(d.category) : null, c.now, c.now)],
      db.prepare("INSERT INTO document_versions(id,document_id,number,filename,sha256,size,pages,upload_id,publish,created_at) SELECT ?1,?2,COALESCE(MAX(number),0)+1,?3,?4,?5,?6,?7,?8,?9 FROM document_versions WHERE document_id=?2").bind(v, doc, file, hash, size, pages, multi, publish, c.now)
    ]);
    return { version: v, document: doc, partSize: partSize(c.env) };
  },
  async "upload.part"(c) {
    const v = await versionOf(c), P = partSize(c.env), part = int(c.data.part, 1, 200, "Part"), last = Math.ceil(v.size / P), raw = part < last ? P : v.size - P * (last - 1), b64 = mode(c.env) === "drive", want = b64 ? Math.ceil(raw / 3) * 4 : raw;
    if (part > last || c.bytes.length !== want) throw bad("This part of the file is not complete. Try again.");
    if (part === 1 && !new TextDecoder("latin1").decode(b64 ? start(c.bytes, 1024) : c.bytes.subarray(0, 1024)).includes("%PDF-")) throw bad("This file is not a PDF.");
    const etag = await savePart(c.env, v, part, c.bytes);
    await c.env.DB.prepare("INSERT OR REPLACE INTO upload_parts VALUES(?,?,?,?)").bind(v.id, part, etag, c.bytes.length).run();
    return {};
  },
  async "upload.page"(c) {
    const v = await versionOf(c), n = int(c.data.n, 0, v.pages, "Page");
    if (c.bytes.length > 6e6) throw bad("This page image is too large.");
    let s;
    try {
      s = inspect(mode(c.env) === "drive" ? start(c.bytes, 16384) : c.bytes);
    } catch {
      throw bad("This page image is not valid.");
    }
    if (s.width < 40 || s.height < 40 || s.width * s.height > 9e6) throw bad("This page has an unusual size.");
    if (!n && c.bytes.length > 9e4) throw bad("This cover is too large.");
    await savePage(c.env, v.id, n, c.bytes);
    if (n) await c.env.DB.prepare("INSERT OR REPLACE INTO document_pages VALUES(?,?,?,?,?)").bind(v.id, n, s.width, s.height, mode(c.env) === "drive" ? Math.floor(c.bytes.length * 0.75) : c.bytes.length).run();
    return {};
  },
  async "upload.finish"(c, a) {
    const v = await versionOf(c), db = c.env.DB, last = Math.ceil(v.size / partSize(c.env));
    const [p, parts] = await db.batch([db.prepare("SELECT COUNT(*) n,SUM(bytes) bytes FROM document_pages WHERE version_id=?").bind(v.id), db.prepare("SELECT part,etag,size FROM upload_parts WHERE version_id=? ORDER BY part").bind(v.id)]);
    if (p.results[0].n !== v.pages || parts.results.length !== last || !await hasThumb(c.env, v.id)) throw new HttpError(409, "incomplete", "Some parts are missing. Press Retry.");
    await finishOriginal(c.env, v, parts.results);
    await db.batch([
      db.prepare("UPDATE document_versions SET ready=1,upload_id=NULL,image_bytes=? WHERE id=?").bind(p.results[0].bytes, v.id),
      db.prepare("UPDATE documents SET version_id=?,status=CASE WHEN status='uploading' THEN ? ELSE status END,updated_at=? WHERE id=?").bind(v.id, v.publish, c.now, v.document_id),
      db.prepare("DELETE FROM upload_parts WHERE version_id=?").bind(v.id),
      adminLog(c, a, v.number > 1 ? "document_replaced" : "document_uploaded", v.filename, { document: v.document_id })
    ]);
    return { document: v.document_id };
  },
  async "upload.cancel"(c) {
    const v = await versionOf(c);
    await forgetFiles(c.env, [v]);
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM document_versions WHERE id=?").bind(v.id), c.env.DB.prepare("DELETE FROM documents WHERE id=? AND status='uploading'").bind(v.document_id)]);
    return {};
  },
  async "documents.update"(c, a) {
    const list = ids(c.data.ids), d = c.data, sets = [], vals = [];
    if (d.title !== void 0 && list.length === 1) {
      sets.push("title=?");
      vals.push(str(d.title, 200, "Title", 1));
    }
    if (d.description !== void 0 && list.length === 1) {
      sets.push("description=?");
      vals.push(str(d.description, 2e3, "Description"));
    }
    if (d.category !== void 0) {
      sets.push("category_id=?");
      vals.push(d.category ? id(d.category) : null);
    }
    if (d.status !== void 0) {
      sets.push("status=?");
      vals.push(pick(d.status, ["draft", "active", "inactive", "archived"], "Status"));
    }
    if (!sets.length || !list.length) return {};
    await c.env.DB.batch([c.env.DB.prepare(`UPDATE documents SET ${sets.join(",")},updated_at=? WHERE status<>'uploading' AND id ${IN}`).bind(...vals, c.now, JSON.stringify(list)), adminLog(c, a, "document_edited", `${list.length} document(s)${d.status ? ": " + d.status : ""}`, { document: list.length === 1 ? list[0] : null })]);
    return {};
  },
  async "documents.delete"(c, a) {
    const list = ids(c.data.ids, 10), v = await c.env.DB.prepare(`SELECT id,pages,upload_id,ready FROM document_versions WHERE document_id ${IN}`).bind(JSON.stringify(list)).all();
    await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM documents WHERE id ${IN}`).bind(JSON.stringify(list)), adminLog(c, a, "document_deleted", `${list.length} document(s)`)]);
    await forgetFiles(c.env, v.results);
    c.ctx.waitUntil(sweepDrive(c.env).catch(() => {
    }));
    return {};
  },
  async "versions.list"(c) {
    return { versions: (await c.env.DB.prepare("SELECT v.id,v.number,v.filename,v.size,v.pages,v.created_at,(d.version_id=v.id) current FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.document_id=? AND v.ready=1 ORDER BY v.number DESC").bind(id(c.data.document)).all()).results };
  },
  async "versions.use"(c, a) {
    const r = await c.env.DB.prepare("UPDATE documents SET version_id=?1,updated_at=?2 WHERE id=(SELECT document_id FROM document_versions WHERE id=?1 AND ready=1) RETURNING id").bind(id(c.data.version), c.now).first();
    if (!r) throw new HttpError(404, "not_found", "This version was not found.");
    await adminLog(c, a, "version_changed", "", { document: r.id }).run();
    return {};
  },
  async "versions.delete"(c, a) {
    const v = await c.env.DB.prepare("SELECT v.* FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=? AND d.version_id<>v.id").bind(id(c.data.version)).first();
    if (!v) throw bad("The version in use cannot be deleted.");
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM document_versions WHERE id=?").bind(v.id), adminLog(c, a, "version_deleted", "Version " + v.number, { document: v.document_id })]);
    await forgetFiles(c.env, [v]);
    c.ctx.waitUntil(sweepDrive(c.env).catch(() => {
    }));
    return {};
  },
  async "documents.image"(c) {
    return cleanPage(c.env, id(c.data.version), int(c.data.n, 0, 500, "Page"));
  },
  async "documents.original"(c, a) {
    const v = await c.env.DB.prepare("SELECT id,document_id FROM document_versions WHERE id=? AND ready=1").bind(id(c.data.version)).first(), part = int(c.data.part ?? 0, 0, 200, "Part");
    if (!v) throw new HttpError(404, "not_found", "The original file is missing.");
    if (!part) await adminLog(c, a, "original_downloaded", "", { document: v.document_id }).run();
    return original(c.env, v.id, part);
  },
  /* ----- packages ----- */
  async "packages.list"(c) {
    const [p, d] = await c.env.DB.batch([c.env.DB.prepare("SELECT p.*,(SELECT COUNT(*) FROM link_packages l WHERE l.package_id=p.id) links FROM packages p ORDER BY p.created_at DESC"), c.env.DB.prepare("SELECT package_id,document_id FROM package_documents ORDER BY sort")]);
    const by = {};
    for (const x of d.results) (by[x.package_id] ||= []).push(x.document_id);
    return { packages: p.results.map((x) => ({ ...x, documents: by[x.id] || [] })) };
  },
  async "packages.save"(c, a) {
    const d = c.data, db = c.env.DB, name = str(d.name, 120, "Package name", 1), docs = ids(d.documents), p = d.id ? id(d.id) : newId(), exp = d.expiresAt ? int(d.expiresAt, 0, 1e14, "Expiry date") : null, desc = str(d.description, 1e3, "Description"), st = pick(d.status || "active", ["active", "revoked"], "Status");
    await db.batch([
      db.prepare("INSERT INTO packages(id,name,description,status,expires_at,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6) ON CONFLICT(id) DO UPDATE SET name=?2,description=?3,status=?4,expires_at=?5,updated_at=?6").bind(p, name, desc, st, exp, c.now),
      db.prepare("DELETE FROM package_documents WHERE package_id=?").bind(p),
      db.prepare(`INSERT INTO package_documents SELECT ?1,d.id,j.key FROM json_each(?2) j JOIN documents d ON d.id=j.value`).bind(p, JSON.stringify(docs)),
      adminLog(c, a, d.id ? "package_edited" : "package_created", `${name}: ${docs.length} document(s)`)
    ]);
    return { id: p };
  },
  async "packages.add"(c, a) {
    const p = id(c.data.id);
    await c.env.DB.batch([c.env.DB.prepare(`INSERT OR IGNORE INTO package_documents SELECT ?1,d.id,1000+j.key FROM json_each(?2) j JOIN documents d ON d.id=j.value WHERE EXISTS(SELECT 1 FROM packages WHERE id=?1)`).bind(p, JSON.stringify(ids(c.data.documents))), adminLog(c, a, "package_edited", `Added ${c.data.documents.length} document(s)`)]);
    return {};
  },
  async "packages.status"(c, a) {
    const s = pick(c.data.status, ["active", "revoked"], "Status");
    await c.env.DB.batch([c.env.DB.prepare("UPDATE packages SET status=?,updated_at=? WHERE id=?").bind(s, c.now, id(c.data.id)), adminLog(c, a, "package_" + s)]);
    return {};
  },
  async "packages.delete"(c, a) {
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM packages WHERE id=?").bind(id(c.data.id)), adminLog(c, a, "package_deleted")]);
    return {};
  },
  /* ----- customers and payments ----- */
  async "customers.list"(c) {
    return { customers: (await c.env.DB.prepare(`SELECT c.*,(SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.customer_id=c.id) paid,(SELECT COUNT(*) FROM links l WHERE l.customer_id=c.id) links,(SELECT COUNT(*) FROM views v WHERE v.customer_id=c.id) views,
      (SELECT COUNT(DISTINCT a.document_id) FROM link_access a JOIN links l ON l.id=a.link_id WHERE l.customer_id=c.id AND l.status='active') docs,(SELECT group_concat(DISTINCT p.name) FROM links l JOIN link_packages lp ON lp.link_id=l.id JOIN packages p ON p.id=lp.package_id WHERE l.customer_id=c.id) packages,
      (SELECT MAX(COALESCE(l.expires_at,9e15)) FROM links l WHERE l.customer_id=c.id AND l.status='active') expires_at,(SELECT MAX(last_active_at) FROM links l WHERE l.customer_id=c.id) last_active FROM customers c ORDER BY c.created_at DESC,c.code DESC`).all()).results };
  },
  async "customers.save"(c, a) {
    if (!c.data.id) {
      const r = await addCustomer(c, c.data);
      await adminLog(c, a, "customer_added", r.name, { customer: r.id }).run();
      return r;
    }
    const f = customerFields(c.data), x = id(c.data.id);
    await c.env.DB.batch([c.env.DB.prepare("UPDATE customers SET name=?,email=?,whatsapp=?,payment_status=?,notes=? WHERE id=?").bind(f.name, f.email, f.whatsapp, f.payment, f.notes, x), adminLog(c, a, "customer_edited", f.name, { customer: x })]);
    return { id: x };
  },
  async "customers.import"(c, a) {
    const rows = c.data.rows;
    if (!Array.isArray(rows) || rows.length > 10) throw bad("Import up to 10 customers at a time.");
    const errors = [];
    let n = 0;
    for (const [i, r] of rows.entries()) try {
      await addCustomer(c, r || {});
      n++;
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      errors.push(`Row ${i + 1}: ${e.message}`);
    }
    await adminLog(c, a, "customers_imported", n + " customer(s)").run();
    return { added: n, errors };
  },
  async "customers.status"(c, a) {
    const s = pick(c.data.status, ["active", "suspended"], "Status"), x = id(c.data.id);
    await c.env.DB.batch([c.env.DB.prepare("UPDATE customers SET status=? WHERE id=?").bind(s, x), ...s === "suspended" ? [c.env.DB.prepare("DELETE FROM sessions WHERE link_id IN (SELECT id FROM links WHERE customer_id=?)").bind(x)] : [], adminLog(c, a, "customer_" + s, "", { customer: x })]);
    return {};
  },
  async "customers.delete"(c, a) {
    const x = id(c.data.id), r = await c.env.DB.prepare("SELECT name,code FROM customers WHERE id=?").bind(x).first();
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM views WHERE customer_id=?").bind(x), c.env.DB.prepare("UPDATE activity SET customer_id=NULL WHERE customer_id=?").bind(x), c.env.DB.prepare("DELETE FROM customers WHERE id=?").bind(x), adminLog(c, a, "customer_deleted", r ? r.code : "")]);
    return {};
  },
  async "payments.list"(c) {
    return { payments: (await c.env.DB.prepare("SELECT p.*,c.name customer,c.code,c.payment_status FROM payments p JOIN customers c ON c.id=p.customer_id ORDER BY p.paid_at DESC").all()).results };
  },
  async "payments.save"(c, a) {
    const d = c.data, x = id(d.customer), amount = int(d.amount, 1, 1e8, "Amount");
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO payments SELECT ?,id,?,?,?,? FROM customers WHERE id=?").bind(newId(), amount, str(d.method, 60, "Method"), str(d.note, 300, "Note"), int(d.paidAt ?? c.now, 0, c.now + DAY, "Date"), x),
      ...d.status ? [c.env.DB.prepare("UPDATE customers SET payment_status=? WHERE id=?").bind(pick(d.status, ["unpaid", "partial", "paid", "free"], "Payment status"), x)] : [],
      adminLog(c, a, "payment_added", "Rs. " + amount, { customer: x })
    ]);
    return {};
  },
  async "payments.delete"(c, a) {
    const r = await c.env.DB.prepare("DELETE FROM payments WHERE id=? RETURNING amount,customer_id").bind(id(c.data.id)).first();
    if (r) await adminLog(c, a, "payment_deleted", "Rs. " + r.amount, { customer: r.customer_id }).run();
    return {};
  },
  /* ----- links and browsers ----- */
  async "links.list"(c) {
    return { links: withState((await c.env.DB.prepare(LINKS + " ORDER BY l.created_at DESC").all()).results, c.now) };
  },
  async "links.get"(c) {
    const l = await oneLink(c, id(c.data.id)), db = c.env.DB;
    const r = await db.batch([
      db.prepare("SELECT package_id x FROM link_packages WHERE link_id=?").bind(l.id),
      db.prepare("SELECT document_id x FROM link_documents WHERE link_id=?").bind(l.id),
      db.prepare("SELECT document_id x FROM link_excluded WHERE link_id=?").bind(l.id),
      db.prepare("SELECT d.id,d.status,d.browser,d.os,d.reference,d.created_at,d.activated_at,d.last_active_at,d.rekeyed_at,(SELECT COUNT(*) FROM sessions s WHERE s.device_id=d.id AND s.expires_at>?2 AND s.last_seen>?2-7200000) sessions FROM devices d WHERE d.link_id=?1 ORDER BY d.created_at DESC LIMIT 50").bind(l.id, c.now)
    ]);
    const x = r.map((q) => q.results.map((y) => y.x));
    return { link: l, packages: x[0], documents: x[1], excluded: x[2], devices: r[3].results };
  },
  async "links.create"(c, a) {
    const f = linkFields(c), db = c.env.DB;
    let who = c.data.customer ? id(c.data.customer) : "";
    if (!ids(c.data.documents).length && !ids(c.data.packages).length) throw bad("Choose at least one document or package.");
    if (who) {
      if (!await db.prepare("SELECT 1 x FROM customers WHERE id=?").bind(who).first()) throw bad("Choose a customer.");
    } else who = (await addCustomer(c, c.data.newCustomer || {})).id;
    const token = secret(), l = newId(), ref = shortCode(4) + "-" + shortCode(4), exp = f.fixed ?? (f.duration && f.from === "creation" ? c.now + f.duration : null);
    await db.batch([db.prepare("INSERT INTO links(id,ref,customer_id,token_hash,token_enc,title,mode,max_devices,max_views,expires_from,duration,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(l, ref, who, await sha(token), await seal(c.env, token), f.title, f.mode, f.devices, f.views, f.from, f.duration, exp, c.now), ...linkSets(c.env, l, c), adminLog(c, a, "link_created", "Link " + ref, { customer: who, link: l })]);
    return { link: await oneLink(c, l), token };
  },
  async "links.update"(c, a) {
    const l = await oneLink(c, id(c.data.id)), f = linkFields(c), db = c.env.DB;
    let exp = l.expires_at;
    if (c.data.changeExpiry) exp = f.fixed ?? (f.duration == null ? null : f.from === "activation" ? l.first_activated_at ? l.first_activated_at + f.duration : null : c.now + f.duration);
    await db.batch([db.prepare("UPDATE links SET title=?,mode=?,max_devices=?,max_views=?,expires_at=?" + (c.data.changeExpiry ? ",duration=?,expires_from=?" : "") + " WHERE id=?").bind(f.title, f.mode, f.devices, f.views, exp, ...c.data.changeExpiry ? [f.duration, f.from] : [], l.id), ...linkSets(c.env, l.id, c), adminLog(c, a, "link_edited", "Link " + l.ref, { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id) };
  },
  async "links.token"(c) {
    const r = await c.env.DB.prepare("SELECT token_enc FROM links WHERE id=?").bind(id(c.data.id)).first(), t = r && await open(c.env, r.token_enc);
    if (!t) throw new HttpError(410, "token_lost", "The original link cannot be read any more. Use Reissue link to make a new one.");
    return { token: t, link: await oneLink(c, c.data.id) };
  },
  async "links.reissue"(c, a) {
    const l = await oneLink(c, id(c.data.id)), token = secret(), keep = c.data.keepBrowsers === true, db = c.env.DB;
    await db.batch([db.prepare("UPDATE links SET token_hash=?,token_enc=? WHERE id=?").bind(await sha(token), await seal(c.env, token), l.id), ...keep ? [] : [db.prepare("UPDATE devices SET status='removed',secret_hash=NULL WHERE link_id=?").bind(l.id), endSessions(c.env, l.id)], adminLog(c, a, "link_reissued", "Link " + l.ref, { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id), token };
  },
  async "links.status"(c, a) {
    const l = await oneLink(c, id(c.data.id)), s = pick(c.data.status, ["active", "suspended", "revoked"], "Status");
    await c.env.DB.batch([c.env.DB.prepare("UPDATE links SET status=? WHERE id=?").bind(s, l.id), ...s === "active" ? [] : [endSessions(c.env, l.id)], adminLog(c, a, "link_" + s, "Link " + l.ref, { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id) };
  },
  async "links.extend"(c, a) {
    const l = await oneLink(c, id(c.data.id)), exp = c.data.until === null ? null : c.data.until != null ? int(c.data.until, c.now, c.now + 50 * 366 * DAY, "Expiry date") : Math.max(c.now, l.expires_at || c.now) + int(c.data.add, 6e4, 10 * 366 * DAY, "Extra time");
    await c.env.DB.batch([c.env.DB.prepare("UPDATE links SET expires_at=?1,duration=CASE WHEN ?1 IS NULL THEN NULL ELSE duration END WHERE id=?2").bind(exp, l.id), adminLog(c, a, "link_extended", exp ? "Until " + colombo(exp) : "Lifetime", { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id) };
  },
  async "links.reset"(c, a) {
    const l = await oneLink(c, id(c.data.id));
    await c.env.DB.batch([c.env.DB.prepare("UPDATE devices SET status='removed',secret_hash=NULL WHERE link_id=? AND status<>'removed'").bind(l.id), endSessions(c.env, l.id), adminLog(c, a, "browsers_reset", "Link " + l.ref, { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id) };
  },
  async "links.signout"(c, a) {
    const l = await oneLink(c, id(c.data.id));
    await c.env.DB.batch([endSessions(c.env, l.id), adminLog(c, a, "sessions_ended", "Link " + l.ref, { customer: l.customer_id, link: l.id })]);
    return {};
  },
  async "links.delete"(c, a) {
    const l = await oneLink(c, id(c.data.id));
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM links WHERE id=?").bind(l.id), adminLog(c, a, "link_deleted", "Link " + l.ref, { customer: l.customer_id })]);
    return {};
  },
  async "devices.list"(c) {
    return { devices: (await c.env.DB.prepare(`SELECT d.id,d.status,d.browser,d.os,d.reference,d.created_at,d.activated_at,d.last_active_at,l.id link_id,l.ref,l.title,cu.name customer,cu.code,(SELECT COUNT(*) FROM sessions s WHERE s.device_id=d.id AND s.expires_at>?1 AND s.last_seen>?1-7200000) sessions
      FROM devices d JOIN links l ON l.id=d.link_id JOIN customers cu ON cu.id=l.customer_id WHERE d.status<>'removed' ORDER BY d.status='pending' DESC,d.last_active_at DESC LIMIT 1000`).bind(c.now).all()).results };
  },
  async "devices.approve"(c, a) {
    const d = await c.env.DB.prepare("SELECT id,link_id,browser,os,reference FROM devices WHERE id=?").bind(id(c.data.id)).first();
    if (!d) throw new HttpError(404, "not_found", "This browser was not found.");
    const r = await c.env.DB.prepare("UPDATE devices SET status='active',activated_at=?1,last_active_at=?1 WHERE id=?2 AND status IN ('pending','rejected') AND (SELECT max_devices=0 OR (SELECT COUNT(*) FROM devices x WHERE x.link_id=l.id AND x.status='active')<l.max_devices FROM links l WHERE l.id=?3)").bind(c.now, d.id, d.link_id).run();
    if (r.meta.changes !== 1) throw new HttpError(409, "full", "This link already has its maximum number of browsers. Reset or remove one first.");
    const l = await oneLink(c, d.link_id);
    await c.env.DB.batch([markActivated(c.env, d.link_id, c.now), adminLog(c, a, "browser_approved", `${d.browser} on ${d.os}, reference ${d.reference}`, { customer: l.customer_id, link: l.id })]);
    return {};
  },
  async "devices.reject"(c, a) {
    const r = await c.env.DB.prepare("UPDATE devices SET status='rejected' WHERE id=? AND status='pending' RETURNING link_id,reference").bind(id(c.data.id)).first();
    if (r) await adminLog(c, a, "browser_rejected", "Reference " + r.reference, { link: r.link_id }).run();
    return {};
  },
  async "devices.remove"(c, a) {
    const x = id(c.data.id), r = await c.env.DB.prepare("UPDATE devices SET status='removed',secret_hash=NULL WHERE id=? RETURNING link_id,browser,os").bind(x).first();
    await c.env.DB.prepare("DELETE FROM sessions WHERE device_id=?").bind(x).run();
    if (r) await adminLog(c, a, "browser_removed", `${r.browser} on ${r.os}`, { link: r.link_id }).run();
    return {};
  },
  /* ----- activity ----- */
  async "activity.list"(c) {
    const d = c.data, w = ["a.at>=? AND a.at<?"], v = [int(d.from ?? 0, 0, 1e14, "Date"), int(d.to ?? 1e14, 0, 1e14, "Date")];
    if (d.customer) {
      w.push("a.customer_id=?");
      v.push(id(d.customer));
    }
    if (d.link) {
      w.push("a.link_id=?");
      v.push(id(d.link));
    }
    if (d.group) w.push({ denied: "(a.type LIKE 'denied_%' OR a.type IN ('fast_reading','simultaneous','print_attempt','save_attempt'))", reading: "a.type IN ('open','session','activated','activation_requested','browser_restored')", admin: "a.actor<>'customer'" }[pick(d.group, ["denied", "reading", "admin"])]);
    if (d.search) {
      w.push("instr(lower(a.detail||'|'||COALESCE(c.name,'')||'|'||COALESCE(c.code,'')||'|'||COALESCE(d.title,'')||'|'||COALESCE(l.ref,'')),lower(?))>0");
      v.push(str(d.search, 80));
    }
    if (d.before) {
      w.push("a.id<?");
      v.push(int(d.before, 1, 1e15));
    }
    return { rows: (await c.env.DB.prepare(`SELECT a.id,a.at,a.type,a.actor,a.detail,a.customer_id,c.name customer,c.code,d.title document,l.ref,v.browser,v.os FROM activity a LEFT JOIN customers c ON c.id=a.customer_id LEFT JOIN documents d ON d.id=a.document_id LEFT JOIN links l ON l.id=a.link_id LEFT JOIN devices v ON v.id=a.device_id WHERE ${w.join(" AND ")} ORDER BY a.id DESC LIMIT ${int(d.limit ?? 100, 1, 1e3)}`).bind(...v).all()).results };
  },
  async "views.list"(c) {
    return { views: (await c.env.DB.prepare("SELECT v.code,v.started_at,v.last_seen,v.seconds,v.last_page,d.title,dv.pages,x.browser,x.os FROM views v JOIN documents d ON d.id=v.document_id LEFT JOIN document_versions dv ON dv.id=d.version_id LEFT JOIN devices x ON x.id=v.device_id WHERE v.customer_id=? ORDER BY v.started_at DESC LIMIT 200").bind(id(c.data.customer)).all()).results };
  },
  /* ----- settings, storage and backup ----- */
  async "settings.save"(c, a) {
    const k = pick(c.data.key, ["general", "security", "watermark"]), d = c.data.value || {};
    let v;
    if (k === "watermark") v = watermark(d);
    else if (k === "security") v = { perMinute: int(d.perMinute, 10, 600, "Pages a minute"), perHour: int(d.perHour, 50, 2e4, "Pages an hour"), perDay: int(d.perDay, 100, 1e5, "Pages a day"), sessionHours: int(d.sessionHours, 1, 168, "Session length"), adminHours: int(d.adminHours, 1, 168, "Admin session length"), logDays: int(d.logDays, 7, 1095, "Days to keep the log"), hideOnBlur: d.hideOnBlur === true, allowRestore: d.allowRestore === true };
    else v = { brand: str(d.brand, 40, "Brand name", 1), whatsapp: phone(d.whatsapp), welcome: str(d.welcome, 600, "Welcome message", 1), template: str(d.template, 2e3, "WhatsApp message", 1), duration: d.duration == null ? null : int(d.duration, 6e4, 50 * 366 * DAY, "Access time"), devices: int(d.devices, 0, 20, "Browser limit"), mode: pick(d.mode, ["auto", "approval"]), expiresFrom: pick(d.expiresFrom, ["creation", "activation"]) };
    if (k === "general" && !v.template.includes("{link}")) throw bad("The WhatsApp message must contain {link}.");
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2").bind(k, JSON.stringify(v)), adminLog(c, a, "settings_changed", k)]);
    forgetSettings();
    return { settings: await settings(c.env, true) };
  },
  async "strips.save"(c) {
    const w = int(c.data.w, 1, 3e3), h = int(c.data.h, 1, 80), b = atob(str(c.data.data, 4e5));
    if (b.length !== w * h) throw bad("The name image is not valid.");
    await c.env.DB.prepare("INSERT OR REPLACE INTO strips VALUES(?,?,?,?)").bind(str(c.data.text, 120, "Text", 1), w, h, btoa(b)).run();
    return {};
  },
  async "strips.missing"(c) {
    const t = c.data.texts;
    if (!Array.isArray(t) || t.length > 1e3 || t.some((x) => typeof x !== "string")) throw bad("Damaged request.");
    const have = new Set((await c.env.DB.prepare(`SELECT text FROM strips WHERE text ${IN}`).bind(JSON.stringify(t)).all()).results.map((r) => r.text));
    return { missing: t.filter((x) => !have.has(x)) };
  },
  async storage(c) {
    const r = await c.env.DB.batch([
      c.env.DB.prepare("SELECT COUNT(*) files,COALESCE(SUM(size),0) originals,COALESCE(SUM(image_bytes),0) images,COALESCE(SUM(pages),0) pages FROM document_versions WHERE ready=1"),
      c.env.DB.prepare("SELECT COALESCE(SUM(v.size+v.image_bytes),0) bytes,COUNT(*) n FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.ready=1 AND d.version_id<>v.id"),
      c.env.DB.prepare("SELECT COUNT(*) n FROM document_versions WHERE ready=0"),
      c.env.DB.prepare("SELECT month,pages,bytes FROM usage ORDER BY month DESC LIMIT 12"),
      c.env.DB.prepare("SELECT d.title,v.size,v.image_bytes,v.pages FROM documents d JOIN document_versions v ON v.document_id=d.id AND v.ready=1 ORDER BY v.size+v.image_bytes DESC LIMIT 10")
    ]);
    return { total: r[0].results[0], old: r[1].results[0], unfinished: r[2].results[0].n, usage: r[3].results, largest: r[4].results };
  },
  /* Connects the owner's Google Drive script. The key is stored encrypted. */
  async "drive.connect"(c, a) {
    const url = str(c.data.url, 400, "Web app address", 1), key = str(c.data.key, 200, "Connection key", 20);
    if (!SCRIPT_URL.test(url)) throw bad("The address must start with https://script.google.com/macros/s/ and end with /exec");
    const r = await driveJson(c.env, { op: "info" }, void 0, { url, key });
    await saveDriveLink(c.env, { url, key });
    await adminLog(c, a, "drive_connected").run();
    return { used: r.used, limit: r.limit };
  },
  async "drive.info"(c) {
    if (mode(c.env) !== "drive" || !await driveLink(c.env)) return { connected: false };
    const r = await driveJson(c.env, { op: "info" });
    return { connected: true, used: r.used, limit: r.limit, waiting: (await c.env.DB.prepare("SELECT COUNT(*) n FROM drive_files WHERE gone=1").first()).n };
  },
  async "storage.clean"(c, a) {
    const n = await clean(c.env, c.now, c.data.cursor);
    if (!n.cursor) await adminLog(c, a, "storage_cleaned").run();
    return n;
  },
  async "backup.tables"(c, a) {
    await confirmPassword(c, a);
    await adminLog(c, a, "backup_made").run();
    return { tables: BACKUP_TABLES, version: 1 };
  },
  async "backup.read"(c) {
    const t = pick(c.data.table, BACKUP_TABLES, "Table");
    return { rows: (await c.env.DB.prepare(`SELECT * FROM "${t}" LIMIT ? OFFSET ?`).bind(t === "thumbs" ? 40 : 500, int(c.data.offset, 0, 1e9)).all()).results };
  },
  async "backup.clear"(c, a) {
    await confirmPassword(c, a);
    await c.env.DB.batch([...[...BACKUP_TABLES].reverse().map((t) => c.env.DB.prepare(`DELETE FROM "${t}"`)), adminLog(c, a, "restore_started")]);
    forgetSettings();
    return {};
  },
  async "backup.write"(c) {
    const t = pick(c.data.table, BACKUP_TABLES, "Table"), rows = c.data.rows;
    if (!Array.isArray(rows) || rows.length > 100) throw bad("The backup file is not valid.");
    const cols = new Set((await c.env.DB.prepare(`SELECT name FROM pragma_table_info('${t}')`).all()).results.map((r) => r.name));
    if (!rows.length) return {};
    const k = Object.keys(rows[0] || {});
    if (!k.length || rows.some((r) => !r || Object.keys(r).length !== k.length || k.some((x) => !cols.has(x) || !Object.hasOwn(r, x) || r[x] !== null && typeof r[x] !== "string" && typeof r[x] !== "number"))) throw bad("The backup file is not valid.");
    await c.env.DB.prepare(`INSERT OR REPLACE INTO "${t}"(${k.map((x) => `"${x}"`).join(",")}) SELECT ${k.map((x) => `json_extract(value,'$.${x}')`).join(",")} FROM json_each(?)`).bind(JSON.stringify(rows)).run();
    forgetSettings();
    return {};
  }
};
async function clean(env, now, cursor) {
  if (!cursor) {
    const old = (await env.DB.prepare("SELECT * FROM document_versions WHERE ready=0 AND created_at<? LIMIT 8").bind(now - DAY).all()).results;
    await forgetFiles(env, old);
    for (const v of old) await env.DB.batch([env.DB.prepare("DELETE FROM document_versions WHERE id=?").bind(v.id), env.DB.prepare("DELETE FROM documents WHERE id=? AND status='uploading'").bind(v.document_id)]);
  }
  return orphans(env, cursor);
}

// backend/src/money.ts
var DAY2 = 864e5;
var MAX = 1e8;
var KINDS = ["tutes", "design", "typing", "social", "other"];
var log2 = (c, a, type, detail) => logStmt(c.env, c.now, { type, actor: a.name, detail });
var PAID = "(SELECT COALESCE(SUM(p.amount),0) FROM bill_payments p WHERE p.bill_id=b.id)";
var when = (v, c, name) => int(v ?? c.now, 0, c.now + 5 * 366 * DAY2, name);
var past = (v, c, name) => int(v ?? c.now, 0, c.now + DAY2, name);
var SETUP = { name: "Aura Studio", line: "", phone: "074 367 9781", email: "", bank: "", footer: "Thank you for choosing Aura Studio." };
async function setup(c) {
  const r = (await c.env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('bill','typing')").all()).results, get = (k) => {
    const x = r.find((v) => v.key === k);
    return x ? JSON.parse(x.value) : {};
  };
  return { ...SETUP, ...get("bill"), rates: get("typing") };
}
async function oneBill(c, x) {
  const [b, p] = await c.env.DB.batch([c.env.DB.prepare(`SELECT b.*,${PAID} paid FROM bills b WHERE b.id=?`).bind(x), c.env.DB.prepare("SELECT * FROM bill_payments WHERE bill_id=? ORDER BY paid_at,rowid").bind(x)]);
  if (!b.results.length) throw new HttpError(404, "not_found", "This bill was not found.");
  return { bill: b.results[0], payments: p.results };
}
function lines2(v) {
  if (!Array.isArray(v) || !v.length || v.length > 40) throw bad("Add at least one line, and not more than 40.");
  const list = v.map((x) => ({ d: str(x?.d, 200, "Description", 1), q: int(x?.q, 1, 1e5, "Quantity"), p: int(x?.p, 0, MAX, "Price") })), sum = list.reduce((s, x) => s + x.q * x.p, 0);
  if (sum > MAX) throw bad("The total is too large.");
  return { list, sum };
}
function work(c) {
  const d = c.data, { list, sum } = lines2(d.items), discount = int(d.discount ?? 0, 0, MAX, "Discount"), total = sum - discount;
  if (total < 0) throw bad("The discount is larger than the total.");
  return { name: str(d.name, 120, "Customer name", 1), wa: phone(d.whatsapp), kind: pick(d.kind, KINDS, "Kind of work"), items: JSON.stringify(list), discount, total, note: str(d.note, 500, "Note") };
}
var nextNo = async (c, key, head) => head + String((await c.env.DB.prepare("INSERT INTO counters VALUES(?,1) ON CONFLICT(name) DO UPDATE SET value=value+1 RETURNING value").bind(key).first()).value).padStart(4, "0");
async function billFrom(c, a, x, s, items, issued, due, also) {
  const db = c.env.DB, there = () => db.prepare("SELECT 1 x FROM bills WHERE id=?").bind(x).first();
  if (await there()) {
    await db.batch(also);
    return oneBill(c, x);
  }
  const number = await nextNo(c, "bill", "INV-");
  try {
    await db.batch([db.prepare("INSERT INTO bills(id,number,name,whatsapp,kind,items,discount,total,issued_at,due_at,note,void,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,0,?)").bind(x, number, s.name, s.whatsapp, s.kind, items, s.discount, s.total, issued, due, s.note, c.now), ...also, log2(c, a, "bill_added", `${number}, ${s.name}, Rs. ${s.total}`)]);
  } catch (e) {
    if (!await there()) throw e;
  }
  return oneBill(c, x);
}
var NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var ym = (v) => {
  const s = str(v, 7, "Month", 7);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(s)) throw bad("Month is not valid.");
  return s;
};
var after = (m) => {
  const y = +m.slice(0, 4), n = +m.slice(5);
  return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`;
};
async function one(c, table) {
  const r = await c.env.DB.prepare(`SELECT * FROM ${table} WHERE id=?`).bind(id(c.data.id)).first();
  if (!r) throw new HttpError(404, "not_found", table === "quotes" ? "This quotation was not found." : "This monthly bill was not found.");
  return r;
}
var money = {
  /* Everything for one period, together with every bill that is not fully paid yet. */
  async "money.list"(c) {
    const f = int(c.data.from, 0, 1e14, "Date"), t = int(c.data.to, 0, 1e14, "Date"), db = c.env.DB;
    const some = `SELECT b.id FROM bills b WHERE (b.issued_at>=?1 AND b.issued_at<?2) OR (b.void=0 AND b.total>${PAID}) UNION SELECT q.bill_id FROM bill_payments q WHERE q.paid_at>=?1 AND q.paid_at<?2`;
    const r = await db.batch([
      db.prepare(`SELECT b.*,${PAID} paid FROM bills b WHERE b.id IN (${some}) ORDER BY b.issued_at DESC,b.number DESC`).bind(f, t),
      db.prepare(`SELECT * FROM bill_payments WHERE bill_id IN (${some}) ORDER BY paid_at,rowid`).bind(f, t),
      db.prepare("SELECT * FROM expenses WHERE spent_at>=? AND spent_at<? ORDER BY spent_at DESC,id").bind(f, t),
      db.prepare("SELECT p.id,p.amount,p.method,p.note,p.paid_at,c.name FROM payments p JOIN customers c ON c.id=p.customer_id WHERE p.paid_at>=? AND p.paid_at<? ORDER BY p.paid_at").bind(f, t),
      db.prepare("SELECT MIN(t) t FROM (SELECT MIN(issued_at) t FROM bills UNION ALL SELECT MIN(paid_at) FROM bill_payments UNION ALL SELECT MIN(spent_at) FROM expenses UNION ALL SELECT MIN(paid_at) FROM payments UNION ALL SELECT MIN(received_at) FROM other_income)"),
      db.prepare("SELECT * FROM other_income WHERE received_at>=? AND received_at<? ORDER BY received_at DESC,id").bind(f, t),
      db.prepare("SELECT * FROM quotes ORDER BY status='open' DESC,issued_at DESC,number DESC LIMIT 500"),
      db.prepare("SELECT * FROM monthly ORDER BY active DESC,next_month,day,name")
    ]);
    return { bills: r[0].results, payments: r[1].results, expenses: r[2].results, hub: r[3].results, first: r[4].results[0].t, other: r[5].results, quotes: r[6].results, monthly: r[7].results, setup: await setup(c) };
  },
  async "money.bill"(c) {
    return oneBill(c, id(c.data.id));
  },
  async "money.people"(c) {
    return { people: (await c.env.DB.prepare("SELECT name,MAX(whatsapp) whatsapp FROM (SELECT name,whatsapp FROM customers UNION ALL SELECT name,whatsapp FROM bills UNION ALL SELECT name,whatsapp FROM quotes UNION ALL SELECT name,whatsapp FROM monthly) GROUP BY name ORDER BY name LIMIT 2000").all()).results };
  },
  /* The browser chooses the number "key" for a new bill. If the answer got lost and it asks again, no second bill is made. */
  async "money.bill.save"(c, a) {
    const d = c.data, db = c.env.DB, x = id(d.id ?? d.key), { list, sum } = lines2(d.items), discount = int(d.discount ?? 0, 0, MAX, "Discount"), total = sum - discount;
    if (total < 0) throw bad("The discount is larger than the total.");
    const name = str(d.name, 120, "Customer name", 1), wa = phone(d.whatsapp), kind = pick(d.kind, KINDS, "Kind of work"), issued = when(d.issuedAt, c, "Date"), due = d.dueAt == null ? null : when(d.dueAt, c, "Due date"), note = str(d.note, 500, "Note");
    if (d.id) {
      const r = await db.prepare(`UPDATE bills AS b SET name=?2,whatsapp=?3,kind=?4,items=?5,discount=?6,total=?7,issued_at=?8,due_at=?9,note=?10 WHERE id=?1 AND void=0 AND ${PAID}<=?7 RETURNING number`).bind(x, name, wa, kind, JSON.stringify(list), discount, total, issued, due, note).first();
      if (!r) {
        const o = await oneBill(c, x);
        throw bad(o.bill.void ? "This bill is cancelled. Bring it back first." : `The customer has already paid Rs. ${o.bill.paid.toLocaleString("en")}. The total cannot be less than that.`);
      }
      await log2(c, a, "bill_edited", `${r.number}, ${name}, Rs. ${total}`).run();
      return oneBill(c, x);
    }
    const paid = int(d.paid ?? 0, 0, MAX, "Paid amount"), method = str(d.method, 60, "Method");
    if (paid > total) throw bad("The paid amount is more than the total.");
    if (await db.prepare("SELECT 1 x FROM bills WHERE id=?").bind(x).first()) return oneBill(c, x);
    const n = (await db.prepare("INSERT INTO counters VALUES('bill',1) ON CONFLICT(name) DO UPDATE SET value=value+1 RETURNING value").first()).value, number = "INV-" + String(n).padStart(4, "0");
    await db.batch([
      db.prepare("INSERT INTO bills(id,number,name,whatsapp,kind,items,discount,total,issued_at,due_at,note,void,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,0,?)").bind(x, number, name, wa, kind, JSON.stringify(list), discount, total, issued, due, note, c.now),
      ...paid ? [db.prepare("INSERT INTO bill_payments VALUES(?,?,?,?,?)").bind(x + "-1", x, paid, method, Math.min(issued, c.now))] : [],
      log2(c, a, "bill_added", `${number}, ${name}, Rs. ${total}`)
    ]);
    return oneBill(c, x);
  },
  /* Quotations. They are never counted as income. */
  async "money.quote.save"(c, a) {
    const d = c.data, db = c.env.DB, x = id(d.id ?? d.key), w = work(c), issued = when(d.issuedAt, c, "Date"), valid = d.validUntil == null ? null : when(d.validUntil, c, "Last day of the price"), get = () => db.prepare("SELECT * FROM quotes WHERE id=?").bind(x).first();
    if (d.id) {
      const r = await db.prepare("UPDATE quotes SET name=?2,whatsapp=?3,kind=?4,items=?5,discount=?6,total=?7,issued_at=?8,valid_until=?9,note=?10 WHERE id=?1 AND status<>'accepted' RETURNING *").bind(x, w.name, w.wa, w.kind, w.items, w.discount, w.total, issued, valid, w.note).first();
      if (!r) throw bad("This quotation has a bill already. Change the bill.");
      await log2(c, a, "quote_edited", `${r.number}, ${w.name}, Rs. ${w.total}`).run();
      return { quote: r };
    }
    const old = await get();
    if (old) return { quote: old };
    const number = await nextNo(c, "quote", "QUO-");
    await db.batch([db.prepare("INSERT INTO quotes VALUES(?,?,?,?,?,?,?,?,?,?,?,'open',NULL,?)").bind(x, number, w.name, w.wa, w.kind, w.items, w.discount, w.total, issued, valid, w.note, c.now), log2(c, a, "quote_added", `${number}, ${w.name}, Rs. ${w.total}`)]);
    return { quote: await get() };
  },
  async "money.quote.status"(c, a) {
    const s = pick(c.data.status, ["open", "declined"], "Status"), q = await one(c, "quotes"), r = await c.env.DB.prepare("UPDATE quotes SET status=? WHERE id=? AND status<>'accepted' RETURNING *").bind(s, q.id).first();
    if (!r) throw bad("This quotation has a bill already.");
    await log2(c, a, s === "open" ? "quote_reopened" : "quote_declined", q.number).run();
    return { quote: r };
  },
  async "money.quote.bill"(c, a) {
    const q = await one(c, "quotes"), x = "quo-" + q.id;
    return billFrom(c, a, x, q, q.items, c.now, null, [c.env.DB.prepare("UPDATE quotes SET status='accepted',bill_id=? WHERE id=?").bind(x, q.id)]);
  },
  async "money.quote.delete"(c, a) {
    const q = await one(c, "quotes");
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM quotes WHERE id=?").bind(q.id), log2(c, a, "quote_deleted", `${q.number}, ${q.name}`)]);
    return {};
  },
  /* Bills that come again every month. Nothing is made or sent by itself: the owner presses the button. */
  async "money.monthly.save"(c, a) {
    const d = c.data, w = work(c), dd = int(d.day, 1, 31, "Day of the month"), days = int(d.dueDays ?? 0, 0, 60, "Days to pay"), next = ym(d.next), on = d.active === false ? 0 : 1;
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO monthly VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13) ON CONFLICT(id) DO UPDATE SET name=?2,whatsapp=?3,kind=?4,items=?5,discount=?6,total=?7,day=?8,due_days=?9,note=?10,active=?11,next_month=?12").bind(id(d.id), w.name, w.wa, w.kind, w.items, w.discount, w.total, dd, days, w.note, on, next, c.now), log2(c, a, "monthly_saved", `${w.name}, Rs. ${w.total}`)]);
    return {};
  },
  async "money.monthly.bill"(c, a) {
    const m = await one(c, "monthly"), month = ym(c.data.month), x = `mon-${month}-${m.id}`, y = +month.slice(0, 4), n = +month.slice(5), db = c.env.DB;
    if (m.next_month !== month) {
      if (await db.prepare("SELECT 1 x FROM bills WHERE id=?").bind(x).first()) return oneBill(c, x);
      throw bad("This list has changed. Open the page again.");
    }
    const planned = Date.UTC(y, n - 1, Math.min(m.day, new Date(Date.UTC(y, n, 0)).getUTCDate()), 6, 30), items = JSON.stringify(JSON.parse(m.items).map((i) => ({ ...i, d: `${i.d.slice(0, 180)}, ${NAMES[n - 1]} ${y}` })));
    return billFrom(c, a, x, m, items, Math.min(planned, c.now), m.due_days ? c.now + m.due_days * DAY2 : null, [db.prepare("UPDATE monthly SET next_month=? WHERE id=? AND next_month=?").bind(after(month), m.id, month)]);
  },
  async "money.monthly.skip"(c, a) {
    const m = await one(c, "monthly"), month = ym(c.data.month), r = await c.env.DB.prepare("UPDATE monthly SET next_month=? WHERE id=? AND next_month=?").bind(after(month), m.id, month).run();
    if (r.meta.changes) await log2(c, a, "monthly_skipped", `${m.name}, ${month}`).run();
    return {};
  },
  async "money.monthly.delete"(c, a) {
    const m = await one(c, "monthly");
    await c.env.DB.batch([c.env.DB.prepare("DELETE FROM monthly WHERE id=?").bind(m.id), log2(c, a, "monthly_deleted", m.name)]);
    return {};
  },
  async "money.bill.void"(c, a) {
    const v = c.data.void === true ? 1 : 0, r = await c.env.DB.prepare("UPDATE bills SET void=? WHERE id=? RETURNING number").bind(v, id(c.data.id)).first();
    if (!r) throw new HttpError(404, "not_found", "This bill was not found.");
    await log2(c, a, v ? "bill_cancelled" : "bill_restored", r.number).run();
    return oneBill(c, c.data.id);
  },
  async "money.pay"(c, a) {
    const d = c.data, k = id(d.key), x = id(d.bill), amount = int(d.amount, 1, MAX, "Amount"), db = c.env.DB;
    const r = await db.prepare(`INSERT INTO bill_payments SELECT ?1,b.id,?3,?4,?5 FROM bills b WHERE b.id=?2 AND b.void=0 AND b.total-${PAID}>=?3 AND NOT EXISTS(SELECT 1 FROM bill_payments z WHERE z.id=?1)`).bind(k, x, amount, str(d.method, 60, "Method"), past(d.at, c, "Date")).run();
    const o = await oneBill(c, x);
    if (r.meta.changes !== 1 && !o.payments.some((p) => p.id === k)) throw bad(o.bill.void ? "This bill is cancelled." : `Only Rs. ${(o.bill.total - o.bill.paid).toLocaleString("en")} is left to pay on this bill.`);
    if (r.meta.changes === 1) await log2(c, a, "bill_payment", `${o.bill.number}, ${o.bill.name}, Rs. ${amount}`).run();
    return o;
  },
  async "money.pay.delete"(c, a) {
    const r = await c.env.DB.prepare("DELETE FROM bill_payments WHERE id=? RETURNING bill_id,amount").bind(id(c.data.id)).first();
    if (!r) throw new HttpError(404, "not_found", "This payment was not found.");
    const o = await oneBill(c, r.bill_id);
    await log2(c, a, "bill_payment_deleted", `${o.bill.number}, Rs. ${r.amount}`).run();
    return o;
  },
  async "money.expense.save"(c, a) {
    const d = c.data, amount = int(d.amount, 1, MAX, "Amount"), cat = str(d.category, 60, "Category", 1);
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO expenses VALUES(?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET amount=?2,category=?3,note=?4,spent_at=?5").bind(id(d.id), amount, cat, str(d.note, 300, "Note"), past(d.at, c, "Date")), log2(c, a, "expense_saved", `${cat}, Rs. ${amount}`)]);
    return {};
  },
  async "money.expense.delete"(c, a) {
    const r = await c.env.DB.prepare("DELETE FROM expenses WHERE id=? RETURNING amount,category").bind(id(c.data.id)).first();
    if (r) await log2(c, a, "expense_deleted", `${r.category}, Rs. ${r.amount}`).run();
    return {};
  },
  async "money.other.save"(c, a) {
    const d = c.data, amount = int(d.amount, 1, MAX, "Amount"), kind = pick(d.kind, [...KINDS, "earlier"], "Kind of work");
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO other_income VALUES(?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET amount=?2,kind=?3,note=?4,received_at=?5").bind(id(d.id), amount, kind, str(d.note, 300, "Note"), past(d.at, c, "Date")), log2(c, a, "income_saved", `Rs. ${amount}`)]);
    return {};
  },
  async "money.other.delete"(c, a) {
    const r = await c.env.DB.prepare("DELETE FROM other_income WHERE id=? RETURNING amount").bind(id(c.data.id)).first();
    if (r) await log2(c, a, "income_deleted", "Rs. " + r.amount).run();
    return {};
  },
  /* Many amounts at once, from a pasted list. Each line has a fixed id, so the same list can be sent again without counting twice. */
  async "money.other.import"(c, a) {
    const read = (v, cat) => {
      if (!Array.isArray(v) || v.length > 200) throw bad("Add up to 200 lines at a time.");
      return JSON.stringify(v.map((x) => ({ i: id(x?.id), m: int(x?.amount, 1, MAX, "Amount"), k: cat ? str(x?.category, 60, "Category", 1) : pick(x?.kind, [...KINDS, "earlier"], "Kind of work"), n: str(x?.note, 300, "Note"), t: past(x?.at, c, "Date") })));
    };
    const inn = read(c.data.income, false), out = read(c.data.spent, true), db = c.env.DB, get = "json_extract(value,'$.i'),json_extract(value,'$.m'),json_extract(value,'$.k'),json_extract(value,'$.n'),json_extract(value,'$.t') FROM json_each(?) WHERE 1";
    const r = await db.batch([db.prepare(`INSERT INTO other_income SELECT ${get} ON CONFLICT(id) DO NOTHING`).bind(inn), db.prepare(`INSERT INTO expenses SELECT ${get} ON CONFLICT(id) DO NOTHING`).bind(out)]), n = r[0].meta.changes + r[1].meta.changes;
    if (n) await log2(c, a, "income_list_added", n + " line(s)").run();
    return { added: n };
  },
  /* The usual price of one typed page in each language */
  async "money.rates"(c, a) {
    const d = c.data, v = Object.fromEntries(["sinhala", "english", "tamil"].map((k) => [k, int(d[k] ?? 0, 0, 1e6, "Price for a page")]));
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO settings VALUES('typing',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(JSON.stringify(v)), log2(c, a, "settings_changed", "typing prices")]);
    return { rates: v };
  },
  async "money.setup"(c, a) {
    const d = c.data, v = { name: str(d.name, 60, "Name", 1), line: str(d.line, 120, "Address"), phone: str(d.phone, 40, "Phone"), email: str(d.email, 100, "Email"), bank: str(d.bank, 400, "Bank details"), footer: str(d.footer, 200, "Last line") };
    await c.env.DB.batch([c.env.DB.prepare("INSERT INTO settings VALUES('bill',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(JSON.stringify(v)), log2(c, a, "settings_changed", "bill")]);
    return { setup: v };
  }
};

// backend/src/index.ts
var ops2 = { ...ops, ...money };
var customer = {
  welcome,
  activate,
  session: startSession,
  rekey,
  library,
  open: openDoc,
  page,
  thumb,
  thumbs,
  beat,
  ping,
  mark,
  report
};
var HEADERS = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "strict-transport-security": "max-age=31536000", "content-security-policy": "default-src 'none'; frame-ancestors 'none'", "x-robots-tag": "noindex, nofollow, noarchive" };
function origins(env) {
  return [env.SITE_URL, ...(env.EXTRA_ORIGINS || "").split(",")].map((s) => s.trim()).filter(Boolean).map((s) => new URL(s).origin);
}
var index_default = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get("origin"), h = { ...HEADERS };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...h, "content-type": "application/json" } });
    try {
      const configured = typeof env.APP_SECRET === "string" && env.APP_SECRET.length >= 24 && !!env.SITE_URL && !!env.DB;
      if (url.pathname === "/" && req.method === "GET") {
        if (configured) await migrate(env);
        return reply({ service: "Aura Studio document hub", ready: configured, next: configured ? "Open the /admin/ page of your website." : "Add the APP_SECRET secret (at least 24 characters) in Cloudflare, then deploy again." });
      }
      if (!configured) throw new HttpError(503, "not_configured", "The backend is not set up yet. Add APP_SECRET in Cloudflare.");
      const allowed = origins(env);
      if (origin && allowed.includes(origin)) {
        h["access-control-allow-origin"] = origin;
        h.vary = "Origin";
      }
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...h, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
      await migrate(env);
      if (req.method === "GET" && (url.pathname === "/bind" || url.pathname === "/restore")) {
        const r = await (url.pathname === "/bind" ? bind : restore)(req, env, Date.now());
        for (const k in h) r.headers.set(k, h[k]);
        return r;
      }
      if (req.method !== "POST") throw new HttpError(404, "not_found");
      if (!origin || !allowed.includes(origin)) throw new HttpError(403, "origin", "This address is not allowed to use the backend. Check SITE_URL.");
      const isAdmin = url.pathname.startsWith("/admin/"), op = url.pathname.slice(isAdmin ? 7 : 4);
      let out;
      if (isAdmin && (Object.hasOwn(open_ops, op) || Object.hasOwn(ops2, op))) {
        const c = await readCall(req, env, ctx, url.pathname, op.startsWith("upload.") ? 9 * 1024 * 1024 : 5 * 1024 * 1024);
        out = Object.hasOwn(open_ops, op) ? await open_ops[op](c) : await ops2[op](c, await adminGuard(c));
      } else if (url.pathname.startsWith("/v1/") && Object.hasOwn(customer, op)) out = await customer[op](await readCall(req, env, ctx, url.pathname, 16384));
      else throw new HttpError(404, "not_found");
      if (out instanceof Response) {
        for (const k in h) out.headers.set(k, h[k]);
        return out;
      }
      return reply({ ...out, now: Date.now() });
    } catch (e) {
      if (e instanceof HttpError) return reply({ ...e.extra, error: e.code, message: e.message === e.code ? "" : e.message, now: Date.now() }, e.status);
      console.error(e);
      return reply({ error: "server", message: "Something went wrong on the server. Please try again.", now: Date.now() }, 500);
    }
  },
  /* Every night: removes old log rows, finished sessions and abandoned files. */
  async scheduled(_e, env, ctx) {
    ctx.waitUntil((async () => {
      await migrate(env);
      const now = Date.now(), days = (await settings(env)).security.logDays;
      await env.DB.batch([env.DB.prepare("DELETE FROM rate WHERE reset_at<?").bind(now), env.DB.prepare("DELETE FROM codes WHERE expires_at<?").bind(now), env.DB.prepare("DELETE FROM sessions WHERE expires_at<? OR last_seen<?").bind(now, now - 864e5), env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at<?").bind(now), env.DB.prepare("DELETE FROM activity WHERE at<?").bind(now - days * 864e5)]);
      let cur, n = 0;
      do {
        cur = (await clean(env, now, cur)).cursor;
      } while (cur && ++n < 100);
    })());
  }
};
export {
  index_default as default
};

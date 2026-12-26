/* Writes a small, real Excel file (.xlsx) with several sheets. */
export type Cell = string | number | null | { date: number } | { f: string; v: number };
export interface Sheet { name: string; widths: number[]; head: string[]; rows: Cell[][]; total?: Cell[] }
const e = new TextEncoder(), esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files: [string, string][]): Blob {
  const out: Uint8Array[] = [], dir: Uint8Array[] = []; let at = 0, len = 0;
  for (const [name, text] of files) {
    const n = e.encode(name), d = e.encode(text), c = crc(d), h = new DataView(new ArrayBuffer(30)), k = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    k.setUint32(0, 0x02014b50, true); k.setUint16(4, 20, true); k.setUint16(6, 20, true); k.setUint16(8, 0x800, true); k.setUint16(14, 0x21, true); k.setUint32(16, c, true); k.setUint32(20, d.length, true); k.setUint32(24, d.length, true); k.setUint16(28, n.length, true); k.setUint32(42, at, true);
    out.push(new Uint8Array(h.buffer), n, d); dir.push(new Uint8Array(k.buffer), n); at += 30 + n.length + d.length; len += 46 + n.length;
  }
  const z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, len, true); z.setUint32(16, at, true);
  return new Blob([...out, ...dir, new Uint8Array(z.buffer)] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const col = (i: number) => String.fromCharCode(65 + i);
function cell(v: Cell, r: number, i: number, bold: boolean) {
  const a = `${col(i)}${r}`; if (v == null || v === '') return bold ? `<c r="${a}" s="5"/>` : '';
  if (typeof v === 'string') return `<c r="${a}" t="inlineStr" s="${bold ? 5 : 0}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  if (typeof v === 'number') return `<c r="${a}" s="${bold ? 4 : 2}"><v>${v}</v></c>`;
  if ('date' in v) return `<c r="${a}" s="3"><v>${Math.floor((v.date + 19800000) / 864e5) + 25569}</v></c>`;
  return `<c r="${a}" s="${bold ? 4 : 2}"><f>${esc(v.f)}</f><v>${v.v}</v></c>`;
}
export function workbook(sheets: Sheet[]): Blob {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${S}" xmlns:r="${O}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${S}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5A189A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF5A189A"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${S}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${s.head.map((h, j) => `<c r="${col(j)}1" t="inlineStr" s="1"><is><t>${esc(h)}</t></is></c>`).join('')}</row>${s.rows.map((r, k) => `<row r="${k + 2}">${r.map((v, j) => cell(v, k + 2, j, false)).join('')}</row>`).join('')}${s.total ? `<row r="${s.rows.length + 2}">${s.total.map((v, j) => cell(v, s.rows.length + 2, j, true)).join('')}</row>` : ''}</sheetData></worksheet>`]),
  ]);
}
/* A total that Excel works out again when a number is changed. */
export const sumOf = (rows: Cell[][], i: number): Cell => rows.length ? { f: `SUM(${col(i)}2:${col(i)}${rows.length + 1})`, v: rows.reduce((s, r) => { const v = r[i]; return s + (typeof v === 'number' ? v : v && typeof v === 'object' && 'v' in v ? v.v : 0); }, 0) } : 0;

/* Reads a list of amounts as people write it in a chat:
     October
     5000 - 21/10 (page manage)
     2840
     -3500 (paper checking)      <- money that was spent                                                     */
export interface Row { id: string; spent: boolean; amount: number; at: string; dated: boolean; kind: string; note: string; month: string }
const EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], SI = ['ජන', 'පෙබ', 'මාර්', 'අප්', 'මැයි', 'ජූනි', 'ජූලි', 'අගෝ', 'සැප්', 'ඔක්', 'නොවැ', 'දෙසැ'];
const two = (n: number) => String(n).padStart(2, '0');
export const guess = (t: string) => /typ|ටයි/i.test(t) ? 'typing' : /design|logo|post|banner|flyer|ඩිසයි/i.test(t) ? 'design' : /page|social|manag|facebook|fb/i.test(t) ? 'social' : /tute|pdf|pack|paper|ටියුට්/i.test(t) ? 'tutes' : 'earlier';
export function readList(text: string, today: string): { rows: Row[]; bad: string[] } {
  const rows: Row[] = [], bad: string[] = [], seen = new Map<string, number>(); let month = '';
  for (const raw of text.split('\n')) {
    const l = raw.replace(/[\ufffc\u200b-\u200f\u2060\ufeff*•]/g, '').replace(/[–—−]/g, '-').trim(); if (!l) continue;
    const w = l.toLowerCase(), mi = [EN, SI].map(a => a.findIndex(n => w.startsWith(n))).find(i => i >= 0) ?? -1;
    if (mi >= 0 && /^[^\d]+\s*(20\d\d)?[\s:-]*$/.test(l)) { const y = l.match(/20\d\d/)?.[0], ty = +today.slice(0, 4); month = `${y || (mi + 1 > +today.slice(5, 7) ? ty - 1 : ty)}-${two(mi + 1)}`; if (month > today.slice(0, 7)) { bad.push(raw.trim()); month = ''; } continue; }
    const m = l.match(/^(-)?\s*(?:rs\.?|lkr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:\s*\/[-=])?(?![\d/])\s*(.*)$/i), amount = m ? +m[2].replace(/,/g, '') : 0;
    if (!m || !month || !amount || amount > 1e8) { bad.push(raw.trim()); continue; }
    let rest = m[3], mon = month, day = ''; const d = rest.match(/(\d{1,2})\s*[/.]\s*(\d{1,2})(?:\s*[/.]\s*(?:20)?\d\d)?/);
    if (d) { const dd = +d[1], mm = +d[2]; if (mm < 1 || mm > 12 || dd < 1 || dd > new Date(Date.UTC(+month.slice(0, 4), mm, 0)).getUTCDate()) { bad.push(raw.trim()); continue; } mon = `${month.slice(0, 4)}-${two(mm)}`; day = two(dd); rest = rest.replace(d[0], ' '); }
    const note = rest.replace(/[()[\]]/g, ' ').replace(/^[\s\-:,]+|[\s\-:,]+$/g, '').replace(/\s+/g, ' ').slice(0, 300), spent = !!m[1], at0 = `${mon}-${day || '15'}`, at = at0 > today && !day ? today : at0; if (at > today) { bad.push(raw.trim()); continue; }
    /* The id is the month, the amount and how often that amount came before in the month. The same list gives the same ids. */
    const k = `imp-${mon}-${amount}${spent ? 'x' : ''}`, n = (seen.get(k) || 0) + 1; seen.set(k, n);
    rows.push({ id: `${k}-${n}`, spent, amount, at, dated: !!day, kind: guess(note), note, month: mon });
  }
  return { rows, bad };
}

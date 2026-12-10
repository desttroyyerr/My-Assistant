// Ameriabank statement parser. Input: pages = [[{x, y, str}, ...], ...] (PDF coords, y grows upward).
const DATE_RE = /^(\d\d)\/(\d\d)\/(\d\d),?$/;
const TIME_RE = /^(\d\d):(\d\d)$/;
const AMT_RE = /^([+-])([\d,]+\.\d\d)\s+([A-Z]{3})$/;

function joinLine(items) {
  items.sort((a, b) => a.x - b.x);
  let s = '';
  for (const it of items) {
    const t = it.str;
    if (!s) s = t;
    else if (/^[:.,/)\-]/.test(t) || /[/(]$/.test(s)) s += t;
    else s += ' ' + t;
  }
  return s;
}

function cellText(items) {
  // group by y (descending), join each line, then join lines
  const lines = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find(l => Math.abs(l.y - it.y) < 2.5);
    if (line) line.items.push(it); else lines.push({ y: it.y, items: [it] });
  }
  return lines.map(l => joinLine(l.items)).join(' ').replace(/\s+/g, ' ').trim();
}

function findColumns(pages) {
  // defaults measured from real statements; refined from the header row if present
  const cols = { post: 100, type: 190, payee: 300, desc: 425, amount: 570 };
  for (const items of pages) {
    const h = (re) => items.find(i => re.test(i.str));
    const payee = h(/^Շահառու/), desc = h(/^նկարագրություն/), type = h(/^տեսակ$/), post = h(/^Ձևակերպմ/);
    if (payee && desc) {
      cols.payee = payee.x - 10; cols.desc = desc.x - 8;
      if (type) cols.type = type.x - 9;
      if (post) cols.post = post.x - 20;
      const amts = items.filter(i => AMT_RE.test(i.str.trim()));
      if (amts.length) cols.amount = Math.min(...amts.map(a => a.x)) - 5;
      break;
    }
  }
  return cols;
}

export function parseStatement(pages) {
  const cols = findColumns(pages);
  const txs = [];
  let meta = {};
  for (const raw of pages) {
    const items = raw.filter(i => i.str && i.str.trim()).map(i => ({ ...i, str: i.str.trim() }));
    const all = items.map(i => i.str).join(' ');
    const acc = all.match(/Հաշվեհամար\s+(\d{10,20})/); if (acc) meta.account = acc[1];
    const per = all.match(/(\d\d\/\d\d\/\d\d), \d\d:\d\d - (\d\d\/\d\d\/\d\d), \d\d:\d\d/); if (per && !meta.period) meta.period = per[1] + ' – ' + per[2];
    const anchors = items.filter(i => i.x < cols.post && DATE_RE.test(i.str)).sort((a, b) => b.y - a.y);
    anchors.forEach((a, idx) => {
      const top = a.y + 14;
      const next = anchors[idx + 1];
      const bottom = next ? next.y + 14 : a.y - 40;
      const row = items.filter(i => i.y <= top && i.y > bottom);
      const amounts = row.filter(i => AMT_RE.test(i.str)).sort((p, q) => p.x - q.x);
      if (!amounts.length) return;
      const accAmt = amounts[amounts.length - 1].str.match(AMT_RE);
      const origAmt = amounts[0].str.match(AMT_RE);
      const [, d, m, y] = a.str.match(DATE_RE);
      const timeIt = row.find(i => i.x < cols.post && TIME_RE.test(i.str));
      const nonAmt = row.filter(i => !AMT_RE.test(i.str));
      const type = cellText(nonAmt.filter(i => i.x >= cols.type && i.x < cols.payee));
      const payee = cellText(nonAmt.filter(i => i.x >= cols.payee && i.x < cols.desc));
      const desc = cellText(nonAmt.filter(i => i.x >= cols.desc && i.x < cols.amount));
      const toNum = (mm) => (mm[1] === '-' ? -1 : 1) * parseFloat(mm[2].replace(/,/g, ''));
      txs.push({
        date: `20${y}-${m}-${d}`,
        time: timeIt ? timeIt.str : '00:00',
        type, payee, desc,
        amount: toNum(accAmt), currency: accAmt[3],
        origAmount: toNum(origAmt), origCurrency: origAmt[3],
      });
    });
  }
  // stable ids: identical rows (e.g. several SMS fees at the same minute) get #1, #2...
  const seen = {};
  for (const t of txs) {
    const base = [t.date, t.time, t.amount.toFixed(2), t.desc, t.payee].join('|');
    seen[base] = (seen[base] || 0) + 1;
    t.id = base + '#' + seen[base];
    t.merchant = merchantKey(t);
  }
  return { meta, txs };
}

const CITY = /^(YEREVAN|YEREV|GYUMRI|VANADZOR|KOTAYK|ABOVYAN|DILIJAN|ECHMIADZIN|SEVAN|TSAGHKADZOR|JERMUK)$/i;

export function merchantKey(t) {
  const desc = t.desc.replace(/^Ք\s*:\s*/, '').trim();
  if (/Կանխիկ|ATM|CASH/i.test(desc) || /Կանխիկ/.test(t.type)) return 'Снятие наличных';
  if (/^Փոխանցում/.test(t.type) || /Անձնական փոխանցում/.test(desc)) return 'Перевод: ' + (t.payee || desc);
  if (/Քարտից քարտ/.test(desc)) return 'Перевод с карты на карту';
  if (/Գանձում/.test(desc)) return /SMS/.test(desc) ? 'Ameriabank: SMS-уведомления' : 'Ameriabank: комиссия';
  const toks = desc.split(/\s+/);
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i];
    if (/\d/.test(tk) && i > 0) break;
    if (CITY.test(tk) && i > 0) break;
    if (tk === 'AM' && i > 0 && i >= toks.length - 2) break;
    out.push(tk);
  }
  return (out.filter((w, i) => w !== out[i - 1]).join(' ') || desc || t.payee).toUpperCase().replace(/\s+\d+$/, '').trim();
}

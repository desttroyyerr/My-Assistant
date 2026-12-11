import { parseStatement } from './parser.js';

// ---------- categories ----------
export const CATS = [
  { id: 'food',      name: 'Еда и кафе',      icon: '🍔' },
  { id: 'groceries', name: 'Продукты',        icon: '🛒' },
  { id: 'transport', name: 'Транспорт',       icon: '🚌' },
  { id: 'sport',     name: 'Спорт',           icon: '🏋️' },
  { id: 'fun',       name: 'Развлечения',     icon: '🎮' },
  { id: 'subs',      name: 'Подписки',        icon: '🔁' },
  { id: 'shopping',  name: 'Покупки',         icon: '🛍️' },
  { id: 'pets',      name: 'Собака',          icon: '🐶' },
  { id: 'cash',      name: 'Наличные (снятие)', icon: '💵' },
  { id: 'gov',       name: 'Госуслуги и пошлины', icon: '🏛️' },
  { id: 'transfers', name: 'Переводы людям',  icon: '👤' },
  { id: 'beauty',    name: 'Красота и здоровье', icon: '💈' },
  { id: 'fees',      name: 'Комиссии банка',  icon: '🏦' },
  { id: 'other',     name: 'Другое / неизвестно',          icon: '📦' },
  { id: 'unknown',   name: 'Не определено',   icon: '❔' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const color = (id) => `var(--c-${id})`;

// built-in guesses; the user's own choices always win
const RULES = [
  [/^Снятие наличных|\bATM\b|CASH ?(WITHDRAWAL|OUT)|ԿԱՆԽԻԿ/iu, 'cash'],
  [/E-?GOV|GOV\.AM|TREASURY|STATE REVENUE|ROAD ?POLICE|POLICE|PASSPORT|NOTAR|MIGRATION|ՊԵՏԱԿԱՆ|ԳԱՆՁԱՊԵՏԱԿԱՆ|ՏՈՒՐՔ|ՊԵԿ\b|ՈՍՏԻԿԱՆ|ՏՈՒԳԱՆՔ|ՆՈՏԱՐ/iu, 'gov'],
  [/^Ameriabank/, 'fees'],
  [/A\.BABAYAN|ANNA KHACHATRYAN|PRESS STAND|ANKYUNI/, 'groceries'],
  [/ZOO|\bPETS?\b|PET ?SHOP|\bVET|JOLI/, 'pets'],
  [/SPORTMASTER/, 'shopping'],
  [/VAHAG BAGHDASARYAN/, 'other'],
  [/^Перевод/, 'transfers'],
  [/GLOVO|WOLT|YANDEX ?EATS|SHAURMA|SHAWARMA|PITA|ABU HAGOP|TONRATUN|FOOD STOP|KFC|MCDONALD|BURGER|PIZZA|TASHIR PIZZA|CAFE|COFFEE|KOFE|JAZZVE|COFFEESHOP|RESTAURANT|LAVASH|KARAS|DOLMAMA|SUSHI|BAKERY|GRILL/, 'food'],
  [/^FAM\b|YEREVAN CITY|SAS\b|CARREFOUR|NOR ZOVQ|ZOVQ|SAS GROUP|SPAR|EVRIKA|PARMA|MARKET|SUPERMARKET|GROCERY|MIGROS/, 'groceries'],
  [/TELCELL TRANSPORT|YANDEX\.? ?GO|POPUTI|\bGG\b|GG TAXI|TAXI|BOLT|METRO|TRANSPORT|PARKING|FUEL|GAZPROM|PETROL|ROSNEFT|FLASH/, 'transport'],
  [/GYM|FIT HUB|FITNESS|SPORT LIFE|POOL|YOGA|CROSSFIT/, 'sport'],
  [/STEAM|PLAYSTATION|XBOX|NINTENDO|CINEMA|KINO|MOVIE|NETFLIX|SPOTIFY|BOWLING|CLUB|BAR\b|PUB|GAME/, 'fun'],
  [/ANTHROPIC|CLAUDE|OPENAI|CHATGPT|APPLE\.COM|ICLOUD|GOOGLE|YOUTUBE|MICROSOFT|ADOBE|TELEGRAM/, 'subs'],
  [/BEAUTY|BARBER|SALON|PHARM|APTEKA|ALFA PHARM|NATALI PHARM|CLINIC|DENT|MEDICAL/, 'beauty'],
  [/WILDBERRIES|OZON|ALIEXPRESS|AMAZON|ZARA|H&M|LC WAIKIKI|DALMA|MALL|SHOP|STORE/, 'shopping'],
];
function guessCategory(merchant) {
  for (const [re, cat] of RULES) if (re.test(merchant)) return cat;
  return 'unknown';
}

// subcategories shown inside a category (first match wins, otherwise "Другое")
const SUBCATS = {
  transport: [
    { id: 'taxi',   name: '🚕 Такси',       re: /YANDEX\.? ?GO|POPUTI|\bGG\b|TAXI|BOLT|UBER/ },
    { id: 'public', name: '🚌 Транспорт',   re: /TELCELL TRANSPORT|METRO|BUS|TRANSPORT/ },
    { id: 'car',    name: '⛽ Авто, бензин, парковка', re: /FUEL|PETROL|GAZPROM|ROSNEFT|FLASH|PARKING/ },
  ],
  groceries: [
    { id: 'super', name: '🛒 Супермаркеты', re: /YEREVAN CITY|\bSAS\b|CARREFOUR|ZOVQ|SPAR|EVRIKA|PARMA|SUPERMARKET|MARKET|MIGROS|\bFAM\b/ },
    { id: 'kiosk', name: '🚬 Магазинчики (сигареты, соки)', re: /A\.BABAYAN|ANNA KHACHATRYAN|PRESS STAND|ANKYUNI|PE$/ },
  ],
  food: [
    { id: 'delivery', name: '🛵 Доставка', re: /GLOVO|WOLT|YANDEX ?EATS|MENU\.AM|BUY\.AM/ },
    { id: 'places',   name: '🍽️ Кафе и рестораны', re: /./ },
  ],
  subs: [
    { id: 'ai',    name: '🤖 AI', re: /ANTHROPIC|CLAUDE|OPENAI|CHATGPT/ },
    { id: 'apple', name: '🍎 Apple', re: /APPLE|ICLOUD/ },
  ],
  sport: [
    { id: 'gym',  name: '🏋️ Зал', re: /GYM|FIT|CROSSFIT|POOL|YOGA/ },
  ],
};
function subOf(t, cat) {
  const list = SUBCATS[cat]; if (!list) return null;
  const s = list.find(s => s.re.test(t.merchant));
  return s ? s.id : 'other';
}

// ---------- storage ----------
const KEY = 'spend-tracker-v1';
let state = load();
function load() {
  try { return Object.assign({ txs: {}, merchantCat: {}, txCat: {}, inclTransfers: false }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch { return { txs: {}, merchantCat: {}, txCat: {}, inclTransfers: false }; }
}
// old "kiosk" category was merged into groceries
for (const m of [state.merchantCat, state.txCat]) for (const k in m) if (m[k] === 'kiosk') m[k] = 'groceries';
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

function catOf(t) {
  if (state.txCat[t.id]) return state.txCat[t.id];
  if (state.merchantCat[t.merchant]) return state.merchantCat[t.merchant];
  return guessCategory(t.merchant);
}
const isUserSet = (t) => !!(state.txCat[t.id] || state.merchantCat[t.merchant]);

// ---------- PDF import ----------
let pdfjs;
async function loadPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('./vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
  }
  return pdfjs;
}
async function readPdf(file) {
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    pages.push(tc.items.map(i => ({ x: i.transform[4], y: i.transform[5], str: i.str })));
  }
  return parseStatement(pages);
}

$('#file').addEventListener('change', async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  let added = 0, dup = 0, bad = 0;
  toast('Читаю выписку…', 0);
  for (const f of files) {
    try {
      const { txs } = await readPdf(f);
      if (!txs.length) { bad++; continue; }
      for (const t of txs) { if (state.txs[t.id]) dup++; else { state.txs[t.id] = t; added++; } }
    } catch (err) { console.error(err); bad++; }
  }
  save();
  // jump to the month of the newest data
  const dates = Object.values(state.txs).map(t => t.date).sort();
  if (dates.length) { view.anchor = dates[dates.length - 1]; }
  render();
  let msg = `Добавлено операций: ${added}`;
  if (dup) msg += `. Уже были: ${dup}`;
  if (bad) msg += `. Не удалось прочитать файлов: ${bad} (нужна выписка Ameriabank в PDF)`;
  toast(msg);
});

// ---------- period ----------
const view = { mode: 'month', anchor: null, cat: null, sub: 'all' };
const MONTHS = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const MONTHS_G = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
function range() {
  const a = parseIso(view.anchor || iso(new Date()));
  if (view.mode === 'month') {
    const s = new Date(a.getFullYear(), a.getMonth(), 1), e = new Date(a.getFullYear(), a.getMonth() + 1, 0);
    return { from: iso(s), to: iso(e), label: `${MONTHS[s.getMonth()][0].toUpperCase() + MONTHS[s.getMonth()].slice(1)} ${s.getFullYear()}` };
  }
  if (view.mode === 'week') {
    const s = new Date(a); s.setDate(a.getDate() - ((a.getDay() + 6) % 7));
    const e = new Date(s); e.setDate(s.getDate() + 6);
    return { from: iso(s), to: iso(e), label: `${s.getDate()} ${MONTHS_G[s.getMonth()]} – ${e.getDate()} ${MONTHS_G[e.getMonth()]} ${e.getFullYear()}` };
  }
  return { from: '0000', to: '9999', label: 'Всё время' };
}
function shift(dir) {
  const a = parseIso(view.anchor || iso(new Date()));
  if (view.mode === 'month') a.setMonth(a.getMonth() + dir, 1);
  else a.setDate(a.getDate() + 7 * dir);
  view.anchor = iso(a); render();
}
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
  view.mode = b.dataset.mode; render();
}));
$('#prev').addEventListener('click', () => shift(-1));
$('#next').addEventListener('click', () => shift(1));
$('#inclTransfers').addEventListener('change', (e) => { state.inclTransfers = e.target.checked; save(); render(); });

// ---------- render ----------
const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ֏';
function $(s) { return document.querySelector(s); }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function render() {
  const all = Object.values(state.txs);
  if (!view.anchor && all.length) view.anchor = all.map(t => t.date).sort().pop();
  const r = range();
  $('#periodLabel').textContent = r.label;
  $('#prev').disabled = $('#next').disabled = view.mode === 'all';
  $('#inclTransfers').checked = state.inclTransfers;
  $('#empty').hidden = all.length > 0;
  $('#summary').hidden = all.length === 0;

  const inPeriod = all.filter(t => t.date >= r.from && t.date <= r.to);
  const counts = (t) => t.amount < 0 && (state.inclTransfers || catOf(t) !== 'transfers');
  const spend = inPeriod.filter(counts);
  const total = spend.reduce((s, t) => s - t.amount, 0);
  const income = inPeriod.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  $('#spent').textContent = fmt(total);
  $('#income').textContent = '+' + fmt(income);

  const byCat = {};
  for (const t of spend) byCat[catOf(t)] = (byCat[catOf(t)] || 0) - t.amount;
  const rows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  drawDonut(rows, total);
  $('#legend').innerHTML = rows.length ? rows.map(([id, v]) => `
    <li data-cat="${id}"><span class="sw" style="background:${color(id)}"></span>
    <span>${CAT[id].icon} ${CAT[id].name}</span><span class="amt">${fmt(v)}</span>
    <span class="pct">${pct(v, total)}</span></li>`).join('')
    : `<li style="cursor:default"><span></span><span class="muted">Нет расходов за этот период</span></li>`;
  $('#legend').querySelectorAll('li[data-cat]').forEach(li => li.addEventListener('click', () => openCat(li.dataset.cat)));

  renderAsk(all);
  if (view.cat) renderDetail(inPeriod); else { $('#detail').hidden = true; }
  $('#stats').textContent = `Операций сохранено: ${all.length}. Своих правил для магазинов: ${Object.keys(state.merchantCat).length}.`;
}
function pct(v, total) {
  if (!total) return '0%';
  const p = v / total * 100;
  return (p < 1 ? p.toFixed(1) : Math.round(p)) + '%';
}

function drawDonut(rows, total) {
  const svg = $('#donut'), cx = 110, cy = 110, R = 104, r = 66;
  if (!total) { svg.innerHTML = `<circle cx="110" cy="110" r="85" fill="none" stroke="var(--line)" stroke-width="38"/>`; $('#donutCenter').innerHTML = ''; return; }
  let a0 = -Math.PI / 2, html = '';
  for (const [id, v] of rows) {
    const a1 = a0 + (v / total) * Math.PI * 2;
    html += `<path data-cat="${id}" fill="${color(id)}" d="${arc(cx, cy, R, r, a0, Math.min(a1, a0 + Math.PI * 2 - 1e-4))}"/>`;
    a0 = a1;
  }
  svg.innerHTML = html;
  const top = rows[0];
  setCenter(top[0], top[1], total, true);
  svg.querySelectorAll('path').forEach(p => {
    const [id, v] = rows.find(x => x[0] === p.dataset.cat);
    p.addEventListener('pointerenter', () => { setCenter(id, v, total); svg.querySelectorAll('path').forEach(q => q.classList.toggle('dim', q !== p)); });
    p.addEventListener('pointerleave', () => { setCenter(top[0], top[1], total, true); svg.querySelectorAll('path').forEach(q => q.classList.remove('dim')); });
    p.addEventListener('click', () => openCat(id));
  });
}
function setCenter(id, v, total) {
  $('#donutCenter').innerHTML = `<div class="p">${pct(v, total)}</div><div class="n">${CAT[id].name}<br>${fmt(v)}</div>`;
}
function arc(cx, cy, R, r, a0, a1) {
  const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(R, a0)} A${R} ${R} 0 ${large} 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 ${large} 0 ${p(r, a0)} Z`;
}

// merchants the app could not categorise: ask the user
function renderAsk(all) {
  const unknown = {};
  for (const t of all) if (t.amount < 0 && catOf(t) === 'unknown') {
    unknown[t.merchant] = unknown[t.merchant] || { n: 0, sum: 0, sample: t };
    unknown[t.merchant].n++; unknown[t.merchant].sum -= t.amount;
  }
  const list = Object.entries(unknown).sort((a, b) => b[1].sum - a[1].sum);
  $('#ask').hidden = !list.length;
  if (!list.length) return;
  $('#ask').innerHTML = `<h2>❔ Что это за траты? (${list.length})</h2>
    <p class="muted" style="margin:0 0 6px">Выберите категорию один раз — дальше приложение запомнит.</p>
    <ul>${list.slice(0, 8).map(([m, u]) => `<li data-m="${esc(m)}"><span><b>${esc(m)}</b><br><span class="muted">${u.n} шт · ${fmt(u.sum)}</span></span><button class="btn">Выбрать</button></li>`).join('')}</ul>`;
  $('#ask').querySelectorAll('li').forEach(li => li.addEventListener('click', () => {
    const m = li.dataset.m; pickCategory(m, null, unknown[m].sample);
  }));
}

function openCat(id) { view.cat = id; view.sub = 'all'; render(); $('#detail').scrollIntoView({ behavior: 'smooth' }); }
$('#back').addEventListener('click', () => { view.cat = null; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
function renderDetail(inPeriod) {
  const id = view.cat;
  const all = inPeriod.filter(t => catOf(t) === id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  $('#detail').hidden = false;
  const total = all.reduce((s, t) => s - Math.min(t.amount, 0), 0);
  $('#detailTitle').innerHTML = `${CAT[id].icon} ${esc(CAT[id].name)} <span class="detail-sum">${fmt(total)}</span>`;
  // subcategory chips: "All" + each subcategory that has payments
  const subs = SUBCATS[id];
  let chips = '';
  if (subs) {
    const sums = {};
    for (const t of all) { const s = subOf(t, id); sums[s] = (sums[s] || 0) - Math.min(t.amount, 0); }
    const defs = [...subs, { id: 'other', name: '📦 Другое' }].filter(s => sums[s.id]);
    if (defs.length > 1 || (defs.length === 1 && view.sub !== 'all')) {
      if (!defs.some(s => s.id === view.sub)) view.sub = 'all';
      chips = `<button data-sub="all" class="${view.sub === 'all' ? 'on' : ''}">Все<b>${fmt(total)}</b></button>` +
        defs.sort((x, y) => sums[y.id] - sums[x.id]).map(s => `<button data-sub="${s.id}" class="${view.sub === s.id ? 'on' : ''}">${s.name}<b>${fmt(sums[s.id])} · ${pct(sums[s.id], total)}</b></button>`).join('');
    } else view.sub = 'all';
  } else view.sub = 'all';
  $('#subChips').innerHTML = chips; $('#subChips').hidden = !chips;
  $('#subChips').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { view.sub = b.dataset.sub; render(); }));
  const list = view.sub === 'all' ? all : all.filter(t => subOf(t, id) === view.sub);
  $('#txList').innerHTML = list.map(t => {
    const d = parseIso(t.date);
    const fx = t.origCurrency !== t.currency ? ` · ${Math.abs(t.origAmount)} ${t.origCurrency}` : '';
    return `<li data-id="${esc(t.id)}"><span class="m">${esc(t.merchant)}</span>
      <span class="amt ${t.amount > 0 ? 'pos' : ''}">${t.amount > 0 ? '+' : '−'}${fmt(Math.abs(t.amount))}</span>
      <span class="d">${d.getDate()} ${MONTHS_G[d.getMonth()]}, ${t.time}${fx}</span><span class="d">${state.txCat[t.id] ? 'вручную · ' : ''}изменить</span></li>`;
  }).join('') || '<li><span class="muted">Нет операций</span></li>';
  $('#txList').querySelectorAll('li[data-id]').forEach(li => li.addEventListener('click', () => {
    const t = state.txs[li.dataset.id]; pickCategory(t.merchant, t.id, t);
  }));
}

// category picker sheet. For delivery apps (Glovo etc.) the default is "only this payment",
// because one app covers very different things (food, pet food, groceries).
const AGGREGATOR = /GLOVO|WOLT|YANDEX ?EATS|BUY\.AM|MENU\.AM/;
function pickCategory(merchant, txId, sample) {
  const cur = sample ? catOf(sample) : null;
  let scope = txId && AGGREGATOR.test(merchant) ? 'one' : 'all';
  const d = sample ? parseIso(sample.date) : null;
  $('#sheetTitle').textContent = merchant + (txId && sample ? ` · ${fmt(Math.abs(sample.amount))}` : '');
  $('#sheetSub').textContent = sample ? (txId ? `${d.getDate()} ${MONTHS_G[d.getMonth()]}, ${sample.time} · ` : '') + sample.desc.replace(/^Ք:\s*/, '') : '';
  $('#sheetScope').hidden = !txId;
  const paintScope = () => $('#sheetScope').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === scope));
  $('#sheetScope').querySelector('[data-s="all"]').textContent = 'Все операции ' + merchant;
  $('#sheetScope').querySelectorAll('button').forEach(b => { b.onclick = () => { scope = b.dataset.s; paintScope(); }; });
  paintScope();
  $('#sheetCats').innerHTML = CATS.filter(c => c.id !== 'unknown').map(c =>
    `<button data-c="${c.id}" class="${c.id === cur ? 'cur' : ''}"><span class="sw" style="background:${color(c.id)}"></span>${c.icon} ${c.name}</button>`).join('');
  $('#sheet').hidden = false;
  $('#sheetCats').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    if (txId && scope === 'one') state.txCat[txId] = b.dataset.c;
    else { state.merchantCat[merchant] = b.dataset.c; if (txId) delete state.txCat[txId]; }
    save(); closeSheet(); render();
  }));
}
// bottom sheet: close on Cancel, tap outside, Esc, or swipe down
function closeSheet() {
  const body = $('#sheet .sheet-body');
  body.style.transition = 'transform .2s ease'; body.style.transform = 'translateY(100%)';
  $('#sheet').classList.add('closing');
  setTimeout(() => { $('#sheet').hidden = true; $('#sheet').classList.remove('closing'); body.style.transform = ''; body.style.transition = ''; }, 200);
}
$('#sheetCancel').addEventListener('click', closeSheet);
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
(() => {
  const body = $('#sheet .sheet-body');
  let y0 = null, dy = 0;
  body.addEventListener('touchstart', (e) => {
    // start a drag only when the sheet is scrolled to the top (or on the handle)
    if (body.scrollTop > 0 && !e.target.classList.contains('grab')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; body.style.transition = 'none';
  }, { passive: true });
  body.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) { body.style.transform = `translateY(${dy}px)`; if (e.cancelable) e.preventDefault(); }
  }, { passive: false });
  body.addEventListener('touchend', () => {
    if (y0 === null) return;
    y0 = null;
    if (dy > 90) closeSheet();
    else { body.style.transition = 'transform .2s ease'; body.style.transform = ''; }
  });
})();

// ---------- backup ----------
$('#exportBtn').addEventListener('click', async () => {
  const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
  const name = `traty-backup-${iso(new Date())}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
});
$('#importFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    Object.assign(state.txs, data.txs || {}); Object.assign(state.merchantCat, data.merchantCat || {}); Object.assign(state.txCat, data.txCat || {});
    save(); render(); toast('Копия загружена');
  } catch { toast('Не получилось прочитать файл копии'); }
});
$('#wipeBtn').addEventListener('click', () => {
  if (!confirm('Удалить все операции и настройки категорий?')) return;
  state = { txs: {}, merchantCat: {}, txCat: {}, inclTransfers: false }; save(); view.anchor = null; view.cat = null; render();
});

let toastTimer;
function toast(msg, ms = 3500) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---------- no pinch / double-tap zoom ----------
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// ---------- theme ----------
function applyTheme(t) {
  document.documentElement.dataset.theme = t; localStorage.setItem('traty-theme', t);
  document.getElementById('themeColor').content = t === 'dark' ? '#060505' : '#f5f3f3';
  $('#themeBtn').textContent = t === 'dark' ? '☀️' : '🌙';
}
applyTheme(document.documentElement.dataset.theme || 'dark');
$('#themeBtn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// DealBeacon front end: renders the deal grid, wires search + filters + sort,
// and opens a detail drawer for one deal. State is deep-linkable through the
// query string (?q=, ?category=, ?store=, ?min=, ?sort=, ?deal=) so a filtered
// view or a single deal can be shared and screenshotted as a real page load.

import { CHECKED_AT, DEALS, CATEGORIES, STORES } from './deals.js';

const $ = (sel, root = document) => root.querySelector(sel);
const money = (n) => '$' + n.toFixed(2).replace(/\.00$/, '');
const pctOff = (d) => Math.round((1 - d.sale / d.usual) * 100);
const saved = (d) => d.usual - d.sale;

function verdictOf(d) {
  if (d.newLow) return { key: 'new-low', label: 'NEW LOW', why: 'Lowest price we have seen for this product.' };
  const p = pctOff(d);
  if (p >= 40) return { key: 'strong', label: 'STRONG DEAL', why: 'A deep cut against the usual price.' };
  if (p >= 20) return { key: 'solid', label: 'SOLID DEAL', why: 'A real saving on a current product.' };
  return { key: 'modest', label: 'MODEST CUT', why: 'A small cut — buy it only if you need it now.' };
}

const state = { q: '', category: 'All', store: 'All', min: 0, sort: 'discount', deal: null };

function readQuery() {
  const p = new URLSearchParams(location.search);
  state.q = p.get('q') || '';
  state.category = p.get('category') || 'All';
  state.store = p.get('store') || 'All';
  state.min = Number(p.get('min') || 0);
  state.sort = p.get('sort') || 'discount';
  state.deal = p.get('deal') || null;
}

function writeQuery() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.category !== 'All') p.set('category', state.category);
  if (state.store !== 'All') p.set('store', state.store);
  if (state.min) p.set('min', String(state.min));
  if (state.sort !== 'discount') p.set('sort', state.sort);
  if (state.deal) p.set('deal', state.deal);
  history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : ''));
}

function filteredDeals() {
  const q = state.q.trim().toLowerCase();
  let list = DEALS.filter((d) => {
    if (state.category !== 'All' && d.category !== state.category) return false;
    if (state.store !== 'All' && d.store !== state.store) return false;
    if (pctOff(d) < state.min) return false;
    if (q && !(d.name + ' ' + d.store + ' ' + d.category).toLowerCase().includes(q)) return false;
    return true;
  });
  const by = {
    discount: (a, b) => pctOff(b) - pctOff(a),
    saving: (a, b) => saved(b) - saved(a),
    price: (a, b) => a.sale - b.sale,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return list.sort(by[state.sort] || by.discount);
}

function cardHtml(d) {
  const v = verdictOf(d);
  return `<article class="card" data-deal="${d.id}" tabindex="0" role="button" aria-label="Details for ${d.name}">
    <div class="card-top"><span class="store">${d.store}</span><span class="cat">${d.category}</span></div>
    <h3>${d.name}</h3>
    <div class="prices"><span class="sale">${money(d.sale)}</span><span class="usual">${money(d.usual)}</span><span class="off">−${pctOff(d)}%</span></div>
    <div class="save">You save ${money(saved(d))}</div>
    <div class="verdict ${v.key}">${v.label} · ${v.why}</div>
    <div class="checked">Checked ${CHECKED_AT} · ${d.source}</div>
    <a class="store-link" href="${d.link}" target="_blank" rel="noopener">View at ${d.store} ↗</a>
  </article>`;
}

function render() {
  const list = filteredDeals();
  $('#deal-grid').innerHTML = list.length
    ? list.map(cardHtml).join('')
    : '<p class="empty">No deals match those filters. Try clearing the search or lowering the minimum discount.</p>';
  $('#result-count').textContent = `${list.length} of ${DEALS.length} deals`;
  const totalSaved = list.reduce((s, d) => s + saved(d), 0);
  $('#result-saved').textContent = list.length ? `Combined saving on screen: ${money(totalSaved)}` : '';
  writeQuery();
}

function openDeal(id) {
  const d = DEALS.find((x) => x.id === id);
  if (!d) return;
  state.deal = id;
  const v = verdictOf(d);
  $('#drawer').innerHTML = `<div class="drawer-card">
    <button class="drawer-close" id="drawer-close" aria-label="Close">✕</button>
    <span class="store">${d.store}</span> <span class="cat">${d.category}</span>
    <h2>${d.name}</h2>
    <div class="prices big"><span class="sale">${money(d.sale)}</span><span class="usual">${money(d.usual)}</span><span class="off">−${pctOff(d)}%</span></div>
    <p class="save">You save ${money(saved(d))} off the usual price.</p>
    <div class="verdict ${v.key}">${v.label} · ${v.why}</div>
    <p class="note">${d.note}</p>
    <p class="checked">Price checked ${CHECKED_AT} at ${d.source}. Prices can change or sell out — confirm the price on the store page before you buy.</p>
    <a class="store-link big" href="${d.link}" target="_blank" rel="noopener">View at ${d.store} ↗</a>
  </div>`;
  $('#drawer').classList.add('open');
  $('#drawer-close').addEventListener('click', closeDeal);
  writeQuery();
}

function closeDeal() {
  state.deal = null;
  $('#drawer').classList.remove('open');
  $('#drawer').innerHTML = '';
  writeQuery();
}

function buildControls() {
  const catRow = $('#category-pills');
  ['All', ...CATEGORIES].forEach((c) => {
    const b = document.createElement('button');
    b.className = 'pill' + (state.category === c ? ' active' : '');
    b.textContent = c;
    b.addEventListener('click', () => { state.category = c; syncControls(); render(); });
    catRow.appendChild(b);
  });
  const storeSel = $('#store-filter');
  ['All', ...STORES].forEach((s) => {
    const o = document.createElement('option');
    o.value = s; o.textContent = s === 'All' ? 'All stores' : s;
    storeSel.appendChild(o);
  });
  storeSel.value = state.store;
  storeSel.addEventListener('change', () => { state.store = storeSel.value; render(); });
  const minSel = $('#min-filter');
  minSel.value = String(state.min);
  minSel.addEventListener('change', () => { state.min = Number(minSel.value); render(); });
  const sortSel = $('#sort-select');
  sortSel.value = state.sort;
  sortSel.addEventListener('change', () => { state.sort = sortSel.value; render(); });
  const search = $('#search');
  search.value = state.q;
  search.addEventListener('input', () => { state.q = search.value; render(); });
}

function syncControls() {
  document.querySelectorAll('#category-pills .pill').forEach((b) => {
    b.classList.toggle('active', b.textContent === state.category);
  });
  $('#store-filter').value = state.store;
  $('#min-filter').value = String(state.min);
  $('#sort-select').value = state.sort;
  $('#search').value = state.q;
}

function buildStats() {
  const totalSaved = DEALS.reduce((s, d) => s + saved(d), 0);
  const best = DEALS.reduce((a, b) => (pctOff(a) >= pctOff(b) ? a : b));
  $('#stat-deals').textContent = DEALS.length;
  $('#stat-stores').textContent = STORES.length;
  $('#stat-saved').textContent = money(totalSaved);
  $('#stat-best').textContent = `−${pctOff(best)}%`;
  $('#checked-line').textContent = `All prices checked ${CHECKED_AT} at the stores named.`;
}

readQuery();
buildControls();
buildStats();
render();
if (state.deal) openDeal(state.deal);

$('#deal-grid').addEventListener('click', (e) => {
  const link = e.target.closest('a.store-link');
  if (link) return; // let the store link open normally
  const card = e.target.closest('.card');
  if (card) openDeal(card.dataset.deal);
});
$('#deal-grid').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList.contains('card')) openDeal(e.target.dataset.deal);
});
$('#drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') closeDeal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDeal(); });

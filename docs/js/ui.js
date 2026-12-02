// Utilitários de interface: escape, folhas (bottom sheets), toasts, confirmação, gráficos.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const opt = (value, label, sel) => `<option value="${esc(value)}" ${String(sel) === String(value) ? 'selected' : ''}>${esc(label ?? value)}</option>`;

export function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

let sheetStack = [];
export function openSheet(title, body, onMount, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div><section class="sheet ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">✕</button></header>
    <div class="sheet-body">${body}</div></section>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => { wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 200); sheetStack = sheetStack.filter((s) => s !== close); if (!sheetStack.length) document.body.classList.remove('no-scroll'); };
  sheetStack.push(close);
  wrap.querySelector('.sheet-backdrop').onclick = close;
  wrap.querySelector('[data-close]').onclick = close;
  requestAnimationFrame(() => wrap.classList.add('open'));
  onMount?.(wrap.querySelector('.sheet'), close);
  return close;
}
export const closeAllSheets = () => [...sheetStack].forEach((c) => c());

export function confirmBox(message, okLabel = 'Confirmar', danger = false) {
  return new Promise((resolve) => {
    openSheet('Confirmar', `<p class="lead">${esc(message)}</p><div class="row gap end"><button class="btn ghost" data-no>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(okLabel)}</button></div>`, (el, close) => {
      el.querySelector('[data-no]').onclick = () => { close(); resolve(false); };
      el.querySelector('[data-yes]').onclick = () => { close(); resolve(true); };
    });
  });
}
export function promptPassword(title, message) {
  return new Promise((resolve) => {
    openSheet(title, `<form><p class="muted">${esc(message)}</p><label>Senha<input type="password" name="pw" required autocomplete="current-password"></label><div class="row gap end"><button type="button" class="btn ghost" data-no>Cancelar</button><button class="btn primary">Continuar</button></div></form>`, (el, close) => {
      const f = el.querySelector('form'); f.pw.focus();
      el.querySelector('[data-no]').onclick = () => { close(); resolve(null); };
      f.onsubmit = (e) => { e.preventDefault(); const v = f.pw.value; close(); resolve(v); };
    });
  });
}

export function download(name, content, type = 'application/octet-stream') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export async function shareOrDownload(name, content, type) {
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  download(name, content, type);
}

// ---------- Gráficos ----------
const charts = [];
export function destroyCharts() { while (charts.length) charts.pop().destroy(); }
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const palette = () => [css('--c1'), css('--c2'), css('--c3'), css('--c4'), css('--c5'), css('--c6'), css('--c7'), css('--c8')];
export function chart(canvasId, config) {
  const el = document.getElementById(canvasId);
  if (!el || !window.Chart) return;
  const Chart = window.Chart;
  Chart.defaults.color = css('--muted');
  Chart.defaults.borderColor = css('--line');
  Chart.defaults.font.family = css('--font');
  Chart.defaults.font.size = 11;
  const money = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  config.options = Object.assign({
    responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label || c.label}: ${money(c.parsed.y ?? c.parsed)}` } } },
  }, config.options || {});
  if (config.type !== 'doughnut') {
    config.options.scales = Object.assign({ y: { ticks: { callback: (v) => money(v) }, grid: { color: css('--line') } }, x: { grid: { display: false } } }, config.options.scales || {});
  } else {
    config.options.plugins.tooltip = { callbacks: { label: (c) => `${c.label}: ${money(c.parsed)}` } };
    config.options.interaction = { mode: 'nearest', intersect: true };
  }
  charts.push(new Chart(el, config));
}

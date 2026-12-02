// Componentes visuais "HUD": ícones, núcleo animado, partículas, números que giram,
// fluxo do dinheiro, anéis de progresso, abertura (boot) e leitura em voz alta.
// Nada aqui altera dados: é só apresentação.
import { state } from './core.js';
import * as F from './finance.js';
import { esc } from './ui.js';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------- Ícones (traço, 24×24) ----------
const P = {
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  scan: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/><path d="M11 8v6M8 11h6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6 6 2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/><circle cx="12" cy="12" r="2"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  split: '<path d="M12 3v7M12 10 5 17M12 10l7 7"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h5"/>',
  bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  hex: '<path d="M12 2.5 20.5 7.3v9.4L12 21.5 3.5 16.7V7.3z"/><circle cx="12" cy="12" r="3"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.hex}</svg>`;

// ---------- Saúde financeira (0–100), só com dados informados ----------
export function health() {
  if (!state.accounts.length && !state.investments.length) return null;
  const parts = [];
  const rs = F.reserveStatus('PF');
  parts.push(['Reserva de emergência', 30, rs.ideal > 0 ? Math.min(1, rs.progress || 0) : 0.5]);
  const inc = F.avgMonthly('ALL', 3, 'income', F.monthKey()), bal = F.avgMonthly('ALL', 3, 'balance', F.monthKey());
  parts.push(['Quanto sobra da renda', 25, inc > 0 ? Math.max(0, Math.min(1, bal / inc / 0.3)) : 0.5]);
  const av = F.availability();
  parts.push(['Contas do mês cobertas', 20, av.freeToSpend >= 0 ? 1 : 0]);
  const nw = F.netWorth('ALL');
  const assets = nw.cash + nw.invested;
  parts.push(['Dívida de cartão', 15, assets > 0 ? Math.max(0, 1 - F.cardDebt('ALL') / assets) : (F.cardDebt('ALL') > 0 ? 0 : 1)]);
  parts.push(['Dinheiro investido', 10, assets > 0 ? Math.min(1, nw.invested / assets / 0.5) : 0]);
  const score = Math.round(parts.reduce((s, [, w, v]) => s + w * v, 0));
  const mood = score >= 75 ? 'good' : score >= 55 ? 'ok' : score >= 35 ? 'warn' : 'bad';
  const word = { good: 'Saudável', ok: 'Estável', warn: 'Atenção', bad: 'Crítico' }[mood];
  return { score, mood, word, parts };
}

// ---------- Núcleo (reator) ----------
const R = 92, CIRC = 2 * Math.PI * R;
export function core({ size = 250, mood = 'idle', progress = null, label = '', act = '' } = {}) {
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * Math.PI * 2, r1 = 112, r2 = i % 5 ? 116 : 121; return `M${(120 + r1 * Math.cos(a)).toFixed(1)} ${(120 + r1 * Math.sin(a)).toFixed(1)}L${(120 + r2 * Math.cos(a)).toFixed(1)} ${(120 + r2 * Math.sin(a)).toFixed(1)}`; }).join('');
  return `<div class="core" data-mood="${mood}" style="--size:${size}px" ${act ? `data-act="${act}" role="button" aria-label="Trocar indicador"` : 'aria-hidden="true"'}>
    <canvas class="particles"></canvas>
    <svg class="rings" viewBox="0 0 240 240">
      <path class="ticks" d="${ticks}"/>
      <circle class="r r3" cx="120" cy="120" r="106"/>
      <circle class="r r1" cx="120" cy="120" r="100"/>
      ${progress != null ? `<circle class="r" cx="120" cy="120" r="${R}" style="stroke-width:4;opacity:.12"/><circle class="progress" cx="120" cy="120" r="${R}" stroke-dasharray="${CIRC.toFixed(1)}" stroke-dashoffset="${CIRC.toFixed(1)}" data-p="${Math.max(0, Math.min(1, progress))}"/>` : ''}
      <circle class="r r2" cx="120" cy="120" r="80"/>
      <circle class="r r4" cx="120" cy="120" r="70"/>
    </svg>
    <div class="orb"><i></i></div>
    ${label ? `<div class="core-read"><span class="lbl">${label}</span></div>` : ''}
  </div>`;
}

// ---------- Anel de progresso ----------
export function ring(p, text, { size = 92, warn = false, stroke = 9 } = {}) {
  const r = 50 - stroke / 2 - 2, c = 2 * Math.PI * r;
  const v = p == null || !isFinite(p) ? 0 : Math.max(0, Math.min(1, p));
  return `<div class="ring ${warn ? 'warn' : ''}" style="--s:${size}px"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="${r}" stroke-width="${stroke}"/><circle class="fg" cx="50" cy="50" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-p="${v}"/></svg><b>${text}</b></div>`;
}

// ---------- Fluxo do dinheiro (mês) ----------
export function flowData(mk = F.monthKey()) {
  const pf = F.monthSummary(mk, 'PF'), pj = F.monthSummary(mk, 'PJ');
  const retirada = F.sum(pf.inc.filter((i) => i.tx.type === 'transfer'));
  const pfExt = F.round2(pf.income - retirada);
  const pjSpend = F.round2(pj.expense - retirada);
  const hasPJ = state.accounts.some((a) => a.scope === 'PJ' && !a.archived) || pj.income > 0;
  return {
    hasPJ, pfExt, pjIn: pj.income, retirada,
    pf: { spend: pf.expense, invest: pf.investedMonth, left: F.round2(pf.income - pf.expense - pf.investedMonth) },
    pj: { spend: pjSpend, invest: pj.investedMonth, left: F.round2(pj.income - pj.expense - pj.investedMonth) },
    total: F.round2(pfExt + pj.income),
  };
}
export function flow(d) {
  if (!(d.total > 0) && !(d.pf.spend > 0) && !(d.pj.spend > 0)) return '<div class="empty"><p>Registre entradas e saídas deste mês para ver o dinheiro circulando.</p></div>';
  const max = Math.max(d.total, d.pf.spend + d.pf.invest, d.pj.spend + d.pj.invest, 1);
  const w = (v) => (v > 0 ? 2 + 14 * Math.sqrt(v / max) : 0);
  const t = (v) => `${Math.max(0.7, 2.6 - 1.9 * Math.sqrt(v / max)).toFixed(2)}s`;
  const col = { in: '#34f5c5', pj: '#8b5cf6', pf: '#22d3ee', spend: '#ff5c8a', invest: '#3b82f6', left: '#ffb547' };
  const W = 360, NW = 92, NH = 40;
  const nodes = {
    in: { x: 0, y: 92, label: 'Entradas', v: d.total, c: col.in },
    pj: { x: 134, y: 26, label: 'Empresa · PJ', v: d.pjIn, c: col.pj },
    pf: { x: 134, y: 158, label: 'Pessoal · PF', v: d.pfExt + d.retirada, c: col.pf },
    spend: { x: W - NW, y: 8, label: 'Gastos', v: d.pf.spend + d.pj.spend, c: col.spend },
    invest: { x: W - NW, y: 92, label: 'Investido', v: d.pf.invest + d.pj.invest, c: col.invest },
    left: { x: W - NW, y: 176, label: d.pf.left + (d.hasPJ ? d.pj.left : 0) < 0 ? 'Saiu do saldo' : 'Sobrou', v: d.pf.left + (d.hasPJ ? d.pj.left : 0), c: col.left },
  };
  if (!d.hasPJ) { delete nodes.pj; nodes.pf.y = 92; }
  const links = [];
  const L = (a, b, v, c) => { if (v > 0 && nodes[a] && nodes[b]) links.push({ a, b, v, c }); };
  L('in', 'pj', d.pjIn, col.pj); L('in', 'pf', d.pfExt, col.pf);
  L('pf', 'spend', d.pf.spend, col.spend); L('pf', 'invest', d.pf.invest, col.invest); L('pf', 'left', d.pf.left, col.left);
  if (d.hasPJ) { L('pj', 'spend', d.pj.spend, col.spend); L('pj', 'invest', d.pj.invest, col.invest); L('pj', 'left', d.pj.left, col.left); }
  const path = ({ a, b }) => {
    const A = nodes[a], B = nodes[b];
    const x1 = A.x + NW, y1 = A.y + NH / 2, x2 = B.x, y2 = B.y + NH / 2, mx = (x1 + x2) / 2;
    return `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
  };
  let svg = links.map((l) => `<path class="link" d="${path(l)}" stroke="${l.c}" stroke-width="${w(l.v).toFixed(1)}"/>`).join('');
  svg += links.map((l) => `<path class="stream" d="${path(l)}" stroke="${l.c}" style="color:${l.c};--t:${t(l.v)}" stroke-width="${Math.max(2, w(l.v) * 0.55).toFixed(1)}"/>`).join('');
  if (d.hasPJ && d.retirada > 0) {
    const x = nodes.pj.x + NW / 2;
    svg += `<path class="link" d="M${x} ${nodes.pj.y + NH}V${nodes.pf.y}" stroke="${col.pj}" stroke-width="${w(d.retirada).toFixed(1)}"/><path class="stream" d="M${x} ${nodes.pj.y + NH}V${nodes.pf.y}" stroke="${col.pj}" style="color:${col.pj};--t:${t(d.retirada)}" stroke-width="${Math.max(2, w(d.retirada) * 0.55).toFixed(1)}"/>
      <text x="${x - 10}" y="${(nodes.pj.y + NH + nodes.pf.y) / 2 + 3}" text-anchor="end" fill="#c4b5fd" font-size="9" font-family="ui-monospace,monospace">retirada</text><text x="${x - 10}" y="${(nodes.pj.y + NH + nodes.pf.y) / 2 + 15}" text-anchor="end" fill="#c4b5fd" font-size="9" font-family="ui-monospace,monospace">${esc(F.brl(d.retirada))}</text>`;
  }
  svg += Object.values(nodes).map((n) => `<g class="node"><rect x="${n.x}" y="${n.y}" width="${NW}" height="${NH}" rx="9" style="stroke:${n.c}"/><text class="l" x="${n.x + 9}" y="${n.y + 15}">${esc(n.label)}</text><text class="v" x="${n.x + 9}" y="${n.y + 31}" style="fill:${n.v < 0 ? '#ff5c8a' : n.c}">${esc(F.brl(n.v))}</text></g>`).join('');
  return `<svg class="flow" viewBox="-2 0 ${W + 4} 224" role="img" aria-label="Fluxo do dinheiro do mês">${svg}</svg>`;
}

// ---------- Partículas em volta do núcleo ----------
const loops = new Set();
export function stopAll() { loops.forEach((s) => s()); loops.clear(); }
function particles(canvas) {
  const coreEl = canvas.closest('.core');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = canvas.clientWidth || 300;
  canvas.width = size * dpr; canvas.height = size * dpr; ctx.scale(dpr, dpr);
  const cx = size / 2, cy = size / 2, rMax = size / 2, rMin = size * 0.17;
  const N = Math.round(size / 4);
  const spawn = (fresh) => ({ a: Math.random() * Math.PI * 2, r: fresh ? rMax * (0.85 + Math.random() * 0.15) : rMin + Math.random() * (rMax - rMin), v: 0.15 + Math.random() * 0.5, w: (0.004 + Math.random() * 0.012) * (Math.random() < 0.5 ? 1 : -1), s: 0.6 + Math.random() * 1.6, coin: Math.random() < 0.12 });
  const ps = Array.from({ length: N }, () => spawn(false));
  let stop = false, raf;
  const draw = () => {
    if (stop || !canvas.isConnected) return;
    const st = getComputedStyle(coreEl); const c1 = st.getPropertyValue('--c').trim() || '#22d3ee'; const spd = parseFloat(st.getPropertyValue('--spd')) || 1;
    ctx.clearRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      p.a += p.w * spd; p.r -= p.v * spd * 0.6;
      if (p.r < rMin) Object.assign(p, spawn(true));
      const x = cx + Math.cos(p.a) * p.r, y = cy + Math.sin(p.a) * p.r;
      const fade = Math.min(1, (p.r - rMin) / 30) * Math.min(1, (rMax - p.r) / 30 + 0.2);
      ctx.globalAlpha = Math.max(0, fade) * 0.85;
      if (p.coin) { ctx.fillStyle = c1; ctx.font = `700 ${8 + p.s * 2}px ui-monospace, monospace`; ctx.fillText('$', x, y); }
      else { ctx.fillStyle = c1; ctx.shadowColor = c1; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(x, y, p.s, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
    }
    ctx.globalAlpha = 1;
    if (!reduced()) raf = requestAnimationFrame(draw);
  };
  draw();
  loops.add(() => { stop = true; cancelAnimationFrame(raf); });
}

// ---------- Números que giram ----------
const MONEY = /^(-?)R\$\s?(-?[\d.]+,\d{2})$/;
function rollMoney(el, delay = 0) {
  const txt = el.textContent.replace(/ /g, ' ').trim();
  const m = txt.match(MONEY); if (!m) return;
  const target = Number((m[1] + m[2]).replace(/\./g, '').replace(',', '.'));
  if (!isFinite(target) || target === 0) return;
  const final = el.textContent;
  const dur = 1100, t0 = performance.now() + delay;
  el.textContent = F.brl(0);
  const step = (now) => {
    if (!el.isConnected) return;
    const k = Math.min(1, Math.max(0, (now - t0) / dur));
    const e = 1 - Math.pow(1 - k, 4);
    el.textContent = k >= 1 ? final : F.brl(target * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
export const rollOne = (el) => !reduced() && el && rollMoney(el);
export function roll(root = document) {
  if (reduced()) return;
  [...root.querySelectorAll('.hud-value, .hud-stat b, .kpi-v, .qa b, .step-h b')].slice(0, 40).forEach((el, i) => rollMoney(el, Math.min(i, 12) * 40));
}

// ---------- Montagem após cada tela ----------
export function mount(root = document, { animate = true } = {}) {
  stopAll();
  root.querySelectorAll('.core canvas.particles').forEach(particles);
  const fill = () => root.querySelectorAll('[data-p]').forEach((c) => { const L = parseFloat(c.getAttribute('stroke-dasharray')); c.style.strokeDashoffset = (L * (1 - Number(c.dataset.p))).toFixed(1); });
  requestAnimationFrame(() => requestAnimationFrame(fill));
  if (animate) roll(root);
}

// ---------- Abertura ----------
export function boot() {
  if (reduced()) return;
  const el = document.createElement('div');
  el.className = 'boot';
  const lines = ['Descriptografando cofre AES-256', 'Lendo contas e cartões', 'Calculando patrimônio', 'Analisando gastos do mês', 'Sistema online'];
  el.innerHTML = `<div class="boot-inner">${core({ size: 170, mood: 'idle' })}<div class="boot-lines">${lines.map((l, i) => `<span style="animation-delay:${i * 170}ms">${l}</span>`).join('')}</div></div>`;
  document.body.appendChild(el);
  particles(el.querySelector('canvas'));
  setTimeout(() => el.classList.add('done'), 1150);
  setTimeout(() => el.remove(), 1700);
}

// ---------- Voz ----------
const spokenMoney = (v) => `${v < 0 ? 'menos ' : ''}${Math.round(Math.abs(v)).toLocaleString('pt-BR')} reais`;
export function speakSummary({ name, netWorth, freeToSpend, freeToInvest, h, tip }) {
  if (!('speechSynthesis' in window)) return false;
  const hour = new Date().getHours();
  const hi = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const text = [
    `${hi}${name ? `, ${name}` : ''}.`,
    `Seu patrimônio está em ${spokenMoney(netWorth)}.`,
    `Você pode gastar ${spokenMoney(freeToSpend)} da conta pessoal sem atrapalhar as contas dos próximos 30 dias.`,
    freeToInvest > 0 ? `E dá para investir ${spokenMoney(freeToInvest)} agora.` : '',
    h ? `Sua saúde financeira está em ${h.score} de 100: ${h.word.toLowerCase()}.` : '',
    tip ? `Ponto principal: ${tip}.` : '',
  ].filter(Boolean).join(' ');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pt-BR'; u.rate = 1.02;
  const v = speechSynthesis.getVoices().find((x) => x.lang?.replace('_', '-').startsWith('pt-BR'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
  return true;
}

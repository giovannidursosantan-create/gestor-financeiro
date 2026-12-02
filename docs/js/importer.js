// Importação de extratos OFX e CSV (Inter e genéricos): categorização automática,
// detecção de duplicados e de transferências entre as próprias contas.
import { state } from './core.js';
import * as F from './finance.js';
import { norm } from './insights.js';

const KEYWORDS = [
  ['Alimentação', ['ifood', 'restaurante', 'lanche', 'lanchonete', 'padaria', 'mercado', 'supermerc', 'acougue', 'burger', 'pizza', 'cafe', 'cafeteria', 'sorvete', 'hortifruti', 'atacadao', 'assai', 'carrefour', 'mcdonald', 'subway', 'bk ', 'rappi', 'doceria', 'pastel']],
  ['Transporte', ['uber', ' 99 ', '99app', '99 pop', 'posto', 'combust', 'shell', 'ipiranga', 'petrobras', 'estaciona', 'pedagio', 'sem parar', 'conectcar', 'metro', 'onibus', 'bilhete unico', 'cabify', 'detran', 'ipva']],
  ['Saúde e medicamentos', ['farmacia', 'drogaria', 'droga', 'raia', 'pague menos', 'panvel', 'hospital', 'clinica', 'laboratorio', 'unimed', 'odonto', 'hapvida', 'amil', 'medic']],
  ['Assinaturas', ['netflix', 'spotify', 'prime video', 'amazon prime', 'youtube', 'disney', 'hbo', 'max ', 'apple com', 'icloud', 'globoplay', 'deezer', 'paramount', 'crunchyroll']],
  ['Softwares', ['adobe', 'canva', 'frame io', 'envato', 'artlist', 'motion array', 'dropbox', 'google workspace', 'gsuite', 'microsoft', 'capcut', 'epidemic', 'musicbed', 'notion', 'openai', 'chatgpt', 'anthropic', 'claude ai', 'davinci', 'blackmagic', 'figma']],
  ['Impostos e MEI', ['das ', 'pgmei', 'simples nacional', 'receita federal', 'darf', 'gps inss', 'iptu']],
  ['Igreja e dízimo', ['igreja', 'dizimo', 'oferta', 'paroquia', 'ministerio', 'assembleia de deus', 'batista', 'congregacao']],
  ['Equipamentos de trabalho', ['kabum', 'b h photo', 'fotografia', 'camera', 'sony', 'canon', 'dji', 'godox', 'lente', 'tripe', 'gimbal', 'cartao de memoria', 'sandisk']],
  ['Compras', ['amazon', 'mercado livre', 'mercadolivre', 'shopee', 'magalu', 'magazine', 'americanas', 'aliexpress', 'shein', 'renner', 'riachuelo', 'c a ', 'zara', 'centauro', 'netshoes']],
  ['Lazer', ['cinema', 'ingresso', 'sympla', 'show', 'steam', 'playstation', 'xbox', 'nintendo', 'parque', 'bar ']],
  ['Contas da casa', ['energia', 'enel', 'cemig', 'copel', 'light', 'coelba', 'celpe', 'sabesp', 'copasa', 'cedae', 'agua', 'internet', 'vivo', 'claro', 'tim ', 'oi ', 'net servicos', 'gas ', 'comgas']],
  ['Moradia', ['aluguel', 'condominio', 'imobiliaria']],
  ['Educação', ['curso', 'escola', 'faculdade', 'udemy', 'hotmart', 'alura', 'livraria']],
];

export function guessCategory(desc, type) {
  const n = ' ' + norm(desc) + ' ';
  const learned = state.rules[n.trim().split(' ').slice(0, 3).join(' ')];
  if (learned) return learned;
  if (type === 'in') {
    if (/rendimento|juros|remuneracao/.test(n)) return 'Rendimentos';
    return 'Outras receitas';
  }
  for (const [cat, words] of KEYWORDS) if (words.some((w) => n.includes(w.includes(' ') ? w : ` ${w}`) || n.includes(w))) return cat;
  return 'Outros';
}
export function learnRule(desc, category) {
  const k = norm(desc).split(' ').slice(0, 3).join(' ');
  if (k.length >= 3 && category) state.rules[k] = category;
}

// ---------- OFX ----------
export function parseOFX(text) {
  const tag = (block, t) => { const m = block.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i')); return m ? m[1].trim() : ''; };
  const rows = [];
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi) || [];
  for (const b of blocks) {
    const dt = tag(b, 'DTPOSTED'); if (!dt) continue;
    const amount = parseFloat(tag(b, 'TRNAMT').replace(',', '.'));
    if (isNaN(amount)) continue;
    rows.push({ date: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`, amount, description: [tag(b, 'NAME'), tag(b, 'MEMO')].filter(Boolean).join(' — ') || tag(b, 'TRNTYPE'), fitid: tag(b, 'FITID') });
  }
  const balAmt = text.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]*)/i);
  const balDate = text.match(/<LEDGERBAL>[\s\S]*?<DTASOF>(\d{8})/i);
  return { rows, balance: balAmt ? parseFloat(balAmt[1].replace(',', '.')) : null, balanceDate: balDate ? `${balDate[1].slice(0, 4)}-${balDate[1].slice(4, 6)}-${balDate[1].slice(6, 8)}` : null, acct: tag(text, 'ACCTID') };
}

// ---------- CSV ----------
function splitCSV(line, d) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === d && !q) { out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  out.push(cur.trim()); return out;
}
function parseDateBR(s) {
  s = s.trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{2})$/); if (m) return `20${m[3]}-${m[2]}-${m[1]}`;
  return null;
}
export function parseCSV(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const hi = lines.findIndex((l) => /data/i.test(l) && /valor/i.test(l));
  if (hi < 0) throw new Error('Não encontrei um cabeçalho com as colunas "Data" e "Valor".');
  const d = (lines[hi].match(/;/g) || []).length >= (lines[hi].match(/,/g) || []).length ? ';' : ',';
  const head = splitCSV(lines[hi], d).map((h) => norm(h));
  const iDate = head.findIndex((h) => h.startsWith('data'));
  const iVal = head.findIndex((h) => h.startsWith('valor'));
  const iDesc = head.map((h, i) => (/(descri|histor|lancamento|estabelecimento)/.test(h) && !h.startsWith('data') ? i : -1)).filter((i) => i >= 0);
  const iType = head.findIndex((h) => h === 'tipo');
  const iCat = head.findIndex((h) => h === 'categoria');
  let balance = null, balanceDate = null;
  const pre = lines.slice(0, hi).join('\n').match(/saldo[^;\n]*;\s*([-\d.,]+)/i);
  if (pre) balance = F.parseMoney(pre[1]);
  const rows = [];
  for (const l of lines.slice(hi + 1)) {
    const c = splitCSV(l, d); if (c.length < 2) continue;
    const date = parseDateBR(c[iDate] || ''); if (!date) continue;
    const amount = F.parseMoney((c[iVal] || '').replace(/^"|"$/g, ''));
    if (isNaN(amount)) continue;
    const description = iDesc.map((i) => c[i]).filter(Boolean).join(' — ');
    const tipo = iType >= 0 ? c[iType] : '';
    const inst = (tipo + ' ' + description).match(/parcela\s*(\d+)\s*de\s*(\d+)/i);
    rows.push({ date, amount, description, bankCategory: iCat >= 0 ? c[iCat] : '', installmentNo: inst ? +inst[1] : null, installments: inst ? +inst[2] : null });
  }
  return { rows, balance, balanceDate };
}

// ---------- Preparação (prévia antes de gravar) ----------
// target: {kind:'account', id} | {kind:'card', id}
export function prepare(parsed, target) {
  const ownName = norm(state.profile.name || '');
  const existingKeys = new Set(state.transactions.flatMap((t) => [t.importKey, t.importKey2]).filter(Boolean));
  const otherAccounts = state.accounts.filter((a) => a.id !== target.id).map((a) => a.id);
  return parsed.rows.map((r) => {
    const isCard = target.kind === 'card';
    let type = isCard ? (r.amount > 0 ? 'out' : 'skip_payment') : r.amount >= 0 ? 'in' : 'out';
    // Faturas do Inter listam compras como valores positivos; pagamentos/estornos como negativos.
    const amount = Math.abs(r.amount);
    const nd = norm(r.description);
    let note = '';
    let date = r.date, installments = 1, total = amount;
    if (isCard && r.installments > 1) {
      installments = r.installments; total = F.round2(amount * r.installments);
      date = F.dateInMonth(F.addMonths(F.monthKey(r.date), -(r.installmentNo - 1)), Number(r.date.slice(8)));
      note = `Parcela ${r.installmentNo}/${r.installments}: registrada como compra de ${F.brl(total)} em ${installments}x`;
    }
    const importKey = r.fitid ? `${target.id}:${r.fitid}` : isCard && installments > 1 ? `${target.id}:${nd}:${total}:${installments}:${F.monthKey(date)}` : `${target.id}:${r.date}:${r.amount}:${nd}`;
    let dup = existingKeys.has(importKey);
    if (!dup && !isCard) dup = state.transactions.some((t) => t.accountId === target.id && t.date === r.date && Math.abs(Number(t.amount) - amount) < 0.01 && !t.importKey);
    if (!dup && !isCard) dup = state.transactions.some((t) => ['transfer', 'invest', 'redeem', 'card_payment'].includes(t.type) && (t.accountId === target.id || t.toAccountId === target.id) && Math.abs(Number(t.amount) - amount) < 0.01 && Math.abs(F.daysUntil(t.date) - F.daysUntil(r.date)) <= 1);
    if (dup) note = 'Já existe no sistema (duplicado)';
    // Transferência entre minhas contas?
    let transferTo = null;
    if (!isCard) {
      const mirror = state.transactions.find((t) => !t.importKey2 && otherAccounts.includes(t.accountId) && Math.abs(Number(t.amount) - amount) < 0.01 && Math.abs(F.daysUntil(t.date) - F.daysUntil(r.date)) <= 1 && ((r.amount < 0 && t.type === 'in') || (r.amount > 0 && t.type === 'out')));
      const looksOwn = /mesma titularidade|entre contas|transf.*propria|aplicacao|resgate/.test(nd) || (ownName.length > 5 && nd.includes(ownName));
      if (mirror || looksOwn) { type = 'transfer'; transferTo = mirror ? mirror.accountId : otherAccounts[0] || null; note = mirror ? 'Movimento espelho encontrado em outra conta sua: tratado como transferência' : 'Parece transferência entre suas contas — confira'; }
      if (/aplicacao|aplic /.test(nd) && r.amount < 0) { type = 'invest'; note = 'Parece aplicação em investimento'; }
      if (/resgate/.test(nd) && r.amount > 0) { type = 'redeem'; note = 'Parece resgate de investimento'; }
      if (/pagamento.*fatura|fatura.*cartao|pag fatura/.test(nd) && r.amount < 0) { type = 'card_payment'; note = 'Pagamento de fatura (não conta como gasto de novo)'; }
    }
    return { ...r, sign: Math.sign(r.amount), date, amount, total: isCard ? total : amount, installments, type, category: guessCategory(r.description, type === 'in' ? 'in' : 'out'), importKey, dup, include: !dup && type !== 'skip_payment', transferTo, note };
  });
}

export function commit(rows, target, fileName) {
  let n = 0;
  const now = new Date().toISOString();
  const acc = target.kind === 'account' ? state.accounts.find((a) => a.id === target.id) : null;
  const scope = acc ? acc.scope : state.cards.find((c) => c.id === target.id)?.scope;
  for (const r of rows) {
    if (!r.include) continue;
    const base = { id: crypto.randomUUID(), date: r.date, description: r.description, importKey: r.importKey, imported: true, createdAt: now, scope };
    let t;
    if (target.kind === 'card') t = { ...base, type: 'out', amount: r.total, cardId: target.id, method: 'Cartão de crédito', installments: r.installments, category: r.category };
    else if (r.type === 'transfer') {
      if (!r.transferTo) continue;
      // sinal negativo = dinheiro saiu desta conta
      const from = r.sign < 0 ? target.id : r.transferTo, to = r.sign < 0 ? r.transferTo : target.id;
      t = { ...base, type: 'transfer', amount: r.amount, accountId: from, toAccountId: to };
      // se a outra ponta já foi lançada como entrada/saída comum, ela é substituída pela transferência
      const mi = state.transactions.findIndex((x) => x.accountId === r.transferTo && Math.abs(Number(x.amount) - r.amount) < 0.01 && Math.abs(F.daysUntil(x.date) - F.daysUntil(r.date)) <= 1 && (x.type === 'in' || x.type === 'out'));
      if (mi >= 0) { t.importKey2 = state.transactions[mi].importKey || null; state.transactions.splice(mi, 1); }
      const fs = state.accounts.find((a) => a.id === from)?.scope, ts = state.accounts.find((a) => a.id === to)?.scope;
      t.transferKind = fs === 'PJ' && ts === 'PF' ? 'retirada' : fs === 'PF' && ts === 'PJ' ? 'aporte' : 'interna';
    } else if (r.type === 'invest' || r.type === 'redeem' || r.type === 'card_payment') t = { ...base, type: r.type, amount: r.amount, accountId: target.id, category: r.type === 'card_payment' ? 'Pagamento de fatura' : 'Investimentos' };
    else t = { ...base, type: r.type, amount: r.amount, accountId: target.id, category: r.category, method: r.type === 'out' ? 'Pix' : undefined };
    if (!t) continue;
    state.transactions.push(t); learnRule(r.description, r.category); n++;
  }
  state.imports.unshift({ at: now, file: fileName, target: target.id, count: n });
  return n;
}

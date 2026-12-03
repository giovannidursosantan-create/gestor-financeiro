// Núcleo: armazenamento criptografado (IndexedDB + AES-GCM), estado e histórico de alterações.
// Nenhum dado sai do aparelho. A chave deriva da senha do usuário (PBKDF2) e nunca é gravada.

const DB_NAME = 'gestor-financeiro';
const STORE = 'vault';
const PBKDF2_ITER = 310000;
export const SCHEMA_VERSION = 1;

const enc = new TextEncoder();
const dec = new TextDecoder();

function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idbGet(key) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE).objectStore(STORE).get(key);
    t.onsuccess = () => res(t.result);
    t.onerror = () => rej(t.error);
  });
}
async function idbSet(key, val) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
async function idbDel(key) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITER, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptJSON(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
async function decryptJSON(key, box) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}

// ---------- Cofre ----------
let KEY = null;
let SALT = null;
let VAULT_ID = 'real';
export let state = null;

export const vaultKey = (id) => (id === 'demo' ? 'vault-demo' : 'vault-real');
export async function vaultExists(id = 'real') { return !!(await idbGet(vaultKey(id))); }
export const isDemo = () => VAULT_ID === 'demo';

export async function createVault(password, id = 'real') {
  VAULT_ID = id;
  SALT = crypto.getRandomValues(new Uint8Array(16));
  KEY = await deriveKey(password, SALT);
  state = emptyState();
  await persist();
  try { await navigator.storage?.persist?.(); } catch {}
}
export async function unlockVault(password, id = 'real') {
  const rec = await idbGet(vaultKey(id));
  if (!rec) throw new Error('Cofre inexistente');
  const salt = unb64(rec.salt);
  const key = await deriveKey(password, salt);
  const data = await decryptJSON(key, rec.box); // lança erro se a senha estiver errada
  VAULT_ID = id; SALT = salt; KEY = key;
  state = migrate(data);
  try { await navigator.storage?.persist?.(); } catch {}
  return state;
}
export function lock() { KEY = null; state = null; }
export async function deleteVault(id) { await idbDel(vaultKey(id)); }

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 150);
}
export async function persist() {
  if (!KEY || !state) return;
  state.updatedAt = new Date().toISOString();
  const box = await encryptJSON(KEY, state);
  await idbSet(vaultKey(VAULT_ID), { salt: b64(SALT), box, v: SCHEMA_VERSION });
}
export async function changePassword(oldPw, newPw) {
  const rec = await idbGet(vaultKey(VAULT_ID));
  await decryptJSON(await deriveKey(oldPw, unb64(rec.salt)), rec.box);
  SALT = crypto.getRandomValues(new Uint8Array(16));
  KEY = await deriveKey(newPw, SALT);
  await persist();
  audit('segurança', 'Senha alterada');
}

// ---------- Backup criptografado ----------
export async function exportBackup(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  const box = await encryptJSON(key, state);
  return JSON.stringify({ app: 'gestor-financeiro', format: 1, createdAt: new Date().toISOString(), salt: b64(salt), box });
}
export async function readBackup(text, password) {
  const f = JSON.parse(text);
  if (f.app !== 'gestor-financeiro') throw new Error('Arquivo não é um backup deste sistema');
  const key = await deriveKey(password, unb64(f.salt));
  return migrate(await decryptJSON(key, f.box));
}
export async function replaceState(newState) {
  state = migrate(newState);
  audit('backup', 'Dados restaurados a partir de backup');
  await persist();
}

// ---------- Modelo ----------
export function uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }

export const CATEGORIES_IN = ['Trabalhos de videomaker', 'Clientes recorrentes', 'Trabalhos extras', 'Pró-labore', 'Ajuda de custo', 'Rendimentos', 'Outras receitas'];
export const CATEGORIES_OUT = ['Alimentação', 'Transporte', 'Saúde e medicamentos', 'Lazer', 'Compras', 'Assinaturas', 'Igreja e dízimo', 'Equipamentos de trabalho', 'Softwares', 'Impostos e MEI', 'Moradia', 'Contas da casa', 'Educação', 'Outros'];
export const ESSENTIAL_CATS = ['Alimentação', 'Transporte', 'Saúde e medicamentos', 'Impostos e MEI', 'Moradia', 'Contas da casa', 'Igreja e dízimo', 'Educação'];
export const CAT_ICON = { 'Alimentação': '🍔', 'Transporte': '🚗', 'Saúde e medicamentos': '💊', 'Lazer': '🎉', 'Compras': '🛍️', 'Assinaturas': '📺', 'Igreja e dízimo': '⛪', 'Equipamentos de trabalho': '🎥', 'Softwares': '💻', 'Impostos e MEI': '🧾', 'Moradia': '🏠', 'Contas da casa': '💡', 'Educação': '📚', 'Outros': '📦', 'Mercado': '🛒' };
export const CAT_SHORT = { 'Saúde e medicamentos': 'Saúde', 'Igreja e dízimo': 'Dízimo', 'Equipamentos de trabalho': 'Equipamento', 'Impostos e MEI': 'Impostos', 'Contas da casa': 'Contas casa' };
export const METHODS = ['Débito / Pix', 'Pix', 'Débito', 'Cartão de crédito', 'Dinheiro', 'Boleto', 'Transferência', 'Débito automático'];

export function emptyState() {
  return {
    schema: SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    setupDone: false,
    profile: {
      name: '',
      monthlyIncomeEstimate: null,      // informado pelo usuário
      proLabore: null,                  // retirada mensal planejada PJ -> PF
      dasValue: null,                   // valor do DAS-MEI informado pelo usuário
      dasDueDay: 20,
      meiAnnualLimit: 81000,
      titheEnabled: false, tithePct: 10, titheBase: 'bruto',
      reserveMonthsPF: 6, reserveMonthsPJ: 3,
      riskProfile: 'conservador',
      cdiAnnual: null, cdiDate: null, ipcaAnnual: null,
      safetyBuffer: null,               // valor mínimo a manter na conta PF
      distribution: { reservePct: 50, goalsPct: 30, longTermPct: 20, freePctOfSurplus: 20 },
      scenarios: { conservador: 80, intermediario: 100, otimista: 110 },
    },
    accounts: [],        // {id,name,bank,scope:'PF'|'PJ',initialBalance,initialDate,archived}
    cards: [],           // {id,name,scope,limit,closingDay,dueDay,accountId,paidInvoices:{'YYYY-MM':true}}
    transactions: [],    // ver addTransaction
    bills: [],           // {id,name,amount,dueDay,frequency,month(anual),accountId,scope,category,active,paid:{'YYYY-MM':txId}}
    investments: [],     // {id,name,kind,scope,accountId,balance,purpose,goalId,ratePct,rateType,liquidity,maturity,history:[]}
    goals: [],           // {id,name,kind,target,deadline,scope,manualCurrent,investmentIds,monthlyTarget}
    offers: [],          // produtos vistos pelo usuário no app do Inter (preenchidos por ele)
    budgets: {},         // categoria -> limite mensal
    rules: {},           // descrição normalizada -> categoria (aprendido)
    snapshots: {},       // 'YYYY-MM' -> {pf,pj,invested,reserve,netWorth,debts}
    plans: [],           // distribuições geradas
    imports: [],         // histórico de importações
    connections: { interPF: { status: 'nao_conectado' }, interPJ: { status: 'nao_conectado' } },
    audit: [],
  };
}
function migrate(s) {
  const base = emptyState();
  const out = { ...base, ...s, profile: { ...base.profile, ...(s.profile || {}) } };
  out.profile.distribution = { ...base.profile.distribution, ...(s.profile?.distribution || {}) };
  out.profile.scenarios = { ...base.profile.scenarios, ...(s.profile?.scenarios || {}) };
  for (const k of Object.keys(base)) if (out[k] === undefined) out[k] = base[k];
  return out;
}

export function audit(entity, summary) {
  if (!state) return;
  state.audit.unshift({ ts: new Date().toISOString(), entity, summary });
  if (state.audit.length > 1500) state.audit.length = 1500;
  save();
}

// ---------- CRUD genérico ----------
export function upsert(collection, item, label) {
  const list = state[collection];
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) { list[i] = { ...list[i], ...item }; audit(collection, `Alterado: ${label || item.name || item.description || item.id}`); }
  else { item.id = item.id || uid(); list.push(item); audit(collection, `Criado: ${label || item.name || item.description || item.id}`); }
  save();
  return item;
}
export function remove(collection, id, label) {
  const list = state[collection];
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) { const [it] = list.splice(i, 1); audit(collection, `Excluído: ${label || it.name || it.description || id}`); save(); }
}
export const byId = (collection, id) => state[collection].find((x) => x.id === id);

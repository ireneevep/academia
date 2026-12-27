/* Academia v5 · datos. Todo vive en este dispositivo: IndexedDB con copia en localStorage.
   Estado mínimo: disponibilidad (horas por día), asignaturas, temas (qué pasos fijos llevas y
   tus sesiones con su resultado) y simulacros. El plan no se guarda: se recalcula siempre. */
import * as E from './engine.js';
import * as C from './cards.js';
import * as O from './own.js';

const DB = 'academia', STORE = 'kv', KEY = 'state', LS = 'academia-state', BACKUP = 'academia-v4-copia';
export const SCHEMA = 10;
export const COLORS = ['#ff7a59', '#20a98a', '#6e83f5', '#e2659b', '#9a72f0', '#e8a317', '#4fae5a', '#3aa2d6'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const iso = v => (typeof v === 'string' && ISO.test(v) ? v : null);

export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
/**
 * Día de estudio. De madrugada (antes de `settings.nightUntil`, las 6 por defecto) puede seguir siendo
 * «ayer» si aún no te has acostado: lo decides tú (`state.night`). Pasada esa hora, siempre es el día nuevo.
 * Devuelve { iso, ask }: ask = hay que preguntarte.
 */
export function studyDay(s, now = new Date()) {
  const cal = todayISO(now), h = now.getHours(), until = s?.settings?.nightUntil ?? 6;
  if (!until || h >= until) return { iso: cal, ask: false };
  const y = todayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12));
  const n = s.night;
  if (n?.date === cal) return { iso: n.keep ? y : cal, ask: false };
  return { iso: y, ask: true };   // mientras no contestes, sigues en el día de ayer
}
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clampN = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export const DEFAULT_SETTINGS = { maxSubjects: 3, factor: 1, block: E.DEFAULT_BLOCK, nightUntil: 6, pomo: { work: 25, brk: 5 } };

export function emptyState() {
  return {
    schema: SCHEMA, createdAt: new Date().toISOString(), week: E.DEFAULT_WEEK.slice(), days: {}, subjects: [], topics: [], mocks: [],
    settings: { ...DEFAULT_SETTINGS, pomo: { ...DEFAULT_SETTINGS.pomo } },
    time: [],      // { id, date, min, sid, what }: tiempo de estudio (cronómetro o registrado a mano)
    timer: null,   // { mode: 'crono'|'pomo', sid, ctx, startedAt, acc, running }
    feel: {},      // día → -1 (muy pesado) | 0 (bien) | 1 (me sobró)
    asked: null,   // último día en que se preguntó por la carga
    extras: [],    // { id, title, date, min, sid, done }: tareas concretas de un día (un trabajo, un recado…)
    own: null,     // «Mi calendario»: { text, from, to, items } (own.js); manda sobre el plan automático en sus días
    night: null,   // { date: día del calendario, keep: true = de madrugada sigo con el día de ayer }
    cards: C.emptyCards() // cromos: { owned: {id: {n, date}}, days: {iso: true}, hours, last }
  };
}

export function normSubject(x, today = todayISO()) {
  const mins = {}; for (const k of Object.keys(E.DEFAULT_MINS)) mins[k] = clampN(x.mins?.[k], 5, 600, E.DEFAULT_MINS[k]);
  const fixed = { start: iso(x.fixed?.start) || today };
  for (const k of E.FIXED) fixed[k] = clampN(x.fixed?.[k], 1, 60, E.DEFAULT_FIXED[k]);
  if (x.fixed?.tema != null) fixed.tema = clampN(x.fixed.tema, 1, 90, fixed.lectura + fixed.esquema); // días para leer y esquematizar «por tema»
  const techs = Array.isArray(x.techs) ? x.techs.filter(k => E.THEORY.includes(k)) : E.THEORY.slice();
  return {
    id: x.id || uid('s'), name: String(x.name || 'Asignatura').slice(0, 60), color: x.color || COLORS[0],
    exam: iso(x.exam), exercises: !!x.exercises, past: !!x.past, reviewDays: clampN(x.reviewDays, 0, 14, 3),
    fixed, techs: techs.length ? techs : E.THEORY.slice(), mins,
    target: clampN(x.target, 5, 10, 9),
    fixedMode: x.fixedMode === 'tema' ? 'tema' : 'asignatura',
    format: Object.fromEntries(Object.keys(E.FORMATS).filter(k => x.format?.[k]).map(k => [k, true]))
  };
}
const normExtra = x => ({ id: x.id || uid('e'), title: String(x.title || '').trim().slice(0, 120) || 'Tarea', date: x.date, min: clampN(x.min, 5, 960, 60), sid: x.sid || null, done: iso(x.done) });
/** Bloques sueltos hechos de cada paso: { lectura: [{ date, f }] } (f = fracción del paso). */
function normProg(p) {
  const out = {};
  for (const k of E.FIXED) { const l = (p?.[k] || []).filter(e => e && iso(e.date) && Number(e.f) > 0).map(e => ({ date: e.date, f: Math.min(1, Number(e.f)) })); if (l.length) out[k] = l; }
  return out;
}
export function normTopic(t, i = 0) {
  const done = {}; for (const k of E.FIXED) if (iso(t.done?.[k])) done[k] = t.done[k];
  return {
    id: t.id || uid('t'), sid: t.sid, name: String(t.name || `Tema ${i + 1}`).slice(0, 120), pos: Number.isFinite(Number(t.pos)) ? Number(t.pos) : i, done,
    log: Array.isArray(t.log) ? t.log.filter(e => e && iso(e.date) && [1, 2, 3].includes(Number(e.res))).map(e => ({ date: e.date, tech: E.TECHS[e.tech] ? e.tech : null, res: Number(e.res) })) : [],
    next: E.TECHS[t.next] ? t.next : null,
    ex: t.ex === false ? false : null,          // false = este tema no tiene ejercicios
    imp: [1, 3].includes(Number(t.imp)) ? Number(t.imp) : 2, // importancia: 1 poca, 2 normal, 3 clave
    prog: normProg(t.prog),                     // bloques sueltos hechos de cada paso
    w: Math.min(4, Math.max(0.5, Math.round((Number(t.w) || 1) * 2) / 2)), // tamaño relativo (1 = normal)
    subs: Array.isArray(t.subs) ? t.subs.filter(x => x && x.name).slice(0, 30).map(x => {
      const d = {}; for (const k of E.FIXED) if (iso(x.done?.[k])) d[k] = x.done[k];
      return { id: x.id || uid('a'), name: String(x.name).slice(0, 120), done: d, prog: normProg(x.prog) };
    }) : []
  };
}

/* ------------------------------------------------------------ persistencia */
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise(res => {
    if (!('indexedDB' in self)) return res(null);
    let r; try { r = indexedDB.open(DB, 1); } catch (e) { return res(null); }
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
  });
  return dbp;
}
export async function load() {
  let data = null;
  const d = await db();
  if (d) data = await new Promise(res => { try { const q = d.transaction(STORE).objectStore(STORE).get(KEY); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } });
  if (!data) { try { data = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {} }
  if (data && (Number(data.schema) || 0) < SCHEMA) { try { if (!localStorage.getItem(BACKUP)) localStorage.setItem(BACKUP, JSON.stringify(data)); } catch (e) {} }
  return migrate(data);
}
export async function save(state) {
  const copy = JSON.parse(JSON.stringify(state));
  let ok = false;
  const d = await db();
  if (d) ok = await new Promise(res => { try { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(copy, KEY); t.oncomplete = () => res(true); t.onerror = () => res(false); } catch (e) { res(false); } });
  try { localStorage.setItem(LS, JSON.stringify(copy)); ok = true; } catch (e) {}
  return ok;
}
export const oldCopy = () => { try { return localStorage.getItem(BACKUP); } catch (e) { return null; } };

/* --------------------------------------------------------------- migración */
const FIXED_FROM_V4 = { lectura: 'lectura', subrayado: 'lectura', esquemas: 'esquema', mapas: 'esquema', resumen: 'esquema', ejercicios: 'ejercicios', rehacer: 'ejercicios' };
export function migrate(data, today = todayISO()) {
  const s = emptyState();
  if (!data || typeof data !== 'object') return s;
  s.createdAt = data.createdAt || s.createdAt;
  if ((Number(data.schema) || 0) >= 8) {
    const st = data.settings || {};
    s.settings = {
      maxSubjects: clampN(st.maxSubjects, 0, 8, DEFAULT_SETTINGS.maxSubjects),
      factor: Math.min(1, Math.max(0.5, Number(st.factor) || 1)),
      block: st.block == null ? E.DEFAULT_BLOCK : clampN(st.block, 0, 240, E.DEFAULT_BLOCK),
      nightUntil: st.nightUntil == null ? 6 : clampN(st.nightUntil, 0, 10, 6),
      pomo: { work: clampN(st.pomo?.work, 5, 90, 25), brk: clampN(st.pomo?.brk, 1, 30, 5) }
    };
    s.time = (data.time || []).filter(x => x && iso(x.date) && Number(x.min) > 0).map(x => ({ id: x.id || uid('m'), date: x.date, min: clampN(x.min, 1, 960, 1), sid: x.sid || null, what: String(x.what || '').slice(0, 80) }));
    s.timer = data.timer && Number(data.timer.startedAt) ? { mode: data.timer.mode === 'pomo' ? 'pomo' : 'crono', sid: data.timer.sid || null, ctx: data.timer.ctx || null, startedAt: Number(data.timer.startedAt), acc: Number(data.timer.acc) || 0, running: !!data.timer.running } : null;
    s.feel = {}; for (const [k, v] of Object.entries(data.feel || {})) if (ISO.test(k) && [-1, 0, 1].includes(Number(v))) s.feel[k] = Number(v);
    s.asked = iso(data.asked);
    s.night = data.night && iso(data.night.date) ? { date: data.night.date, keep: !!data.night.keep } : null;
    s.week = Array.isArray(data.week) && data.week.length === 7 ? data.week.map(v => clampN(v, 0, 960, 420)) : s.week;
    s.days = {}; for (const [k, v] of Object.entries(data.days || {})) if (ISO.test(k)) s.days[k] = clampN(v, 0, 960, 0);
    s.subjects = (data.subjects || []).filter(x => x && x.id).map(x => normSubject(x, today));
    const ids = new Set(s.subjects.map(x => x.id));
    s.topics = (data.topics || []).filter(t => t && ids.has(t.sid)).map(normTopic);
    s.mocks = (data.mocks || []).filter(m => m && ids.has(m.sid) && iso(m.date)).map(m => ({ sid: m.sid, date: m.date, grade: Number.isFinite(Number(m.grade)) && m.grade !== null ? Number(m.grade) : null }));
    s.extras = (data.extras || []).filter(x => x && iso(x.date)).map(x => normExtra(ids.has(x.sid) ? x : { ...x, sid: null }));
    s.own = O.normOwn(data.own, s.topics, s.subjects);
    s.cards = C.normCards(data.cards);
    // al estrenar los cromos solo cuentan las horas a partir de ahora (nada de 20 cromos de golpe)
    if (!data.cards) s.cards.hours = Math.floor(s.time.reduce((a, x) => a + x.min, 0) / 300);
    return s;
  }
  // v4 o anterior: se conservan asignaturas, temas, fecha de examen, pasos hechos y repasos
  const exams = (data.exams || []).filter(e => e && e.subjectId && iso(e.date) && e.status !== 'archived');
  s.subjects = (data.subjects || []).filter(x => x && x.id).map(x => {
    const ex = exams.filter(e => e.subjectId === x.id).map(e => e.date).sort();
    const exam = ex.find(d => d >= today) || ex[ex.length - 1] || null;
    const ks = (x.passes || []).map(v => v.k);
    return normSubject({ id: x.id, name: x.name, color: x.color, exam, exercises: ks.includes('ejercicios') || x.kind === 'practica' || x.kind === 'mixta' }, today);
  });
  const byId = new Map((data.subjects || []).filter(x => x && x.id).map(x => [x.id, x]));
  const ids = new Set(s.subjects.map(x => x.id));
  s.topics = (data.topics || []).filter(t => t && t.id && ids.has(t.subjectId) && !t.archived).map((t, i) => {
    const done = {};
    for (const v of byId.get(t.subjectId)?.passes || []) {
      const k = FIXED_FROM_V4[v.k], when = t.passes?.[v.id];
      if (k && when) done[k] = iso(when) || today;
    }
    const log = (data.log || []).filter(l => l && l.topicId === t.id && l.rating && l.kind === 'review' && iso(l.date)).map(l => ({ date: l.date, tech: null, res: l.rating >= 3 ? 3 : l.rating === 2 ? 2 : 1 }));
    return normTopic({ id: t.id, sid: t.subjectId, name: t.name, pos: t.position ?? i, done, log }, i);
  });
  return s;
}

/* ---------------------------------------------------------------- acciones */
export const subjectOf = (s, id) => s.subjects.find(x => x.id === id) || null;
export const topicOf = (s, id) => s.topics.find(t => t.id === id) || null;
export const topicsOf = (s, sid) => s.topics.filter(t => t.sid === sid).sort((a, b) => a.pos - b.pos);

export function addSubject(s, x, today) {
  const used = new Set(s.subjects.map(v => v.color));
  const sj = normSubject({ ...x, color: x.color || COLORS.find(c => !used.has(c)) || COLORS[s.subjects.length % COLORS.length], fixed: { start: today, ...(x.fixed || {}) } }, today);
  s.subjects.push(sj); return sj;
}
export function updateSubject(s, id, patch, today) {
  const i = s.subjects.findIndex(x => x.id === id); if (i < 0) return null;
  const cur = s.subjects[i];
  s.subjects[i] = normSubject({ ...cur, ...patch, fixed: { ...cur.fixed, ...(patch.fixed || {}) }, mins: { ...cur.mins, ...(patch.mins || {}) } }, today);
  return s.subjects[i];
}
export function deleteSubject(s, id) {
  s.subjects = s.subjects.filter(x => x.id !== id);
  s.topics = s.topics.filter(t => t.sid !== id);
  s.mocks = s.mocks.filter(m => m.sid !== id);
  for (const x of s.extras) if (x.sid === id) x.sid = null;
}
/* ---------------------------------------------------- mi calendario */
/** Qué pasaría al usar ese texto: { errors, subjects: [{ name, sj, addTopics, examDiff }], items, from, to, free }. No cambia nada. */
export function checkOwn(s, text) {
  const p = O.parsePlan(text), used = new Set();
  const subjects = p.subjects.filter(x => p.items.some(i => sameKey(i.key, x.key))).map(x => {
    const sj = O.matchSubject(s.subjects, x), ts = sj ? topicsOf(s, sj.id) : [];
    if (sj && used.has(sj.id)) p.errors.push(`Dos nombres apuntan a «${sj.name}»`); if (sj) used.add(sj.id);
    const need = [...new Set(p.items.filter(i => sameKey(i.key, x.key)).flatMap(i => i.nums))].sort((a, b) => a - b), top = Math.max(x.topics, 0, ...need);
    let missing = [];
    if (!ts.length) missing = Array.from({ length: top }, (_, i) => i + 1);
    else missing = need.filter(n => !O.topicN(ts, n));
    return { ...x, sj, missing, examDiff: sj?.exam && x.exam && sj.exam !== x.exam ? sj.exam : null };
  });
  const dates = [...p.items.map(i => i.date), ...p.free].sort(), exams = subjects.map(x => x.exam).filter(Boolean);
  return { ...p, subjects, from: dates[0] || null, to: [...dates, ...exams].sort().pop() || null };
}
const sameKey = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Pone en marcha tu calendario: crea lo que falte (asignaturas y temas) sin tocar lo que ya tienes. */
export function useOwn(s, text, today) {
  const c = checkOwn(s, text); if (c.errors.length) return null;
  const byKey = new Map();
  for (const x of c.subjects) {
    const sj = x.sj || addSubject(s, { name: x.name, exam: x.exam, exercises: x.exercises }, today);
    if (x.missing.length) addTopics(s, sj.id, x.missing.map(n => `Tema ${n}`));
    const patch = {};
    if (!sj.exam && x.exam) patch.exam = x.exam;
    if (!sj.exercises && (x.exercises || c.items.some(i => sameKey(i.key, x.key) && (i.kind === 'ejercicios' || i.cat === 'practica')))) patch.exercises = true;
    if (Object.keys(patch).length) updateSubject(s, sj.id, patch, today);
    byKey.set(x.key.trim().toLowerCase(), sj.id);
  }
  const items = c.items.map(({ key, nums, ...i }) => { const sid = byKey.get(key.trim().toLowerCase()), ts = topicsOf(s, sid); return { ...i, sid, tids: nums.map(n => O.topicN(ts, n)?.id).filter(Boolean) }; });
  s.own = O.normOwn({ text, from: c.from, to: c.to, items }, s.topics, s.subjects);
  for (const d of c.free) if (d >= today) setDay(s, d, 0);
  return s.own;
}
export function dropOwn(s) { s.own = null; }

/* tareas concretas de un día: le quitan ese tiempo al estudio y el plan se recoloca */
export const extraOf = (s, id) => s.extras.find(x => x.id === id) || null;
/** Crea la tarea o, si `x.id` ya existe, la cambia. */
export function saveExtra(s, x) {
  const n = normExtra(x), i = s.extras.findIndex(v => v.id === n.id);
  if (i >= 0) s.extras[i] = n; else s.extras.push(n);
  return n;
}
export function deleteExtra(s, id) { s.extras = s.extras.filter(x => x.id !== id); }
export function setExtraDone(s, id, date) { const x = extraOf(s, id); if (x) x.done = date; }
/** Tareas pendientes de un día. Las atrasadas cuentan para hoy. */
export const extrasOn = (s, date, today) => s.extras.filter(x => !x.done && (x.date < today ? today : x.date) === date);
export function addTopics(s, sid, names) {
  const start = topicsOf(s, sid).reduce((m, t) => Math.max(m, t.pos + 1), 0);
  const made = names.map((n, i) => normTopic({ sid, name: typeof n === 'string' ? n : n.name, subs: typeof n === 'string' ? [] : (n.subs || []).map(x => ({ name: x })), pos: start + i }, start + i));
  s.topics.push(...made); return made;
}
/** Convierte un índice pegado en temas con subapartados. Un tema por línea; las líneas con sangría,
    viñeta (-, •, *) o numeración de segundo nivel (3.1, 3.2…) son subapartados del tema anterior. */
export function parseIndex(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const ind = /^[ \t]*/.exec(raw)[0].replace(/\t/g, '  ').length, line = raw.trim();
    const isSub = out.length && (ind >= 2 || /^[-•*·–]\s/.test(line) || /^\d+\.\d+/.test(line));
    if (isSub) out[out.length - 1].subs.push(line.replace(/^[-•*·–]\s+/, '').slice(0, 120));
    else out.push({ name: line.replace(/^(?:[-•*·–]|\d+[.)-])\s+/, '').slice(0, 120), subs: [] });
  }
  return out.slice(0, 80);
}
export const parseTopicList = text => parseIndex(text).map(x => x.name);
export function renameTopic(s, id, name) { const t = topicOf(s, id); if (t && name.trim()) t.name = name.trim().slice(0, 120); }
export function deleteTopic(s, id) { s.topics = s.topics.filter(t => t.id !== id); }
export function moveTopic(s, id, dir) {
  const t = topicOf(s, id); if (!t) return;
  const list = topicsOf(s, t.sid), i = list.indexOf(t), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((x, k) => { x.pos = k; });
}
/** Marca o desmarca un paso de la fase fija. */
export function setFixed(s, tid, k, date, subId = null) {
  const t = topicOf(s, tid); if (!t) return;
  if (!t.subs.length) { if (date) t.done[k] = date; else { delete t.done[k]; delete t.prog[k]; } return; }
  for (const x of t.subs) if (!subId || x.id === subId) { if (date) x.done[k] = date; else { delete x.done[k]; delete x.prog[k]; } }
  // el tema cuenta como hecho cuando lo están todos sus subapartados
  if (t.subs.every(x => x.done[k])) t.done[k] = t.subs.map(x => x.done[k]).sort().pop(); else delete t.done[k];
}
/** Marca hecho un bloque de una tarea partida (f = 1/nº de bloques). Al completar el paso, queda hecho. */
export function addPart(s, tid, k, date, subId, f) {
  const t = topicOf(s, tid); if (!t) return;
  const u = subId ? t.subs.find(x => x.id === subId) : t; if (!u || u.done[k]) return;
  (u.prog[k] = u.prog[k] || []).push({ date, f: Math.min(1, Math.max(0.01, f)) });
  if (u.prog[k].reduce((a, e) => a + e.f, 0) >= 0.99) setFixed(s, tid, k, date, subId);
}
/** Deshace el último bloque hecho ese día (y el «hecho» del paso si lo había completado). */
export function undoPart(s, tid, k, date, subId) {
  const t = topicOf(s, tid); if (!t) return;
  const u = subId ? t.subs.find(x => x.id === subId) : t; if (!u) return;
  const l = u.prog[k] || [], i = l.map(e => e.date).lastIndexOf(date);
  if (u.done[k]) { if (subId) { delete u.done[k]; delete t.done[k]; } else delete t.done[k]; }
  if (i >= 0) l.splice(i, 1);
  if (!l.length) delete u.prog[k];
}
export function addSub(s, tid, name) { const t = topicOf(s, tid); if (!t || !name.trim()) return; t.subs.push({ id: uid('a'), name: name.trim().slice(0, 120), done: {} }); for (const k of E.FIXED) if (t.done[k] && !t.subs.every(x => x.done[k])) delete t.done[k]; }
export function deleteSub(s, tid, id) { const t = topicOf(s, tid); if (!t) return; const was = { ...t.done }; t.subs = t.subs.filter(x => x.id !== id); if (!t.subs.length) Object.assign(t.done, was); else for (const k of E.FIXED) if (t.subs.every(x => x.done[k])) t.done[k] = t.subs.map(x => x.done[k]).sort().pop(); }
export function setTopic(s, tid, patch) { const t = topicOf(s, tid); if (!t) return; const n = normTopic({ ...t, ...patch }, t.pos); Object.assign(t, { ex: n.ex, w: n.w, imp: n.imp }); }
/** Registra una sesión de la fase variable. */
export function logSession(s, tid, tech, res, date) {
  const t = topicOf(s, tid); if (!t) return;
  t.log.push({ date, tech: E.TECHS[tech] ? tech : null, res: Number(res) });
  t.next = null;
}
export function undoSession(s, tid, i) { const t = topicOf(s, tid); if (t) t.log.splice(i, 1); }
/** Elige la técnica de la próxima sesión de un tema (si no, la elige la app). */
export function setNext(s, tid, tech) { const t = topicOf(s, tid); if (t) t.next = E.TECHS[tech] ? tech : null; }
export function addMock(s, sid, date, grade) { s.mocks.push({ sid, date, grade: grade == null || grade === '' || !Number.isFinite(Number(grade)) ? null : Number(grade) }); }
export function setDay(s, date, minutes) { if (minutes == null) delete s.days[date]; else s.days[date] = clampN(minutes, 0, 960, 0); }
export function setWeek(s, i, minutes) { s.week[i] = clampN(minutes, 0, 960, 420); }

export function exportText(s) { return JSON.stringify({ app: 'academia', ...s }, null, 1); }
export function importText(text) {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || !Array.isArray(d.subjects)) throw new Error('No parece una copia de Academia');
  return migrate(d);
}

/* ---------------------------------------------------- tiempo de estudio */
export function addTime(s, { date, min, sid = null, what = '' }) {
  const m = clampN(min, 0, 960, 0); if (!m || !iso(date)) return null;
  const x = { id: uid('m'), date, min: m, sid, what: String(what).slice(0, 80) };
  s.time.push(x); return x;
}
export function deleteTime(s, id) { s.time = s.time.filter(x => x.id !== id); }
/** Minutos estudiados por día (incluye el cronómetro en marcha si se pasa `now`). */
export function minutesByDay(s, now = null, today = null) {
  const m = new Map();
  for (const x of s.time) m.set(x.date, (m.get(x.date) || 0) + x.min);
  if (now != null && today && s.timer) m.set(today, (m.get(today) || 0) + Math.floor(studiedMs(s.timer, now) / 60000));
  return m;
}

/* ---------------------------------------------------- cronómetro y pomodoro */
export function startTimer(s, { mode = 'crono', sid = null, ctx = null }, now) {
  s.timer = { mode: mode === 'pomo' ? 'pomo' : 'crono', sid, ctx, startedAt: now, acc: 0, running: true };
  return s.timer;
}
export const elapsedMs = (tm, now) => (tm ? tm.acc + (tm.running ? Math.max(0, now - tm.startedAt) : 0) : 0);
export function pauseTimer(s, now) { const tm = s.timer; if (tm?.running) { tm.acc = elapsedMs(tm, now); tm.running = false; } }
export function resumeTimer(s, now) { const tm = s.timer; if (tm && !tm.running) { tm.startedAt = now; tm.running = true; } }
export function stopTimer(s) { s.timer = null; }
/** Pomodoro: fase actual, número de pomodoro y lo que queda de la fase (en ms). */
export function pomoInfo(tm, now, pomo = DEFAULT_SETTINGS.pomo) {
  const w = pomo.work * 60000, b = pomo.brk * 60000, t = elapsedMs(tm, now), cyc = w + b;
  const n = Math.floor(t / cyc), r = t % cyc;
  return r < w ? { phase: 'work', n: n + 1, left: w - r } : { phase: 'break', n: n + 1, left: cyc - r };
}
/** Tiempo de estudio real: en pomodoro no cuentan los descansos. */
export function studiedMs(tm, now, pomo = DEFAULT_SETTINGS.pomo) {
  const t = elapsedMs(tm, now);
  if (!tm || tm.mode !== 'pomo') return t;
  const w = pomo.work * 60000, cyc = w + pomo.brk * 60000;
  return Math.floor(t / cyc) * w + Math.min(t % cyc, w);
}

/* ---------------------------------------------------- cómo llevas la carga */
/** Guarda cómo sentiste un día y ajusta el ritmo: «muy pesado» baja un 10 % (hasta el 60 %),
    «me sobró» sube un 5 % (hasta el 100 % de tus horas). Es una regla sencilla, no un modelo. */
export function setFeel(s, date, v) {
  const prev = s.feel[date];
  s.feel[date] = v;
  if (prev === v) return;
  const undo = prev === -1 ? 0.1 : prev === 1 ? -0.05 : 0;
  const delta = v === -1 ? -0.1 : v === 1 ? 0.05 : 0;
  s.settings.factor = Math.round(Math.min(1, Math.max(0.6, s.settings.factor + undo + delta)) * 100) / 100;
}
export function heavyStreak(s, today) {
  let n = 0;
  for (let d = E.toDay(today) - 1; ; d--) { if (s.feel[E.fromDay(d)] === -1) n++; else break; }
  return n;
}

/* ---------------------------------------------------- cromos */
/** Da los cromos ganados: uno por terminar el plan del día y otro por cada 5 h estudiadas. */
export function awardCards(s, iso, dayDone) {
  return C.award(s.cards, { iso, dayDone, totalMin: s.time.reduce((a, x) => a + x.min, 0) });
}

/* Academia · datos. Todo vive en este dispositivo: IndexedDB con copia en localStorage.
   v4: la app gira en torno a la repetición espaciada. El historial de cada tema (sesiones con
   su valoración) es la única fuente de verdad; los repasos se recalculan a partir de él. */
import * as SR from './srs.js';
import { emptyRewards, normalizeRewards } from './rewards.js';
import * as St from './study.js';
import * as P from './plan.js';

const DB = 'academia', STORE = 'kv', KEY = 'state', LS = 'academia-state', LEGACY = 'academia-v3-copia';
export const SCHEMA = 7;
const V4 = 5; // primera versión de datos de la repetición espaciada

export const SUBJECT_COLORS = ['#ff7a59', '#20a98a', '#6e83f5', '#e2659b', '#9a72f0', '#e8a317', '#4fae5a', '#3aa2d6', '#8e8a80'];

export function todayISO(now = new Date()) {
  const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, '0'), d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const DEFAULT_APP_SETTINGS = {
  srs: { ...SR.DEFAULT_SRS },
  heat: [1, 2, 4],              // umbrales (h) del calendario de horas
  pomo: { work: 25, brk: 5, long: 15, every: 4 },
  load: { ...P.DEFAULT_LOAD }
};

export function emptyState() {
  return {
    schema: SCHEMA,
    createdAt: new Date().toISOString(),
    onboarded: false,
    settings: JSON.parse(JSON.stringify(DEFAULT_APP_SETTINGS)),
    subjects: [], exams: [], topics: [],
    log: [],              // { id, date, at, minutes, subjectId, topicId, kind: 'learn'|'review'|'session', rating, sid }
    timer: null,
    lastOpen: null,
    notice: null,         // avisos ya vistos
    profile: St.emptyProfile(),
    grades: {},           // asignatura → { target, components, items } (notas)
    term: { start: null, end: null },   // periodo de clases (cuatrimestre)
    holidays: [],         // { id, from, to, name }: sin clase
    rewards: emptyRewards()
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
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
    r.onblocked = () => res(null);
  });
  return dbp;
}

export async function load() {
  let data = null;
  const d = await db();
  if (d) {
    data = await new Promise(res => {
      try { const q = d.transaction(STORE).objectStore(STORE).get(KEY); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }
      catch (e) { res(null); }
    });
  }
  if (!data) { try { data = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {} }
  // antes de convertir una versión anterior, se guarda una copia tal cual (por si acaso)
  if (data && (Number(data.schema) || 0) < V4 && !hasLegacyCopy()) { try { localStorage.setItem(LEGACY, JSON.stringify({ ...data, plan: null })); } catch (e) {} }
  return migrate(data);
}

export const hasLegacyCopy = () => { try { return !!localStorage.getItem(LEGACY); } catch (e) { return false; } };
export const legacyCopy = () => { try { return localStorage.getItem(LEGACY); } catch (e) { return null; } };

export async function save(state) {
  const copy = JSON.parse(JSON.stringify(state));
  let ok = false;
  const d = await db();
  if (d) {
    ok = await new Promise(res => {
      try { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(copy, KEY); t.oncomplete = () => res(true); t.onerror = () => res(false); }
      catch (e) { res(false); }
    });
  }
  try { localStorage.setItem(LS, JSON.stringify(copy)); ok = true; } catch (e) {}
  return ok;
}

/* --------------------------------------------------------------- migración */
const PERCEIVED = { facil: 4, media: 3, dificil: 2 };
const UNDERSTAND = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 4 };

/** Convierte un registro de la v3 (planificador) al de la v4. */
function legacyLog(l, examSubject) {
  if (!l || l.status === 'skipped') return null;
  const minutes = Math.max(0, Math.round(Number(l.minutes) || 0));
  const subjectId = l.subjectId || examSubject.get(l.examId) || null;
  const ph = Number(l.phase) || 0;
  let kind = 'session';
  if (l.topicId) {
    if (l.kind === 'review' || l.kind === 'directed' || ph === 4 || ph === 6) kind = 'review';
    else if (l.kind === 'phase' || [1, 2, 3, 5].includes(ph)) kind = 'learn';
  }
  if (kind === 'session' && !minutes) return null;
  const rating = kind === 'session' ? null : PERCEIVED[l.perceived] || UNDERSTAND[l.understanding] || 3;
  return { id: l.id || uid('l'), date: l.date, at: Number(l.at) || 0, minutes, subjectId, topicId: kind === 'session' ? null : l.topicId, kind, rating, legacy: true };
}

function normSubject(x) {
  return {
    id: x.id, name: String(x.name || 'Asignatura'), color: x.color || SUBJECT_COLORS[0],
    kind: St.KINDS.some(([k]) => k === x.kind) ? x.kind : 'teorica',
    method: St.METHODS.some(([k]) => k === x.method) ? x.method : 'vueltas',
    passes: Array.isArray(x.passes) ? x.passes.filter(v => v && v.id && v.name).map(v => ({ id: v.id, name: String(v.name).slice(0, 40), k: v.k || null })) : [],
    sheets: Array.isArray(x.sheets) ? x.sheets.filter(v => v && v.id).map(v => ({ id: v.id, name: String(v.name || 'Boletín').slice(0, 60), total: Math.max(0, Math.round(Number(v.total) || 0)), done: Math.max(0, Math.round(Number(v.done) || 0)), topicId: v.topicId || null })) : [],
    plan: P.normalizePlan(x.plan),
    slots: Array.isArray(x.slots) ? x.slots.filter(v => v && Number(v.wd) >= 0 && Number(v.wd) <= 6 && P.slotHours(v) > 0).map(v => ({ id: v.id || uid('h'), wd: Number(v.wd), from: v.from, to: v.to, kind: String(v.kind || '').slice(0, 30) })) : [],
    sessions: Array.isArray(x.sessions) ? x.sessions.filter(v => v && /^\d{4}-\d{2}-\d{2}$/.test(v.date)).map(v => ({ id: v.id || uid('c'), date: v.date, title: String(v.title || 'Clase').slice(0, 120), rel: P.SESSION_LABEL[v.rel] ? v.rel : 'normal', why: String(v.why || '').slice(0, 160) })) : [],
    attendance: { min: Number(x.attendance?.min) > 0 ? Math.min(100, Math.round(Number(x.attendance.min))) : null, missed: Array.isArray(x.attendance?.missed) ? [...new Set(x.attendance.missed.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort() : [] }
  };
}

export function migrate(data) {
  const base = emptyState();
  if (!data || typeof data !== 'object') return base;
  const old = Number(data.schema) || 0;
  const s = { ...base };
  s.createdAt = data.createdAt || base.createdAt;
  s.onboarded = !!data.onboarded;
  s.lastOpen = data.lastOpen || null;
  s.notice = old >= V4 ? data.notice || null : null;
  s.profile = St.normalizeProfile(data.profile);
  const st = data.settings || {};
  s.settings = {
    srs: SR.normalizeSrs(st.srs || {}),
    heat: Array.isArray(st.heat) && st.heat.length === 3 && old >= V4 ? st.heat.map(Number) : base.settings.heat.slice(),
    pomo: { ...DEFAULT_APP_SETTINGS.pomo, ...(st.pomo || {}) },
    load: P.normalizeLoad(st.load || {})
  };
  const iso = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  s.term = { start: iso(data.term?.start), end: iso(data.term?.end) };
  s.holidays = Array.isArray(data.holidays) ? data.holidays.filter(h => h && iso(h.from)).map(h => ({ id: h.id || uid('v'), from: h.from, to: iso(h.to) && h.to >= h.from ? h.to : h.from, name: String(h.name || 'Vacaciones').slice(0, 40) })) : [];
  s.subjects = Array.isArray(data.subjects) ? data.subjects.filter(x => x && x.id).map(normSubject) : [];
  s.exams = Array.isArray(data.exams) ? data.exams.filter(e => e && e.id && e.date).map(e => ({
    id: e.id, subjectId: e.subjectId, date: e.date, time: e.time || '', name: e.name || '',
    target: e.target != null ? Number(e.target) : null, reward: e.reward || '', result: e.result || null, status: e.status === 'archived' ? 'archived' : 'active'
  })) : [];
  for (const x of s.subjects) if (!x.passes.length && old < SCHEMA) x.passes = St.defaultPasses(s.profile, x.kind, uid);
  const examSubject = new Map(s.exams.map(e => [e.id, e.subjectId]));
  // temas: en la v3 colgaban de un examen; ahora, de la asignatura
  s.topics = (Array.isArray(data.topics) ? data.topics : []).map((t, i) => {
    const subjectId = t.subjectId || examSubject.get(t.examId);
    if (!t || !t.id || !subjectId) return null;
    return {
      id: t.id, subjectId, name: String(t.name || `Tema ${i + 1}`),
      difficulty: SR.DIFFS.includes(t.difficulty) ? t.difficulty : 'media',
      position: Number.isFinite(Number(t.position)) ? Number(t.position) : i,
      createdAt: t.createdAt || s.createdAt.slice(0, 10), note: t.note || '',
      manualDue: t.manualDue && t.manualDue.date ? t.manualDue : null, archived: !!t.archived,
      importance: St.IMPORTANCE.includes(t.importance) ? t.importance : null, why: String(t.why || ''),
      subs: Array.isArray(t.subs) ? t.subs.filter(x => x && x.name).map(x => ({ id: x.id || uid('a'), name: String(x.name).slice(0, 120), importance: St.IMPORTANCE.includes(x.importance) ? x.importance : 'media' })) : [],
      passes: t.passes && typeof t.passes === 'object' ? { ...t.passes } : {}
    };
  }).filter(Boolean);
  const subjectIds = new Set(s.subjects.map(x => x.id));
  for (const t of s.topics) if (!subjectIds.has(t.subjectId)) t.subjectId = s.subjects[0]?.id || t.subjectId;
  const topicIds = new Set(s.topics.map(t => t.id));
  const log = Array.isArray(data.log) ? data.log : [];
  s.log = old >= V4
    ? log.filter(l => l && l.date).map(l => ({ ...l, topicId: topicIds.has(l.topicId) ? l.topicId : null, kind: topicIds.has(l.topicId) ? l.kind : 'session', rating: topicIds.has(l.topicId) ? l.rating : null }))
    : log.map(l => legacyLog(l, examSubject)).filter(Boolean).map(l => (topicIds.has(l.topicId) ? l : { ...l, topicId: null, kind: 'session', rating: null })).filter(l => l.kind !== 'session' || l.minutes > 0);
  s.timer = old >= V4 && data.timer && data.timer.startedAt ? data.timer : null;
  s.grades = data.grades && typeof data.grades === 'object' ? data.grades : {};
  s.rewards = normalizeRewards(data.rewards && typeof data.rewards === 'object' ? data.rewards : null);
  s.schema = SCHEMA;
  return s;
}

export function exportJSON(state) {
  return JSON.stringify({ app: 'academia', exportedAt: new Date().toISOString(), ...state }, null, 1);
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || (data.app && data.app !== 'academia') || !Array.isArray(data.subjects)) throw new Error('No es una copia de Academia');
  return migrate(data);
}

/* --------------------------------------------------------------- consultas */
export const subjectOf = (s, id) => s.subjects.find(x => x.id === id);
export const examOf = (s, id) => s.exams.find(x => x.id === id);
export const topicOf = (s, id) => s.topics.find(x => x.id === id);
export const topicsOfSubject = (s, sid) => s.topics.filter(t => t.subjectId === sid && !t.archived).sort((a, b) => a.position - b.position);
export const activeExams = s => s.exams.filter(e => e.status !== 'archived');
export const nextColor = s => SUBJECT_COLORS[s.subjects.length % SUBJECT_COLORS.length];

/** Historial de cada tema (lo que usa el motor). */
export function eventsByTopic(s) {
  const m = new Map();
  for (const l of s.log) {
    if (!l.topicId || !l.rating || (l.kind !== 'learn' && l.kind !== 'review')) continue;
    if (!m.has(l.topicId)) m.set(l.topicId, []);
    m.get(l.topicId).push({ date: l.date, kind: l.kind, rating: l.rating, at: l.at || 0, id: l.id });
  }
  return m;
}

/** Nota objetivo que usa cada asignatura: la del próximo examen o, si no, la de la pestaña Notas. */
export function targetGradeOf(s, sid, today) {
  const ex = s.exams.filter(e => e.subjectId === sid && e.status !== 'archived' && e.date >= (today || '')).sort((a, b) => a.date.localeCompare(b.date))[0];
  const g = ex?.target ?? s.grades?.[sid]?.target;
  return g == null || g === '' || !Number.isFinite(Number(g)) ? null : Number(g);
}
export function offsetsOf(s, today) {
  return new Map(s.subjects.map(x => [x.id, SR.gradeOffset(targetGradeOf(s, x.id, today))]));
}
/** Próximo repaso de cada tema, con los ajustes actuales. */
export function scheduleOf(s, today) {
  return SR.schedule({ topics: s.topics, events: eventsByTopic(s), exams: s.exams, settings: s.settings.srs, today, offsets: offsetsOf(s, today) });
}
/** Agenda de todos los días (plan de cada asignatura y repasos). */
export function agendaOf(s, today, sched = scheduleOf(s, today)) {
  return P.buildAgenda({ subjects: s.subjects, topics: s.topics, events: eventsByTopic(s), exams: s.exams, settings: s.settings,
    term: s.term, holidays: s.holidays, offsets: offsetsOf(s, today), sched, today });
}

/* ------------------------------------------------------- plan diseñado por la app */
/**
 * Propone las vueltas de una asignatura según el examen y tus gustos, y comprueba si caben en tus fechas.
 * Si no caben, quita pasos opcionales (nunca los «sí o sí») hasta que quepan o no quede nada que quitar.
 */
export function designPlanFor(s, sid, { exam, must = [], start, end = null, reviewDays }, today) {
  const sj = subjectOf(s, sid); if (!sj) return null;
  const d = St.designPlan({ profile: s.profile, kind: sj.kind, exam, must });
  const byK = new Map(sj.passes.filter(v => v.k).map(v => [v.k, v.id]));
  const fit = steps => {
    const passes = steps.map(k => ({ id: byK.get(k) || 'nuevo-' + k, name: St.stepName(d, k), k }));
    const tmp = { ...sj, method: 'vueltas', passes, plan: P.normalizePlan({ ...sj.plan, start, end, reviewDays, exam, must, style: 'escalonado' }) };
    const ag = P.buildAgenda({ subjects: s.subjects.map(x => (x.id === sid ? tmp : x)), topics: s.topics, events: eventsByTopic(s), exams: s.exams,
      settings: s.settings, term: s.term, holidays: s.holidays, offsets: offsetsOf(s, today), sched: scheduleOf(s, today), today });
    return { info: ag.info.get(sid), agenda: ag, passes };
  };
  let steps = d.steps.slice(), r = fit(steps);
  const dropped = [];
  for (const k of d.dropOrder) {
    if (!r.info?.active || !r.info.overflow.length) break;
    steps = steps.filter(x => x !== k); dropped.push(k); r = fit(steps);
  }
  return { ...d, steps, dropped, info: r.info, agenda: r.agenda, passes: r.passes };
}
/** Aplica la propuesta: las vueltas (conservando lo ya marcado en pasos que siguen) y las fechas. */
export function applyDesign(s, sid, design, { exam, must = [], start, end = null, reviewDays }) {
  const sj = subjectOf(s, sid); if (!sj) return null;
  const byK = new Map(sj.passes.filter(v => v.k).map(v => [v.k, v.id]));
  const passes = design.steps.map(k => ({ id: byK.get(k) || uid('v'), name: St.stepName(design, k), k }));
  saveSubject(s, { id: sid, method: 'vueltas', passes });
  return savePlan(s, sid, { start, end, reviewDays, exam, must, style: 'escalonado' });
}
/** Lo que se perdería al aplicar: temas con marcas en pasos que desaparecen. */
export function lostTicks(s, sid, steps) {
  const sj = subjectOf(s, sid); if (!sj) return 0;
  const keep = new Set(sj.passes.filter(v => v.k && steps.includes(v.k)).map(v => v.id));
  return topicsOfSubject(s, sid).filter(t => Object.keys(t.passes || {}).some(k => !keep.has(k))).length;
}
export function markMock(s, sid, date, grade = null) {
  const sj = subjectOf(s, sid); if (!sj) return;
  sj.plan.mocks.push({ date, grade: grade == null || grade === '' || !Number.isFinite(Number(grade)) ? null : Number(grade) });
}

/* ------------------------------------------------------------ plan y clases */
export function savePlan(s, sid, patch) {
  const x = subjectOf(s, sid); if (!x) return null;
  x.plan = P.normalizePlan({ ...x.plan, ...patch });
  return x.plan;
}
export function addSlot(s, sid, { wd, from, to, kind = '' }) {
  const x = subjectOf(s, sid); if (!x) return null;
  const sl = { id: uid('h'), wd: Number(wd), from, to, kind: String(kind).slice(0, 30) };
  if (!(P.slotHours(sl) > 0) || !(sl.wd >= 0 && sl.wd <= 6)) return null;
  x.slots.push(sl); x.slots.sort((a, b) => a.wd - b.wd || a.from.localeCompare(b.from));
  return sl;
}
export function deleteSlot(s, sid, id) { const x = subjectOf(s, sid); if (x) x.slots = x.slots.filter(v => v.id !== id); }
/** Sesiones del programa del profesor: sustituye las de las mismas fechas y añade las nuevas. */
export function applySessions(s, sid, list) {
  const x = subjectOf(s, sid); if (!x) return 0;
  const dates = new Set(list.map(v => v.date));
  x.sessions = [...x.sessions.filter(v => !dates.has(v.date)), ...list.map(v => ({ id: uid('c'), date: v.date, title: v.title, rel: v.rel, why: v.why || '' }))].sort((a, b) => a.date.localeCompare(b.date));
  return list.length;
}
export function setSessionRel(s, sid, id, rel) { const v = subjectOf(s, sid)?.sessions.find(z => z.id === id); if (v && P.SESSION_LABEL[rel]) v.rel = rel; }
export function deleteSession(s, sid, id) { const x = subjectOf(s, sid); if (x) x.sessions = x.sessions.filter(v => v.id !== id); }
export function toggleMissed(s, sid, date) {
  const x = subjectOf(s, sid); if (!x) return false;
  const a = x.attendance.missed, i = a.indexOf(date);
  if (i >= 0) { a.splice(i, 1); return false; }
  a.push(date); a.sort(); return true;
}
export function addHoliday(s, { from, to, name }) {
  if (!from) return null;
  const h = { id: uid('v'), from, to: to && to >= from ? to : from, name: String(name || 'Vacaciones').slice(0, 40) };
  s.holidays.push(h); s.holidays.sort((a, b) => a.from.localeCompare(b.from));
  return h;
}
export function deleteHoliday(s, id) { s.holidays = s.holidays.filter(h => h.id !== id); }

/* ------------------------------------------------------------- asignaturas */
export function saveSubject(s, { id, name, color, kind, method, passes }) {
  const x = id && subjectOf(s, id);
  if (x) {
    x.name = name ?? x.name; x.color = color ?? x.color; x.kind = kind ?? x.kind; x.method = method ?? x.method;
    if (passes) {
      const keep = new Set(passes.map(v => v.id));
      x.passes = passes;
      for (const t of s.topics) if (t.subjectId === x.id) for (const k of Object.keys(t.passes || {})) if (!keep.has(k)) delete t.passes[k];
    }
    return x;
  }
  const k = kind || 'teorica';
  const n = normSubject({ id: uid('s'), name: String(name || 'Asignatura').slice(0, 60), color: color || nextColor(s), kind: k,
    method: method || (s.profile?.vueltas === 'no' ? 'temas' : 'vueltas'), passes: passes || St.defaultPasses(s.profile, k, uid) });
  s.subjects.push(n);
  return n;
}

/* ------------------------------------------------- perfil, vueltas y boletines */
/** Guarda el perfil y lo traslada a los ajustes de repaso (se pueden seguir cambiando a mano). */
export function applyProfile(s, profile, { refreshPasses = true } = {}) {
  s.profile = { ...St.normalizeProfile(profile), done: true };
  // asignaturas en las que aún no has marcado ningún paso: se les pone la combinación recomendada
  if (refreshPasses) for (const sj of s.subjects) {
    const started = s.topics.some(t => t.subjectId === sj.id && Object.keys(t.passes || {}).length);
    if (!started) sj.passes = St.defaultPasses(s.profile, sj.kind, uid);
  }
  s.settings.srs = SR.normalizeSrs({ ...s.settings.srs, target: St.PROFILE_TARGET[s.profile.reviews], pace: St.PROFILE_PACE[s.profile.speed] });
}
/** Marca o desmarca un paso (vuelta) de un tema. */
export function togglePass(s, topicId, passId, date) {
  const t = topicOf(s, topicId); if (!t) return false;
  t.passes = t.passes || {};
  if (t.passes[passId]) { delete t.passes[passId]; return false; }
  t.passes[passId] = date; return true;
}
export function saveSheet(s, subjectId, sheet) {
  const sj = subjectOf(s, subjectId); if (!sj) return null;
  const clean = { name: String(sheet.name || 'Boletín').slice(0, 60), total: Math.max(0, Math.round(Number(sheet.total) || 0)), topicId: sheet.topicId || null };
  const x = sheet.id && sj.sheets.find(v => v.id === sheet.id);
  if (x) { Object.assign(x, clean); x.done = Math.min(x.done, x.total); return x; }
  const n = { id: uid('b'), ...clean, done: 0 };
  sj.sheets.push(n); return n;
}
export function bumpSheet(s, subjectId, id, d) {
  const x = subjectOf(s, subjectId)?.sheets.find(v => v.id === id); if (!x) return;
  x.done = Math.max(0, Math.min(x.total, x.done + d));
}
export function deleteSheet(s, subjectId, id) { const sj = subjectOf(s, subjectId); if (sj) sj.sheets = sj.sheets.filter(v => v.id !== id); }
/** Aplica las prioridades (ya emparejadas con matchPriorities). Los temas que no existan se crean. */
export function applyPriorities(s, subjectId, matched, today, { replaceSubs = true } = {}) {
  let updated = 0, created = 0;
  for (const m of matched) {
    let t = m.topic;
    if (!t) { [t] = addTopics(s, subjectId, [{ name: m.name, difficulty: 'media' }], today); created++; } else updated++;
    if (m.importance) t.importance = m.importance;
    t.why = m.why || t.why || '';
    if (m.subs.length && (replaceSubs || !t.subs.length)) t.subs = m.subs.map(x => ({ id: uid('a'), name: x.name, importance: x.importance }));
  }
  return { updated, created };
}

export function deleteSubject(s, id) {
  const tids = new Set(s.topics.filter(t => t.subjectId === id).map(t => t.id));
  s.subjects = s.subjects.filter(x => x.id !== id);
  s.topics = s.topics.filter(t => t.subjectId !== id);
  s.exams = s.exams.filter(e => e.subjectId !== id);
  delete s.grades[id];
  // las horas se quedan en el calendario, sin tema
  for (const l of s.log) if (tids.has(l.topicId)) { l.topicId = null; l.kind = 'session'; l.rating = null; }
  s.log = s.log.filter(l => l.kind !== 'session' || l.minutes > 0);
}

/* ------------------------------------------------------------------- temas */
/** Una línea por tema: «Nombre» o «Nombre | dificultad». */
export function parseTopicList(text, def = 'media') {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/^\s*[-*•·]\s*/, '').trim();
    if (!line || /^nombre\s*\|/i.test(line)) continue;
    const parts = line.split('|').map(x => x.trim());
    const name = parts[0];
    if (!name) continue;
    const d = (parts[parts.length - 1] || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const difficulty = parts.length > 1 && /^(facil|media|dificil)$/.test(d) ? d : (SR.DIFFS.includes(def) ? def : 'media');
    out.push({ name: name.slice(0, 120), difficulty });
  }
  return out;
}

export function addTopics(s, subjectId, list, today) {
  const start = s.topics.filter(t => t.subjectId === subjectId).reduce((m, t) => Math.max(m, t.position + 1), 0);
  const made = list.map((x, i) => ({ id: uid('t'), subjectId, name: String(x.name).slice(0, 120), difficulty: SR.DIFFS.includes(x.difficulty) ? x.difficulty : 'media', position: start + i, createdAt: today, note: '', manualDue: null, archived: false, importance: null, why: '', subs: [], passes: {} }));
  s.topics.push(...made);
  return made;
}
export function deleteTopic(s, id) {
  s.topics = s.topics.filter(t => t.id !== id);
  for (const l of s.log) if (l.topicId === id) { l.topicId = null; l.kind = 'session'; l.rating = null; }
  s.log = s.log.filter(l => l.kind !== 'session' || l.minutes > 0);
}
export function moveTopic(s, id, dir) {
  const t = topicOf(s, id); if (!t) return;
  const list = topicsOfSubject(s, t.subjectId);
  const i = list.indexOf(t), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i].position, list[j].position] = [list[j].position, list[i].position];
}
/** Mueve a mano el próximo repaso (vale hasta la siguiente sesión del tema). */
export function setManualDue(s, id, date, lastDate) {
  const t = topicOf(s, id); if (!t) return;
  t.manualDue = date ? { date, after: lastDate } : null;
}

/* -------------------------------------------------------------------- exámenes */
export function saveExam(s, exam) {
  const e = exam.id && examOf(s, exam.id);
  if (e) { Object.assign(e, exam); return e; }
  const n = { id: uid('e'), subjectId: exam.subjectId, date: exam.date, time: exam.time || '', name: exam.name || '', target: exam.target ?? 7, reward: exam.reward || '', result: null, status: 'active' };
  s.exams.push(n);
  return n;
}
export function deleteExam(s, id) { s.exams = s.exams.filter(e => e.id !== id); }

/* --------------------------------------------------------------------- registro */
/**
 * Registra una sesión. items: [{ topicId, kind: 'learn'|'review', rating }]. Sin temas, queda solo
 * como horas de estudio. Los minutos se reparten entre los temas (solo cuentan para las horas).
 */
export function recordSession(s, { date, minutes = 0, subjectId = null, items = [] }) {
  const sid = uid('ss');
  const at = Date.now();
  const mins = Math.max(0, Math.round(Number(minutes) || 0));
  const made = [];
  if (!items.length) {
    if (!mins) return made;
    made.push({ id: uid('l'), date, at, minutes: mins, subjectId, topicId: null, kind: 'session', rating: null, sid });
  } else {
    const each = Math.floor(mins / items.length);
    items.forEach((it, i) => {
      const t = topicOf(s, it.topicId);
      made.push({
        id: uid('l'), date, at: at + i, minutes: each + (i === 0 ? mins - each * items.length : 0),
        subjectId: t?.subjectId || subjectId, topicId: it.topicId, kind: it.kind === 'learn' ? 'learn' : 'review', rating: Number(it.rating) || 3, sid
      });
      if (t) {
        t.manualDue = null;
        const sj = subjectOf(s, t.subjectId);
        for (const pid of it.passes || []) if ((sj?.passes || []).some(v => v.id === pid)) t.passes[pid] = t.passes[pid] || date;
        // un repaso con todas las vueltas hechas cuenta como el paso «repasar»
        const rp = P.reviewPassOf(sj);
        if (rp && it.kind !== 'learn' && !P.nextPass(sj, t) && !(it.passes || []).length) t.passes[rp.id] = t.passes[rp.id] || date;
      }
    });
  }
  s.log.push(...made);
  return made;
}
export function deleteLog(s, id) { s.log = s.log.filter(l => l.id !== id); }
export function deleteSessionGroup(s, sid) { s.log = s.log.filter(l => l.sid !== sid); }

/** Minutos estudiados por día (para el calendario de horas). */
export function minutesByDay(s) {
  const m = new Map();
  for (const l of s.log) if (l.minutes > 0) m.set(l.date, (m.get(l.date) || 0) + l.minutes);
  return m;
}

/** Repasos y estudios hechos cada día. */
export function eventsByDay(s) {
  const m = new Map();
  for (const l of s.log) if (l.topicId && l.rating) { if (!m.has(l.date)) m.set(l.date, []); m.get(l.date).push(l); }
  return m;
}

/** Estadísticas de un periodo. */
export function statsFor(s, from, to) {
  const logs = s.log.filter(l => l.date >= from && l.date <= to);
  const timed = logs.filter(l => l.minutes > 0);
  const total = timed.reduce((t, l) => t + l.minutes, 0);
  const bySubject = new Map(), byWeekday = Array(7).fill(0), days = new Set(), revByDay = new Map();
  for (const l of timed) {
    bySubject.set(l.subjectId || '', (bySubject.get(l.subjectId || '') || 0) + l.minutes);
    byWeekday[SR.weekday(SR.toDay(l.date))] += l.minutes;
    days.add(l.date);
  }
  const reviews = logs.filter(l => l.kind === 'review' && l.rating);
  const learns = logs.filter(l => l.kind === 'learn' && l.rating);
  for (const l of reviews) revByDay.set(l.date, (revByDay.get(l.date) || 0) + 1);
  const ratings = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const l of reviews) ratings[l.rating]++;
  const sessions = new Set(logs.map(l => l.sid || l.id)).size;
  return {
    total, sessions, days: days.size, reviews: reviews.length, learns: learns.length,
    recall: reviews.length ? (reviews.length - ratings[1]) / reviews.length : null,
    ratings, byWeekday, revByDay,
    bySubject: [...bySubject.entries()].map(([subjectId, minutes]) => ({ subjectId, minutes })).sort((a, b) => b.minutes - a.minutes)
  };
}

/** Racha de días con algún repaso o estudio registrado (hoy cuenta si ya hay algo). */
export function activityStreak(s, today) {
  const days = new Set(s.log.filter(l => (l.topicId && l.rating) || l.minutes > 0).map(l => l.date));
  let d = SR.toDay(today), n = 0;
  if (!days.has(today)) d--;
  while (days.has(SR.fromDay(d))) { n++; d--; }
  return n;
}

/* ------------------------------------------------------------------ temporizador */
/** mode: 'stopwatch' | 'pomodoro'. ctx: { subjectId, topicId, kind } para preguntar al terminar. */
export function startTimer(s, { mode = 'pomodoro', ctx = {} } = {}) {
  s.timer = { mode, ctx, pomo: { ...s.settings.pomo }, startedAt: Date.now(), accumulated: 0, running: true };
}
export function timerElapsed(t, now = Date.now()) {
  if (!t) return 0;
  return t.accumulated + (t.running ? now - t.startedAt : 0);
}
/** Estado del pomodoro: bloque actual, tiempo que le queda y minutos de estudio (sin descansos). */
export function pomoInfo(t, now = Date.now()) {
  const el = timerElapsed(t, now);
  const c = t.pomo || DEFAULT_APP_SETTINGS.pomo;
  const W = Math.max(1, c.work) * 60000;
  let acc = 0, study = 0, n = 0;
  for (let guard = 0; guard < 1000; guard++) {
    if (el < acc + W) return { phase: 'work', n: n + 1, left: acc + W - el, len: W, study: study + el - acc };
    acc += W; study += W; n++;
    const long = c.every > 0 && n % c.every === 0;
    const B = Math.max(0, long ? c.long : c.brk) * 60000;
    if (el < acc + B) return { phase: 'break', n, long, left: acc + B - el, len: B, study };
    acc += B;
  }
  return { phase: 'work', n, left: 0, len: W, study };
}
export function timerStudyMinutes(t, now = Date.now()) {
  if (!t) return 0;
  const ms = t.mode === 'pomodoro' ? pomoInfo(t, now).study : timerElapsed(t, now);
  return Math.max(1, Math.round(ms / 60000));
}
export function skipBreak(s) {
  const t = s.timer; if (!t || t.mode !== 'pomodoro') return;
  const p = pomoInfo(t);
  if (p.phase === 'break') t.accumulated += p.left;
}
export function pauseTimer(s) { const t = s.timer; if (!t || !t.running) return; t.accumulated = timerElapsed(t); t.running = false; }
export function resumeTimer(s) { const t = s.timer; if (!t || t.running) return; t.startedAt = Date.now(); t.running = true; }
export function cancelTimer(s) { s.timer = null; }

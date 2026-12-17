/* Academia · datos. Todo vive en este dispositivo: IndexedDB con copia en localStorage.
   Aquí están las acciones que cambian el estado; después de cada una se recalcula el plan. */
import * as P from './planner.js';

const DB = 'academia', STORE = 'kv', KEY = 'state', LS = 'academia-state';
export const SCHEMA = 1;

export const SUBJECT_COLORS = ['#5b5bd6', '#2f9e6e', '#d9480f', '#c2255c', '#1c7ed6', '#e8a10c', '#7048e8', '#0c8599', '#868e96'];

export function todayISO(now = new Date()) {
  const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, '0'), d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function emptyState() {
  return {
    schema: SCHEMA,
    createdAt: new Date().toISOString(),
    onboarded: false,
    settings: { maxSubjectsPerDay: 3, minBlock: 30, maxShare: 0.6, autoSpeed: false },
    subjects: [], exams: [], topics: [],
    availability: { weekly: [4, 4, 4, 4, 4, 3, 3], overrides: {} },
    speeds: [],
    progress: {}, examProgress: {},
    assessments: [], sessions: [],
    pinned: [],
    log: [],
    timer: null,
    plan: null,
    lastOpen: null,
    dismissed: []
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
  return migrate(data);
}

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
  try { const slim = { ...copy, plan: null }; localStorage.setItem(LS, JSON.stringify(slim)); ok = true; } catch (e) {}
  return ok;
}

export function migrate(data) {
  const base = emptyState();
  if (!data || typeof data !== 'object') return base;
  const s = { ...base, ...data };
  s.settings = { ...base.settings, ...(data.settings || {}) };
  s.availability = { ...base.availability, ...(data.availability || {}) };
  s.availability.overrides = s.availability.overrides || {};
  for (const k of ['subjects', 'exams', 'topics', 'speeds', 'assessments', 'sessions', 'pinned', 'log', 'dismissed']) if (!Array.isArray(s[k])) s[k] = [];
  for (const k of ['progress', 'examProgress']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  s.schema = SCHEMA;
  return s;
}

export function exportJSON(state) {
  return JSON.stringify({ app: 'academia', exportedAt: new Date().toISOString(), ...state, plan: null }, null, 1);
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || (data.app && data.app !== 'academia') || !Array.isArray(data.exams)) throw new Error('No es una copia de Academia');
  return migrate(data);
}

/* --------------------------------------------------------------- consultas */
export const subjectOf = (s, id) => s.subjects.find(x => x.id === id);
export const examOf = (s, id) => s.exams.find(x => x.id === id);
export const topicOf = (s, id) => s.topics.find(x => x.id === id);
export const topicsOf = (s, examId) => s.topics.filter(t => t.examId === examId).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
export const activeExams = s => s.exams.filter(e => e.status !== 'archived');

export function logToday(s, today) { return s.log.filter(l => l.date === today); }
export function usedToday(s, today) {
  // lo hecho, en parte o saltado hoy ocupa su hueco; la tarea en curso va como fijada
  return logToday(s, today).reduce((t, l) => t + (Number(l.plannedMinutes) || 0), 0);
}

export function engineInput(s, today) {
  const pinned = s.pinned.filter(p => p.date >= today);
  if (s.timer && s.timer.task && !pinned.some(p => p.id === s.timer.task.id)) pinned.push({ ...s.timer.task, date: today, pinned: true });
  return {
    today,
    subjects: s.subjects,
    exams: s.exams.map(e => ({ ...e, subjectName: subjectOf(s, e.subjectId)?.name })),
    topics: s.topics,
    availability: s.availability,
    speeds: s.speeds,
    settings: { maxSubjectsPerDay: s.settings.maxSubjectsPerDay, minBlock: s.settings.minBlock, maxShare: s.settings.maxShare },
    progress: s.progress,
    examProgress: s.examProgress,
    assessments: s.assessments,
    sessions: s.sessions,
    pinned,
    usedToday: usedToday(s, today)
  };
}

/** Recalcula el plan y devuelve un resumen de qué ha cambiado. */
export function recompute(s, today) {
  s.pinned = s.pinned.filter(p => p.date >= today);
  const before = s.plan;
  const plan = P.plan(engineInput(s, today));
  plan.generatedAt = new Date().toISOString();
  s.plan = plan;
  return diffPlans(before, plan);
}

export function diffPlans(a, b) {
  if (!a) return null;
  const tot = p => p.tasks.reduce((t, x) => t + x.minutes, 0);
  const changed = a.status !== b.status;
  const delta = tot(b) - tot(a);
  return { statusBefore: a.status, statusAfter: b.status, changed, deltaMinutes: delta };
}

/* ----------------------------------------------------------------- tareas */
function applyProgress(s, task, { minutes, units, score, date }) {
  const prog = (s.progress[task.topicId] = s.progress[task.topicId] || { units: {} });
  prog.units = prog.units || {};
  const topic = topicOf(s, task.topicId);
  if (task.kind === 'phase') {
    const u = Math.max(0, Number(units) || 0);
    prog.units[task.phase] = (Number(prog.units[task.phase]) || 0) + u;
    if (task.phase === 3 && topic) {
      const k = Number(topic.initialPhase) || 0;
      const base = 3 <= k ? topic.amount : 3 === k + 1 ? Number(topic.initialProgress) || 0 : 0;
      if (base + prog.units[3] >= topic.amount - 1e-6 && !prog.memDone) prog.memDone = date;
    }
    const exam = examOf(s, task.examId);
    if (u > 0 && minutes >= 10) {
      s.sessions.push({
        id: uid('s'), date, subjectId: exam?.subjectId || null, unit: task.unit || 'pages', phase: task.phase,
        difficulty: topic?.difficulty || exam?.difficulty || 'media', units: u, minutes
      });
    }
  } else if (task.kind === 'review') {
    const full = !!(task.finishes || task.whole);
    const doneAll = full && (units == null || units >= 1);
    if (task.extra) { if (doneAll) prog.extraDone = true; }
    else if (doneAll) { prog.reviewsDone = (Number(prog.reviewsDone) || 0) + 1; prog.reviewPartial = 0; prog.lastReview = date; }
    else prog.reviewPartial = (Number(prog.reviewPartial) || 0) + minutes;
    if (score != null && topic) s.assessments.push({ id: uid('a'), topicId: topic.id, examId: task.examId, kind: 'test', date, score });
  } else if (task.kind === 'directed') {
    prog.directedDone = (Number(prog.directedDone) || 0) + minutes;
  } else if (task.kind === 'sim') {
    const ep = (s.examProgress[task.examId] = s.examProgress[task.examId] || {});
    ep.simsDone = (Number(ep.simsDone) || 0) + 1;
    if (score != null) {
      for (const t of topicsOf(s, task.examId)) s.assessments.push({ id: uid('a'), topicId: t.id, examId: task.examId, kind: 'simulacro', date, score, shared: true });
    }
  } else if (task.kind === 'errors') {
    const ep = (s.examProgress[task.examId] = s.examProgress[task.examId] || {});
    ep.errorsDone = (Number(ep.errorsDone) || 0) + 1;
  }
}

/** status: 'done' | 'partial' | 'skipped' */
export function finishTask(s, task, status, { minutes, units, score } = {}, today) {
  const date = today;
  const planned = task.minutes;
  const actual = status === 'skipped' ? 0 : Math.max(0, Math.round(Number(minutes ?? planned)));
  let doneUnits = null;
  if (task.kind === 'phase') {
    const plannedUnits = task.unitTo - task.unitFrom;
    doneUnits = status === 'done' ? plannedUnits : status === 'partial' ? Math.min(plannedUnits, Math.max(0, Number(units) || 0)) : 0;
  }
  if (status !== 'skipped') {
    const partialKind = status === 'partial' && task.kind !== 'phase';
    applyProgress(s, partialKind ? { ...task, finishes: false, whole: false } : task, { minutes: actual, units: task.kind === 'phase' ? doneUnits : (status === 'done' ? 1 : 0), score, date });
  }
  s.log.push({
    id: uid('l'), taskId: task.id, date, status, examId: task.examId, subjectId: task.subjectId, topicId: task.topicId,
    kind: task.kind, phase: task.phase, activity: task.activity, objective: task.objective, topic: task.topic, subject: task.subject, color: task.color,
    plannedMinutes: date === task.date ? planned : 0, minutes: actual, units: doneUnits, score: score ?? null
  });
  s.pinned = s.pinned.filter(p => p.id !== task.id);
  if (s.timer?.task?.id === task.id) s.timer = null;
}

export function undoLog(s, logId) {
  // deshacer solo lo último de hoy y sin efectos encadenados: se reconstruye el progreso desde el registro
  const i = s.log.findIndex(l => l.id === logId);
  if (i < 0) return false;
  s.log.splice(i, 1);
  return true;
}

export function pinTask(s, task, date, minutes) {
  s.pinned = s.pinned.filter(p => p.id !== task.id);
  const t = { ...task, date: date || task.date, minutes: Math.max(15, Math.round(minutes || task.minutes)), pinned: true, status: 'pending' };
  if (date && date !== task.date) t.movedFrom = task.date;
  t.id = task.id;
  s.pinned.push(t);
  return t;
}

export function unpinTask(s, taskId) { s.pinned = s.pinned.filter(p => p.id !== taskId); }

export function startTimer(s, task) {
  s.timer = { task: { ...task }, startedAt: Date.now(), accumulated: 0, running: true };
}
export function timerElapsed(t, now = Date.now()) {
  if (!t) return 0;
  return t.accumulated + (t.running ? now - t.startedAt : 0);
}
export function pauseTimer(s) { const t = s.timer; if (!t || !t.running) return; t.accumulated = timerElapsed(t); t.running = false; }
export function resumeTimer(s) { const t = s.timer; if (!t || t.running) return; t.startedAt = Date.now(); t.running = true; }
export function cancelTimer(s) { s.timer = null; }

/* --------------------------------------------------------- días libres */
export function setFreeDay(s, date, note) {
  s.availability.overrides[date] = { hours: 0, free: true, note: note || '' };
}
export function clearOverride(s, date) { delete s.availability.overrides[date]; }
export function setDayHours(s, date, hours, note) {
  s.availability.overrides[date] = { hours: Math.max(0, Number(hours) || 0), note: note || '' };
}

/* ------------------------------------------------------------- exámenes */
export function saveExam(s, exam, topics) {
  if (!exam.id) exam.id = uid('e');
  const i = s.exams.findIndex(e => e.id === exam.id);
  if (i >= 0) s.exams[i] = { ...s.exams[i], ...exam }; else s.exams.push({ status: 'active', ...exam });
  const keep = new Set();
  topics.forEach((t, k) => {
    const id = t.id || uid('t');
    keep.add(id);
    const row = { ...t, id, examId: exam.id, position: k };
    const j = s.topics.findIndex(x => x.id === id);
    if (j >= 0) s.topics[j] = row; else s.topics.push(row);
  });
  const gone = s.topics.filter(t => t.examId === exam.id && !keep.has(t.id)).map(t => t.id);
  s.topics = s.topics.filter(t => !(t.examId === exam.id && !keep.has(t.id)));
  for (const id of gone) delete s.progress[id];
  return exam;
}

export function deleteExam(s, examId) {
  const ids = new Set(s.topics.filter(t => t.examId === examId).map(t => t.id));
  s.exams = s.exams.filter(e => e.id !== examId);
  s.topics = s.topics.filter(t => t.examId !== examId);
  for (const id of ids) delete s.progress[id];
  delete s.examProgress[examId];
  s.pinned = s.pinned.filter(p => p.examId !== examId);
  s.assessments = s.assessments.filter(a => a.examId !== examId);
}

export function archiveExam(s, examId, result) {
  const e = examOf(s, examId); if (!e) return;
  e.status = 'archived';
  e.result = result || null;
  s.pinned = s.pinned.filter(p => p.examId !== examId);
}

export function saveSubject(s, subj) {
  if (!subj.id) { subj.id = uid('s'); s.subjects.push(subj); }
  else { const i = s.subjects.findIndex(x => x.id === subj.id); if (i >= 0) s.subjects[i] = { ...s.subjects[i], ...subj }; else s.subjects.push(subj); }
  return subj;
}

export function nextColor(s) {
  const used = new Set(s.subjects.map(x => x.color));
  return SUBJECT_COLORS.find(c => !used.has(c)) || SUBJECT_COLORS[s.subjects.length % SUBJECT_COLORS.length];
}

/* ----------------------------------------------------------- velocidades */
export function setSpeed(s, { subjectId = null, unit, phase, difficulty, value, source = 'manual' }) {
  s.speeds = s.speeds.filter(x => !(x.subjectId === subjectId && x.unit === unit && Number(x.phase) === Number(phase) && x.difficulty === difficulty));
  if (value > 0) s.speeds.push({ subjectId, unit, phase: Number(phase), difficulty, value: Number(value), source });
}

export function speedProposals(s, today) {
  const props = P.learnSpeeds(engineInput(s, today));
  return props.filter(p => !s.dismissed.includes(proposalKey(p)));
}
export const proposalKey = p => [p.subjectId || '', p.unit, p.phase, p.difficulty, p.proposed].join('|');

/* ------------------------------------------------------------ resúmenes */
export function examSummary(s, examId) {
  const logs = s.log.filter(l => l.examId === examId && l.status !== 'skipped');
  const minutes = logs.reduce((t, l) => t + (l.minutes || 0), 0);
  const byPhase = {};
  const subjectId = examOf(s, examId)?.subjectId;
  for (const x of s.sessions.filter(x => x.subjectId === subjectId && logs.some(l => l.date === x.date))) {
    const k = x.phase; byPhase[k] = byPhase[k] || { units: 0, minutes: 0 }; byPhase[k].units += x.units; byPhase[k].minutes += x.minutes;
  }
  return { minutes, byPhase, count: logs.length };
}

/* Academia · datos. Todo vive en este dispositivo: IndexedDB con copia en localStorage.
   Aquí están las acciones que cambian el estado; después de cada una se recalcula el plan. */
import * as P from './planner.js';
import { emptyRewards, normalizeRewards } from './rewards.js';

const DB = 'academia', STORE = 'kv', KEY = 'state', LS = 'academia-state';
export const SCHEMA = 4;

export const SUBJECT_COLORS = ['#ff8a5b', '#26a98d', '#7a8cf0', '#e2709f', '#9b7ff0', '#e6a019', '#5aaa5f', '#45a6d1', '#a09a8c'];

export function todayISO(now = new Date()) {
  const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, '0'), d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const DEFAULT_APP_SETTINGS = {
  maxSubjectsPerDay: 3, minBlock: 30, maxShare: 0.6, autoSpeed: false, margin: 0.10,
  pacing: 'even',               // 'even': reparte el temario en todo el periodo; 'ahead': llena las horas y adelanta
  heat: [3, 5, 8],              // umbrales (h) del calendario de horas
  dayStart: '09:00',            // hora orientativa de la primera tarea
  pomo: { work: 25, brk: 5, long: 15, every: 4 }
};

export function emptyState() {
  return {
    schema: SCHEMA,
    createdAt: new Date().toISOString(),
    onboarded: false,
    settings: { ...DEFAULT_APP_SETTINGS },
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
    dismissed: [],
    checkins: {},        // fecha → { energy 1–5, focus 1–5 }
    challenges: {},      // fecha → true (reto del día hecho)
    calibrations: [],    // mediciones «Calcular cuánto tardo»
    grades: {},          // asignatura → { target, components, items } (notas)
    rewards: emptyRewards() // biocromos ganados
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
  s.settings.pomo = { ...DEFAULT_APP_SETTINGS.pomo, ...(s.settings.pomo || {}) };
  if (!Array.isArray(s.settings.heat) || s.settings.heat.length !== 3) s.settings.heat = DEFAULT_APP_SETTINGS.heat.slice();
  s.availability = { ...base.availability, ...(data.availability || {}) };
  s.availability.overrides = s.availability.overrides || {};
  for (const k of ['subjects', 'exams', 'topics', 'speeds', 'assessments', 'sessions', 'pinned', 'log', 'dismissed', 'calibrations']) if (!Array.isArray(s[k])) s[k] = [];
  for (const k of ['progress', 'examProgress', 'checkins', 'challenges', 'grades']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  // v3: las fases son automáticas por defecto. Las de la v2 que eran las de serie pasan a automáticas.
  if ((Number(data.schema) || 0) < 3) {
    for (const e of s.exams) if (Array.isArray(e.phases) && e.phases.map(Number).join() === '1,2,3,4') delete e.phases;
  }
  s.rewards = normalizeRewards(data.rewards && typeof data.rewards === 'object' ? data.rewards : null);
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
    settings: { maxSubjectsPerDay: s.settings.maxSubjectsPerDay, minBlock: s.settings.minBlock, maxShare: s.settings.maxShare, margin: s.settings.margin ?? 0.10, pacing: s.settings.pacing === 'ahead' ? 'ahead' : 'even' },
    progress: s.progress,
    examProgress: s.examProgress,
    assessments: s.assessments,
    sessions: s.sessions,
    events: studyEvents(s),
    pinned,
    usedToday: usedToday(s, today)
  };
}

/** Sesiones registradas por tema, para la curva del olvido. */
export function studyEvents(s) {
  return s.log.filter(l => l.status !== 'skipped' && l.topicId && (l.minutes || 0) >= 5)
    .map(l => ({ topicId: l.topicId, date: l.date, kind: l.kind === 'free' ? (l.phase === 4 || l.phase === 6 ? 'review' : l.phase ? 'phase' : 'free') : l.kind, phase: l.phase, understanding: l.understanding || null }));
}

/** Minutos estudiados por día (registro real), para el calendario de horas. */
export function minutesByDay(s) {
  const m = new Map();
  for (const l of s.log) if (l.status !== 'skipped' && l.minutes > 0) m.set(l.date, (m.get(l.date) || 0) + l.minutes);
  return m;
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
function applyProgress(s, task, { minutes, units, score, date, perceived }) {
  const prog = (s.progress[task.topicId] = s.progress[task.topicId] || { units: {} });
  prog.units = prog.units || {};
  const topic = topicOf(s, task.topicId);
  if (task.kind === 'phase') {
    const u = Math.max(0, Number(units) || 0);
    prog.units[task.phase] = (Number(prog.units[task.phase]) || 0) + u;
    const exam = examOf(s, task.examId);
    if (topic && !prog.memDone && seqComplete(topic, exam, prog)) prog.memDone = date; // temario del tema terminado: empiezan los repasos
    if (u > 0 && minutes >= 10) {
      s.sessions.push({
        id: uid('s'), date, subjectId: exam?.subjectId || null, unit: task.unit || (task.phase >= 5 ? 'exercises' : topic?.unit || 'pages'), phase: task.phase,
        difficulty: topic?.difficulty || exam?.difficulty || 'media', perceived: perceived || null, units: u, minutes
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

/** ¿Están hechas todas las fases secuenciales del tema? */
export function seqComplete(topic, exam, prog) {
  const { seq, ex } = P.topicPhases(topic, exam);
  const k = Number(topic.initialPhase) || 0;
  return seq.every((f, i) => {
    const A = f >= 5 ? ex : Number(topic.amount) || 0;
    const base = i + 1 <= k ? A : i + 1 === k + 1 ? Number(topic.initialProgress) || 0 : 0;
    return base + (Number(prog?.units?.[f]) || 0) >= A - 1e-6;
  });
}

/** Valoración al acabar una sesión: dificultad percibida, entendimiento (1–5) y esfuerzo (1–5). */
function applyRating(s, entry, { perceived, understanding, effort, applyDifficulty }, date) {
  const topic = entry.topicId ? topicOf(s, entry.topicId) : null;
  if (perceived) entry.perceived = perceived;
  if (understanding) entry.understanding = understanding;
  if (effort) entry.effort = effort;
  if (topic && understanding) {
    const id = uid('a');
    s.assessments.push({ id, topicId: topic.id, examId: entry.examId, kind: 'autoevaluación', date, score: P.UNDERSTAND_SCORE[understanding], weight: 0.5 });
    entry.assessmentId = id;
  }
  if (topic && perceived && applyDifficulty) {
    const exam = examOf(s, topic.examId);
    const cur = topic.difficulty || exam?.difficulty || 'media';
    if (cur !== perceived) { entry.prevDifficulty = topic.difficulty ?? null; entry.difficultyChanged = true; topic.difficulty = perceived; }
  }
}

/** status: 'done' | 'partial' | 'skipped' */
export function finishTask(s, task, status, { minutes, units, score, perceived, understanding, effort, applyDifficulty } = {}, today) {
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
    applyProgress(s, partialKind ? { ...task, finishes: false, whole: false } : task, { minutes: actual, units: task.kind === 'phase' ? doneUnits : (status === 'done' ? 1 : 0), score, date, perceived });
  }
  const entry = {
    id: uid('l'), taskId: task.id, date, status, examId: task.examId, subjectId: task.subjectId, topicId: task.topicId,
    kind: task.kind, phase: task.phase, unit: task.unit, activity: task.activity, objective: task.objective, topic: task.topic, subject: task.subject, color: task.color,
    plannedMinutes: date === task.date ? planned : 0, minutes: actual, units: doneUnits, score: score ?? null
  };
  if (status !== 'skipped') applyRating(s, entry, { perceived, understanding, effort, applyDifficulty }, date);
  s.log.push(entry);
  s.pinned = s.pinned.filter(p => p.id !== task.id);
  if (s.timer?.task?.id === task.id) s.timer = null;
}

/** Sesión libre (cronómetro o pomodoro sin tarea de la agenda). Si se indica tema y fase,
 *  cuenta como avance de ese tema y la agenda se recalcula con lo que queda. */
export function logFreeSession(s, { examId = null, topicId = null, phase = null, minutes, units = null, perceived, understanding, effort, applyDifficulty, note = '' }, today) {
  const exam = examId ? examOf(s, examId) : topicId ? examOf(s, topicOf(s, topicId)?.examId) : null;
  const topic = topicId ? topicOf(s, topicId) : null;
  const subj = exam ? subjectOf(s, exam.subjectId) : null;
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  phase = phase ? Number(phase) : null;
  let u = null;
  if (topic && phase && P.SEQ_PHASES.includes(phase)) {
    u = Math.max(0, Number(units) || 0);
    applyProgress(s, { kind: 'phase', phase, topicId, examId: exam?.id, unit: phase >= 5 ? 'exercises' : topic.unit }, { minutes: m, units: u, date: today, perceived });
  } else if (topic && (phase === 4 || phase === 6)) {
    applyProgress(s, { kind: 'review', topicId, examId: exam?.id, finishes: true }, { minutes: m, units: 1, date: today });
  }
  const entry = {
    id: uid('l'), taskId: null, date: today, status: 'done', examId: exam?.id || null, subjectId: exam?.subjectId || null, topicId,
    kind: 'free', phase, unit: phase >= 5 ? 'exercises' : topic?.unit || null,
    activity: phase ? P.PHASE_NAMES[phase] : 'Sesión libre', objective: note || (topic ? topic.name : 'Estudio sin tarea'), topic: topic?.name || null,
    subject: subj?.name || 'Estudio', color: subj?.color || '#e6a019',
    plannedMinutes: m, minutes: m, units: u, score: null
  };
  applyRating(s, entry, { perceived, understanding, effort, applyDifficulty }, today);
  s.log.push(entry);
  s.timer = null;
  return entry;
}

/** Deshace el último registro y revierte su efecto en el progreso. */
export function undoLast(s, logId) {
  const l = s.log[s.log.length - 1];
  if (!l || l.id !== logId) return false;
  if (l.status !== 'skipped') {
    const pr = s.progress[l.topicId];
    const asPhase = (l.kind === 'phase' || (l.kind === 'free' && P.SEQ_PHASES.includes(l.phase))) && l.units != null;
    const asReview = l.kind === 'review' || (l.kind === 'free' && (l.phase === 4 || l.phase === 6));
    if (asPhase && pr?.units) {
      pr.units[l.phase] = Math.max(0, (pr.units[l.phase] || 0) - (l.units || 0));
      const t = topicOf(s, l.topicId);
      if (pr.memDone && t && !seqComplete(t, examOf(s, t.examId), pr)) pr.memDone = null;
      const si = s.sessions.map(x => x.date === l.date && x.phase === l.phase && Math.abs(x.units - (l.units || 0)) < 1e-6).lastIndexOf(true);
      if (si >= 0) s.sessions.splice(si, 1);
    } else if (asReview && pr) {
      if ((l.status === 'done') && (pr.reviewsDone || 0) > 0 && pr.lastReview === l.date) pr.reviewsDone--; else pr.reviewPartial = Math.max(0, (pr.reviewPartial || 0) - l.minutes);
      if (l.score != null) { const ai = s.assessments.map(a => a.topicId === l.topicId && a.date === l.date && a.kind === 'test').lastIndexOf(true); if (ai >= 0) s.assessments.splice(ai, 1); }
    } else if (l.kind === 'directed' && pr) pr.directedDone = Math.max(0, (pr.directedDone || 0) - l.minutes);
    else if (l.kind === 'sim') { const ep = s.examProgress[l.examId]; if (ep) ep.simsDone = Math.max(0, (ep.simsDone || 0) - 1); if (l.score != null) s.assessments = s.assessments.filter(a => !(a.examId === l.examId && a.date === l.date && a.kind === 'simulacro')); }
    else if (l.kind === 'errors') { const ep = s.examProgress[l.examId]; if (ep) ep.errorsDone = Math.max(0, (ep.errorsDone || 0) - 1); }
    if (l.assessmentId) s.assessments = s.assessments.filter(a => a.id !== l.assessmentId);
    if (l.calibrationId) undoCalibration(s, l.calibrationId);
    if (l.difficultyChanged) { const t = topicOf(s, l.topicId); if (t) t.difficulty = l.prevDifficulty; }
  }
  s.log.pop();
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

/** mode: 'stopwatch' | 'pomodoro'. Con task, la sesión es de una tarea de la agenda; con free, libre. */
export function startTimer(s, task, { mode = 'stopwatch', free = null, pomo = null } = {}) {
  s.timer = { task: task ? { ...task } : null, free, mode, pomo: { ...s.settings.pomo, ...(pomo || {}) }, startedAt: Date.now(), accumulated: 0, running: true };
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
/** Minutos de estudio de la sesión (en pomodoro no cuentan los descansos). */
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

/* ------------------------------------------------- calcular cuánto tardo */
const round1 = x => Math.round(x * 10) / 10;
/** Velocidad de referencia de una celda (las generales o, si no hay, las de serie). */
function globalRef(s, unit, phase, difficulty) {
  return P.speedFor({ speeds: s.speeds.filter(x => !x.subjectId) }, null, unit, phase, difficulty).value;
}
const UNIT_PHASES = { pages: [1, 2, 3, 4], exercises: [5, 6, 1, 2, 3, 4] };

/** Una medición de 30 min (o más): unidades hechas en ese tiempo, en una fase y con la dificultad que notaste.
 *  - La celda medida pasa a ser «calculada» (media de tus mediciones de esa celda, ponderada por minutos).
 *  - Las demás fases y dificultades de la misma unidad se estiman con tu ritmo relativo:
 *    referencia × r, con r = media geométrica (ponderada por minutos) de medido ÷ referencia, acotada a [0,33; 3].
 *  - Nunca pisa lo que pusiste a mano ni lo aprendido de tus sesiones. */
export function calibrate(s, { subjectId, phase, unit, difficulty = 'media', units, minutes, date, logId = null }) {
  phase = Number(phase) || 1;
  const u = phase >= 5 || unit === 'exercises' ? 'exercises' : 'pages';
  const v = Number(units) / (Number(minutes) / 60);
  if (!(v > 0) || !subjectId) return null;
  const ref = globalRef(s, u, phase, difficulty);
  const prev = s.speeds.filter(x => x.subjectId === subjectId).map(x => ({ ...x }));
  const cal = { id: uid('c'), subjectId, date, unit: u, phase, difficulty, units: Number(units), minutes: Number(minutes), speed: v, ratio: v / ref, prev, logId };
  s.calibrations.push(cal);
  applyCalibrations(s, subjectId, u);
  return { ...cal, ratioAll: subjectRatio(s, subjectId, u) };
}

export function subjectRatio(s, subjectId, unit) {
  const list = s.calibrations.filter(c => c.subjectId === subjectId && c.unit === unit);
  const W = list.reduce((t, c) => t + c.minutes, 0);
  if (!W) return null;
  const r = Math.exp(list.reduce((t, c) => t + c.minutes * Math.log(c.ratio), 0) / W);
  return Math.min(3, Math.max(0.33, r));
}

function applyCalibrations(s, subjectId, unit) {
  const list = s.calibrations.filter(c => c.subjectId === subjectId && c.unit === unit);
  const r = subjectRatio(s, subjectId, unit);
  for (const f of UNIT_PHASES[unit]) for (const d of P.DIFFS) {
    const cur = s.speeds.find(x => x.subjectId === subjectId && x.unit === unit && Number(x.phase) === f && x.difficulty === d);
    if (cur && (cur.source === 'manual' || cur.source === 'learned' || !cur.source)) continue;
    const cell = list.filter(c => c.phase === f && c.difficulty === d);
    if (cell.length) {
      const W = cell.reduce((t, c) => t + c.minutes, 0);
      setSpeed(s, { subjectId, unit, phase: f, difficulty: d, value: round1(cell.reduce((t, c) => t + c.units, 0) / (W / 60)), source: 'calibrated' });
    } else if (r) {
      setSpeed(s, { subjectId, unit, phase: f, difficulty: d, value: round1(globalRef(s, unit, f, d) * r), source: 'estimated' });
    }
  }
}

/** Deshace una medición: vuelve a las velocidades que tenía la asignatura antes. */
export function undoCalibration(s, calId) {
  const c = s.calibrations.find(x => x.id === calId); if (!c) return false;
  s.speeds = s.speeds.filter(x => x.subjectId !== c.subjectId).concat(c.prev);
  s.calibrations = s.calibrations.filter(x => x.id !== calId);
  return true;
}

/** «Usar valores estándar»: la asignatura vuelve a las velocidades generales. */
export function resetSubjectSpeeds(s, subjectId) {
  s.speeds = s.speeds.filter(x => x.subjectId !== subjectId);
  s.calibrations = s.calibrations.filter(x => x.subjectId !== subjectId);
}

/** ¿Sabe ya la app algo de tu ritmo en esta asignatura? */
export function speedKnowledge(s, subjectId) {
  const own = s.speeds.filter(x => x.subjectId === subjectId);
  const cals = s.calibrations.filter(x => x.subjectId === subjectId);
  const sessions = s.sessions.filter(x => x.subjectId === subjectId);
  const hours = sessions.reduce((t, x) => t + x.minutes, 0) / 60;
  return { own: own.length, calibrated: cals.length, hours, known: own.length > 0 || cals.length > 0 || hours >= 2 };
}

/* ----------------------------------------------------------- check-in */
export function setCheckin(s, date, { energy, focus }) {
  s.checkins[date] = { energy: Number(energy) || null, focus: Number(focus) || null, at: new Date().toISOString() };
}

/** Aligera el día: deja las horas en el 60 % (redondeado a media hora). */
export function lightenDay(s, date, hours, note = 'Día suave') {
  const h = Math.max(0, Math.round(hours * 0.6 * 2) / 2);
  const prev = s.availability.overrides[date] ? { ...s.availability.overrides[date] } : null;
  s.availability.overrides[date] = { hours: h, note, lighten: true, prev };
  return h;
}
export function undoLighten(s, date) {
  const o = s.availability.overrides[date];
  if (!o?.lighten) return;
  if (o.prev) s.availability.overrides[date] = o.prev; else delete s.availability.overrides[date];
}

/* --------------------------------------------------------- estadísticas */
/** Entendimiento medio de un tema en sus últimas sesiones valoradas. */
export function topicUnderstanding(s, topicId, n = 3) {
  const l = s.log.filter(x => x.topicId === topicId && x.understanding).slice(-n);
  return l.length ? { avg: l.reduce((t, x) => t + x.understanding, 0) / l.length, n: l.length, last: l[l.length - 1].date } : null;
}

/** Último día que se estudió algo de un examen (o null). */
export function lastStudy(s, examId) {
  let d = null;
  for (const l of s.log) if (l.examId === examId && l.status !== 'skipped' && l.minutes > 0 && (!d || l.date > d)) d = l.date;
  return d;
}

const ACT_OF = l => {
  if (l.kind === 'phase' || (l.kind === 'free' && P.SEQ_PHASES.includes(l.phase))) return 'p' + l.phase;
  if (l.kind === 'review' || (l.kind === 'free' && (l.phase === 4 || l.phase === 6))) return 'rev';
  if (l.kind === 'free') return 'free';
  return l.kind; // directed, sim, errors
};

/** Resumen del registro entre dos fechas (incluidas). */
export function statsFor(s, from, to) {
  const logs = s.log.filter(l => l.date >= from && l.date <= to);
  const done = logs.filter(l => l.status !== 'skipped' && (l.minutes || 0) > 0);
  const total = done.reduce((t, l) => t + l.minutes, 0);
  const bySubject = new Map(), byAct = new Map(), byWeekday = Array(7).fill(0), days = new Set();
  const und = new Map();
  for (const l of done) {
    const k = l.subjectId || examOf(s, l.examId)?.subjectId || '';
    bySubject.set(k, (bySubject.get(k) || 0) + l.minutes);
    const a = ACT_OF(l);
    byAct.set(a, (byAct.get(a) || 0) + l.minutes);
    byWeekday[P.weekday(P.toDay(l.date))] += l.minutes;
    days.add(l.date);
    if (l.understanding) { const u = und.get(k) || { s: 0, n: 0 }; u.s += l.understanding; u.n++; und.set(k, u); }
  }
  const planned = logs.filter(l => l.taskId);
  return {
    total, sessions: done.length, days: days.size, avgSession: done.length ? total / done.length : 0,
    bySubject: [...bySubject.entries()].map(([subjectId, minutes]) => ({ subjectId, minutes, understanding: und.get(subjectId) ? und.get(subjectId).s / und.get(subjectId).n : null })).sort((a, b) => b.minutes - a.minutes),
    byAct: [...byAct.entries()].map(([k, minutes]) => ({ k, minutes })).sort((a, b) => b.minutes - a.minutes),
    byWeekday,
    status: {
      done: planned.filter(l => l.status === 'done').length,
      partial: planned.filter(l => l.status === 'partial').length,
      skipped: planned.filter(l => l.status === 'skipped').length,
      free: logs.filter(l => l.kind === 'free').length
    },
    understanding: (() => { const l = done.filter(x => x.understanding); return l.length ? l.reduce((t, x) => t + x.understanding, 0) / l.length : null; })()
  };
}

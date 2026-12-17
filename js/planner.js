/* Academia · motor de planificación.
   Código puro y determinista: no lee la red, el reloj ni el almacenamiento.
   Recibe los datos y la fecha «hoy» y devuelve estimaciones, viabilidad y agenda.
   Los mismos datos producen siempre la misma agenda. */

export const ENGINE_VERSION = '3.6.0';

/* ------------------------------------------------------------------ fechas */
const MS_DAY = 86400000;
export const toDay = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / MS_DAY); };
export const fromDay = n => new Date(n * MS_DAY).toISOString().slice(0, 10);
export const weekday = n => (new Date(n * MS_DAY).getUTCDay() + 6) % 7; // 0 = lunes … 6 = domingo
export const addDays = (iso, k) => fromDay(toDay(iso) + k);

/* ------------------------------------------------------------- constantes */
export const PHASE_NAMES = { 1: 'Comprensión', 2: 'Esquemas', 3: 'Memorización', 4: 'Repasos de teoría', 5: 'Ejercicios prácticos', 6: 'Repasar ejercicios' };
/** Fases secuenciales (una tras otra, en este orden) y fases de repaso espaciado. */
export const SEQ_PHASES = [1, 2, 3, 5];
export const REVIEW_PHASES = [4, 6];
export const PHASE_ORDER = [1, 2, 3, 5, 4, 6];
export const DEFAULT_PHASES = [1, 2, 3, 4];
export const DIFFS = ['facil', 'media', 'dificil'];
export const DIFF_LABEL = { facil: 'fácil', media: 'media', dificil: 'difícil' };
export const LEVEL_LABEL = { baja: 'baja', media: 'media', alta: 'alta' };

/** Velocidades iniciales (unidades por hora). Páginas: tabla del PRD.
 *  Ejercicios: 15 / 25 / 40 min por ejercicio en la fase 1; las demás fases
 *  (formulario de métodos, rehacer fallados, ejercicios nuevos) van más rápido. */
export const DEFAULT_SPEEDS = {
  pages: {
    1: { facil: 8, media: 5, dificil: 3 },
    2: { facil: 10, media: 8, dificil: 5 },
    3: { facil: 12, media: 9, dificil: 6 },
    4: { facil: 30, media: 20, dificil: 12 }
  },
  exercises: {
    1: { facil: 4, media: 2.4, dificil: 1.5 },
    2: { facil: 16, media: 9.6, dificil: 6 },
    3: { facil: 10, media: 6, dificil: 3.75 },
    4: { facil: 16, media: 9.6, dificil: 6 },
    5: { facil: 4, media: 2.4, dificil: 1.5 },   // ejercicios prácticos: 15 / 25 / 40 min cada uno
    6: { facil: 12, media: 8, dificil: 5 }       // repasar ejercicios ya hechos: rehacer los clave y revisar el resto (5–12 min cada uno)
  }
};

export const EXAM_TYPES = {
  test: { label: 'Test', k2: 0.8, k3: 1.0, hsim: 1.5 },
  desarrollo: { label: 'Desarrollo', k2: 1.2, k3: 1.2, hsim: 2 },
  ejercicios: { label: 'Ejercicios', k2: 0.6, k3: 0.8, hsim: 1.5 },
  casos: { label: 'Casos prácticos', k2: 0.8, k3: 1.0, hsim: 1.5 },
  mixto: { label: 'Mixto' }
};

export const IMPORTANCE = {
  baja: { w: 0.8, extra: -1, pi: 0.8 },
  media: { w: 1.0, extra: 0, pi: 1.0 },
  alta: { w: 1.25, extra: 1, pi: 1.3 }
};
export const DIFF_PI = { facil: 1.0, media: 1.15, dificil: 1.3 };
export const EXAM_IMPORTANCE = { baja: 0.8, media: 1.0, alta: 1.3 };

export const DEFAULT_SETTINGS = {
  maxSubjectsPerDay: 3,
  minBlock: 30,
  maxShare: 0.6,
  round: 15,
  maxTask: 90,
  mix: 0.7,
  errorMinutes: 60,
  margin: 0.10,
  pacing: 'even'     // 'even': reparte el trabajo a ritmo constante; 'ahead': adelanta usando todas tus horas
};

/* ------------------------------------------------------------- utilidades */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const EPS = 1e-6;
const byNum = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const cmpId = (a, b) => byNum(String(a), String(b));

export function hashInput(obj) {
  const s = JSON.stringify(obj);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/* ------------------------------------------------------- nota objetivo (G) */
export function gradeParams(G) {
  const g = clamp(Number(G) || 5, 5, 10);
  const a = (g - 5) / 5;
  return {
    alpha: a,
    m: 1 + 0.5 * a,
    n: 1 + Math.round(3 * a + 1e-9),
    S: 1 + Math.round(2 * a + 1e-9),
    beta: DEFAULT_SETTINGS.margin, // margen de seguridad: 10 % por defecto (ajustable)
    minMastery: 0.60 + 0.30 * a
  };
}

export function examFactors(exam) {
  if (exam.type === 'mixto') {
    const s = clamp(exam.theoryShare ?? 0.5, 0, 1);
    const a = EXAM_TYPES.desarrollo, b = EXAM_TYPES.ejercicios;
    return { k2: s * a.k2 + (1 - s) * b.k2, k3: s * a.k3 + (1 - s) * b.k3, hsim: s * a.hsim + (1 - s) * b.hsim };
  }
  const t = EXAM_TYPES[exam.type] || EXAM_TYPES.desarrollo;
  return { k2: t.k2, k3: t.k3, hsim: t.hsim };
}

/* ------------------------------------------------------------ velocidades */
export function speedFor(input, subjectId, unit, phase, diff) {
  const list = input.speeds || [];
  const u = phase >= 5 || unit === 'exercises' ? 'exercises' : 'pages';
  const hit = s => s.unit === u && Number(s.phase) === phase && s.difficulty === diff && s.value > 0;
  const own = list.find(s => s.subjectId === subjectId && hit(s));
  if (own) return { value: own.value, source: own.source || 'manual' };
  const glob = list.find(s => !s.subjectId && hit(s));
  if (glob) return { value: glob.value, source: glob.source || 'manual' };
  return { value: (DEFAULT_SPEEDS[u][phase] || DEFAULT_SPEEDS[u][1])[diff] || 1, source: 'default' };
}

/* --------------------------------------------------------------- dominio */
export function masteryOf(assessments, topicId) {
  const list = (assessments || []).filter(a => a.topicId === topicId && a.score != null)
    .sort((a, b) => byNum(a.date, b.date) || cmpId(a.id, b.id));
  if (!list.length) return { mastery: 0, count: 0, high: false };
  let m = clamp(list[0].score, 0, 1);
  for (let i = 1; i < list.length; i++) { const a = 0.6 * clamp(list[i].weight ?? 1, 0, 1); m = a * clamp(list[i].score, 0, 1) + (1 - a) * m; }
  const last2 = list.filter(a => (a.weight ?? 1) >= 1).slice(-2);
  const high = last2.length === 2 && last2.every(a => a.score >= 0.9);
  return { mastery: m, count: list.length, high };
}

export function topicPriority(topic, exam, mastery) {
  const imp = IMPORTANCE[topic.importance] || IMPORTANCE.media;
  const diff = topic.difficulty || exam.difficulty || 'media';
  const f = mastery.count ? 1.5 - mastery.mastery : 1;
  return imp.pi * (DIFF_PI[diff] || 1.15) * f;
}

export const priorityLabel = P => (P >= 1.4 ? 'alta' : P >= 1.05 ? 'media' : 'baja');

/* ------------------------------------------------------- fases del tema */
/** Número de ejercicios prácticos del tema (fases 5 y 6). */
export const exerciseCount = t => Math.max(0, Number(t.exercises) || 0);

/** Fases que se hacen en un tema: las suyas o, si no tiene, las de su examen (asignatura).
 *  Devuelve las secuenciales (en orden) y qué repasos espaciados lleva. */
export function topicPhases(t, exam) {
  const pick = a => (Array.isArray(a) && a.length ? a : null);
  const custom = pick(t?.phases) || pick(exam?.phases);
  let list = (custom || autoPhases(t, exam)).map(Number).filter(f => f >= 1 && f <= 6);
  const ex = exerciseCount(t || {});
  if (!(ex > 0)) list = list.filter(f => f !== 5 && f !== 6);
  const has = new Set(list);
  return { all: PHASE_ORDER.filter(f => has.has(f)), seq: SEQ_PHASES.filter(f => has.has(f)), rev4: has.has(4), rev6: has.has(6), ex, auto: !custom };
}

/** Fases automáticas: se deducen de lo que tiene el tema (páginas, ejercicios) y del tipo de examen.
 *  - Solo teoría: comprensión, esquemas, memorización y repasos espaciados.
 *  - Solo ejercicios (un boletín): resolverlos y repasarlos.
 *  - Teoría y ejercicios: todo; en un examen de ejercicios (o mixto con poca teoría)
 *    no se memoriza la teoría: se entiende, se resume en un formulario y se practica. */
export function autoPhases(t, exam) {
  const ex = exerciseCount(t || {}) > 0;
  const th = (Number(t?.amount) || 0) > 0;
  if (!ex) return [1, 2, 3, 4];
  if (!th) return [5, 6];
  const type = exam?.type || 'desarrollo';
  if (type === 'ejercicios' || (type === 'mixto' && (exam.theoryShare ?? 0.5) < 0.35)) return [1, 2, 5, 6];
  return [1, 2, 3, 4, 5, 6];
}

/* ------------------------------------------------------- curva del olvido */
/** Curva del olvido con la forma de potencia de FSRS v4: R(t) = 1 / (1 + t / (9·S)),
 *  donde S (estabilidad) son los días que tarda la retención en bajar al 90 %. S crece con cada
 *  sesión espaciada (más cuanto más se había olvidado: efecto del espaciado) y depende de la
 *  dificultad, la extensión, tu entendimiento y tus tests. Las constantes son heurísticas, NO están
 *  ajustadas con tus datos ni validadas: sirven para ordenar qué repasar, no para dar un % exacto. */
export const RETENTION = { S0: 1.5, gain: 3, reviewAt: 0.7, maxS: 365 };
const forget = (t, S) => 1 / (1 + t / (9 * S));
const daysTo = (R, S) => 9 * S * (1 / R - 1);
const DIFF_S = { facil: 1.3, media: 1, dificil: 0.75 };
const KIND_GAIN = { 1: 0.6, 2: 0.7, 3: 1, 4: 1, 5: 0.8, 6: 1, directed: 0.9, sim: 0.7, errors: 0.6, test: 1, free: 0.8 };
const understandF = u => (u >= 1 && u <= 5 ? 0.6 + 0.2 * (u - 1) : 1);
const extensionF = (amount, ex) => 1 / (1 + 0.15 * Math.log(1 + Math.max(0, amount + 2 * ex) / 15));
/** Autoevaluación de entendimiento (1–5) → puntuación equivalente para el dominio. */
export const UNDERSTAND_SCORE = { 1: 0.3, 2: 0.5, 3: 0.7, 4: 0.85, 5: 0.95 };

/** events: [{topicId, date, kind, phase, understanding}] (sesiones registradas). */
export function topicRetention(topic, exam, events, assessments, todayDay) {
  const diff = topic.difficulty || exam?.difficulty || 'media';
  const Df = DIFF_S[diff] || 1;
  const evs = (events || []).filter(e => e.topicId === topic.id && e.date).map(e => ({ ...e, d: toDay(e.date) }));
  const tests = (assessments || []).filter(a => a.topicId === topic.id && a.score != null && (a.weight ?? 1) >= 1)
    .map(a => ({ d: toDay(a.date), kind: 'test', score: a.score }));
  const all = [...evs, ...tests].filter(e => e.d <= todayDay)
    .sort((a, b) => a.d - b.d || (a.kind === 'test') - (b.kind === 'test'));
  if (!all.length) return null;
  const ext = extensionF(Number(topic.amount) || 0, exerciseCount(topic));
  let S = null, last = null;
  const segs = [];
  const us = [];
  for (const e of all) {
    const u = understandF(e.understanding);
    if (e.understanding) us.push(e.understanding);
    if (S == null) { S = RETENTION.S0 * Df * ext * u; last = e.d; segs.push({ d: e.d, S, R: null, kind: e.kind }); continue; }
    const t = e.d - last;
    const R = forget(t, S);
    if (e.kind === 'test' && t > 0) { const Sobs = t / (9 * (1 / clamp(e.score, 0.05, 0.98) - 1)); S = Math.sqrt(S * Sobs); }
    const key = e.kind === 'phase' ? e.phase : e.kind === 'review' ? (e.phase === 6 ? 6 : 4) : e.kind;
    const g = KIND_GAIN[key] ?? 0.8;
    S = Math.min(RETENTION.maxS, S * (1 + RETENTION.gain * g * u * Df * Math.pow(1 - R, 0.8)));
    last = e.d;
    segs.push({ d: e.d, S, R, kind: e.kind });
  }
  const days = todayDay - last;
  const R = forget(days, S);
  const recent = us.slice(-3);
  return {
    S, last: fromDay(last), days, R, segs,
    first: fromDay(all[0].d), sessions: evs.length,
    nextDue: fromDay(last + Math.max(1, Math.ceil(daysTo(RETENTION.reviewAt, S)))),
    understanding: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null
  };
}

/** Retención en el día d según el modelo ya calculado (para dibujar la curva). */
export function retentionAt(ret, d) {
  if (!ret) return null;
  let seg = null;
  for (const s of ret.segs) { if (s.d <= d) seg = s; else break; }
  if (!seg) return null;
  return forget(d - seg.d, seg.S);
}

/* ---------------------------------------------------------- estimaciones */
function doneUnits(topic, prog, f, pos, amount) {
  const k = Math.max(0, Number(topic.initialPhase) || 0);
  let base = pos <= k ? amount : pos === k + 1 ? Number(topic.initialProgress) || 0 : 0;
  return clamp(base + (Number(prog?.units?.[f]) || 0), 0, amount);
}

/** Horas de un examen, desglosadas por tema y fase. Minutos enteros. */
export function estimateExam(input, exam, opts = {}) {
  const g = gradeParams(exam.target);
  const mg = Number(input.settings?.margin);
  if (Number.isFinite(mg) && mg >= 0) g.beta = clamp(mg, 0, 0.5);
  const fx = examFactors(exam);
  const progress = input.progress || {};
  const eprog = (input.examProgress || {})[exam.id] || {};
  const T = input.today ? toDay(input.today) : 0;
  const topics = (input.topics || []).filter(t => t.examId === exam.id)
    .sort((a, b) => byNum(a.position ?? 0, b.position ?? 0) || cmpId(a.id, b.id));
  const minDepth = opts.minDepthLow || exam.minDepthLow;
  const rows = topics.map(t => {
    const prog = progress[t.id] || {};
    const diff = t.difficulty || exam.difficulty || 'media';
    const impKey = t.importance || 'media';
    const imp = IMPORTANCE[impKey] || IMPORTANCE.media;
    const unit = t.unit === 'exercises' ? 'exercises' : 'pages';
    const amount = Math.max(0, Number(t.amount) || 0);
    const tp = topicPhases(t, exam);
    const ex = tp.ex;
    const unitOf = f => (f >= 5 ? 'exercises' : unit);
    const amountOf = f => (f >= 5 ? ex : amount);
    const sp = [null, 1, 2, 3, 4, 5, 6].map(f => (f ? speedFor(input, exam.subjectId, unitOf(f), f, diff) : null));
    const v = sp.map(s => (s ? s.value : 0));
    const low = minDepth && impKey === 'baja';
    const mEff = low ? 1 : g.m + (diff === 'dificil' ? 0.5 : 0);
    const mast = masteryOf(input.assessments, t.id);
    const ret = input.events ? topicRetention(t, exam, input.events, input.assessments, T) : null;
    let P = topicPriority(t, exam, mast);
    if (ret) P *= 1 + 0.4 * (1 - ret.R); // lo más olvidado gana prioridad
    const k = { 1: 1, 2: fx.k2, 3: fx.k3 * mEff * imp.w, 5: 1 };
    const phases = tp.seq.map((f, i) => {
      const A = amountOf(f);
      const done = doneUnits(t, prog, f, i + 1, A);
      const pend = Math.max(0, A - done);
      return {
        phase: f, unit: unitOf(f), amount: A,
        unitsDone: done, units: pend, speed: v[f], speedSource: sp[f].source, factor: k[f],
        minutes: pend > EPS ? Math.max(1, Math.round(pend / v[f] * k[f] * 60)) : 0
      };
    });
    // repasos espaciados: teoría (4) y/o ejercicios (6)
    const rev4 = tp.rev4 && amount > 0 ? amount / v[4] * imp.w * 60 : 0;
    const rev6 = tp.rev6 && ex > 0 ? ex / v[6] * imp.w * 60 : 0;
    const hasRev = rev4 + rev6 > 0;
    const nTot = !hasRev ? 0 : low ? 1 : Math.max(1, g.n + imp.extra);
    const reviewEach = hasRev ? Math.max(1, Math.round(rev4 + rev6)) : 0;
    const initialReviews = (Number(t.initialPhase) || 0) > tp.seq.length ? nTot : 0;
    const reviewsDone = Math.min(nTot, initialReviews + (Number(prog.reviewsDone) || 0));
    const lowMastery = mast.count > 0 && mast.mastery < g.minMastery;
    const extraReview = hasRev && lowMastery && !prog.extraDone ? 1 : 0;
    const reviewsLeft = Math.max(0, nTot - reviewsDone) + extraReview;
    const theoryOn = amount > 0 && tp.all.some(f => f <= 4);
    const exOn = ex > 0 && tp.all.some(f => f >= 5);
    const directedBase = (theoryOn ? 0.5 * amount / v[4] * 60 : 0) + (exOn ? 0.5 * ex / v[6] * 60 : 0);
    return {
      topic: t, id: t.id, name: t.name, unit, amount, ex, diff, importance: impKey, P, mastery: mast, ret,
      mEff, nTot, phases, seq: tp.seq, rev4: rev4 > 0, rev6: rev6 > 0, revShare4: hasRev ? rev4 / (rev4 + rev6) : 0,
      reviewsDone, reviewsLeft, reviewEach, extraReview, lowMastery,
      directedBase, directedDone: Number(prog.directedDone) || 0, speeds: v,
      memDone: prog.memDone || null, lastReview: prog.lastReview || null
    };
  });
  // repaso dirigido: media pasada por todo el temario, repartida según P_t
  const dirTotal = rows.reduce((s, r) => s + r.directedBase, 0);
  const dirW = rows.reduce((s, r) => s + r.directedBase * r.P, 0);
  for (const r of rows) {
    const share = dirW > 0 ? dirTotal * r.directedBase * r.P / dirW : 0;
    r.directedTotal = Math.round(share);
    r.directedMin = Math.max(0, r.directedTotal - r.directedDone);
  }
  const simsLeft = Math.max(0, g.S - (Number(eprog.simsDone) || 0));
  const errorsLeft = Math.max(0, g.S - (Number(eprog.errorsDone) || 0));
  const hsimMin = Math.round(fx.hsim * 60);
  const errMin = (input.settings?.errorMinutes) ?? DEFAULT_SETTINGS.errorMinutes;
  const sum = f => rows.reduce((s, r) => s + f(r), 0);
  const phMin = (r, f) => r.phases.find(p => p.phase === f)?.minutes || 0;
  for (const r of rows) {
    const tot = r.reviewsLeft * r.reviewEach;
    r.rev4Min = Math.round(tot * r.revShare4);
    r.rev6Min = tot - r.rev4Min;
  }
  const byPhase = { 1: sum(r => phMin(r, 1)), 2: sum(r => phMin(r, 2)), 3: sum(r => phMin(r, 3)), 5: sum(r => phMin(r, 5)), 4: sum(r => r.rev4Min), 6: sum(r => r.rev6Min) };
  const finalMin = simsLeft * hsimMin + errorsLeft * errMin + sum(r => r.directedMin);
  const seqMin = byPhase[1] + byPhase[2] + byPhase[3] + byPhase[5];
  const work = seqMin + byPhase[4] + byPhase[6] + finalMin;
  const margin = Math.round(work * g.beta);
  return {
    exam, examId: exam.id, g, fx, rows, byPhase, simsLeft, errorsLeft, hsimMin, errMin,
    finalMin, work, margin, total: work + margin, w13: seqMin
  };
}

/* --------------------------------------------------- repetición espaciada */
/** Días tras d0 en que caen los k repasos, con intervalos que se duplican
 *  y el último en el día L (la víspera del examen). */
export function reviewOffsets(L, k) {
  if (k <= 0) return [];
  if (L < k) { const out = []; for (let i = 1; i <= k; i++) out.push(clamp(i, 1, Math.max(1, L))); return out; }
  const den = 2 ** k - 1;
  const out = [];
  let prev = 0, gap = 1;
  for (let i = 1; i <= k; i++) {
    let o = i === k ? L : Math.round(L * (2 ** i - 1) / den);
    o = Math.max(o, prev + gap);
    if (i < k) o = Math.min(o, L - (k - i) * Math.max(gap, 1)); // deja sitio a los siguientes
    o = Math.max(o, prev + 1);
    gap = o - prev; prev = o; out.push(o);
  }
  // si el último intervalo quedó menor que el anterior, reparto creciente por la cola
  for (let i = out.length - 1; i > 0; i--) {
    const g2 = out[i] - out[i - 1], g1 = out[i - 1] - (i > 1 ? out[i - 2] : 0);
    if (g2 < g1) { const mid = (i > 1 ? out[i - 2] : 0) + Math.floor((out[i] - (i > 1 ? out[i - 2] : 0)) / 2); out[i - 1] = Math.max((i > 1 ? out[i - 2] : 0) + 1, mid); }
  }
  return out;
}

/* ------------------------------------------------------ preparación base */
function normalize(input) {
  const today = input.today;
  const T = toDay(today);
  const settings = { ...DEFAULT_SETTINGS, ...(input.settings || {}) };
  const exams = (input.exams || [])
    .filter(e => e.status !== 'archived' && e.date && toDay(e.date) > T)
    .sort((a, b) => byNum(toDay(a.date), toDay(b.date)) || cmpId(a.id, b.id));
  const subjects = new Map((input.subjects || []).map(s => [s.id, s]));
  return { input, today, T, settings, exams, subjects };
}

export function dayHours(input, iso) {
  const ov = (input.availability?.overrides || {})[iso];
  if (ov && ov.hours != null) return Number(ov.hours) || 0;
  const w = input.availability?.weekly || [4, 4, 4, 4, 4, 3, 3];
  return Number(w[weekday(toDay(iso))]) || 0;
}

/* ----------------------------------------------------------- simulación */
function buildState(ctx) {
  const { input, T, settings } = ctx;
  const pinned = (input.pinned || []).filter(p => toDay(p.date) >= T);
  const maxE = ctx.exams.reduce((m, e) => Math.max(m, toDay(e.date)), T);
  const H = Math.max(0, maxE - T);
  const capBase = [];
  for (let i = 0; i < H; i++) capBase.push(Math.round(dayHours(input, fromDay(T + i)) * 60));
  const cap = capBase.slice();
  // lo ya hecho, empezado o saltado hoy ocupa su hueco
  if (H > 0) cap[0] = Math.max(0, cap[0] - (Number(input.usedToday) || 0));
  for (const p of pinned) { const i = toDay(p.date) - T; if (i >= 0 && i < H) cap[i] = Math.max(0, cap[i] - (Number(p.minutes) || 0)); }
  const prefix = [0];
  for (let i = 0; i < H; i++) prefix.push(prefix[i] + cap[i]);

  const exs = ctx.exams.map((exam, ei) => {
    const est = estimateExam(input, exam);
    const E = toDay(exam.date);
    const S0 = exam.startDate ? clamp(toDay(exam.startDate), T, E - 1) : T; // no se estudia antes del día de inicio
    let R = clamp(Math.round(Number(exam.finalReviewDays ?? 5)), 0, 30);
    if (exam.finishDate) R = clamp(E - 1 - toDay(exam.finishDate), 0, E - S0 - 1); // tras ese día, solo repasos
    const P = E - R;
    const Wst = E - Math.max(R, 1);
    const subj = ctx.subjects.get(exam.subjectId);
    const x = {
      ei, exam, est, E, R, P, Wst, S0,
      dirHard: Math.max(S0, Wst - Math.min(Math.max(R, 1), 10)),
      subjectId: exam.subjectId || exam.id,
      subjectName: subj?.name || exam.name || 'Examen',
      color: subj?.color || '#7c6cf0',
      I: EXAM_IMPORTANCE[exam.importance] || 1,
      dailyCap: exam.dailyCapHours > 0 ? Math.round(exam.dailyCapHours * 60) : Infinity,
      intense: exam.eveExclusive === false ? 0 : clamp(Math.round(Number(exam.intenseDays ?? 1)), 0, 7),
      eve: exam.eveExclusive !== false && Number(exam.intenseDays ?? 1) > 0,
      eveOther: exam.eveOtherMin != null ? Number(exam.eveOtherMin) : 90,
      topics: [], sims: [], errs: [], late: 0
    };
    // temas: orden de inicio con adelanto por prioridad (≥ 20 %)
    const order = est.rows.map((r, i) => i);
    for (let i = 1; i < order.length; i++) {
      let j = i;
      while (j > 0 && est.rows[order[j]].P >= 1.2 * est.rows[order[j - 1]].P) { [order[j - 1], order[j]] = [order[j], order[j - 1]]; j--; }
    }
    x.order = order;
    x.topics = est.rows.map((r, idx) => ({
      r, idx, id: r.id,
      advanced: order.indexOf(idx) < idx,
      ph: r.phases.map(p => ({ phase: p.phase, unit: p.unit, factor: p.factor, rem: p.minutes, total: p.minutes, u0: p.unitsDone, U: p.units, doneDay: p.minutes === 0 ? -Infinity : null, firstDay: null })),
      reviews: [], reviewsPending: r.reviewsLeft, dirRem: r.directedMin, memDay: null
    }));
    for (const tp of x.topics) tp.phm = Object.fromEntries(tp.ph.map(p => [p.phase, p]));
    // simulacros
    const S = est.simsLeft, Sdone = est.g.S - S;
    const lastSim = clamp(E - 3, Math.max(Wst, S0), E - 1);
    const first = Math.max(Wst, S0);
    for (let k = 0; k < S; k++) {
      let rel;
      if (est.g.S === 1) rel = first + Math.floor((lastSim - first) / 2);
      else { const kk = k + Sdone; rel = first + Math.round(kk * (lastSim - first) / Math.max(1, est.g.S - 1)); }
      x.sims.push({ k: Sdone + k + 1, n: est.g.S, release: Math.max(S0, rel), rem: est.hsimMin, total: est.hsimMin });
    }
    const pendingErrs = Math.max(0, est.errorsLeft - S); // simulacros ya hechos con errores sin revisar
    for (let k = 0; k < est.errorsLeft; k++) x.errs.push({ k: est.g.S - est.errorsLeft + k + 1, n: est.g.S, release: k < pendingErrs ? S0 : null, rem: est.errMin, total: est.errMin });
    // temas ya memorizados: sus repasos se calculan desde la última fecha
    for (const tp of x.topics) {
      if (seqDone(tp) && tp.reviewsPending > 0) {
        const anchor = tp.r.lastReview || tp.r.memDone;
        const d0 = Math.max(anchor ? Math.min(toDay(anchor), T - 1) : T - 1, S0 - 1);
        genReviews(x, tp, d0, S0);
        const partial = Number((input.progress || {})[tp.id]?.reviewPartial) || 0;
        if (partial > 0 && tp.reviews[0]) tp.reviews[0].rem = Math.max(0, tp.reviews[0].rem - partial);
      }
    }
    return x;
  });
  // las tareas fijadas descuentan su trabajo de la bolsa
  for (const p of pinned) {
    const x = exs.find(e => e.exam.id === p.examId); if (!x) continue;
    let m = Number(p.minutes) || 0;
    const tp = x.topics.find(t => t.id === p.topicId);
    if (p.kind === 'phase' && tp) { const ph = tp.phm[p.phase]; if (ph) { const take = Math.min(ph.rem, m); ph.rem -= take; if (ph.rem <= 0 && ph.doneDay == null) ph.doneDay = toDay(p.date); } }
    else if (p.kind === 'review' && tp) { const rv = tp.reviews.find(r => r.rem > 0) ; if (rv) rv.rem = 0; else if (tp.reviewsPending > 0) tp.reviewsPending--; }
    else if (p.kind === 'sim') { const s = x.sims.find(s => s.rem > 0); if (s) { s.rem = 0; const e = x.errs.find(e => e.release == null); if (e) e.release = toDay(p.date); } }
    else if (p.kind === 'errors') { const e = x.errs.find(e => e.rem > 0); if (e) e.rem = 0; }
    else if (p.kind === 'directed' && tp) tp.dirRem = Math.max(0, tp.dirRem - m);
  }
  return { exs, cap, capBase, prefix, H, pinned, T, settings };
}

function genReviews(x, tp, d0, T) {
  const k = tp.reviewsPending;
  if (k <= 0) return;
  const L = (x.E - 1) - d0;
  let offs = reviewOffsets(Math.max(L, 0), k);
  if (tp.r.mastery.high && offs.length) {
    const next = offs.length > 1 ? offs[1] - 1 : L;
    offs[0] = Math.min(Math.max(offs[0], Math.round(offs[0] * 1.5)), next);
  } else if (tp.r.ret?.understanding && offs.length) {
    // te costó entenderlo → primer repaso antes; lo entendiste muy bien → algo después
    const f = clamp(understandF(tp.r.ret.understanding), 0.6, 1.4);
    const next = offs.length > 1 ? offs[1] - 1 : L;
    offs[0] = clamp(Math.round(offs[0] * f), 1, Math.max(1, next));
  }
  const each = tp.r.reviewEach;
  const n = tp.r.nTot;
  let idx = tp.r.reviewsDone;
  offs.forEach((o, i) => {
    const isExtra = tp.r.extraReview && i === 0;
    if (!isExtra) idx++;
    const due = Math.max(T, Math.min(d0 + Math.max(1, o), x.E - 1));
    const gap = o - (i > 0 ? offs[i - 1] : 0);
    const early = clamp(Math.floor(gap / 4), 0, 3);
    const hard = Math.max(T, Math.min(due, d0 + 1 + (i > 0 ? offs[i - 1] : 0)));
    tp.reviews.push({
      due, hard, release: Math.max(T, d0 + 1, due - early),
      rem: each, total: each, k: isExtra ? 0 : Math.min(idx, n), n, extra: isExtra, d0, offset: o, poor: L < k
    });
  });
  tp.reviewsPending = 0;
}

const seqRem = t => t.ph.reduce((s, p) => s + p.rem, 0);
function seqDone(t) { return t.ph.every(p => p.rem <= 0); }
const w13 = x => x.topics.reduce((s, t) => s + seqRem(t), 0);
const wFin = x => x.topics.reduce((s, t) => s + t.reviews.reduce((a, r) => a + r.rem, 0) + t.reviewsPending * t.r.reviewEach + t.dirRem, 0)
  + x.sims.reduce((s, r) => s + r.rem, 0) + x.errs.reduce((s, r) => s + r.rem, 0);

/** El repaso dirigido va en la ventana final; antes solo si hace falta y el tema ya está memorizado. */
const dirOpen = (x, t, d) => d >= x.Wst || (d >= x.dirHard && seqDone(t));

function availableToday(x, d) {
  let a = w13(x);
  for (const t of x.topics) { for (const r of t.reviews) if (r.hard <= d) a += r.rem; if (dirOpen(x, t, d)) a += t.dirRem; }
  for (const s of x.sims) if (s.release <= d) a += s.rem;
  for (const e of x.errs) if (e.release != null && e.release <= d) a += e.rem;
  return a;
}

/** Mínimo que cada examen debe recibir hoy: se coloca todo el trabajo pendiente
 *  lo más tarde posible (hacia atrás desde cada plazo, respetando desde cuándo se
 *  puede hacer cada cosa); lo que no cabe en los días siguientes es lo que toca hoy. */
function alapItems(st, d0, active) {
  const items = [];
  for (const x of active) {
    const a = w13(x);
    const d = Math.max(d0, x.S0);
    if (a > 0) items.push({ x, kind: 'phase', rel: d, dl: Math.max(x.P, d + 1), w: a });
    for (const tp of x.topics) {
      for (const rv of tp.reviews) if (rv.rem > 0) items.push({ x, kind: 'review', ref: rv, rel: Math.max(d, rv.hard), dl: x.E, w: rv.rem });
      if (tp.reviewsPending > 0) {
        // repasos de temas aún sin memorizar: no antes del fin de su memorización
        const rel = Math.min(x.E - 1, Math.max(d, Math.min(x.P, x.E - 1)));
        items.push({ x, kind: 'future', rel: Math.max(d, rel - Math.max(1, Math.floor((x.E - d) / 3))), dl: x.E, w: tp.reviewsPending * tp.r.reviewEach });
      }
      if (tp.dirRem > 0) items.push({ x, kind: 'directed', ref: tp, rel: Math.max(d, seqDone(tp) ? x.dirHard : x.Wst), dl: x.E, w: tp.dirRem });
    }
    for (const sm of x.sims) if (sm.rem > 0) items.push({ x, kind: 'sim', ref: sm, rel: Math.max(d, sm.release), dl: x.E, w: sm.rem });
    for (const e of x.errs) if (e.rem > 0) {
      const sm = x.sims.find(s => s.k === e.k);
      const rel = e.release != null ? e.release : sm ? sm.release : x.Wst;
      items.push({ x, kind: 'errors', ref: e, rel: Math.max(d, rel), dl: x.E, w: e.rem });
    }
  }
  return items;
}

function mandatoryToday(st, d, active) {
  const { T, H } = st;
  const items = alapItems(st, d, active);
  const rem = items.map(i => i.w);
  const today = items.map(() => 0);
  let last = d;
  for (const it of items) last = Math.max(last, it.dl - 1);
  last = Math.min(last, T + H - 1);
  const order = items.map((_, i) => i).sort((a, b) => items[b].rel - items[a].rel || items[a].dl - items[b].dl || items[a].x.ei - items[b].x.ei);
  for (let day = last; day >= d; day--) {
    let capLeft = st.cap[day - T] || 0;
    for (const i of order) {
      if (capLeft <= EPS) break;
      const it = items[i];
      if (rem[i] <= EPS || it.rel > day || it.dl <= day) continue;
      const take = Math.min(rem[i], capLeft);
      rem[i] -= take; capLeft -= take;
      if (day === d) today[i] += take;
    }
  }
  // lo que no cabe ni hoy también es para hoy (día sobrecargado)
  items.forEach((it, i) => { if (rem[i] > EPS && it.rel <= d) today[i] += rem[i]; });
  const m = new Map(active.map(x => [x, 0]));
  for (const x of active) x.mand = { phase: 0, items: new Map() };
  items.forEach((it, i) => {
    if (today[i] <= EPS) return;
    m.set(it.x, m.get(it.x) + today[i]);
    if (it.kind === 'phase') it.x.mand.phase += today[i];
    else if (it.ref) it.x.mand.items.set(it.ref, (it.x.mand.items.get(it.ref) || 0) + today[i]);
  });
  return m;
}

/** Días de repaso intenso antes del examen: solo esa asignatura (las demás, como mucho eveOther min). */
export const inIntense = (x, d) => x.eve && x.intense > 0 && d >= x.E - x.intense && d < x.E;
/** Repasos espaciados que ya tocan (o están atrasados) ese día. */
function dueReviews(x, d) {
  let a = 0;
  for (const t of x.topics) for (const r of t.reviews) {
    if (r.rem <= 0 || r.hard > d) continue;
    if (r.due <= d) a += r.rem;
    else if (r.release <= d) a += r.rem / (r.due - d + 1); // los que se pueden adelantar, repartidos hasta su fecha
  }
  return a;
}

function usefulDays(st, a, b) { let n = 0; for (let d = a; d < b; d++) { const i = d - st.T; if (i >= 0 && i < st.H && st.cap[i] > 0) n++; } return n; }

/** Días útiles para un examen: los días intensos de otro examen solo cuentan en parte (allí x tiene como mucho eveOther min). */
function usefulDaysFor(st, x, a, b) {
  let n = 0;
  for (let d = a; d < b; d++) {
    const i = d - st.T; if (i < 0 || i >= st.H || !(st.cap[i] > 0)) continue;
    const others = st.exs.filter(y => y !== x && inIntense(y, d));
    n += others.length && !inIntense(x, d) ? Math.min(1, Math.min(...others.map(y => y.eveOther)) / st.cap[i]) : 1;
  }
  return n;
}

function paceToday(st, x, d, parts = false) {
  const a = w13(x), b = wFin(x);
  const dp = usefulDaysFor(st, x, d, x.P), de = usefulDaysFor(st, x, d, x.E);
  // repartido: acaba un poco antes del plazo (≈10 % de los días) para absorber redondeos y el orden de las fases
  //            en la ventana final, el repaso se reparte hasta la víspera (sin adelanto)
  const boost = st.settings.paceBoost || 1;
  const k = st.settings.pacing === 'ahead' ? 1 : 0.9 / boost;
  const kE = st.settings.pacing === 'ahead' ? 1 : (d >= x.Wst ? 1 : 0.9) / boost;
  const r1 = a > 0 ? (dp > 0 ? a / Math.max(1, dp * k) : a) : 0;
  const r2 = a + b > 0 ? (de > 0 ? (a + b) / Math.max(1, de * kE) : a + b) : 0;
  return parts ? { r1, r2 } : Math.max(r1, r2);
}

/* reparto proporcional con topes (water-filling) */
function waterFill(items, amount, weight, room) {
  let left = amount;
  for (let it = 0; it < 30 && left > EPS; it++) {
    const open = items.filter(o => room(o) > EPS && weight(o) > 0);
    if (!open.length) break;
    const W = open.reduce((s, o) => s + weight(o), 0);
    let used = 0;
    for (const o of open) { const give = Math.min(room(o), left * weight(o) / W); o.a += give; used += give; }
    left -= used;
    if (used < EPS) break;
  }
  return left;
}

function allocateDay(st, d, C, active, pending = active) {
  const S = st.settings;
  const R = S.round;
  const even = S.pacing !== 'ahead';
  const info = active.map(x => ({ x, avail: availableToday(x, d), a: 0, m: 0, r: 0 }));
  const mand = mandatoryToday(st, d, pending); // los exámenes que aún no han empezado también reservan sus días
  const eveAll = st.exs.filter(x => inIntense(x, d)); // los días intensos se reservan aunque ese examen no tenga tareas
  const otherLimit = eveAll.length ? Math.min(...eveAll.map(x => x.eveOther)) : Infinity;
  const isOther = o => eveAll.length > 0 && !eveAll.includes(o.x);
  for (const o of info) {
    o.m = Math.min(mand.get(o.x) || 0, o.avail);
    const sim = o.x.sims.find(s => s.rem > 0 && s.release <= d);
    if (sim) o.m = Math.max(o.m, Math.min(sim.rem, o.avail));
    if (even) {
      // repartido: el temario, a ritmo constante hasta el día de fin; los repasos, cuando tocan.
      // En la ventana final, todo lo que queda repartido hasta la víspera (r2 ya incluye los repasos).
      const { r1, r2 } = paceToday(st, o.x, d, true);
      o.r = Math.min(Math.max(r1 + dueReviews(o.x, d), d >= o.x.Wst ? r2 : 0), o.avail);
    }
    else o.r = Math.min(paceToday(st, o.x, d), o.avail);
    o.room = Math.min(o.avail, o.x.dailyCap);
  }
  const live = info.filter(o => o.room > 0);
  if (!live.length || C <= 0) return { alloc: [], overloaded: info.some(o => o.m > 0) && C <= 0 };
  const otherSum = () => live.filter(isOther).reduce((s, o) => s + o.a, 0);
  const total = () => live.reduce((s, o) => s + o.a, 0);
  const roomWith = (o, capFn) => {
    let r = Math.min(o.room, capFn(o)) - o.a;
    if (isOther(o)) r = Math.min(r, otherLimit - otherSum());
    return Math.max(0, r);
  };
  let overloaded = false;
  // 1 · mínimo imprescindible
  for (const o of live) o.a = Math.min(o.m, o.room);
  if (otherSum() > otherLimit) {
    const s = otherSum(); overloaded = true;
    for (const o of live) if (isOther(o)) o.a *= otherLimit / s;
  }
  if (total() > C) { const s = total(); overloaded = true; for (const o of live) o.a *= C / s; }
  const single = live.length === 1;
  const shareCap = o => (single || d >= o.x.Wst ? Infinity : Math.max(o.m, S.maxShare * C));
  // 2 · ritmo necesario
  const want = o => Math.max(0, Math.min(o.r, o.room) - o.a);
  waterFill(live, Math.min(C - total(), live.reduce((s, o) => s + want(o), 0)), o => want(o), o => Math.min(want(o), roomWith(o, shareCap)));
  // 3 · sobrante según urgencia ponderada (solo en modo «adelantar»: en «repartido» el resto del día queda libre)
  if (!even) {
    waterFill(live, C - total(), o => o.x.I * Math.max(o.r, 1), o => roomWith(o, shareCap));
    // 3b · si aún sobra y nadie más puede, se permite pasar del 60 %
    waterFill(live, C - total(), o => o.x.I * Math.max(o.r, 1), o => roomWith(o, () => Infinity));
  }
  // 4 · máximo de asignaturas por día
  const bySubj = new Map();
  for (const o of live) if (o.a > EPS) { const k = o.x.subjectId; bySubj.set(k, (bySubj.get(k) || []).concat(o)); }
  if (bySubj.size > S.maxSubjectsPerDay) {
    const rank = [...bySubj.entries()].map(([k, os]) => ({
      k, os, m: os.reduce((s, o) => s + o.m, 0), E: Math.min(...os.map(o => o.x.E)), u: os.reduce((s, o) => s + o.x.I * o.r, 0)
    })).sort((p, q) => (q.m > 0) - (p.m > 0) || byNum(p.E, q.E) || q.u - p.u || cmpId(p.k, q.k));
    const drop = rank.slice(S.maxSubjectsPerDay);
    let freed = 0;
    for (const g of drop) for (const o of g.os) { if (o.m > EPS) overloaded = true; freed += o.a; o.a = 0; o.dropped = true; }
    const keep = live.filter(o => !o.dropped);
    if (!even) waterFill(keep, freed, o => o.x.I * Math.max(o.r, 1), o => roomWith(o, () => Infinity));
  }
  // 5 · bloques mínimos
  for (const o of live) {
    if (o.a > EPS && o.a < S.minBlock - EPS && o.room >= S.minBlock) {
      const need = S.minBlock - o.a;
      const donor = live.filter(p => p !== o && p.a - need >= Math.max(S.minBlock, p.m)).sort((p, q) => q.a - p.a)[0];
      if (o.m > EPS && donor && (!isOther(o) || otherSum() + need <= otherLimit)) { donor.a -= need; o.a += need; }
      else if (even && C - total() >= need && (!isOther(o) || otherSum() + need <= otherLimit)) o.a += need; // mejor un bloque entero que nada
      else if (o.m <= EPS) { const f = o.a; o.a = 0; o.dropped = true; waterFill(live.filter(p => !p.dropped && p.a > EPS), f, p => p.x.I * Math.max(p.r, 1), p => roomWith(p, () => Infinity)); }
      else if (C - total() >= need && (!isOther(o) || otherSum() + need <= otherLimit)) o.a += need;
      else { const f = o.a; o.a = 0; o.dropped = true; overloaded = true; waterFill(live.filter(p => !p.dropped && p.a > EPS), f, p => p.x.I * Math.max(p.r, 1), p => roomWith(p, () => Infinity)); }
    }
  }
  // 6 · redondeo a tramos de 15 min (lo que acaba un examen puede quedar exacto)
  for (const o of live) {
    o.a0 = o.a;
    if (o.a <= EPS) { o.a = 0; continue; }
    if (o.a >= o.room - EPS) o.a = o.room;
    else if (even) o.a = Math.min(o.room, Math.ceil(o.a / R - EPS) * R);   // repartido: redondea hacia arriba para no ir atrasando
    else o.a = Math.floor(o.a / R + EPS) * R;
  }
  const floorBack = o => { if (o.a > EPS && o.a < o.room - EPS) o.a = Math.max(Math.floor(o.a0 / R + EPS) * R, Math.min(o.a, S.minBlock)); };
  if (even && otherSum() > otherLimit + EPS) {
    for (const o of live) if (isOther(o)) floorBack(o);
    // si aún se pasa del límite de los días intensos, se recorta la otra asignatura más grande
    for (let guard = 0; otherSum() > otherLimit + EPS && guard < 50; guard++) {
      const o = live.filter(p => isOther(p) && p.a > EPS).sort((p, q) => q.a - p.a)[0];
      if (!o) break;
      const cut = Math.min(o.a, otherSum() - otherLimit);
      o.a = o.a - cut >= S.minBlock - EPS ? Math.floor((o.a - cut) / R + EPS) * R : 0;
      if (o.a > EPS && o.a < S.minBlock) o.a = 0;
      if (o.a === 0 && o.m > EPS) overloaded = true;
    }
  }
  if (even && total() > C + EPS) { // el redondeo no puede pasar de las horas del día: entonces, hacia abajo
    for (const o of live) floorBack(o);
    if (total() > C + EPS) { const s0 = total(); for (const o of live) o.a = Math.floor(o.a * C / s0 / R + EPS) * R; }
  }
  let left = even ? 0 : C - total();
  const order = live.filter(o => o.a > 0).sort((p, q) => byNum(p.x.E, q.x.E) || byNum(p.x.ei, q.x.ei));
  for (let guard = 0; left >= R && guard < 200; guard++) {
    const o = order.find(p => roomWith(p, () => Infinity) >= R - EPS);
    if (!o) break;
    o.a += R; left -= R;
    if (o.a > o.room) { left += o.a - o.room; o.a = o.room; }
  }
  return { alloc: live.filter(o => o.a > 0), overloaded, info: live, otherLimit };
}

/* ------------------------------------------------------- tareas del día */
const TYPE_ACT = {
  test: { review: 'Test del tema y repasar fallos', final: 'Simulacro tipo test' },
  desarrollo: { review: 'Recuperación activa: escribir de memoria el esquema', final: 'Preguntas de desarrollo cronometradas' },
  ejercicios: { review: 'Hacer 2–3 ejercicios nuevos del tema', final: 'Examen anterior cronometrado' },
  casos: { review: 'Resolver un caso práctico del tema', final: 'Casos completos y revisión' },
  mixto: { review: 'Alternar test del tema y recuperación activa', final: 'Simulacro mixto' }
};
export const reviewActivity = type => (TYPE_ACT[type] || TYPE_ACT.desarrollo).review;
export const finalActivity = type => (TYPE_ACT[type] || TYPE_ACT.desarrollo).final;

function phaseVerb(f, unit) {
  if (f === 5) return 'Resolver';
  if (f === 6) return 'Rehacer';
  if (unit === 'exercises') return { 1: 'Resolver', 2: 'Formulario de métodos de', 3: 'Rehacer los fallados de', 4: 'Repasar' }[f];
  return { 1: 'Leer y subrayar', 2: 'Esquematizar', 3: 'Memorizar', 4: 'Repasar' }[f];
}

function fillExam(st, x, d, budget, emit, dayCtx) {
  const S = st.settings;
  let left = budget;
  const canStretch = !dayCtx.restricted?.(x);
  const take = (item, max) => {
    let m = Math.max(0, Math.min(item.rem, max, left));
    const crumb = item.rem - m;
    // no dejar «migas»: si el resto es menor que un bloque y cabe en el día, se termina hoy
    if (m > 0 && crumb > 0 && crumb < S.minBlock) {
      if (canStretch && max >= item.rem && crumb <= dayCtx.slack) { m = item.rem; dayCtx.slack -= crumb; }
      else if (m >= 2 * S.minBlock || item.rem - S.minBlock <= 0) { const k = Math.min(m, item.rem - S.minBlock); if (k >= S.minBlock) m = k; } // deja un bloque completo para otro día
      else if (m < S.minBlock) m = 0; // ni miga hoy ni mañana: mejor no empezarlo
    }
    if (m > 0 && m < S.minBlock && m < item.rem) m = 0; // cada trozo: al menos un bloque o lo que falta para terminar
    item.rem -= m; left -= m; return m;
  };

  const phaseReady = (tp, f) => {
    const ph = tp.phm[f];
    if (!ph || ph.rem <= 0) return false;
    for (const p of tp.ph) { if (p === ph) return true; if (p.rem > 0) return false; }
    return false;
  };
  const streamNext = f => { for (const i of x.order) { const tp = x.topics[i]; if (phaseReady(tp, f)) return tp; } return null; };
  const consume = (f, amount) => {
    let used = 0;
    while (amount - used > EPS) {
      const tp = streamNext(f); if (!tp) break;
      const ph = tp.phm[f];
      const before = ph.total - ph.rem;
      const crumbOk = ph.rem - (amount - used) > 0 && ph.rem - (amount - used) < S.minBlock;
      const m = take(ph, crumbOk ? Infinity : amount - used);
      if (m <= 0) break;
      used += m;
      if (ph.firstDay == null) ph.firstDay = d;
      emit({ kind: 'phase', x, tp, phase: f, minutes: m, from: before, to: before + m, late: d >= x.P, finish: ph.rem <= 0 });
      if (ph.rem <= 0) {
        ph.doneDay = d;
        if (seqDone(tp)) { tp.memDay = d; genReviews(x, tp, d, st.T); }
      }
    }
    return used;
  };
  const earliestPending = () => { for (const f of SEQ_PHASES) if (x.topics.some(t => t.phm[f]?.rem > 0)) return f; return 0; };
  const nextReady = f => { for (const g of SEQ_PHASES) if (g > f && streamNext(g)) return g; return 0; };
  // «por vueltas»: primero la fase más atrasada de todos los temas (70 %) y algo de la siguiente (30 %)
  const phaseFillPasses = amount => {
    if (amount <= EPS) return 0;
    const f = earliestPending(); if (!f) return 0;
    const nxt = nextReady(f);
    const a2 = nxt ? Math.floor(amount * (1 - S.mix) / S.round + EPS) * S.round : 0;
    let used = consume(f, amount - a2);
    if (nxt) used += consume(nxt, a2);
    for (let guard = 0; guard < 6 && amount - used > EPS; guard++) {
      let got = 0;
      for (const g of SEQ_PHASES) got += consume(g, amount - used - got);
      used += got; if (got <= EPS) break;
    }
    return used;
  };
  // «por temas» (por defecto): cada tema avanza a su ritmo por sus fases. El tema que va delante
  // se lleva la mayor parte del día y el siguiente arranca en paralelo, mejor si está en otra fase
  // (p. ej. ejercicios de un tema y lectura de otro el mismo día).
  const curPh = tp => tp.ph.find(p => p.rem > 0) || null;
  const consumeTopic = (tp, amount) => {
    let used = 0;
    for (let guard = 0; guard < 8 && amount - used > EPS; guard++) {
      const ph = curPh(tp); if (!ph) break;
      const before = ph.total - ph.rem;
      const crumbOk = ph.rem - (amount - used) > 0 && ph.rem - (amount - used) < S.minBlock;
      const m = take(ph, crumbOk ? Infinity : amount - used);
      if (m <= 0) break;
      used += m;
      if (ph.firstDay == null) ph.firstDay = d;
      emit({ kind: 'phase', x, tp, phase: ph.phase, minutes: m, from: before, to: before + m, late: d >= x.P, finish: ph.rem <= 0 });
      if (ph.rem <= 0) {
        ph.doneDay = d;
        if (seqDone(tp)) { tp.memDay = d; genReviews(x, tp, d, st.T); }
      }
    }
    return used;
  };
  const phaseFillTopics = amount => {
    if (amount <= EPS) return 0;
    const list = x.order.map(i => x.topics[i]).filter(tp => curPh(tp));
    if (!list.length) return 0;
    const lead = list[0];
    const second = list.slice(1).find(tp => curPh(tp).phase !== curPh(lead).phase) || list[1];
    const a2 = second && amount >= 2 * S.minBlock ? Math.max(S.minBlock, Math.floor(amount * (1 - S.mix) / S.round + EPS) * S.round) : 0;
    let used = consumeTopic(lead, amount - a2);
    if (second) used += consumeTopic(second, amount - used);
    for (const tp of list) { if (amount - used <= EPS) break; used += consumeTopic(tp, amount - used); }
    return used;
  };
  const phaseFill = x.exam.flow === 'vueltas' ? phaseFillPasses : phaseFillTopics;

  if (d >= x.P && w13(x) > 0) phaseFill(left);
  // lo imprescindible de hoy (planificación hacia atrás)
  const mand = x.mand || { phase: 0, items: new Map() };
  for (const [ref, mins] of [...mand.items.entries()].sort((p, q) => byNum(p[0].due ?? p[0].release ?? 0, q[0].due ?? q[0].release ?? 0))) {
    if (left <= EPS) break;
    if (x.topics.includes(ref)) { // repaso dirigido adelantado porque la ventana final no da para todo
      if (!dirOpen(x, ref, d)) continue;
      const m = Math.min(ref.dirRem, Math.max(Math.ceil(mins), S.minBlock), left);
      if (m > 0 && m < S.minBlock && m < ref.dirRem) continue; // sin migas
      if (m > 0) { ref.dirRem -= m; left -= m; emit({ kind: 'directed', x, tp: ref, minutes: m, finish: ref.dirRem <= 0 }); }
      continue;
    }
    const tp = x.topics.find(t => t.reviews.includes(ref));
    if (tp) {
      if (tp.reviews.some(o => o !== ref && o.rem > 0 && o.due < ref.due)) continue;
      const m = take(ref, Math.max(Math.ceil(mins), S.minBlock)); if (m > 0) emit({ kind: 'review', x, tp, rv: ref, minutes: m, overdue: ref.due < d, early: ref.due > d, finish: ref.rem <= 0 });
    }
  }
  if (mand.phase > EPS && left > EPS) phaseFill(Math.min(left, Math.ceil(mand.phase / S.round) * S.round));
  // repasos que vencen (hoy o atrasados)
  const reviewsWhere = test => {
    const list = [];
    for (const tp of x.topics) for (const rv of tp.reviews) if (rv.rem > 0 && test(rv)) list.push({ tp, rv });
    list.sort((p, q) => byNum(p.rv.due, q.rv.due) || q.tp.r.P - p.tp.r.P || byNum(x.order.indexOf(p.tp.idx), x.order.indexOf(q.tp.idx)));
    for (const { tp, rv } of list) {
      if (left <= EPS) break;
      if (tp.reviews.some(o => o !== rv && o.rem > 0 && o.due < rv.due)) continue; // un repaso tras otro
      const m = take(rv, Infinity); if (m > 0) emit({ kind: 'review', x, tp, rv, minutes: m, overdue: rv.due < d, early: rv.due > d, finish: rv.rem <= 0 }); }
  };
  reviewsWhere(rv => rv.due <= d);
  // ventana final
  for (const s of x.sims) {
    if (s.rem <= 0 || s.release > d || left <= EPS) continue;
    if (s.rem > left + EPS && !(s.release < d && dayCtx.C < s.rem)) continue; // un simulacro no se parte
    const m = take(s, Infinity);
    if (m > 0) { emit({ kind: 'sim', x, s, minutes: m, finish: s.rem <= 0 }); if (s.rem <= 0) { const e = x.errs.find(e => e.release == null); if (e) e.release = d; } }
  }
  for (const e of x.errs) { if (e.rem > 0 && e.release != null && e.release <= d && left > EPS) { const m = take(e, Infinity); if (m > 0) emit({ kind: 'errors', x, e, minutes: m, finish: e.rem <= 0 }); } }
  if (d >= x.Wst) {
    const tps = x.topics.filter(t => t.dirRem > 0).sort((p, q) => q.r.P - p.r.P || byNum(x.order.indexOf(p.idx), x.order.indexOf(q.idx)));
    // reparto parejo: cada tema recibe a lo sumo su parte del día
    const daysLeft = Math.max(1, x.E - d);
    for (const tp of tps) {
      if (left <= EPS) break;
      const fair = Math.max(S.minBlock, Math.ceil(tp.dirRem / daysLeft / 5) * 5);
      const m = Math.min(tp.dirRem, fair, left);
      if (m < S.minBlock && m < tp.dirRem) continue; // sin migas
      tp.dirRem -= m; left -= m;
      emit({ kind: 'directed', x, tp, minutes: m, finish: tp.dirRem <= 0 });
    }
  }
  if (left > EPS) phaseFill(left);
  // repasos que pueden adelantarse unos días si sobra tiempo
  if (left > EPS) reviewsWhere(rv => rv.release <= d && rv.due > d);
  // si sobra, repaso dirigido sin límite parejo
  if (d >= x.Wst && left > EPS) {
    for (const tp of x.topics.filter(t => t.dirRem > 0).sort((p, q) => q.r.P - p.r.P)) {
      if (left <= EPS) break; const m = Math.min(tp.dirRem, left); if (m < S.minBlock && m < tp.dirRem) continue; tp.dirRem -= m; left -= m; emit({ kind: 'directed', x, tp, minutes: m, finish: tp.dirRem <= 0 });
    }
  }
  return budget - left;
}

/* -------------------------------------------------------- explicaciones */
function fmtNum(v, dec = 1) { return Number(v.toFixed(dec)).toLocaleString('es-ES'); }
function fmtUnits(unit, a, b) {
  const to = Math.max(1, Math.round(b)), from = Math.min(to, Math.round(a) + 1);
  const w = unit === 'exercises' ? (from === to ? 'ejercicio' : 'ejercicios') : (from === to ? 'pág.' : 'págs.');
  return from === to ? `${w} ${from}` : `${w} ${from}–${to}`;
}

function phaseTask(st, ev, d) {
  const { x, tp, phase } = ev;
  const ph = tp.phm[phase];
  const r = tp.r;
  const U = ph.U, M = ph.total;
  const uFrom = ph.u0 + (M > 0 ? U * ev.from / M : 0);
  const uTo = ph.u0 + (M > 0 ? U * ev.to / M : 0);
  const unitWord = ph.unit === 'exercises' ? 'ejerc.' : 'pág.';
  const sp = r.speeds[phase];
  const factor = ph.factor;
  let how = `${fmtNum(U, 1)} ${unitWord} ÷ ${fmtNum(sp, 2)} ${unitWord}/h`;
  if (phase === 2) how += ` × ${fmtNum(factor, 2)} (tipo de examen)`;
  if (phase === 3) how += ` × ${fmtNum(factor, 2)} (tipo × pasadas × importancia)`;
  how += ` = ${fmtNum(M / 60, 1)} h para esta vuelta`;
  let why;
  const pos = tp.ph.indexOf(ph);
  const prev = pos > 0 ? tp.ph[pos - 1].phase : 0;
  if (ev.late) why = `Atrasado: el temario debía estar hecho antes del ${fmtDate(fromDay(x.P))}`;
  else if (!prev && r.diff === 'dificil' && r.nTot) why = `Tema difícil: empieza pronto para tener ${r.nTot} repaso${r.nTot > 1 ? 's' : ''} antes del examen`;
  else if (!prev && tp.advanced) why = `Adelantado por prioridad (P = ${fmtNum(r.P, 2)})`;
  else if (!prev) why = 'Sigue el orden del temario';
  else why = `${PHASE_NAMES[prev]} terminada: toca ${PHASE_NAMES[phase].toLowerCase()}`;
  return {
    kind: 'phase', phase, unit: ph.unit,
    activity: PHASE_NAMES[phase],
    objective: phaseObjective(phase, r, uFrom, uTo, ph.unit),
    unitFrom: uFrom, unitTo: uTo, units: uTo - uFrom, why, how
  };
}

function phaseObjective(phase, r, a, b, unit = phase >= 5 ? 'exercises' : r.unit) {
  return `${phaseVerb(phase, unit)} ${fmtUnits(unit, a, b)}${phase === 3 && r.mEff > 1.01 ? ` (${fmtNum(r.mEff, 1)} pasadas)` : ''}`;
}

export function fmtDate(iso) {
  const M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${M[m - 1]}`;
}

/* --------------------------------------------------------------- agenda */
export function schedule(input) {
  const ctx = normalize(input);
  const st = buildState(ctx);
  st.settings = ctx.settings;
  const { T, H } = st;
  const tasks = [];
  const days = [];
  let seq = 0;
  // tareas fijadas: se conservan tal cual
  for (const p of st.pinned) tasks.push({ ...p, pinned: true, seq: seq++ });

  for (let i = 0; i < H; i++) {
    const d = T + i;
    const C = st.cap[i];
    const pending = st.exs.filter(x => x.E > d && (w13(x) + wFin(x)) > 0);
    const active = pending.filter(x => d >= x.S0);
    const dayInfo = { date: fromDay(d), capacity: C, base: st.capBase[i], overloaded: false, used: 0 };
    days.push(dayInfo);
    if (!active.length) continue;
    const { alloc, overloaded } = allocateDay(st, d, C, active, pending);
    dayInfo.overloaded = overloaded;
    const raw = [];
    const emit = ev => raw.push(ev);
    let used = 0;
    const eveList = st.exs.filter(x => inIntense(x, d));
    const dayCtx = { C, used: 0, restricted: x => (eveList.length && !eveList.includes(x)) || x.dailyCap < Infinity };
    const sorted = alloc.slice().sort((p, q) => byNum(p.x.E, q.x.E) || byNum(p.x.ei, q.x.ei));
    dayCtx.slack = Math.max(0, C - sorted.reduce((t, o) => t + o.a, 0)); // hueco sin asignar
    for (const o of sorted) { dayCtx.used = used; used += fillExam(st, o.x, d, o.a, emit, dayCtx); }
    // relleno: lo que no se pudo usar pasa a otros exámenes elegidos
    let spare = C - used;
    const ahead = st.settings.pacing === 'ahead';
    // repartido: solo se rellena lo imprescindible que ha aparecido hoy (p. ej. corregir el simulacro recién hecho)
    const need = !ahead && spare >= st.settings.round ? mandatoryToday(st, d, pending) : null;
    if (spare >= st.settings.round && (ahead || [...need.values()].some(v => v > EPS))) {
      const subjects = new Set(raw.map(e => e.x.subjectId));
      const eveX = eveList;
      for (const x of active.slice().sort((p, q) => byNum(p.E, q.E) || byNum(p.ei, q.ei))) {
        if (spare < st.settings.round) break;
        if (!subjects.has(x.subjectId) && subjects.size >= st.settings.maxSubjectsPerDay) continue;
        let lim = spare;
        if (eveX.length && !eveX.includes(x)) {
          const others = raw.filter(e => !eveX.includes(e.x)).reduce((s, e) => s + e.minutes, 0);
          lim = Math.min(lim, Math.min(...eveX.map(e => e.eveOther)) - others);
        }
        const already = raw.filter(e => e.x === x).reduce((s, e) => s + e.minutes, 0);
        lim = Math.min(lim, x.dailyCap - already);
        if (!ahead) {
          const n = need.get(x) || 0;
          if (n <= EPS) continue;
          // deja sitio para completar los bloques cortos que ya hay hoy (si no, quedarían por debajo del mínimo)
          const tot = new Map();
          for (const e of raw) tot.set(e.x, (tot.get(e.x) || 0) + e.minutes);
          let reserve = 0;
          for (const [y, m] of tot) if (y !== x && m > EPS && m < st.settings.minBlock) reserve += st.settings.minBlock - m;
          lim = Math.min(lim, spare - reserve);
          lim = Math.min(lim, Math.max(Math.ceil(n / st.settings.round - EPS) * st.settings.round, already > 0 ? 0 : st.settings.minBlock));
        }
        const wasNew = !subjects.has(x.subjectId);
        if (lim < (wasNew ? st.settings.minBlock : st.settings.round)) continue;
        if (wasNew && availableToday(x, d) < st.settings.minBlock) continue;
        dayCtx.used = used; dayCtx.slack = Math.max(0, spare - lim);
        const got = fillExam(st, x, d, lim, emit, dayCtx);
        if (got > 0) { subjects.add(x.subjectId); spare -= got; used += got; }
      }
    }
    dayInfo.used = used;
    for (const t of mergeEvents(st, raw, d)) { t.seq = seq++; tasks.push(t); }
  }
  enforceMinBlock(st, tasks, days);
  // lo que no se pudo colocar
  const unplaced = [];
  let lateMinutes = 0;
  for (const x of st.exs) {
    const left = w13(x) + wFin(x);
    if (left > 0) unplaced.push({ examId: x.exam.id, subject: x.subjectName, minutes: left });
  }
  for (const t of tasks) if (t.late) lateMinutes += t.minutes;
  return { ctx, st, tasks, days, unplaced, lateMinutes };
}

/**
 * Ningún bloque por debajo del mínimo: el trabajo de un examen en un día (su «bloque») suma al menos
 * `minBlock`. Si un día queda una miga (lo último de una fase, un repaso corto…):
 *  1. se junta con el mismo examen en el día más cercano en que ya se estudia, si cabe y no rompe
 *     el orden de las fases, los repasos, el día de inicio ni el fin del temario;
 *  2. si no, el bloque se alarga hasta el mínimo con el tiempo libre de ese día («termina y repasa»);
 *  3. si tampoco hay hueco, la miga pasa a otro bloque de ese examen aunque no haya que juntarla con nada
 *     (se busca cualquier día válido con sitio, aunque ese examen no se estudie ese día, y se alarga allí).
 */
function enforceMinBlock(st, tasks, days) {
  const mb = st.settings.minBlock;
  const dayIdx = new Map(days.map((di, i) => [di.date, i]));
  const xOf = new Map(st.exs.map(x => [x.exam.id, x]));
  const usedOn = date => tasks.reduce((t, k) => t + (k.date === date && !k.pinned ? k.minutes : 0), 0);
  const capOn = date => { const i = dayIdx.get(date); return i == null ? 0 : days[i].capacity; };
  const blockOn = (date, examId) => tasks.filter(t => t.date === date && t.examId === examId);
  // día intenso de otro examen: x solo puede añadir minutos mientras las demás asignaturas no pasen del límite
  const eveBlocked = (date, x, add = Infinity) => {
    const dd = toDay(date);
    const ys = st.exs.filter(y => y !== x && inIntense(y, dd));
    if (!ys.length || inIntense(x, dd)) return false;
    if (!(add < Infinity)) return true;
    const lim = Math.min(...ys.map(y => y.eveOther));
    const others = tasks.reduce((s, t) => s + (t.date === date && !inIntense(st.exs.find(y => y.exam.id === t.examId), dd) ? t.minutes : 0), 0);
    return others + add > lim + EPS;
  };
  const subjectsOn = date => new Set(tasks.filter(t => t.date === date).map(t => t.subjectId));
  const phaseLimit = x => (x.R > 0 ? x.P - 1 : x.E - 1);
  const okFor = (t, b, x, group = [t]) => {
    const bd = toDay(b);
    if (bd < st.T || bd < x.S0 || bd >= x.E) return false;
    const same = tasks.filter(k => !group.includes(k) && k.topicId && k.topicId === t.topicId);
    if (t.kind === 'phase') {
      if (bd > phaseLimit(x)) return false;
      const pi = SEQ_PHASES.indexOf(t.phase);
      for (const k of same) {
        if (k.kind !== 'phase') continue;
        const ki = SEQ_PHASES.indexOf(k.phase);
        if (ki < pi && k.date > b) return false;
        if (ki > pi && k.date < b) return false;
      }
      return true;
    }
    if (t.kind === 'review') {
      for (const k of same) {
        if (k.kind === 'phase' && k.date > b) return false;
        if (k.kind === 'review' && !k.extra && !t.extra && ((k.reviewIndex < t.reviewIndex && k.date > b) || (k.reviewIndex > t.reviewIndex && k.date < b))) return false;
      }
      return true;
    }
    // repaso dirigido: cualquier día de la ventana final; simulacros y errores, solo donde ya hay de su tipo
    if (t.kind === 'directed') return bd >= x.Wst || tasks.some(k => k !== t && k.examId === t.examId && k.date === b && k.phase === 'final');
    return tasks.some(k => k !== t && k.examId === t.examId && k.date === b && k.kind === t.kind);
  };
  const move = (list, b) => {
    for (const t of list) { t.date = b; t.id = `${b}·${String(t.id).split('·').slice(1).join('·')}`; t.joined = true; }
  };
  const pad = (list, add) => {
    const t = list.filter(k => k.kind !== 'sim').sort((p, q) => q.minutes - p.minutes)[0] || list[0];
    t.minutes += add; t.padded = (t.padded || 0) + add;
    t.objective = `${t.objective} · Con el tiempo que sobre, repasa lo que acabas de ver`;
  };
  const skip = new Set();
  for (let guard = 0; guard < 4 * tasks.length + 10; guard++) {
    // el bloque más pequeño primero
    const blocks = new Map();
    for (const t of tasks) { const k = t.date + '\u0000' + t.examId; blocks.set(k, (blocks.get(k) || 0) + t.minutes); }
    let bad = null;
    for (const [k, m] of blocks) if (m < mb - EPS && !skip.has(k) && (!bad || m < bad.m || (m === bad.m && k < bad.k))) bad = { k, m };
    if (!bad) break;
    const [a, examId] = bad.k.split('\u0000');
    const x = xOf.get(examId);
    const list = blockOn(a, examId).filter(t => !t.pinned);
    if (!x || !list.length || list.length !== blockOn(a, examId).length) { skip.add(bad.k); continue; }
    const ad = toDay(a);
    const tot = bad.m;
    // 1. juntarlo con el mismo examen otro día
    const cands = [...new Set(tasks.filter(t => t.examId === examId && t.date !== a).map(t => t.date))]
      .sort((p, q) => Math.abs(toDay(p) - ad) - Math.abs(toDay(q) - ad) || (p < q ? -1 : 1));
    const target = cands.find(b => usedOn(b) + tot <= capOn(b) + EPS && !eveBlocked(b, x, tot) && list.every(t => okFor(t, b, x, list)));
    if (target) { move(list, target); continue; }
    // 2. alargarlo con el hueco libre del día
    const spare = capOn(a) - usedOn(a);
    if (spare >= mb - tot - EPS && !eveBlocked(a, x, mb - tot)) { pad(list, Math.round(mb - tot)); continue; }
    // 3. otro día válido con sitio para un bloque entero
    const anyDay = days.map(di => di.date).filter(b => b !== a && capOn(b) - usedOn(b) >= mb - EPS && !eveBlocked(b, x, Math.max(tot, mb - blockOn(b, examId).reduce((t, k) => t + k.minutes, 0)))
      && (subjectsOn(b).has(x.subjectId) || subjectsOn(b).size < st.settings.maxSubjectsPerDay) && list.every(t => okFor(t, b, x, list)))
      .sort((p, q) => Math.abs(toDay(p) - ad) - Math.abs(toDay(q) - ad) || (p < q ? -1 : 1))[0];
    if (anyDay) { move(list, anyDay); if (blockOn(anyDay, examId).reduce((t, k) => t + k.minutes, 0) < mb - EPS) pad(list, Math.round(mb - tot)); continue; }
    // 4. días llenos: intercambio. La miga va al día b con su examen, y el mismo tiempo de otro examen y
    //    que está en ambos días pasa de b a a. Las horas de cada día no cambian.
    if (!eveBlocked(a, x)) {
      let done = false;
      for (const b of cands) {
        if (done) break;
        if (eveBlocked(b, x) || st.exs.some(y => inIntense(y, toDay(b))) || !list.every(t => okFor(t, b, x, list))) continue;
        const ys = [...new Set(tasks.filter(t => t.date === b && t.examId !== examId && !t.pinned).map(t => t.examId))].filter(id => blockOn(a, id).length);
        for (const yid of ys) {
          const y = xOf.get(yid); if (!y) continue;
          const yb = blockOn(b, yid); const ybTot = yb.reduce((t, k) => t + k.minutes, 0);
          if (ybTot - tot < mb - EPS) continue;
          const u = yb.filter(k => !k.pinned && k.kind !== 'sim' && k.minutes - tot >= Math.min(mb, k.minutes) - EPS && k.minutes > tot).sort((p, q) => q.minutes - p.minutes)[0];
          if (!u) continue;
          const piece = splitTask(u, tot, toDay(a) < toDay(b));
          piece.date = a;
          if (!okFor(piece, a, y)) { mergeBack(u, piece); continue; }
          piece.id = `${a}·${String(u.id).split('·').slice(1).join('·')}·s${guard}`;
          delete piece._orig;
          tasks.push(piece);
          move(list, b);
          done = true; break;
        }
      }
      if (done) continue;
    }
    // 5. último recurso (días llenos sin intercambio posible, casi siempre en planes que ya no caben):
    //    se junta con su examen en el día válido más cercano aunque ese día se pase un poco de tus horas
    //    (menos que un bloque mínimo). El día queda marcado como sobrecargado.
    const opts = days.map(di => di.date).filter(b => b !== a && !eveBlocked(b, x, Math.max(tot, mb - blockOn(b, examId).reduce((t, k) => t + k.minutes, 0))) && list.every(t => okFor(t, b, x, list))
      && (subjectsOn(b).has(x.subjectId) || subjectsOn(b).size < st.settings.maxSubjectsPerDay))
      .map(b => { const have = blockOn(b, examId).reduce((t, k) => t + k.minutes, 0); const add = tot + Math.max(0, mb - (have + tot)); return { b, over: usedOn(b) + add - capOn(b), pad: Math.max(0, mb - (have + tot)) }; })
      .filter(o => o.over < mb - EPS);
    //    (también vale quedarse en su día y alargarlo hasta el bloque mínimo)
    if (!eveBlocked(a, x, mb - tot)) { const over = usedOn(a) + (mb - tot) - capOn(a); if (over < mb - EPS) opts.push({ b: a, over, pad: mb - tot }); }
    opts.sort((p, q) => p.over - q.over || Math.abs(toDay(p.b) - ad) - Math.abs(toDay(q.b) - ad) || (p.b < q.b ? -1 : 1));
    if (opts.length) {
      const { b, pad: pd } = opts[0];
      if (b !== a) move(list, b);
      if (pd > 0) pad(list, Math.round(pd));
      if (usedOn(b) > capOn(b) + EPS) { for (const t of list) t.overCap = true; const i = dayIdx.get(b); if (i != null) days[i].overloaded = true; }
      continue;
    }
    skip.add(bad.k);
  }
  for (const di of days) di.used = usedOn(di.date);
  tasks.sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0) || (p.seq ?? 0) - (q.seq ?? 0));
}

/** Saca `m` minutos de una tarea (del principio o del final de sus páginas) como tarea aparte. */
function splitTask(u, m, fromStart) {
  const total = u.minutes, piece = { ...u, minutes: m, block: null };
  u.minutes = total - m;
  if (u.kind === 'phase' && u.unitTo > u.unitFrom) {
    const span = u.unitTo - u.unitFrom, cut = fromStart ? u.unitFrom + span * m / total : u.unitTo - span * m / total;
    const suf = (/ \([^)]* pasadas\)$/.exec(u.objective) || [''])[0];
    piece._orig = { u: { unitFrom: u.unitFrom, unitTo: u.unitTo, units: u.units, objective: u.objective } };
    if (fromStart) { piece.unitFrom = u.unitFrom; piece.unitTo = cut; u.unitFrom = cut; } else { piece.unitFrom = cut; piece.unitTo = u.unitTo; u.unitTo = cut; }
    for (const t of [u, piece]) { t.units = t.unitTo - t.unitFrom; t.objective = `${phaseVerb(t.phase, t.unit)} ${fmtUnits(t.unit, t.unitFrom, t.unitTo)}${suf}`; }
  }
  return piece;
}
function mergeBack(u, piece) {
  u.minutes += piece.minutes;
  if (piece._orig) Object.assign(u, piece._orig.u);
}

/** Une los trozos del mismo trabajo en el día y los parte en bloques de ≤ 90 min. */
function mergeEvents(st, raw, d) {
  const S = st.settings;
  const keyOf = ev => [ev.x.exam.id, ev.kind, ev.tp?.id || '', ev.phase || '', ev.rv ? ev.rv.k + ':' + ev.rv.due : '', ev.s ? ev.s.k : '', ev.e ? ev.e.k : ''].join('|');
  const groups = new Map();
  for (const ev of raw) {
    const k = keyOf(ev);
    if (ev.kind === 'review') ev.overdue = ev.overdue || false;
    const g = groups.get(k);
    if (g) { g.minutes += ev.minutes; g.to = ev.to; g.late = g.late || ev.late; g.finish = ev.finish; }
    else groups.set(k, { ...ev, key: k });
  }
  const out = [];
  for (const g of groups.values()) {
    const x = g.x;
    const base = {
      date: fromDay(d), examId: x.exam.id, subjectId: x.exam.subjectId, subject: x.subjectName, color: x.color,
      topicId: g.tp?.id || null, topic: g.tp?.r.name || null,
      priority: g.tp ? g.tp.r.P : x.I * 1.2, status: 'pending', late: !!g.late, finishes: !!g.finish
    };
    let body;
    if (g.kind === 'phase') body = phaseTask(st, g, d);
    else if (g.kind === 'review') {
      const rv = g.rv;
      body = {
        kind: 'review', phase: g.tp.r.rev4 ? 4 : 6, activity: rv.extra ? 'Repaso extra' : `Repaso ${rv.k} de ${rv.n}`,
        objective: g.tp.r.rev4 && g.tp.r.rev6 ? `${reviewActivity(x.exam.type)} + rehacer ejercicios`
          : g.tp.r.rev6 ? 'Rehacer ejercicios del tema sin mirar la solución y repasar los fallados' : reviewActivity(x.exam.type),
        reviewParts: { theory: g.tp.r.rev4, exercises: g.tp.r.rev6 },
        why: rv.extra ? `Dominio ${Math.round(g.tp.r.mastery.mastery * 100)} % por debajo del mínimo de tu nota (${Math.round(x.est.g.minMastery * 100)} %)`
          : g.overdue ? `Atrasado: tocaba el ${fmtDate(fromDay(rv.due))}`
          : rv.poor ? 'Espaciado corto: queda poco tiempo hasta el examen'
          : g.early ? `Adelantado (tocaba el ${fmtDate(fromDay(rv.due))}) porque hoy sobra tiempo`
          : `Toca a los ${rv.due - rv.d0} días de terminar el tema (repetición espaciada)`,
        how: [g.tp.r.rev4 ? `${fmtNum(g.tp.r.amount, 0)} ${g.tp.r.unit === 'exercises' ? 'ejerc.' : 'pág.'} ÷ ${fmtNum(g.tp.r.speeds[4], 1)}/h` : '', g.tp.r.rev6 ? `${fmtNum(g.tp.r.ex, 0)} ejerc. ÷ ${fmtNum(g.tp.r.speeds[6], 1)}/h` : ''].filter(Boolean).join(' + ') + ` × importancia = ${fmtNum(rv.total / 60, 2)} h`,
        reviewIndex: rv.k, extra: !!rv.extra, whole: g.minutes >= rv.total
      };
    } else if (g.kind === 'sim') {
      body = {
        kind: 'sim', phase: 'final', activity: `Simulacro ${g.s.k} de ${g.s.n}`, objective: finalActivity(x.exam.type) + ' con tiempo real',
        why: `Ventana de repaso final: ${g.s.k === 1 ? 'el primero al inicio' : g.s.k === g.s.n ? 'el último, 2–3 días antes' : 'repartido en la ventana'}`,
        how: `${fmtNum(g.s.total / 60, 1)} h por simulacro (${EXAM_TYPES[x.exam.type]?.label || 'examen'})`, simIndex: g.s.k, priority: 2
      };
      base.priority = 2;
    } else if (g.kind === 'errors') {
      body = { kind: 'errors', phase: 'final', activity: `Revisión de errores ${g.e.k}`, objective: 'Repasar los fallos del simulacro y anotar qué repasar', why: 'Después de cada simulacro', how: `${g.e.total} min por simulacro` };
      base.priority = 1.9;
    } else {
      const quick = x.E - d <= 2;
      body = {
        kind: 'directed', phase: 'final', activity: quick ? 'Pasada rápida' : 'Repaso dirigido',
        objective: quick ? 'Repaso rápido de esquemas y puntos clave' : `Repasar puntos débiles (${x.exam.type === 'test' ? 'test' : 'recuperación activa'})`,
        why: quick ? 'Últimos días antes del examen' : `Ventana final: más tiempo a temas difíciles, importantes y peor dominados (P = ${fmtNum(g.tp.r.P, 2)})`,
        how: `Media pasada del temario repartida según prioridad: ${fmtNum(g.tp.r.directedTotal / 60, 1)} h para este tema`
      };
    }
    const total = g.minutes;
    const split = g.kind === 'sim' ? 1 : Math.max(1, Math.ceil(total / S.maxTask - EPS));
    const parts = [];
    if (split === 1) parts.push(total);
    else {
      const unit = S.round;
      let rest = total;
      for (let p = 0; p < split; p++) {
        const share = p === split - 1 ? rest : Math.min(S.maxTask, Math.ceil((total / split) / unit) * unit);
        parts.push(share); rest -= share;
      }
    }
    let acc = 0;
    parts.forEach((m, p) => {
      const t = { ...base, ...body, minutes: m, block: split > 1 ? `${p + 1}/${split}` : null };
      if (body.kind === 'phase' && split > 1) {
        const span = body.unitTo - body.unitFrom;
        t.unitFrom = body.unitFrom + span * acc / total;
        t.unitTo = body.unitFrom + span * (acc + m) / total;
        t.units = t.unitTo - t.unitFrom;
        t.objective = phaseObjective(body.phase, g.tp.r, t.unitFrom, t.unitTo, body.unit);
      }
      acc += m;
      t.id = `${t.date}·${hashInput([g.key, p])}`;
      out.push(t);
    });
  }
  out.sort((a, b) => b.priority - a.priority || cmpId(a.examId, b.examId) || cmpId(a.topicId || '', b.topicId || '') || byNum(a.phase === 'final' ? 9 : a.phase, b.phase === 'final' ? 9 : b.phase));
  return out;
}

/* ------------------------------------------------------------ viabilidad */
/** Prueba de carga acumulada (EDF). Con días de inicio, se prueba cada intervalo [s, D):
 *  el trabajo que solo puede hacerse dentro de él tiene que caber en sus horas. */
export function loadTest(st, withMargin) {
  const { T, H, prefix } = st;
  const capUntil = D => prefix[clamp(D - T, 0, H)];
  const buckets = [];
  for (const x of st.exs) {
    const k = withMargin ? 1 + x.est.g.beta : 1;
    const a = w13(x) * k, b = wFin(x) * k;
    if (a > 0) buckets.push({ x, D: x.P, w: a, kind: 'temario' });
    if (b > 0) buckets.push({ x, D: x.E, w: b, kind: 'examen' });
  }
  buckets.sort((p, q) => byNum(p.D, q.D) || byNum(p.x.ei, q.x.ei));
  const starts = [...new Set([T, ...st.exs.map(x => x.S0)])].sort(byNum);
  let worst = null;
  for (const s0 of starts) {
    let cum = 0;
    for (const b of buckets) {
      if (b.x.S0 < s0) continue;
      cum += b.w;
      const cap = capUntil(b.D) - capUntil(s0);
      const rho = cap > 0 ? cum / cap : (cum > 0 ? Infinity : 0);
      const useful = usefulDays(st, s0, b.D);
      const cut = { D: b.D, date: fromDay(b.D), from: fromDay(s0), x: b.x, kind: b.kind, need: cum, cap, rho, useful };
      if (!worst || rho > worst.rho + 1e-9) worst = cut;
    }
  }
  return worst || { rho: 0, need: 0, cap: 0, useful: 0 };
}

export function checkFeasibility(input) {
  const ctx = normalize(input);
  const st = buildState(ctx);
  st.settings = ctx.settings;
  return feasibilityFrom(st, null);
}

function feasibilityFrom(st, sim) {
  const plain = loadTest(st, false);
  const marg = loadTest(st, true);
  let status;
  const simFail = sim && (sim.unplaced.length > 0 || sim.lateMinutes > 0);
  if (plain.rho > 1 + 1e-9 || simFail) status = 'inviable';
  else if (marg.rho <= 1 + 1e-9 && plain.rho <= 0.90 + 1e-9) status = 'viable';
  else status = 'exigente';
  const h = m => m / 60;
  let message, detail = null;
  const binding = status === 'inviable' && plain.rho > 1 ? plain : marg;
  const lastDay = binding.D != null ? fmtDate(fromDay(binding.D - 1)) : '';
  if (!st.exs.length) message = 'No hay exámenes pendientes';
  else if (status === 'viable') {
    const slack = binding.useful > 0 ? (binding.cap - binding.need) / binding.useful : 0;
    message = `Cabe con ${fmtNum(h(slack), 1)} h/día de holgura`;
  } else if (status === 'exigente') message = 'Cabe, pero sin margen: cualquier día perdido lo complica';
  else if (plain.rho > 1) {
    const needDay = plain.useful > 0 ? plain.need / plain.useful : plain.need;
    const haveDay = plain.useful > 0 ? plain.cap / plain.useful : 0;
    message = `Necesitas ${fmtNum(h(needDay), 1)} h/día hasta el ${lastDay} y tienes ${fmtNum(h(haveDay), 1)}: faltan ${fmtNum(h(plain.need - plain.cap), 0)} h`;
  } else {
    const miss = sim.unplaced.reduce((s, u) => s + u.minutes, 0);
    message = miss > 0
      ? `El reparto día a día no llega: quedan ${fmtNum(h(miss), 1)} h sin colocar antes de ${sim.unplaced.map(u => u.subject).join(', ')}`
      : `El reparto día a día no llega: ${fmtNum(h(sim.lateMinutes), 1)} h del temario acaban dentro de la ventana de repaso final`;
  }
  if (binding.x) detail = { examId: binding.x.exam.id, subject: binding.x.subjectName, date: binding.date, kind: binding.kind };
  return { status, message, rho: plain.rho, rhoMargin: marg.rho, binding: detail, need: plain.need, cap: plain.cap };
}

/* ------------------------------------------------------------------ plan */
export function plan(input) {
  let sim = schedule(input);
  let pacingFallback = false;
  // «Repartido» va a ritmo constante. Si así algo no llega a tiempo (p. ej. muchas asignaturas a la vez y el tope
  // de asignaturas por día retrasa alguna) y adelantando sí llega, se usa el reparto que adelanta.
  const fails = r => r.unplaced.reduce((t, u) => t + u.minutes, 0) + r.lateMinutes;
  let paceBoost = 1;
  if (sim.ctx.settings.pacing !== 'ahead' && fails(sim) > 0) {
    // primero, el mismo reparto a un ritmo algo mayor; solo si ni así llega, se adelanta todo lo posible
    for (const boost of [1.15, 1.3, 1.5, 2]) {
      const alt = schedule({ ...input, settings: { ...(input.settings || {}), paceBoost: boost } });
      if (fails(alt) < fails(sim)) { sim = alt; paceBoost = boost; }
      if (fails(sim) === 0) break;
    }
    if (fails(sim) > 0) {
      const alt = schedule({ ...input, settings: { ...(input.settings || {}), pacing: 'ahead' } });
      if (fails(alt) < fails(sim)) { sim = alt; pacingFallback = true; paceBoost = 1; }
    }
  }
  const ctx = sim.ctx;
  // estado fresco para la prueba de carga (la simulación consume el estado)
  const st0 = buildState(ctx); st0.settings = ctx.settings;
  const feasibility = feasibilityFrom(st0, sim);
  const estimates = st0.exs.map(x => ({
    examId: x.exam.id, subject: x.subjectName, color: x.color, date: x.exam.date,
    byPhase: x.est.byPhase, finalMin: x.est.finalMin, work: x.est.work, margin: x.est.margin, total: x.est.total,
    g: x.est.g, simsLeft: x.est.simsLeft,
    topics: x.est.rows.map(r => ({
      id: r.id, name: r.name, P: r.P, mastery: r.mastery, reviewsLeft: r.reviewsLeft,
      seq: r.seq, rev4: r.rev4, rev6: r.rev6, ret: r.ret,
      minutes: { ...Object.fromEntries(r.phases.map(p => [p.phase, p.minutes])), 4: r.rev4Min, 6: r.rev6Min, final: r.directedMin }
    })),
    windowStart: fromDay(x.Wst), phaseDeadline: fromDay(x.P), startDay: fromDay(x.S0)
  }));
  const tasks = sim.tasks.map(({ seq, ...t }) => t);
  return {
    engineVersion: ENGINE_VERSION,
    inputHash: hashInput(planInputKey(input)),
    today: input.today,
    status: feasibility.status,
    feasibility,
    estimates,
    tasks,
    days: sim.days,
    unplaced: sim.unplaced,
    lateMinutes: sim.lateMinutes,
    pacingFallback,
    paceBoost,
    warnings: buildWarnings(sim)
  };
}

export function planInputKey(input) {
  const pick = ({ today, subjects, exams, topics, availability, speeds, settings, progress, examProgress, assessments, pinned, usedToday, events }) =>
    ({ today, subjects, exams, topics, availability, speeds, settings, progress, examProgress, assessments, pinned, usedToday, events });
  return pick(input);
}

function buildWarnings(sim) {
  const w = [];
  for (const x of sim.st.exs) {
    for (const tp of x.topics) if (tp.reviews.some(r => r.poor)) { w.push(`${x.subjectName}: «${tp.r.name}» tiene poco tiempo entre memorizar y el examen; el espaciado de repasos es pobre.`); }
  }
  return [...new Set(w)].slice(0, 6);
}

/* ---------------------------------------------------------- alternativas */
export function alternatives(input) {
  const base = plan(input);
  if (base.status === 'viable') return [];
  const ok = inp => plan(inp).status !== 'inviable';
  const okStatus = inp => plan(inp).status;
  const out = [];
  const T = toDay(input.today);
  const weekly = input.availability?.weekly || [4, 4, 4, 4, 4, 3, 3];
  const overrides = input.availability?.overrides || {};
  const withAvail = (weeklyNew, ovNew) => ({ ...input, availability: { weekly: weeklyNew, overrides: ovNew } });

  // 1 · añadir horas cada día con estudio
  {
    const add = q => withAvail(weekly.map(h => (h > 0 ? h + q / 4 : h)), Object.fromEntries(Object.entries(overrides).map(([k, v]) => [k, v.hours > 0 ? { ...v, hours: v.hours + q / 4 } : v])));
    if (ok(add(48))) {
      let lo = 0, hi = 48;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ok(add(mid))) hi = mid; else lo = mid; }
      out.push({ kind: 'hours', label: 'Añadir horas', detail: `+${fmtNum(hi / 4, 2)} h/día: más carga y menos descanso`, patch: { addHours: hi / 4 }, result: okStatus(add(hi)) });
    }
  }
  // 2 · añadir días (los que ahora no tienen estudio)
  {
    const exams = (input.exams || []).filter(e => e.status !== 'archived' && toDay(e.date) > T);
    const maxE = exams.reduce((m, e) => Math.max(m, toDay(e.date)), T);
    const pos = weekly.filter(h => h > 0);
    const avg = pos.length ? Math.round(pos.reduce((s, h) => s + h, 0) / pos.length * 4) / 4 : 3;
    const cands = [];
    for (let d = T; d < maxE; d++) { const iso = fromDay(d); const ov = overrides[iso]; if (ov ? (ov.hours === 0 && !ov.free) : weekly[weekday(d)] === 0) cands.push(iso); }
    let chosen = [];
    for (const iso of cands) {
      chosen.push(iso);
      const ov = { ...overrides }; for (const c of chosen) ov[c] = { hours: avg, note: 'Día añadido' };
      if (ok(withAvail(weekly, ov))) {
        out.push({ kind: 'days', label: 'Añadir días', detail: `${chosen.length} día${chosen.length > 1 ? 's' : ''} más de ${fmtNum(avg, 2)} h: ${chosen.map(c => fmtDate(c)).join(', ')}`, patch: { addDays: chosen.slice(), hours: avg }, result: okStatus(withAvail(weekly, ov)) });
        break;
      }
    }
  }
  const failing = base.feasibility.binding?.examId;
  const exam = (input.exams || []).find(e => e.id === failing);
  const patchExam = (fields) => ({ ...input, exams: input.exams.map(e => (e.id === failing ? { ...e, ...fields } : e)) });
  // 3 · menos días de repaso final
  if (exam) {
    const R = exam.finishDate ? Math.max(0, toDay(exam.date) - 1 - toDay(exam.finishDate)) : Number(exam.finalReviewDays ?? 5);
    for (let r = R - 1; r >= 0; r--) {
      const pt = { finalReviewDays: r, finishDate: null };
      if (ok(patchExam(pt))) { out.push({ kind: 'review', label: 'Menos días de repaso final', detail: `${exam.subjectName || base.feasibility.binding.subject}: de ${R} a ${r} días. Menos simulacros y repaso más comprimido`, patch: { examId: failing, finalReviewDays: r }, result: okStatus(patchExam(pt)) }); break; }
    }
  }
  // 4 · bajar la nota objetivo
  if (exam) {
    const G = Number(exam.target) || 5;
    for (let g = G - 0.5; g >= 5 - EPS; g -= 0.5) {
      if (ok(patchExam({ target: g }))) { out.push({ kind: 'grade', label: 'Bajar la nota objetivo', detail: `${base.feasibility.binding.subject}: de ${fmtNum(G, 1)} a ${fmtNum(g, 1)}. Menos repasos y simulacros, menos margen`, patch: { examId: failing, target: g }, result: okStatus(patchExam({ target: g })) }); break; }
    }
  }
  // 5 · profundidad mínima en temas de importancia baja
  {
    const lowTopics = (input.topics || []).filter(t => t.importance === 'baja');
    if (lowTopics.length) {
      const inp = { ...input, exams: input.exams.map(e => ({ ...e, minDepthLow: true })) };
      const before = (input.exams || []).filter(e => e.status !== 'archived' && toDay(e.date) > T).reduce((s, e) => s + estimateExam(input, e).total, 0);
      const after = inp.exams.filter(e => e.status !== 'archived' && toDay(e.date) > T).reduce((s, e) => s + estimateExam(inp, e).total, 0);
      const st = okStatus(inp);
      out.push({ kind: 'depth', label: 'Profundidad mínima en temas de importancia baja', detail: `${lowTopics.length} tema${lowTopics.length > 1 ? 's' : ''}: ${lowTopics.slice(0, 5).map(t => t.name).join(', ')}${lowTopics.length > 5 ? '…' : ''}. Ahorra ${fmtNum((before - after) / 60, 1)} h`, patch: { minDepthLow: true }, result: st, insufficient: st === 'inviable' });
    }
  }
  return out;
}

/* ----------------------------------------------------- velocidad aprendida */
/** Propone velocidades a partir de las sesiones. La estimación inicial pesa como 2 h de práctica;
 *  cada 5 sesiones más nuevas, las anteriores valen la mitad. */
export function learnSpeeds(input) {
  const sessions = (input.sessions || []).filter(s => s.minutes >= 10 && s.units > 0 && s.phase >= 1 && s.phase <= 6);
  const groups = new Map();
  for (const s of sessions) {
    // se agrupa por la dificultad que tú notaste: una sesión fácil y rápida no abarata los temas difíciles
    const k = [s.subjectId || '', s.unit === 'exercises' || s.phase >= 5 ? 'exercises' : 'pages', s.phase, s.perceived || s.difficulty || 'media'].join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const out = [];
  for (const [k, list0] of groups) {
    const [subjectId, unit, phaseS, difficulty] = k.split('|');
    const phase = Number(phaseS);
    const mean = list0.reduce((s, x) => s + x.units / (x.minutes / 60), 0) / list0.length;
    const list = list0.filter(x => { const v = x.units / (x.minutes / 60); return v <= 3 * mean && v >= mean / 3; })
      .sort((a, b) => byNum(b.date || '', a.date || '') || cmpId(b.id, a.id)); // más reciente primero
    const hours = list.reduce((s, x) => s + x.minutes / 60, 0);
    if (hours < 3 - EPS) continue;
    const cur = speedFor(input, subjectId || null, unit, phase, difficulty);
    const init = (DEFAULT_SPEEDS[unit][phase] || DEFAULT_SPEEDS[unit][1])[difficulty];
    let wu = init * 2, wh = 2;
    list.forEach((x, i) => { const w = 0.5 ** Math.floor(i / 5); wu += w * x.units; wh += w * x.minutes / 60; });
    const v = wu / wh;
    if (Math.abs(v - cur.value) / cur.value > 0.15) out.push({ subjectId: subjectId || null, unit, phase, difficulty, current: cur.value, proposed: Math.round(v * 10) / 10, hours });
  }
  return out;
}

/* ------------------------------------------------------- utilidades de UI */
/** «Tema 1. Fotosíntesis — 23 págs» → filas editables.
 *  También entiende la tabla que devuelve Claude: «Nombre | páginas | ejercicios | dificultad».
 *  Si el texto trae líneas con «|», el resto (explicaciones, ```) se ignora. */
export function parseTopicList(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const piped = lines.filter(l => l.includes('|') && !/^```/.test(l));
  if (piped.length) return piped.map(parsePipeLine).filter(Boolean);
  const out = [];
  for (const line of lines) {
    if (/^```/.test(line)) continue;
    let amount = 0, unit = 'pages';
    const m = line.match(/(\d+(?:[.,]\d+)?)\s*(p[áa]gs?\.?|p[áa]ginas?|pp\.?|ejerc(?:icios?)?\.?|ej\.?|boletin(?:es)?)?\s*\)?\s*$/i);
    let name = line;
    const bare = m && !m[2] && !/(tema|unidad|bloque|cap[ií]tulo|bolet[ií]n|parte|lecci[oó]n|t)\.?\s*\d+(?:[.,]\d+)?\s*$/i.test(line) && /\S\s+\d+(?:[.,]\d+)?\s*$/.test(line);
    if (m && (m[2] || bare || /[—–\-:,(]\s*\d+(?:[.,]\d+)?\s*\)?\s*$/.test(line))) {
      amount = Number(m[1].replace(',', '.'));
      if (m[2] && /^(ej|bol)/i.test(m[2])) unit = 'exercises';
      name = line.slice(0, m.index).replace(/[\s—–\-:,(]+$/, '').trim();
    }
    name = name.replace(/^[-•*·]\s*/, '');
    out.push({ name: name || line, amount, unit });
  }
  return out;
}

const DIFF_WORDS = [[/^(f[áa]cil|baja|sencill)/i, 'facil'], [/^(media|medio|normal|intermedi)/i, 'media'], [/^(dif[íi]cil|alta|compleja?|dura)/i, 'dificil']];
const IMP_WORDS = [[/^baja/i, 'baja'], [/^media/i, 'media'], [/^alta/i, 'alta']];
/** Número de una celda: «23», «23 págs», «12–30» (rango de páginas: 19), «?» o «-» → null. */
function cellNumber(c) {
  const s = String(c || '').trim();
  const r = s.match(/^(?:p[áa]gs?\.?\s*)?(\d+)\s*[-–—a]\s*(\d+)\b/i);
  if (r && Number(r[2]) > Number(r[1])) return Number(r[2]) - Number(r[1]) + 1;
  const m = s.match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(',', '.')) : null;
}
function parsePipeLine(line) {
  let cells = line.split('|').map(c => c.trim());
  if (cells[0] === '') cells.shift();
  if (cells.length && cells[cells.length - 1] === '') cells.pop();
  if (!cells.length || cells.every(c => /^:?-{2,}:?$/.test(c) || c === '')) return null; // separador de tabla markdown
  const name = cells[0].replace(/^[-•*·]\s*/, '').replace(/\*\*/g, '').trim();
  if (!name || /^(nombre|tema|temas|t[íi]tulo)( del tema)?$/i.test(name) && cells.slice(1).every(c => !/\d/.test(c))) return null; // cabecera
  const pages = cellNumber(cells[1]);
  const ex = cellNumber(cells[2]);
  const dw = (cells[3] || '').trim();
  const iw = (cells[4] || '').trim();
  const difficulty = (DIFF_WORDS.find(([re]) => re.test(dw)) || [])[1] || '';
  const importance = (IMP_WORDS.find(([re]) => re.test(iw)) || [])[1] || '';
  return { name, amount: pages || 0, unit: 'pages', exercises: ex || 0, difficulty, importance, unknown: pages == null || (cells.length > 2 && ex == null) };
}

/** Línea de tiempo de cada tema (para la vista Asignatura). */
export function topicTimeline(tasks, examId) {
  const map = new Map();
  for (const t of tasks) {
    if (t.examId !== examId || !t.topicId) continue;
    if (!map.has(t.topicId)) map.set(t.topicId, {});
    const row = map.get(t.topicId);
    const k = t.kind === 'phase' ? t.phase : t.kind === 'review' ? 'rev' : 'final';
    if (!row[k]) row[k] = { from: t.date, to: t.date, minutes: 0, dates: [] };
    const r = row[k];
    if (t.date < r.from) r.from = t.date;
    if (t.date > r.to) r.to = t.date;
    r.minutes += t.minutes;
    if (!r.dates.includes(t.date)) r.dates.push(t.date);
  }
  return map;
}

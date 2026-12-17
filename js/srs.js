/* Academia · motor de repetición espaciada.
   Solo decide CUÁNDO repasar cada tema; no calcula duraciones.

   Modelo (simplificado y honesto):
   - Curva del olvido de potencia de FSRS v4: R(t) = 1 / (1 + t / (9·S)).
     S («estabilidad») son los días que tarda el recuerdo en bajar al 90 %.
   - Justo después de estudiar o repasar, R = 1 (simplificación habitual).
   - Tras cada sesión, S cambia según cómo de difícil te resultó (tu valoración 1–4).
     Los multiplicadores son heurísticos (parecidos a los de SM-2 / Anki) y se pueden
     ajustar en Ajustes: no están calibrados con tus datos.
   - Efecto del espaciado: si repasas cuando ya habías olvidado algo (R más bajo) y aun así
     lo recuerdas, S crece más; si repasas muy pronto, crece menos (idea que también usa FSRS).

   Todo se recalcula a partir del historial de cada tema, así que cambiar los ajustes
   reprograma todos los repasos de forma coherente. */

/* ------------------------------------------------------------- fechas */
const MS_DAY = 86400000;
export const toDay = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / MS_DAY); };
export const fromDay = n => new Date(n * MS_DAY).toISOString().slice(0, 10);
export const weekday = n => (new Date(n * MS_DAY).getUTCDay() + 6) % 7; // 0 = lunes … 6 = domingo
export const addDays = (iso, k) => fromDay(toDay(iso) + k);
export const daysBetween = (a, b) => toDay(b) - toDay(a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* -------------------------------------------------------- valoraciones */
// 1–4, la misma escala al estudiar y al repasar
export const RATINGS = [1, 2, 3, 4];
export const LEARN_LABEL = { 1: 'Muy difícil', 2: 'Difícil', 3: 'Normal', 4: 'Fácil' };
export const LEARN_HINT = { 1: 'Casi no lo he entendido', 2: 'Me ha costado', 3: 'Lo he entendido', 4: 'Me ha resultado sencillo' };
export const REVIEW_LABEL = { 1: 'No lo recordaba', 2: 'Me costó', 3: 'Bien', 4: 'Fácil' };
export const REVIEW_HINT = { 1: 'Tuve que volver a mirarlo', 2: 'Lo saqué con esfuerzo', 3: 'Lo recordé bien', 4: 'Lo recordé sin pensar' };
export const DIFFS = ['facil', 'media', 'dificil'];
export const DIFF_LABEL = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' };

/* ------------------------------------------------------------- ajustes */
export const DEFAULT_SRS = {
  mode: 'curva',                       // 'curva' (adaptativo) | 'pasos' (intervalos fijos que tú eliges)
  target: 0.85,                        // retención con la que toca repasar (curva)
  s0: { 1: 0.5, 2: 1, 3: 2, 4: 4 },    // estabilidad inicial (días hasta el 90 %) según cómo te resultó estudiarlo
  diff: { facil: 1.25, media: 1, dificil: 0.8 }, // la dificultad del tema multiplica la estabilidad
  grow: { 2: 1.4, 3: 2.2, 4: 3.2 },   // cuánto crece S al repasar: me costó / bien / fácil
  lapse: 0.4,                          // «no lo recordaba»: S se multiplica por esto
  steps: [1, 3, 7, 14, 30, 60, 120],   // modo pasos: días entre repasos
  minDays: 1,
  maxDays: 180,
  examGuard: true,                     // que el último repaso caiga antes del examen
  examWindow: 3,                       // repartir esos repasos en los últimos N días antes del examen
  pace: 1                              // ritmo del perfil: multiplica la estabilidad inicial
};
/** La importancia de un tema (la que marques o la que proponga Claude) sube o baja su % de repaso. */
export const IMP_TARGET = { alta: 0.04, media: 0, baja: -0.05 };
const IMP_RANK = { alta: 0, media: 1, baja: 2 };
/** La nota objetivo de la asignatura también mueve el % de repaso: con un 7 no cambia; con un 9 sube 3 puntos;
    con un 5 baja 3. Es una regla propia (cuanto más detalle quieres dominar, antes repasas), no un dato medido. */
export function gradeOffset(grade) {
  const g = Number(grade);
  if (grade == null || grade === '' || !Number.isFinite(g)) return 0;
  return clamp(Math.round((g - 7) * 15) / 1000, -0.03, 0.045);
}
/** Ajustes efectivos para un tema concreto (su importancia y la nota objetivo cambian el objetivo de retención). */
export function topicCfg(cfg, topic, extra = 0) {
  const off = (IMP_TARGET[topic?.importance] || 0) + (extra || 0);
  return off ? { ...cfg, target: clamp(cfg.target + off, 0.7, 0.97) } : cfg;
}

export function normalizeSrs(x = {}) {
  const d = DEFAULT_SRS;
  const num = (v, def, a, b) => { const n = Number(v); return Number.isFinite(n) ? clamp(n, a, b) : def; };
  const s = {
    mode: x.mode === 'pasos' ? 'pasos' : 'curva',
    target: num(x.target, d.target, 0.7, 0.95),
    s0: {}, diff: {}, grow: {},
    lapse: num(x.lapse, d.lapse, 0.1, 1),
    steps: Array.isArray(x.steps) ? x.steps.map(Number).filter(n => Number.isFinite(n) && n >= 1).map(n => Math.round(n)).slice(0, 12) : d.steps.slice(),
    minDays: num(x.minDays, d.minDays, 1, 30),
    maxDays: num(x.maxDays, d.maxDays, 7, 3650),
    examGuard: x.examGuard !== false,
    examWindow: Math.round(num(x.examWindow, d.examWindow, 1, 14)),
    pace: num(x.pace, d.pace, 0.3, 3)
  };
  for (const k of RATINGS) s.s0[k] = num(x.s0?.[k], d.s0[k], 0.1, 60);
  for (const k of DIFFS) s.diff[k] = num(x.diff?.[k], d.diff[k], 0.3, 3);
  for (const k of [2, 3, 4]) s.grow[k] = num(x.grow?.[k], d.grow[k], 1, 10);
  if (!s.steps.length) s.steps = d.steps.slice();
  s.steps.sort((a, b) => a - b);
  return s;
}

/* -------------------------------------------------------------- curva */
/** Probabilidad estimada de recordar t días después del último repaso. */
export const retrievability = (t, S) => (t <= 0 ? 1 : 1 / (1 + t / (9 * S)));
/** Días hasta que R baja a `target`. */
export const daysToTarget = (S, target) => 9 * S * (1 / target - 1);

/** Intervalo (días enteros) para la estabilidad S con los ajustes dados. */
export function curveInterval(S, cfg) {
  return Math.round(clamp(daysToTarget(S, cfg.target), cfg.minDays, cfg.maxDays));
}

/* ------------------------------------------------------------ historial */
/**
 * Reproduce el historial de un tema y devuelve su estado.
 * events: [{ date: 'AAAA-MM-DD', kind: 'learn'|'review', rating: 1–4 }] (cualquier orden)
 * El primer evento «aprende» el tema; los siguientes cuentan como repasos (volver a estudiarlo también refuerza).
 */
export function replay(topic, events, cfg) {
  const evs = events.filter(e => e && e.date && RATINGS.includes(Number(e.rating)))
    .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0)));
  if (!evs.length) return null;
  const df = cfg.diff[topic.difficulty] ?? 1;
  let S = 0, last = null, step = 0, reps = 0, lapses = 0;
  const history = [];
  for (const e of evs) {
    const r = Number(e.rating);
    const d = toDay(e.date);
    if (last == null) {
      S = cfg.s0[r] * df * (cfg.pace || 1);
      step = r === 4 ? 1 : 0;
      history.push({ date: e.date, kind: 'learn', rating: r, R: null, Sbefore: null, S, gap: null });
    } else {
      const gap = d - last;
      const R = retrievability(gap, S);
      const Sb = S;
      if (gap <= 0) {
        // dos sesiones el mismo día: solo cuenta la valoración más reciente si es peor
        if (r === 1) { S = Math.max(0.1, S * cfg.lapse); step = 0; lapses++; }
      } else if (r === 1) {
        S = Math.max(0.1, S * cfg.lapse); lapses++; step = 0;
      } else {
        // espaciado: repasar con R más bajo (sin olvidarlo) refuerza más; muy pronto, menos
        const f = clamp((1 - R) / (1 - cfg.target), 0.25, 2);
        S = S * (1 + (cfg.grow[r] - 1) * Math.pow(f, 0.6));
        step = r === 2 ? step : r === 3 ? step + 1 : step + 2;
      }
      S = Math.min(S, cfg.maxDays * 3);
      reps++;
      history.push({ date: e.date, kind: e.kind === 'learn' ? 'learn' : 'review', rating: r, R, Sbefore: Sb, S, gap });
    }
    last = d;
  }
  const interval = cfg.mode === 'pasos'
    ? Math.round(clamp(cfg.steps[Math.min(step, cfg.steps.length - 1)], cfg.minDays, cfg.maxDays))
    : curveInterval(S, cfg);
  return { S, last, lastDate: fromDay(last), step, reps, lapses, interval, due: last + interval, history, lastRating: Number(evs[evs.length - 1].rating) };
}

/** Retención estimada de un tema el día d (null si aún no se ha estudiado ese día). */
export function retentionAt(st, d) {
  if (!st) return null;
  let prev = null;
  for (const h of st.history) { const hd = toDay(h.date); if (hd > d) break; prev = h; }
  if (!prev) return null;
  return retrievability(d - toDay(prev.date), prev.S);
}

/* ------------------------------------------------------------- agenda */
/**
 * Calcula el estado y el próximo repaso de todos los temas.
 * input: { topics, events (por tema: Map o objeto topicId → []), exams, settings, today }
 * Devuelve Map topicId → { st, due (día), dueDate, R (hoy), status, exam?, manual?, guarded? }
 */
export function schedule({ topics, events, exams = [], settings, today, offsets = null }) {
  const cfg = normalizeSrs(settings);
  const T = toDay(today);
  const get = id => (events instanceof Map ? events.get(id) : events[id]) || [];
  const out = new Map();
  const nextExam = new Map(); // asignatura → examen más próximo (desde hoy)
  for (const e of exams) {
    if (!e || e.status === 'archived' || !e.date || toDay(e.date) < T) continue;
    const cur = nextExam.get(e.subjectId);
    if (!cur || e.date < cur.date) nextExam.set(e.subjectId, e);
  }
  for (const t of topics) {
    if (t.archived) continue;
    const st = replay(t, get(t.id), topicCfg(cfg, t, offsets?.get?.(t.subjectId) || 0));
    if (!st) { out.set(t.id, { st: null, status: 'nuevo', due: null, dueDate: null, R: null }); continue; }
    let due = st.due, manual = false, guarded = false;
    // repaso movido a mano: vale hasta la siguiente sesión
    if (t.manualDue && t.manualDue.after === st.lastDate) { due = Math.max(st.last + 1, toDay(t.manualDue.date)); manual = true; }
    const ex = nextExam.get(t.subjectId);
    if (!manual && cfg.examGuard && ex) {
      const E = toDay(ex.date);
      // si el próximo repaso cae el día del examen o después, se adelanta a los días previos
      if (due >= E && st.last < E - 1) { due = E - 1; guarded = true; }
    }
    out.set(t.id, { st, due, dueDate: fromDay(due), R: retrievability(T - st.last, st.S), status: '', exam: ex || null, manual, guarded });
  }
  // los repasos adelantados por un examen se reparten en sus últimos días (no todos la víspera)
  if (cfg.examGuard && cfg.examWindow > 1) {
    const groups = new Map();
    const byId = new Map(topics.map(t => [t.id, t]));
    for (const [id, x] of out) if (x.guarded) { const k = x.exam.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ id, x, t: byId.get(id) }); }
    for (const list of groups.values()) {
      const E = toDay(list[0].x.exam.date);
      // primero (más lejos del examen) lo que mejor se recuerda; lo más frágil, lo más cerca del examen
      // y, antes que eso, lo importante para el examen va más cerca del examen
      const rank = o => IMP_RANK[o.t?.importance] ?? 1;
      list.sort((a, b) => rank(b) - rank(a) || b.x.st.S - a.x.st.S || (a.id < b.id ? -1 : 1));
      const W = Math.min(cfg.examWindow, Math.max(1, list.length));
      list.forEach((o, i) => {
        const k = W - 1 - Math.floor(i * W / list.length); // de E-W a E-1
        o.x.due = Math.max(o.x.st.last + 1, T, E - 1 - k);
        o.x.dueDate = fromDay(o.x.due);
      });
    }
  }
  for (const x of out.values()) if (x.st) x.status = x.due < T ? 'atrasado' : x.due === T ? 'hoy' : 'pendiente';
  return out;
}

/** Cuántos repasos tocan cada día en [from, to] (solo el próximo de cada tema). */
export function forecast(sched, from, to) {
  const a = toDay(from), b = toDay(to), out = new Map();
  for (const x of sched.values()) {
    if (!x.st) continue;
    const d = Math.max(x.due, a);
    if (d > b) continue;
    const k = fromDay(d); out.set(k, (out.get(k) || 0) + 1);
  }
  return out;
}

/** Próximos intervalos de ejemplo para enseñar en Ajustes (tema de dificultad media, todo «Bien»). */
export function previewIntervals(settings, { difficulty = 'media', learn = 3, ratings = [3, 3, 3, 3, 3] } = {}) {
  const cfg = normalizeSrs(settings);
  const evs = [{ date: '2026-01-01', kind: 'learn', rating: learn }];
  const out = [];
  for (let i = 0; i <= ratings.length; i++) {
    const st = replay({ difficulty }, evs, cfg);
    out.push(st.interval);
    if (i < ratings.length) evs.push({ date: fromDay(st.due), kind: 'review', rating: ratings[i] });
  }
  return out;
}

/** Qué pasaría con cada valoración (para enseñarlo antes de elegir). */
export function whatIf(topic, events, settings, date, kind = 'review', extra = 0) {
  const cfg = topicCfg(normalizeSrs(settings), topic, extra);
  const out = {};
  for (const r of RATINGS) {
    const st = replay(topic, [...events, { date, kind, rating: r, at: Date.now() }], cfg);
    out[r] = st.interval;
  }
  return out;
}

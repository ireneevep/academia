/* Academia · plan personalizado y agenda diaria.
   Código puro: recibe asignaturas, temas, historial, exámenes, clases y ajustes, y devuelve qué
   toca hacer cada día. Se recalcula entero cada vez que abres la app, así que se adapta solo:
   si un día no haces algo, se reparte en los siguientes.

   Ideas (y de dónde salen):
   - Las vueltas también se espacian. Entre una vuelta y la siguiente de un mismo tema dejo el
     intervalo que daría la curva del olvido si la valoraras «Normal» (srs.js). Mientras, avanzas
     con los temas nuevos, y así vas a la par en todos («vueltas escalonadas»).
   - Si no da tiempo a hacer todas las vueltas con ese espaciado antes de los días de repaso,
     el espaciado se comprime (hasta un 20 % del ideal). Si ni así cabe, se avisa: no se inventa tiempo.
   - Cuando un tema termina sus vueltas, sigue con repasos espaciados hasta los días de repaso.
     Por eso los temas que empiezas antes llegan con más repasos al examen.
   - Los N días antes del examen son solo para repasar esa asignatura. Las demás no ponen
     vueltas esos días y sus repasos se apartan si se puede.
   - Los días con muchas horas de clase caben menos tareas.
   Todos los números son reglas propias, sencillas y ajustables, no valores medidos. */

import * as SR from './srs.js';

const { toDay, fromDay, weekday } = SR;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const IMP_RANK = { alta: 0, media: 1, baja: 2 };
const rankOf = t => IMP_RANK[t?.importance] ?? 1;

/* ----------------------------------------------------------------- ajustes */
export const DEFAULT_LOAD = {
  perDay: 4,        // tareas (vueltas o repasos de un tema) que te caben un día normal
  offDays: [],      // días de la semana que no estudias (0 = lunes … 6 = domingo)
  heavyFrom: 4      // a partir de estas horas de clase, cada 2 h más cabe una tarea menos
};
export function normalizeLoad(x = {}) {
  const n = (v, d, a, b) => { const k = Number(v); return Number.isFinite(k) ? clamp(Math.round(k), a, b) : d; };
  return {
    perDay: n(x.perDay, DEFAULT_LOAD.perDay, 1, 12),
    offDays: Array.isArray(x.offDays) ? [...new Set(x.offDays.map(Number).filter(k => k >= 0 && k <= 6))].sort() : [],
    heavyFrom: n(x.heavyFrom, DEFAULT_LOAD.heavyFrom, 1, 10)
  };
}

export const STYLES = [['escalonado', 'Escalonadas', 'Cada tema pasa a su siguiente vuelta cuando toca según la curva; mientras, empiezas temas nuevos. Vas a la par en todos.'],
  ['completo', 'Vueltas completas', 'Primero la vuelta 1 de todos los temas, luego la 2… Más separación entre vueltas, pero un tema tarda más en volver.']];
export const ORDERS = [['auto', 'Automático', 'Por importancia si hay temas marcados; si no, en el orden de la lista'],
  ['importancia', 'Importancia', 'Los prioritarios primero: llegarán al examen con más repasos'],
  ['orden', 'Orden de la lista', 'Como están en la lista (puedes reordenarlos). Mejor si unos temas se apoyan en otros']];

/* ------------------------------------------------------- cómo es el examen */
export const EXAM_FORMATS = [['test', 'Tipo test'], ['cortas', 'Preguntas cortas'], ['desarrollo', 'Desarrollo'], ['problemas', 'Problemas o ejercicios'], ['practico', 'Casos prácticos'], ['oral', 'Oral']];
export const OPEN_BOOK = [['no', 'No'], ['formulario', 'Solo formulario'], ['si', 'Sí, apuntes']];
export function normalizeExamInfo(x = {}) {
  const formats = {};
  for (const [k] of EXAM_FORMATS) { const w = Number(x?.formats?.[k]); if (Number.isFinite(w) && w > 0) formats[k] = clamp(Math.round(w), 1, 100); }
  return {
    formats,
    open: OPEN_BOOK.some(o => o[0] === x?.open) ? x.open : 'no',
    penalty: !!x?.penalty,
    past: !!x?.past,
    notes: String(x?.notes || '').slice(0, 1500)
  };
}
const isoOrNull = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
export function normalizePlan(p = {}) {
  return {
    start: isoOrNull(p?.start),
    end: isoOrNull(p?.end),               // último día de vueltas (opcional; si no, hasta los días de repaso)
    reviewDays: Number.isFinite(Number(p?.reviewDays)) ? clamp(Math.round(Number(p.reviewDays)), 0, 21) : 2,
    order: ORDERS.some(o => o[0] === p?.order) ? p.order : 'auto',
    style: STYLES.some(o => o[0] === p?.style) ? p.style : 'escalonado',
    exam: normalizeExamInfo(p?.exam),
    must: Array.isArray(p?.must) ? [...new Set(p.must.filter(k => typeof k === 'string'))].slice(0, 12) : [],
    mocks: Array.isArray(p?.mocks) ? p.mocks.filter(m => m && isoOrNull(m.date)).map(m => ({ date: m.date, grade: Number.isFinite(Number(m.grade)) && m.grade !== null && m.grade !== '' ? Number(m.grade) : null })) : []
  };
}

/* -------------------------------------------------------------- vueltas */
/** Las vueltas de una asignatura: sus pasos menos el de «repasar (espaciado)», que son los repasos. */
export const vueltasOf = s => (s?.passes || []).filter(v => v.k !== 'repasar');
export const reviewPassOf = s => (s?.passes || []).find(v => v.k === 'repasar') || null;
/** Siguiente vuelta pendiente de un tema (null = ya solo toca repasar). */
export function nextPass(s, t) { return vueltasOf(s).find(v => !t?.passes?.[v.id]) || null; }
/** «V2 · Esquemas» o «Repaso». */
export function stepLabel(s, passId) {
  const vs = vueltasOf(s), i = vs.findIndex(v => v.id === passId);
  if (i < 0) return 'Repaso';
  return `${s.method === 'vueltas' ? 'V' : 'Paso '}${i + 1} · ${vs[i].name}`;
}

/* ------------------------------------------------------- clases y vacaciones */
const toMin = hm => { const [h, m] = String(hm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
export function slotHours(sl) { const a = toMin(sl.from), b = toMin(sl.to); return a != null && b != null && b > a ? (b - a) / 60 : 0; }
export function inHoliday(holidays = [], d) {
  return holidays.some(h => h && h.from && toDay(h.from) <= d && d <= toDay(h.to || h.from));
}
export function holidayOn(holidays = [], d) { return holidays.find(h => h && h.from && toDay(h.from) <= d && d <= toDay(h.to || h.from)) || null; }
/** ¿Hay clase de esta franja ese día? (dentro del cuatrimestre y fuera de vacaciones) */
export function hasClass(term, holidays, d) {
  if (term?.start && d < toDay(term.start)) return false;
  if (term?.end && d > toDay(term.end)) return false;
  return !inHoliday(holidays, d);
}
/** Clases de un día: [{ subject, slot, hours }]. */
export function classesOn(subjects, term, holidays, d) {
  if (!hasClass(term, holidays, d)) return [];
  const wd = weekday(d), out = [];
  for (const s of subjects) for (const sl of s.slots || []) if (Number(sl.wd) === wd) out.push({ subject: s, slot: sl, hours: slotHours(sl) });
  return out.sort((a, b) => (toMin(a.slot.from) ?? 0) - (toMin(b.slot.from) ?? 0));
}
export const classHoursOn = (subjects, term, holidays, d) => classesOn(subjects, term, holidays, d).reduce((a, c) => a + c.hours, 0);
/** Cuántas tareas caben un día según tus horas de clase. */
export function capacityOn(load, hours, d) {
  if (load.offDays.includes(weekday(d))) return 0;
  const over = Math.max(0, hours - load.heavyFrom);
  return Math.max(1, load.perDay - Math.ceil(over / 2 - 1e-9));
}

/** Asistencia: clases que ha habido hasta hoy (incluido) y faltas. */
export function attendanceOf(s, term, holidays, today) {
  const T = toDay(today), missed = (s.attendance?.missed || []).filter(d => toDay(d) <= T);
  if (!term?.start || !(s.slots || []).length) return { held: null, missed: missed.length, pct: null, left: null };
  let held = 0;
  const wds = (s.slots || []).map(sl => Number(sl.wd));
  for (let d = toDay(term.start); d <= Math.min(T, term.end ? toDay(term.end) : T); d++) {
    if (!hasClass(term, holidays, d)) continue;
    held += wds.filter(w => w === weekday(d)).length;
  }
  const pct = held ? (held - missed.length) / held : null;
  // faltas que aún te puedes permitir con el mínimo exigido, sobre el total del cuatrimestre
  let left = null;
  const min = Number(s.attendance?.min);
  if (min > 0 && term.end) {
    let total = 0;
    for (let d = toDay(term.start); d <= toDay(term.end); d++) if (hasClass(term, holidays, d)) total += wds.filter(w => w === weekday(d)).length;
    left = Math.floor(total * (1 - min / 100) + 1e-9) - missed.length;
  }
  return { held, missed: missed.length, pct, left };
}

/* ---------------------------------------------------------- simulación */
// Intervalo que daría la curva tras añadir una sesión valorada «Normal» el día d.
function nextInterval(topic, evs, cfg, d) {
  const list = [...evs, { date: fromDay(d), kind: evs.length ? 'review' : 'learn', rating: 3, at: 1e15 + evs.length }];
  return { evs: list, interval: SR.replay(topic, list, SR.topicCfg(cfg, topic)).interval };
}

function orderTopics(topics, plan) {
  const mode = plan.order === 'auto' ? (topics.some(t => t.importance) ? 'importancia' : 'orden') : plan.order;
  return { mode, list: topics.slice().sort((a, b) => (mode === 'importancia' ? rankOf(a) - rankOf(b) : 0) || a.position - b.position) };
}

/** Lo que mide un tema «nuevo» de dificultad media desde su primera vuelta hasta la última, con el espaciado f. */
function spanOf(nPass, cfg, f) {
  let evs = [], d = 0, span = 0;
  for (let i = 0; i < nPass; i++) {
    const r = nextInterval({ difficulty: 'media' }, evs, cfg, d);
    evs = r.evs;
    if (i < nPass - 1) { const g = Math.max(1, Math.round(r.interval * f)); d += g; span += g; }
  }
  return span;
}

/**
 * Simula una asignatura con plan. Devuelve las tareas colocadas y lo que no cabe.
 * cap(d): huecos libres ese día para esta asignatura (ya descontado lo de otras).
 */
function simulate({ s, topics, events, cfg, plan, T, A, B, R = B, cap, doneToday, f, lastIntro }) {
  const vs = vueltasOf(s);
  const tasks = [], used = new Map();
  const st = topics.map(t => {
    const evs = (events.get(t.id) || []).slice();
    const remaining = vs.filter(v => !t.passes?.[v.id]);
    const ticks = Object.values(t.passes || {}).filter(Boolean).map(toDay);
    const lastEv = evs.length ? Math.max(...evs.map(e => toDay(e.date))) : null;
    const last = [lastEv, ...ticks].filter(x => x != null).reduce((m, x) => (m == null || x > m ? x : m), null);
    let simEvs = evs, due = null;
    if (last != null) {
      if (!simEvs.length) simEvs = [{ date: fromDay(last), kind: 'learn', rating: 3, at: 0 }];
      const r = SR.replay(t, simEvs, SR.topicCfg(cfg, t));
      // vuelta pendiente: intervalo comprimido; ya solo repasos: el de la curva
      due = last + (remaining.length ? Math.max(1, Math.round(r.interval * f)) : r.interval);
    }
    return { t, evs: simEvs, remaining, last, due, fresh: last == null, ideal: due, reviews: 0 };
  });
  const fresh = st.filter(x => x.fresh);
  // calendario de entradas de temas nuevos: repartidas (según los huecos) hasta lastIntro
  const weight = d => (d < A || d > lastIntro ? 0 : cap(d) > 0 ? 1 : 0);
  let W = 0; for (let d = Math.max(A, T); d <= lastIntro; d++) W += weight(d);
  // lo que ya has hecho hoy cuenta para el ritmo de hoy (si no, al terminar saldría otra tarea más)
  const startedToday = topics.filter(t => firstDay(t, events) === T).length;
  const passesToday = topics.reduce((a, t) => a + Object.values(t.passes || {}).filter(d => d && toDay(d) === T).length, 0);
  let acc = 0, introduced = 0, placedPasses = passesToday;
  const totalPasses = st.reduce((a, x) => a + x.remaining.length, 0) + passesToday;
  let W2 = 0; for (let d = Math.max(A, T); d <= B; d++) W2 += cap(d) > 0 ? 1 : 0;
  const style = s.method === 'temas' ? 'temas' : plan.style;
  const take = (x, d, kind, passId) => {
    tasks.push({ day: d, sid: s.id, tid: x.t.id, kind, passId: passId || null, ideal: x.ideal ?? d, late: (x.ideal ?? d) < T, planned: true });
    used.set(d, (used.get(d) || 0) + 1);
    const r = nextInterval(x.t, x.evs, cfg, d);
    x.evs = r.evs; x.last = d; x.fresh = false;
    if (kind === 'pass') { x.remaining.shift(); placedPasses++; } else x.reviews++;
    x.due = d + (x.remaining.length ? (style === 'escalonado' ? Math.max(1, Math.round(r.interval * f)) : 1) : r.interval);
    x.ideal = x.due;
  };
  // vueltas hasta B; desde ahí y hasta los días de repaso (R), solo repasos
  for (let d = T; d <= R; d++) {
    let room = cap(d) - (d === T ? doneToday : 0);
    if (room <= 0) continue;
    // 1) lo que ya toca: vueltas espaciadas y repasos de temas empezados (lo más atrasado y lo importante antes)
    const ready = st.filter(x => !x.fresh && x.due != null && x.due <= d && (x.remaining.length ? d <= B : x.due <= R))
      .filter(x => style !== 'completo' || !x.remaining.length)
      .sort((a, b) => a.due - b.due || rankOf(a.t) - rankOf(b.t));
    for (const x of ready) { if (room <= 0) break; take(x, d, x.remaining.length ? 'pass' : 'review', x.remaining[0]?.id); room--; }
    if (room <= 0 || d > B) continue;
    if (style === 'escalonado') {
      // 2) temas nuevos al ritmo que deja terminar a tiempo
      if (d >= A && W > 0) acc += weight(d) * (fresh.length + startedToday) / W;
      while (room > 0 && introduced < fresh.length && (introduced + startedToday < Math.ceil(acc - 1e-9) || d >= lastIntro)) {
        const x = fresh[introduced++]; take(x, d, 'pass', x.remaining[0]?.id); room--;
      }
    } else if (d >= A && W2 > 0) {
      // vueltas completas y tema a tema: el mismo número de pasos cada día hábil hasta el final
      acc += (cap(d) > 0 ? 1 : 0) * totalPasses / W2;
      room = Math.min(room, Math.ceil(acc - 1e-9) - placedPasses);
      // vueltas completas: la vuelta más baja pendiente, en orden; tema a tema: el primer tema con pasos pendientes
      if (style === 'completo') {
        const pending = st.filter(x => x.remaining.length && (x.last == null || x.last < d));
        const round = x => vs.indexOf(x.remaining[0]);
        const minRound = Math.min(...st.filter(x => x.remaining.length).map(round));
        const cand = pending.filter(x => round(x) === minRound);
        for (const x of cand) { if (room <= 0) break; take(x, d, 'pass', x.remaining[0].id); room--; }
      } else {
        for (const x of st) { while (room > 0 && x.remaining.length) { take(x, d, 'pass', x.remaining[0].id); room--; } if (room <= 0) break; }
      }
    }
  }
  const overflow = st.flatMap(x => x.remaining.map(v => ({ tid: x.t.id, passId: v.id })));
  return { tasks, overflow, used, st };
}

function firstDay(t, events) {
  const ds = [...(events.get(t.id) || []).map(e => toDay(e.date)), ...Object.values(t.passes || {}).filter(Boolean).map(toDay)];
  return ds.length ? Math.min(...ds) : null;
}

/* ------------------------------------------------------------- la agenda */
/**
 * input: { subjects, topics, events (Map topicId → eventos), exams, settings: { srs, load }, term, holidays,
 *          offsets (Map asignatura → desfase de % por la nota objetivo), sched (Map de SR.schedule), today }
 * Devuelve { byDay: Map día → tareas, info: Map asignatura → resumen, reserved: Map día → [asignaturas], cap(d), hours(d) }
 * tarea: { day, sid, tid, kind: 'pass' | 'review' | 'final', passId, late, planned }
 */
export function buildAgenda(input) {
  const { subjects, topics, events, exams = [], settings, term = null, holidays = [], offsets = new Map(), sched = new Map(), today, horizon = 120 } = input;
  const T = toDay(today);
  const load = normalizeLoad(settings.load);
  const base = SR.normalizeSrs(settings.srs);
  const hoursMemo = new Map(), capMemo = new Map();
  const hours = d => { if (!hoursMemo.has(d)) hoursMemo.set(d, classHoursOn(subjects, term, holidays, d)); return hoursMemo.get(d); };
  const capOf = d => { if (!capMemo.has(d)) capMemo.set(d, capacityOn(load, hours(d), d)); return capMemo.get(d); };
  const byDay = new Map(), info = new Map(), reserved = new Map(), usedAll = new Map();
  const push = task => { if (!byDay.has(task.day)) byDay.set(task.day, []); byDay.get(task.day).push(task); };
  const topicsOf = sid => topics.filter(t => t.subjectId === sid && !t.archived).sort((a, b) => a.position - b.position);

  // próximo examen de cada asignatura
  const nextExam = new Map();
  for (const e of exams) {
    if (!e || e.status === 'archived' || !e.date || toDay(e.date) < T) continue;
    const c = nextExam.get(e.subjectId);
    if (!c || e.date < c.date) nextExam.set(e.subjectId, e);
  }
  // asignaturas con plan activo: tienen examen y fecha de inicio
  const active = subjects.filter(s => s.plan?.start && nextExam.has(s.id)).map(s => {
    const plan = normalizePlan(s.plan), E = toDay(nextExam.get(s.id).date);
    return { s, plan, E, exam: nextExam.get(s.id), Wstart: E - plan.reviewDays };
  }).sort((a, b) => a.E - b.E);
  for (const a of active) for (let d = Math.max(T, a.Wstart); d < a.E; d++) { if (!reserved.has(d)) reserved.set(d, []); reserved.get(d).push(a.s.id); }
  const reservedByOther = (d, sid) => (reserved.get(d) || []).some(x => x !== sid);

  // 1) asignaturas con plan, de la que tiene el examen antes a la última (la primera elige huecos antes)
  for (const a of active) {
    const { s, plan, E, exam, Wstart } = a;
    const cfg = SR.topicCfg(base, null, offsets.get(s.id) || 0);
    const ts = topicsOf(s.id), { mode, list } = orderTopics(ts, plan);
    const R = Wstart - 1, B = plan.end ? Math.min(R, toDay(plan.end)) : R, A = Math.max(T, toDay(plan.start));
    const doneToday = ts.filter(t => (events.get(t.id) || []).some(e => e.date === today) || Object.values(t.passes || {}).includes(today)).length;
    const cap = d => (reservedByOther(d, s.id) ? 0 : Math.max(0, capOf(d) - (usedAll.get(d) || 0)));
    // Reparto: los temas nuevos entran a lo largo de una parte p del periodo y el resto queda para
    // terminar sus vueltas. p sale de tres cosas: que quepa la carga diaria, que haya sitio para el
    // espaciado ideal y que se avance a la par (como mínimo, la mitad del periodo para ir entrando).
    const m = vueltasOf(s).length, n = list.filter(t => !Object.keys(t.passes || {}).length && !(events.get(t.id) || []).length).length;
    const D = Math.max(1, B - A + 1), span1 = m ? spanOf(m, cfg, 1) : 0;
    const pMin = n > 1 ? Math.min(1, m * (n - 1) / (D * Math.max(1, load.perDay))) : 0;
    const p = n > 1 ? clamp(Math.max(pMin, Math.min(0.95, Math.max(0.5, 1 - span1 / D))), 0, 1) : 0;
    const lastIntro = A + Math.round(p * (D - 1));
    const f0 = span1 ? clamp((B - lastIntro) / span1, 0.2, 1) : 1;
    let best = null;
    for (const f of [f0, f0 * 0.8, f0 * 0.6, f0 * 0.45, 0.2].map(x => Math.max(0.2, Math.round(x * 100) / 100))) {
      const r = simulate({ s, topics: list, events, cfg, plan, T, A, B, R, cap, doneToday, f, lastIntro });
      r.f = f;
      if (!best || r.overflow.length < best.overflow.length) best = r;
      if (!r.overflow.length) break;
      if (plan.style === 'completo' || s.method === 'temas') break; // el espaciado no cambia nada ahí
    }
    for (const [d, n] of best.used) usedAll.set(d, (usedAll.get(d) || 0) + n);
    for (const t of best.tasks) push(t);
    // 2) días de repaso: cada tema una vez; los de prioridad alta, dos (uno al principio y otro al final)
    const wDays = []; for (let d = Math.max(T, Wstart); d < E; d++) wDays.push(d);
    const winLen = E - Wstart;
    const items = [];
    for (const t of ts) {
      const reps = t.importance === 'alta' && winLen >= 2 ? 2 : 1;
      const doneIn = (events.get(t.id) || []).filter(e => toDay(e.date) >= Wstart && toDay(e.date) <= T).length;
      const st = best.st.find(x => x.t.id === t.id);
      for (let k = doneIn; k < reps; k++) items.push({ t, pos: t.importance === 'alta' ? (k === 0 && reps === 2 ? 0.3 : 1) : t.importance === 'baja' ? 0 : 0.5, S: st ? st.evs.length : 0 });
    }
    if (wDays.length) {
      // lo repasado hoy cuenta para el reparto de hoy (y no vuelve a salir hoy)
      const todayIn = Wstart <= T ? ts.filter(t => (events.get(t.id) || []).some(e => e.date === today)).length : 0;
      const pending = items.sort((x, y) => x.pos - y.pos || y.S - x.S || x.t.position - y.t.position);
      const total = pending.length + todayIn;
      let i = 0;
      wDays.forEach((d, k) => {
        const upto = Math.round(total * (k + 1) / wDays.length) - todayIn;
        for (; i < Math.max(0, upto) && i < pending.length; i++) push({ day: d, sid: s.id, tid: pending[i].t.id, kind: 'final', passId: null, late: false, planned: true });
      });
    }
    // simulacro con exámenes de otros años: el primer día de repaso (o la víspera si no hay días de repaso)
    const mockFrom = plan.reviewDays ? Wstart : E - 1;
    if (plan.exam.past && !plan.mocks.some(m => toDay(m.date) >= mockFrom - 7) && Math.max(T, mockFrom) < E) {
      push({ day: Math.max(T, mockFrom), sid: s.id, tid: null, kind: 'mock', passId: null, late: false, planned: true });
    }
    const last = best.tasks.filter(t => t.kind === 'pass').reduce((m, t) => Math.max(m, t.day), -Infinity);
    const reviewsBefore = new Map(ts.map(t => [t.id, best.tasks.filter(x => x.tid === t.id && x.kind === 'review').length + (events.get(t.id) || []).filter(e => e.kind === 'review').length]));
    info.set(s.id, {
      active: true, exam, start: fromDay(A), plannedStart: plan.start, studyEnd: B >= T ? fromDay(B) : null, windowStart: fromDay(Wstart), E,
      f: best.f, overflow: best.overflow, orderMode: mode, finish: Number.isFinite(last) ? fromDay(last) : null,
      reviewsBefore, tooLate: B < A, style: s.method === 'temas' ? 'temas' : plan.style
    });
  }

  // 2) temas de asignaturas sin plan: su próximo paso según la curva (como hasta ahora)
  const planned = new Set(active.map(a => a.s.id));
  const loose = [];
  for (const t of topics) {
    if (t.archived || planned.has(t.subjectId)) continue;
    const x = sched.get(t.id);
    if (!x?.st) continue;
    const s = subjects.find(z => z.id === t.subjectId);
    const np = s ? nextPass(s, t) : null;
    loose.push({ day: Math.max(x.due, T), sid: t.subjectId, tid: t.id, kind: np ? 'pass' : 'review', passId: np?.id || null, ideal: x.due, late: x.due < T, planned: false, R: x.R ?? 1, imp: rankOf(t) });
  }
  for (const s of subjects) if (!planned.has(s.id)) info.set(s.id, { active: false, exam: nextExam.get(s.id) || null });
  // los días de repaso de otra asignatura se respetan: lo que caiga ahí se aparta al primer día libre;
  // si eso lo retrasara más de 2 días, como mucho uno (el más urgente) se queda ese día
  loose.sort((a, b) => a.day - b.day || a.imp - b.imp || a.R - b.R);
  const keptOn = new Map();
  for (const it of loose) {
    let d = it.day;
    const isRes = x => (reserved.get(x) || []).length && !(reserved.get(x) || []).includes(it.sid);
    if (isRes(d)) {
      let e = d; while (isRes(e) && e - d <= 30) e++;
      if (e - d > 2 && !keptOn.get(d)) keptOn.set(d, true); else d = e;
    }
    // días con poco hueco: si mañana o ayer (sin pasar de hoy) hay sitio, se mueve un día
    const free = x => capOf(x) - (usedAll.get(x) || 0) - (byDay.get(x) || []).filter(z => !z.planned).length;
    if (free(d) <= 0 && !it.late) {
      const alt = [d + 1, d - 1].find(x => x >= T && x > (it.ideal ?? d) - 2 && !isRes(x) && free(x) > 0);
      if (alt != null) d = alt;
    }
    push({ ...it, day: d });
  }
  const KO = { mock: -1, final: 0, review: 1, pass: 2 };
  for (const list of byDay.values()) list.sort((a, b) => (b.late - a.late) || (KO[a.kind] - KO[b.kind]));
  return { byDay, info, reserved, cap: capOf, hours, T, horizon };
}

/* ------------------------------------------------- sesiones del profesor */
export const SESSION_REL = [['clave', 'No te la pierdas'], ['normal', 'Normal'], ['prescindible', 'Prescindible']];
export const SESSION_LABEL = Object.fromEntries(SESSION_REL);

/** Prompt para que Claude valore cada sesión del programa del profesor. */
export function sessionsPrompt(subject, topics) {
  return `Eres mi profesor/a de «${subject}». Te paso el programa de clases que ha publicado el profesor (qué se explica en cada sesión) y, si los tengo, mis apuntes y exámenes de otros años.

${topics.length ? `Los temas de la asignatura son:\n${topics.map((t, i) => `${i + 1}. ${t.name}`).join('\n')}\n\n` : ''}Para cada sesión, dime qué importancia tiene ir a clase:
- clave: se explica algo que cuesta entender solo, sale mucho en los exámenes, o hay algo que solo se da en clase (prácticas, entregas, pistas del examen, contenido que no está en los apuntes).
- normal: contenido que está en los apuntes pero conviene oír explicado.
- prescindible: repaso, presentación, contenido que no entra en el examen o que está completo en los materiales.

Responde SOLO con una línea por sesión, con este formato exacto:
AAAA-MM-DD | Título de la sesión | clave/normal/prescindible | motivo en pocas palabras

No inventes sesiones ni fechas que no aparezcan en el programa. Si una fecha no está clara, pon la que figure y avísame al final en una línea que empiece por «Nota:». Si no puedes leer algún archivo, dímelo.`;
}

/** Lee la respuesta de Claude: [{ date, title, rel, why }]. */
export function parseSessions(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\*\*/g, '').replace(/^[\s>*•-]+/, '').trim();
    const m = line.match(/^(\d{4}-\d{2}-\d{2})\s*\|\s*([^|]+?)\s*\|\s*([a-záéíóúñ ]+?)\s*(?:\|\s*(.*))?$/i);
    if (!m) continue;
    const r = m[3].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const rel = /clave|imprescindible|importante/.test(r) ? 'clave' : /prescindible|irrelevante/.test(r) ? 'prescindible' : 'normal';
    out.push({ date: m[1], title: m[2].slice(0, 120), rel, why: (m[4] || '').trim().slice(0, 160) });
  }
  return out;
}

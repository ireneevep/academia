/* Academia v5 · motor del plan. Puro: no toca el DOM ni guarda nada.

   El plan tiene dos fases por asignatura:
   1. FASE FIJA, por bloques de días que eliges tú: primero lees todos los temas, luego
      haces los esquemas y, si la asignatura tiene ejercicios, luego los ejercicios.
   2. FASE VARIABLE: en cuanto un tema termina la fase fija entra en rotación. Cada sesión
      es de recuperación activa (recitar, cuestionario, preguntas de examen, flashcards y,
      si hay ejercicios, alternando con repasar o resolver ejercicios). Lo que respondes
      («me lo sé / a medias / no») decide cuándo vuelve el tema (repetición espaciada).
   3. DÍAS DE REPASO antes de cada examen: solo esa asignatura; cada tema pasa al menos
      una vez (los flojos, dos) y, si tienes exámenes de otros años, un simulacro.

   Los intervalos (LADDER) y las reglas de rotación son una heurística mía, no un modelo
   validado: lo que sí tiene respaldo es practicar recordando y espaciar las repeticiones. */

export const DAY = 864e5;
export const toDay = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
export const fromDay = d => new Date(d * DAY).toISOString().slice(0, 10);
export const addDays = (iso, n) => fromDay(toDay(iso) + n);
export const weekday = d => (((d + 3) % 7) + 7) % 7; // 0 = lunes

export const FIXED = ['lectura', 'esquema', 'ejercicios'];
export const FIXED_INFO = {
  lectura: { name: 'Lectura', emoji: '📖', verb: 'Leer' },
  esquema: { name: 'Esquema', emoji: '🗂️', verb: 'Esquematizar' },
  ejercicios: { name: 'Ejercicios', emoji: '🧮', verb: 'Hacer los ejercicios de' }
};
export const TECHS = {
  recitar: { name: 'Recitar en voz alta', emoji: '🗣️', cat: 'teoria', how: 'Sin mirar: explica el tema en voz alta siguiendo tu esquema de memoria. Luego compara con el esquema y marca lo que se te olvidó.' },
  cuestionario: { name: 'Cuestionario', emoji: '❓', cat: 'teoria', how: 'Responde preguntas cortas o tipo test sin mirar los apuntes y corrige después. Si no tienes, pídeselas a Claude.' },
  examen: { name: 'Preguntas de examen', emoji: '📝', cat: 'teoria', how: 'Responde por escrito preguntas como las del examen (de otros años o inventadas), con el tiempo controlado, y corrige con los apuntes.' },
  flashcards: { name: 'Flashcards', emoji: '🃏', cat: 'teoria', how: 'Pasa las tarjetas del tema intentando responder antes de girarlas. Las que falles, sepáralas y repítelas al final.' },
  rehacer: { name: 'Repasar ejercicios', emoji: '🔁', cat: 'practica', how: 'Rehaz ejercicios que ya hiciste, sin mirar la solución hasta terminar. Fíjate en el planteamiento, no solo en el resultado.' },
  nuevos: { name: 'Ejercicios nuevos', emoji: '🧮', cat: 'practica', how: 'Resuelve ejercicios que no hayas visto (del boletín, de otros años o inventados por Claude) para comprobar que sabes aplicarlo.' }
};
export const THEORY = ['recitar', 'cuestionario', 'examen', 'flashcards'];
export const PRACTICE = ['rehacer', 'nuevos'];
export const RESULTS = { 3: { name: 'Me lo sé', emoji: '😎' }, 2: { name: 'A medias', emoji: '😐' }, 1: { name: 'No me lo sé', emoji: '😵' } };
/** Días hasta la siguiente sesión según el nivel del tema (heurística). */
export const LADDER = [1, 2, 4, 7, 12, 20, 30];
export const DEFAULT_MINS = { lectura: 60, esquema: 75, ejercicios: 90, sesion: 30, practica: 45, simulacro: 120 };
export const DEFAULT_FIXED = { lectura: 3, esquema: 4, ejercicios: 2 };
export const DEFAULT_WEEK = [420, 420, 420, 420, 420, 420, 420];

export const stepsOf = s => (s.exercises ? FIXED : FIXED.slice(0, 2));
export const catOf = tech => TECHS[tech]?.cat || 'teoria';
export const minOf = (s, kind, tech) => (kind === 'sesion' ? (catOf(tech) === 'practica' ? s.mins.practica : s.mins.sesion) : s.mins[kind] || 30);

/** Nivel del tema tras sus sesiones: «me lo sé» sube uno, «a medias» baja uno, «no me lo sé» vuelve a 0. */
export function step(level, res) { return res >= 3 ? Math.min(level + 1, LADDER.length - 1) : res === 2 ? Math.max(0, level - 1) : 0; }
export function levelOf(log = []) { let l = 0; for (const e of sortLog(log)) l = step(l, e.res); return l; }
export const sortLog = log => [...(log || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** Disponibilidad (minutos) de un día: excepción del día o la de su día de la semana. */
export function capOf(st, d) {
  const o = st.days?.[fromDay(d)];
  if (o != null) return Math.max(0, Number(o) || 0);
  return Math.max(0, Number(st.week?.[weekday(d)] ?? 420));
}

/** Elige la técnica de una sesión: alterna teoría y ejercicios si los hay, rota las técnicas
    (la menos reciente primero, nunca la misma dos veces seguidas) y, si puede, repite la que
    ya sale ese día en la misma asignatura para agruparlas («flashcards de los temas 4 y 5»). */
export function chooseTech(s, hist, sameDay = new Set(), override = null, cat = null) {
  const theory = (s.techs || THEORY).filter(k => THEORY.includes(k));
  if (override && TECHS[override] && (catOf(override) === 'teoria' ? true : s.exercises)) return override;
  const lastCat = hist.length ? catOf(hist[hist.length - 1]) : 'practica';
  const want = cat || (s.exercises && lastCat === 'teoria' ? 'practica' : 'teoria');
  let pool = want === 'practica' ? PRACTICE.slice() : theory.length ? theory : ['recitar'];
  const lastIdx = k => hist.lastIndexOf(k);
  let cand = pool.slice().sort((a, b) => lastIdx(a) - lastIdx(b) || pool.indexOf(a) - pool.indexOf(b));
  const prev = [...hist].reverse().find(k => catOf(k) === want);
  if (cand.length > 1) cand = cand.filter(k => k !== prev);
  const keep = cand.slice(0, Math.max(1, Math.ceil(cand.length / 2)));
  return keep.find(k => sameDay.has(k)) || keep[0];
}

/**
 * Construye el plan desde hoy hasta el último examen (o 6 semanas si no hay).
 * Devuelve { T, horizon, days: Map(día → tareas), load: Map(día → minutos), cap(d), reserved: Map(día → asignatura),
 *            info: Map(asignatura → {E, W, blocks, fixedEnd}), warnings }.
 * Tarea: { day, sid, tid, kind: 'lectura'|'esquema'|'ejercicios'|'sesion'|'simulacro', tech, min, late, window }.
 *
 * Reparto: primero se planifica «lo justo» (cada cosa el día que le toca); con eso se calcula la
 * carga media de cada semana (±3 días) y se vuelve a planificar con ese objetivo diario, adelantando
 * un poco los repasos (como mucho un 30 % de su intervalo) o las tareas de un bloque para llenar los
 * días flojos y aliviando los cargados. Así sale una carga pareja salvo donde tú cambias las horas.
 */
export function buildPlan(st, todayIso) {
  const T = toDay(todayIso);
  const subs = st.subjects || [];
  const set = st.settings || {};
  const factor = Math.min(1, Math.max(0.5, Number(set.factor) || 1));
  const maxS = Math.max(0, Math.round(Number(set.maxSubjects) || 0));
  const topicsOf = sid => (st.topics || []).filter(t => t.sid === sid).sort((a, b) => a.pos - b.pos);
  const E = new Map(subs.map(s => [s.id, s.exam ? toDay(s.exam) : null]));
  const examDays = new Set(subs.map(s => E.get(s.id)).filter(v => v != null && v >= T));
  const cap = d => (examDays.has(d) ? 0 : Math.round(capOf(st, d) * factor));
  const live = subs.filter(s => E.get(s.id) == null || E.get(s.id) > T);
  const upcoming = live.filter(s => E.get(s.id) != null).sort((a, b) => E.get(a.id) - E.get(b.id));
  const reserved = new Map();
  for (const s of upcoming) { const e = E.get(s.id); for (let d = e - (s.reviewDays || 0); d < e; d++) if (!reserved.has(d)) reserved.set(d, s.id); }
  const horizon = Math.max(T + 42, ...upcoming.map(s => E.get(s.id)));
  const info = new Map(), warnings = [];
  const okFor = (d, sid) => cap(d) > 0 && (!reserved.has(d) || reserved.get(d) === sid);
  const todayIsoStr = fromDay(T);

  // minutos de tareas ya hechas hoy (para no meter tareas nuevas al terminar las previstas)
  let doneMin = 0;
  for (const s of subs) for (const t of topicsOf(s.id)) {
    for (const k of FIXED) if (t.done?.[k] === todayIsoStr) doneMin += minOf(s, k);
    for (const e of t.log || []) if (e.date === todayIsoStr) doneMin += minOf(s, 'sesion', e.tech);
  }
  for (const m of st.mocks || []) if (m.date === todayIsoStr) { const s = subs.find(x => x.id === m.sid); if (s) doneMin += s.mins.simulacro; }

  // ---------- fase fija: bloques, día ideal y fecha límite de cada tarea ----------
  const fixedStatic = [];
  const topicInit = [];
  for (const s of live) {
    const ts = topicsOf(s.id), e = E.get(s.id), W = e != null ? e - (s.reviewDays || 0) : null;
    let cursor = toDay(s.fixed?.start || todayIsoStr);
    const prev = new Map();
    const blocks = [];
    for (const k of stepsOf(s)) {
      const n = Math.max(1, Math.round(s.fixed?.[k] || 1));
      const bd = []; let d = cursor, guard = 0;
      while (bd.length < n && guard++ < 2000) { if (okFor(d, s.id)) bd.push(d); d++; }
      cursor = d;
      const block = { k, from: bd[0], to: bd[bd.length - 1] };
      blocks.push(block);
      const pend = ts.filter(t => !t.done?.[k]);
      const doneToday = ts.filter(t => t.done?.[k] === todayIsoStr).length;
      let fut = bd.filter(x => x >= T);
      const late = !fut.length;
      if (late && pend.length) { // el bloque ya pasó: lo que falta, desde hoy y al mismo ritmo
        const rate = Math.max(1, Math.ceil(ts.length / n));
        fut = []; let x = T, g = 0;
        while (fut.length < Math.ceil((pend.length + doneToday) / rate) && g++ < 2000) { if (okFor(x, s.id)) fut.push(x); x++; }
      }
      const lead = fut[0] === T ? doneToday : 0, slots = lead + pend.length;
      pend.forEach((t, i) => {
        let ideal = fut[Math.min(fut.length - 1, Math.floor((i + lead) * fut.length / slots))];
        const p = prev.get(t.id);
        if (p != null && ideal <= p) { ideal = p + 1; let g = 0; while (!okFor(ideal, s.id) && g++ < 400) ideal++; }
        prev.set(t.id, ideal);
        fixedStatic.push({ s, t, k, ideal, deadline: late ? ideal : Math.max(ideal, block.to), release: late ? T : Math.max(T, block.from), late });
      });
      for (const t of ts) if (t.done?.[k]) prev.delete(t.id);
    }
    const fixedEnd = blocks.length ? blocks[blocks.length - 1].to : T;
    if (W != null && fixedEnd >= W) warnings.push({ type: 'fija-tarde', sid: s.id, day: fixedEnd });
    info.set(s.id, { E: e, W, blocks, fixedEnd });
    for (const t of ts) {
      const steps = stepsOf(s);
      const lastDone = steps.every(k => t.done?.[k]) ? Math.max(...steps.map(k => toDay(t.done[k]))) : null;
      const lg = sortLog(t.log);
      const level = levelOf(lg);
      const last = lg.length ? toDay(lg[lg.length - 1].date) : null;
      topicInit.push({ s, t, E: e, W, level, last, lastDone, fail: lg.length ? lg[lg.length - 1].res === 1 : false, hist: lg.map(x => x.tech).filter(Boolean) });
    }
  }

  // ---------- planificador diario (se ejecuta dos veces: «lo justo» y luego equilibrado) ----------
  function run(budget, balance) {
    const days = new Map(), load = new Map(), subjectsOn = new Map(), forcedOver = [], slipped = new Set();
    const push = k => { if (!days.has(k.day)) days.set(k.day, []); days.get(k.day).push(k); load.set(k.day, (load.get(k.day) || 0) + k.min); };
    const items = fixedStatic.map(x => ({ ...x, day: null }));
    const byTopic = new Map();
    for (const it of items) { if (!byTopic.has(it.t.id)) byTopic.set(it.t.id, []); byTopic.get(it.t.id).push(it); }
    for (const l of byTopic.values()) l.forEach((it, i) => { it.prev = l[i - 1] || null; it.lastOfTopic = i === l.length - 1; });
    const act = topicInit.map(x => {
      const pending = byTopic.has(x.t.id);
      const base = x.last != null ? x.last + LADDER[x.level] : null;
      const due = pending ? null : base != null ? base : x.lastDone != null ? x.lastDone + 1 : T;
      return { ...x, hist: x.hist.slice(), due, realDue: due, gap: x.last != null ? LADDER[x.level] : 0, base, override: x.t.next || null, lastDay: null };
    });
    const actBy = new Map(act.map(a => [a.t.id, a]));
    const ready = (it, d) => it.day == null && it.release <= d && (!it.prev || (it.prev.day != null && it.prev.day < d));
    for (let d = T; d <= horizon; d++) {
      const c = cap(d);
      if (c <= 0) continue;
      const r = reserved.get(d);
      const subjects = new Set();
      const takeFixed = (it, why) => {
        it.day = d; subjects.add(it.s.id);
        if (d > it.deadline && !it.late) slipped.add(it.s.id);
        push({ day: d, sid: it.s.id, tid: it.t.id, kind: it.k, tech: null, min: minOf(it.s, it.k), late: it.late || d > it.deadline || (why === 'due' && d > it.ideal && d === T), window: false });
        if (it.lastOfTopic) { const a = actBy.get(it.t.id); if (a) { a.due = Math.max(a.base ?? 0, d + 1); a.realDue = a.due; a.gap = 0; } }
        return minOf(it.s, it.k);
      };
      if (r) { // día de repaso de otra asignatura: solo lo de la fase fija de esa, si va muy tarde
        for (const it of items) if (it.s.id === r && ready(it, d) && it.deadline <= d) takeFixed(it, 'forced');
        continue;
      }
      let left = budget(d) - (d === T ? doneMin : 0);
      const hard = () => c - (load.get(d) || 0) - (d === T ? doneMin : 0);
      // cabe si no pasa de tu tiempo real y, al equilibrar, si al menos la mitad entra en el objetivo
      const fits = m => m <= hard() && m <= left + (balance ? m / 2 : 0);
      const canSub = sid => !maxS || subjects.has(sid) || subjects.size < maxS;
      // 1) lo que no puede esperar (fin del bloque)
      for (const it of items) if (ready(it, d) && it.deadline <= d && minOf(it.s, it.k) <= hard()) left -= takeFixed(it, 'forced');
      if (maxS && subjects.size > maxS) forcedOver.push(d);
      // 2) lo que toca hoy o va con retraso
      const sameDay = new Map();
      const takeSession = a => {
        const sd = sameDay.get(a.s.id) || new Set();
        const tech = chooseTech(a.s, a.hist, sd, a.override);
        const m = minOf(a.s, 'sesion', tech);
        if (!fits(m) || !canSub(a.s.id) || a.lastDay === d) return false;
        left -= m; sd.add(tech); sameDay.set(a.s.id, sd); subjects.add(a.s.id);
        push({ day: d, sid: a.s.id, tid: a.t.id, kind: 'sesion', tech, min: m, late: d === T && a.realDue != null && a.realDue < T, window: false });
        a.hist.push(tech); a.override = null; a.lastDay = d;
        a.level = step(a.level, 3); a.gap = LADDER[a.level]; a.due = d + a.gap;   // proyección: supone que te sale bien
        return true;
      };
      const valid = a => a.due != null && (a.W == null || d < a.W) && (a.E == null || d < a.E);
      const due = [
        ...items.filter(it => ready(it, d) && it.ideal <= d).map(it => ({ f: it, late: 1000 + d - it.ideal, E: E.get(it.s.id), pos: it.t.pos, o: 0 })), // la fase fija va primero
        ...act.filter(a => valid(a) && a.due <= d).map(a => ({ a, late: d - a.due, E: a.E, pos: a.t.pos, o: 1, fail: a.fail && a.lastDay == null }))
      ].sort((x, y) => (y.fail ? 1 : 0) - (x.fail ? 1 : 0) || y.late - x.late || x.o - y.o || (x.a?.level ?? 0) - (y.a?.level ?? 0) || (x.E ?? 1e9) - (y.E ?? 1e9) || x.pos - y.pos);
      for (const x of due) {
        if (x.f) { const m = minOf(x.f.s, x.f.k); if (m <= hard() && canSub(x.f.s.id)) left -= takeFixed(x.f, 'due'); }
        else takeSession(x.a);
      }
      // 3) si sobra tiempo respecto al objetivo, adelantar un poco
      if (balance && left > 0) {
        const early = [
          ...items.filter(it => ready(it, d) && it.ideal > d).map(it => ({ f: it, at: it.ideal, pos: it.t.pos })),
          ...act.filter(a => valid(a) && a.due > d && a.due - Math.floor(a.gap * 0.3) <= d).map(a => ({ a, at: a.due, pos: a.t.pos }))
        ].sort((x, y) => x.at - y.at || x.pos - y.pos);
        for (const x of early) {
          if (left <= 0) break;
          if (x.f) { const m = minOf(x.f.s, x.f.k); if (fits(m) && canSub(x.f.s.id)) left -= takeFixed(x.f, 'early'); }
          else takeSession(x.a);
        }
      }
      if (subjects.size) subjectsOn.set(d, subjects.size);
    }
    return { days, load, act, forcedOver, slipped, push };
  }

  const p1 = run(cap, false);
  const avail = d => cap(d) > 0 && !reserved.has(d);
  const target = d => {
    let num = 0, den = 0;
    for (let x = Math.max(T, d - 3); x <= d + 3; x++) if (avail(x)) { num += (p1.load.get(x) || 0) + (x === T ? doneMin : 0); den += cap(x); }
    return den ? Math.min(cap(d), Math.ceil(cap(d) * num / den)) : cap(d);
  };
  const p2 = run(target, true);
  const { days, load, act, push } = p2;
  if (p2.forcedOver.length) warnings.push({ type: 'max-asig', days: p2.forcedOver });
  for (const sid of p2.slipped) warnings.push({ type: 'bloque-largo', sid });

  const actBy = new Map(act.map(a => [a.t.id, a]));
  // ---------- días de repaso antes de cada examen: cada día, todos los temas (flojos primero) ----------
  for (const s of upcoming) {
    const e = E.get(s.id), W = e - (s.reviewDays || 0);
    const wd = []; for (let d = Math.max(T, W); d < e; d++) if (reserved.get(d) === s.id && cap(d) > 0) wd.push(d);
    if (!wd.length) { if (s.reviewDays > 0 && W >= T) warnings.push({ type: 'sin-repaso', sid: s.id, day: W }); continue; }
    const ts = topicsOf(s.id).map(t => {
      const a = actBy.get(t.id);
      return { t, level: a?.level ?? levelOf(t.log), hist: a ? a.hist.slice() : sortLog(t.log).map(x => x.tech).filter(Boolean), override: t.next || null };
    }).sort((x, y) => x.level - y.level || x.t.pos - y.t.pos);
    const mock = s.past && !(st.mocks || []).some(m => m.sid === s.id && toDay(m.date) >= W - 7);
    wd.forEach((d, r) => {
      let left = cap(d) - (load.get(d) || 0) - (d === T ? doneMin : 0);
      if (mock && r === 0) { push({ day: d, sid: s.id, tid: null, kind: 'simulacro', tech: null, min: s.mins.simulacro, late: false, window: true }); left -= s.mins.simulacro; }
      const sd = new Set(r === 0 && (s.techs || THEORY).includes('examen') ? ['examen'] : []);
      const practiceDay = s.exercises && r % 2 === 0;
      for (const x of ts) {
        if (d === T && (x.t.log || []).some(l => l.date === fromDay(T))) continue;
        const tech = chooseTech(s, x.hist, sd, x.override, practiceDay ? 'practica' : 'teoria');
        const m = minOf(s, 'sesion', tech);
        if (m > left) continue;
        left -= m; sd.add(tech); x.hist.push(tech); x.override = null;
        push({ day: d, sid: s.id, tid: x.t.id, kind: 'sesion', tech, min: m, late: false, window: true });
      }
    });
  }

  for (const [d, m] of load) if (d >= T && m > cap(d) + 15) warnings.push({ type: 'sobrecarga', day: d, load: m, cap: cap(d) });
  const KO = { simulacro: 0, lectura: 1, esquema: 2, ejercicios: 3, sesion: 4 };
  for (const l of days.values()) l.sort((a, b) => KO[a.kind] - KO[b.kind] || (a.tech || '').localeCompare(b.tech || ''));
  for (const s of subs) if (!info.has(s.id)) info.set(s.id, { E: E.get(s.id), W: null, blocks: [], fixedEnd: null, over: true });
  return { T, horizon, days, load, cap, reserved, info, warnings, factor, maxS };
}

/** Agrupa las tareas de un día: misma asignatura + mismo tipo + misma técnica. */
export function groupTasks(list) {
  const g = new Map();
  for (const k of list) {
    const key = `${k.sid}|${k.kind}|${k.tech || ''}`;
    if (!g.has(key)) g.set(key, { key, sid: k.sid, kind: k.kind, tech: k.tech, tasks: [], min: 0, late: false, window: false });
    const x = g.get(key); x.tasks.push(k); x.min += k.min; x.late = x.late || k.late; x.window = x.window || !!k.window;
  }
  return [...g.values()];
}

/** Fase en la que está una asignatura hoy. */
export function phaseOf(st, s, todayIso) {
  const T = toDay(todayIso);
  if (s.exam && toDay(s.exam) <= T) return 'hecho';
  if (s.exam && toDay(s.exam) - (s.reviewDays || 0) <= T) return 'repaso';
  const ts = (st.topics || []).filter(t => t.sid === s.id);
  if (!ts.length) return 'vacia';
  return ts.every(t => stepsOf(s).every(k => t.done?.[k])) ? 'variable' : 'fija';
}

/** Prompt para pedir a Claude material para una sesión (preguntas, tarjetas, ejercicios). */
export function claudePrompt(s, topics, tech) {
  const names = topics.map(t => `«${t.name}»`).join(', ');
  const base = `Estudio ${s.name} (Biotecnología, universidad). `;
  const ask = {
    recitar: `Dame una lista de 8-10 puntos clave que debería ser capaz de explicar de memoria sobre ${names}, ordenados como en un esquema. No me des las respuestas desarrolladas: solo los puntos, para comprobarme después.`,
    cuestionario: `Hazme un cuestionario de 15 preguntas sobre ${names}: 10 tipo test (4 opciones, una correcta) y 5 de respuesta corta. Pon las soluciones al final, separadas, para que pueda responder antes de mirarlas.`,
    examen: `Hazme 4 preguntas de examen universitario sobre ${names}, del estilo de las de desarrollo o razonamiento (no de memoria pura). Al final, separado, un guion de lo que debería incluir una respuesta de 10.`,
    flashcards: `Hazme 20 flashcards sobre ${names} en formato «pregunta ; respuesta», una por línea, con respuestas cortas. Que haya conceptos, relaciones y algún «¿por qué…?», no solo definiciones.`,
    rehacer: `Voy a rehacer ejercicios de ${names}. Dame una lista de comprobación de los pasos y errores típicos en este tipo de ejercicios para revisar mis soluciones.`,
    nuevos: `Invéntame 3 ejercicios nuevos sobre ${names}, de dificultad creciente y del estilo de un examen universitario, con datos numéricos realistas. Pon las soluciones paso a paso al final, separadas.`
  }[tech] || `Ayúdame a repasar ${names}.`;
  return `${base}${ask}\nSi algo de lo que necesitas depende de mi temario concreto y no lo sabes, dímelo en vez de inventarlo.`;
}

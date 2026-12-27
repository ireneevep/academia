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

   Vueltas: una primera sesión (acertar cada idea 3 veces sin mirar) y unas 3 más espaciadas
   (Rawson y Dunlosky 2011). El hueco entre ellas depende de lo que falte para el examen
   (Cepeda et al. 2008). El ajuste por nota e importancia, el reparto exacto y la rotación
   de técnicas son una heurística mía, no un modelo validado. */

export const DAY = 864e5;
export const toDay = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
export const fromDay = d => new Date(d * DAY).toISOString().slice(0, 10);
export const addDays = (iso, n) => fromDay(toDay(iso) + n);
export const weekday = d => (((d + 3) % 7) + 7) % 7; // 0 = lunes

export const FIXED = ['lectura', 'esquema', 'ejercicios'];
export const FIXED_INFO = {
  lectura: { name: 'Lectura', emoji: '📖', verb: 'Leer' },
  esquema: { name: 'Esquema', emoji: '🗂️', verb: 'Esquematizar' },
  ejercicios: { name: 'Ejercicios', emoji: '🧮', verb: 'Hacer los ejercicios de' },
  tema: { name: 'Lectura + esquema, tema a tema', emoji: '📖', verb: 'Leer y esquematizar' }
};
/** Cómo se organiza la fase fija: «asignatura» (leer todo → esquemas de todo → ejercicios)
    o «tema» (leer y esquematizar cada tema seguido; los ejercicios, todos juntos al final). */
export const stagesOf = s => (s.fixedMode === 'tema' ? [['lectura', 'esquema'], ...(s.exercises ? [['ejercicios']] : [])] : stepsOf(s).map(k => [k]));
export const temaDays = s => Math.max(1, Math.round(s.fixed?.tema || (s.fixed?.lectura || 1) + (s.fixed?.esquema || 1)));
export const TECHS = {
  recitar: { name: 'Recitar en voz alta', emoji: '🗣️', cat: 'teoria', how: 'Sin mirar: explica el tema en voz alta siguiendo tu esquema de memoria. Luego compara con el esquema y marca lo que se te olvidó.' },
  cuestionario: { name: 'Cuestionario', emoji: '❓', cat: 'teoria', how: 'Responde preguntas cortas o tipo test sin mirar los apuntes y corrige después. Si no tienes, pídeselas a Claude.' },
  examen: { name: 'Preguntas de examen', emoji: '📝', cat: 'teoria', how: 'Responde por escrito preguntas como las del examen (de otros años o inventadas), con el tiempo controlado, y corrige con los apuntes.' },
  flashcards: { name: 'Flashcards', emoji: '🃏', cat: 'teoria', how: 'Pasa las tarjetas del tema intentando responder antes de girarlas. Las que falles, sepáralas y repítelas al final.' },
  rehacer: { name: 'Repasar ejercicios', emoji: '🔁', cat: 'practica', how: 'No hace falta repetir el boletín entero: elige los más importantes y los que fallaste, y rehazlos sin mirar la solución hasta terminar. También puedes probar uno nuevo sin ayuda. Fíjate en el planteamiento, no solo en el resultado.' },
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
/** ¿Tiene ejercicios este tema? (si la asignatura los tiene, por defecto sí; se puede quitar tema a tema) */
export const hasEx = (s, t) => !!s.exercises && t?.ex !== false;
export const topicSteps = (s, t) => (hasEx(s, t) ? FIXED : FIXED.slice(0, 2));
/** Partes de un tema para la fase fija: sus subapartados o, si no tiene, el tema entero. */
export function unitsOf(t) {
  const subs = (t.subs || []).filter(x => x && x.id);
  return subs.length ? subs.map(x => ({ uid: `${t.id}:${x.id}`, sub: x, done: k => t.done?.[k] || x.done?.[k] || null, prog: k => x.prog?.[k] || [] }))
    : [{ uid: t.id, sub: null, done: k => t.done?.[k] || null, prog: k => t.prog?.[k] || [] }];
}
/** Fracción hecha de un paso (por bloques). */
export const fracOf = (u, k) => (u.done(k) ? 1 : Math.min(1, u.prog(k).reduce((a, e) => a + (Number(e.f) || 0), 0)));
/** En cuántos bloques se parte una tarea de `full` minutos si el bloque máximo es `block` (0 = sin partir).
    Se busca que los bloques sean iguales: 90 min con bloque de 60 → 2 × 45. */
export const partsOf = (full, block) => (block > 0 ? Math.max(1, Math.ceil(full / block - 1e-9)) : 1);
export const DEFAULT_BLOCK = 60;
/** Parte del día reservada a los repasos que ya tocan mientras dura la fase fija. */
export const REVIEW_SHARE = 1 / 3;
/** Minutos de un paso hechos un día concreto (contando los bloques sueltos). */
export function minDoneOn(full, u, k, iso) {
  const pr = u.prog(k), part = pr.filter(e => e.date === iso).reduce((a, e) => a + (Number(e.f) || 0), 0) * full;
  const rest = u.done(k) === iso ? full * Math.max(0, 1 - pr.reduce((a, e) => a + (Number(e.f) || 0), 0)) : 0;
  return Math.round(part + rest);
}
export const sizeOf = t => Math.min(4, Math.max(0.5, Number(t?.w) || 1));
const r5 = m => Math.max(5, Math.round(m / 5) * 5);
/** Minutos de un paso fijo para un tema (o una de sus partes). */
export const fixedMin = (s, t, k, parts = 1) => r5(minOf(s, k) * sizeOf(t) / parts);
/** Minutos de una sesión de repaso de un tema (los temas largos llevan más, sin pasar de 3 h). */
export const sessMin = (s, t, tech, first = false) => Math.min(180, r5(minOf(s, 'sesion', tech) * sizeOf(t) * (first && catOf(tech) === 'teoria' ? FIRST_MUL : 1)));
/** La primera vuelta lleva más: cada idea se acierta 3 veces, no una. */
export const FIRST_MUL = 1.5;

/* ---- tipo de examen y nota objetivo ---- */
export const FORMATS = { test: { name: 'Tipo test', emoji: '☑️', pref: ['cuestionario'] }, cortas: { name: 'Preguntas cortas', emoji: '✏️', pref: ['flashcards', 'recitar'] },
  desarrollo: { name: 'Desarrollo', emoji: '📝', pref: ['examen', 'recitar'] }, problemas: { name: 'Problemas', emoji: '🧮', pref: [] }, oral: { name: 'Oral', emoji: '🗣️', pref: ['recitar'] } };
const prefOf = s => new Set(Object.keys(FORMATS).filter(k => s.format?.[k]).flatMap(k => FORMATS[k].pref));
const practiceHeavy = s => !!s.format?.problemas && Object.keys(FORMATS).filter(k => s.format?.[k]).length === 1;
/** Cuánto se acortan (o alargan) los intervalos según la nota objetivo: con un 10, más repasos y más juntos. */
export const targetMul = s => { const g = Number(s.target) || 9; return g >= 10 ? 0.7 : g >= 9 ? 0.85 : g >= 8 ? 1 : g >= 7 ? 1.15 : 1.3; };
/** Importancia del tema: 1 poca, 2 normal, 3 clave. Los temas clave se repasan más a menudo; los de poca, menos. */
export const IMPORTANCE = { 1: { name: 'Poca', emoji: '', mul: 1.35 }, 2: { name: 'Normal', emoji: '', mul: 1 }, 3: { name: 'Clave', emoji: '⭐', mul: 0.7 } };
export const impOf = t => (IMPORTANCE[t?.imp] ? Number(t.imp) : 2);
export const iv = (s, level, t = null) => Math.max(1, Math.round(LADDER[Math.min(level, LADDER.length - 1)] * targetMul(s) * IMPORTANCE[impOf(t)].mul));
/** Vueltas que se buscan por tema: la primera sesión + 3 repasos; una más con un 10 o si el tema es clave, una menos con un 7 o si importa poco. */
export const reviewsFor = g => (g >= 10 ? 5 : g >= 8 ? 4 : 3);
export const vueltasOf = (s, t) => Math.max(2, reviewsFor(Number(s.target) || 9) + impOf(t) - 2);
/** Vueltas hechas: días distintos en que recordaste bien el tema (dos veces el mismo día cuentan como una). */
export const vueltasDone = (log, before = null) => new Set((log || []).filter(e => e.res >= 3 && (before == null || e.date < before)).map(e => e.date)).size;
/** Margen del hueco entre vueltas, como parte de los días que faltan para el examen: 20-40 % si falta
    una semana, 5-10 % si falta un año (Cepeda et al. 2008); en medio, interpolación logarítmica mía. */
export function gapRange(daysLeft) {
  const k = Math.min(1, Math.max(0, Math.log(Math.max(1, daysLeft) / 7) / Math.log(365 / 7)));
  return [daysLeft * (0.2 - 0.15 * k), daysLeft * (0.4 - 0.3 * k)];
}
/** Días hasta la siguiente vuelta tras una sesión el día `day` (null: ya no hace falta hasta el repaso final).
    `ok` = vueltas ya hechas, `E` = examen, `W` = primer día de repaso final. Sin examen se usa LADDER. */
export function nextGap(s, t, { day, ok, res = 3, E = null, W = null }) {
  if (res <= 1) return 1;
  let full;
  if (E == null) full = iv(s, ok, t);
  else {
    const A = (W ?? E) - day, left = vueltasOf(s, t) - ok;
    if (left <= 0) full = A > 21 ? Math.round(A / 2) : null; // si aún queda mucho, un repaso de mantenimiento
    else { // huecos crecientes que reparten las vueltas que faltan hasta el repaso final
      const w = i => 1 + 0.5 * i; let sum = 0; for (let i = 0; i <= left; i++) sum += w(ok + i - 1 < 0 ? 0 : ok + i - 1);
      const [lo, hi] = gapRange(E - day);
      full = Math.max(1, Math.round(Math.min(hi, Math.max(lo, A * w(Math.max(0, ok - 1)) / sum))));
    }
  }
  return res === 2 ? Math.min(3, Math.max(1, Math.round((full ?? 6) / 2))) : full;
}
/** Nivel por debajo del cual un tema cuenta como «flojo» (más exigente cuanto más alta la nota objetivo). */
export const weakLevel = s => ((Number(s.target) || 9) >= 9 ? 2 : 1);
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
  const prevCat = hist.length > 1 ? catOf(hist[hist.length - 2]) : 'teoria';
  // con ejercicios: alterna teoría y práctica; si el examen es solo de problemas, dos de práctica por una de teoría
  const want = cat || (!s.exercises ? 'teoria' : lastCat === 'teoria' ? 'practica' : practiceHeavy(s) && prevCat === 'teoria' && hist.length ? 'practica' : 'teoria');
  let pool = want === 'practica' ? PRACTICE.slice() : theory.length ? theory : ['recitar'];
  const pref = prefOf(s);
  const lastIdx = k => hist.lastIndexOf(k) - (pref.has(k) ? 2 : 0); // lo que se parece al examen sale más a menudo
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
  const maxBlock = set.block == null ? DEFAULT_BLOCK : Math.max(0, Math.round(Number(set.block) || 0));
  const topicsOf = sid => (st.topics || []).filter(t => t.sid === sid).sort((a, b) => a.pos - b.pos);
  const E = new Map(subs.map(s => [s.id, s.exam ? toDay(s.exam) : null]));
  const examDays = new Set(subs.map(s => E.get(s.id)).filter(v => v != null && v >= T));
  // tareas concretas (un trabajo, un recado…): ocupan tiempo de su día; las que no hiciste pasan a hoy
  const extraLoad = new Map();
  for (const x of st.extras || []) { const d = x.done ? toDay(x.done) : Math.max(T, toDay(x.date)); extraLoad.set(d, (extraLoad.get(d) || 0) + x.min); }
  const extra = d => extraLoad.get(d) || 0;
  const gross = d => (examDays.has(d) ? 0 : Math.round(capOf(st, d) * factor));
  const cap = d => Math.max(0, gross(d) - extra(d));
  const live = subs.filter(s => E.get(s.id) == null || E.get(s.id) > T);
  const upcoming = live.filter(s => E.get(s.id) != null).sort((a, b) => E.get(a.id) - E.get(b.id));
  const reserved = new Map();
  for (const s of upcoming) { const e = E.get(s.id); for (let d = e - (s.reviewDays || 0); d < e; d++) if (!reserved.has(d)) reserved.set(d, s.id); }
  const horizon = Math.max(T + 42, ...upcoming.map(s => E.get(s.id)));
  const info = new Map(), warnings = [];
  const okFor = (d, sid) => cap(d) > 0 && (!reserved.has(d) || reserved.get(d) === sid);
  const todayIsoStr = fromDay(T);

  // minutos de tareas ya hechas hoy (para no meter tareas nuevas al terminar las previstas)
  let doneMin = 0, doneRev = 0;
  for (const s of subs) for (const t of topicsOf(s.id)) {
    const us = unitsOf(t);
    for (const k of FIXED) for (const u of us) doneMin += minDoneOn(fixedMin(s, t, k, us.length), u, k, todayIsoStr);
    for (const e of t.log || []) if (e.date === todayIsoStr) { const m = sessMin(s, t, e.tech, !vueltasDone(t.log, e.date)); doneMin += m; doneRev += m; }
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
    for (const ks of stagesOf(s)) {
      const tema = ks.length > 1;
      const n = tema ? temaDays(s) : Math.max(1, Math.round(s.fixed?.[ks[0]] || 1));
      const bd = []; let d = cursor, guard = 0;
      while (bd.length < n && guard++ < 2000) { if (okFor(d, s.id)) bd.push(d); d++; }
      cursor = d;
      const block = { k: tema ? 'tema' : ks[0], ks, from: bd[0], to: bd[bd.length - 1] };
      blocks.push(block);
      // por asignatura: un paso para todos los temas; por tema: lectura y esquema de cada tema seguidos
      const entries = [];
      for (const t of ts) { const us = unitsOf(t); for (const u0 of us) { const u = { ...u0, t, parts: us.length }; for (const k of ks) if (topicSteps(s, t).includes(k)) entries.push({ u, k }); } }
      const pend = entries.filter(e => !e.u.done(e.k));
      const doneToday = entries.filter(e => e.u.done(e.k) === todayIsoStr).length;
      let fut = bd.filter(x => x >= T);
      const late = !fut.length;
      if (late && pend.length) { // el bloque ya pasó: lo que falta, desde hoy y al mismo ritmo
        const rate = Math.max(1, Math.ceil(entries.length / n));
        fut = []; let x = T, g = 0;
        while (fut.length < Math.ceil((pend.length + doneToday) / rate) && g++ < 2000) { if (okFor(x, s.id)) fut.push(x); x++; }
      }
      // las tareas largas se parten en bloques iguales (lo ya hecho de un tema a medias no se repite)
      const pieces = [];
      for (const { u, k } of pend) {
        const full = fixedMin(s, u.t, k, u.parts), n2 = partsOf(full, maxBlock), dn = Math.min(n2 - 1, Math.round(fracOf(u, k) * n2));
        const base = r5(full / n2); // bloques iguales; el último ajusta para no inflar el total
        for (let i = dn; i < n2; i++) pieces.push({ u, k, min: i === n2 - 1 ? Math.max(5, full - base * (n2 - 1)) : base, part: i + 1, parts: n2 });
      }
      // reparto por tiempo, no por número: un tema largo ocupa más hueco del bloque
      const mins = pieces.map(x => x.min), tot = mins.reduce((a, b) => a + b, 0) || 1;
      const leadMin = fut[0] === T ? entries.reduce((a, e) => a + minDoneOn(fixedMin(s, e.u.t, e.k, e.u.parts), e.u, e.k, todayIsoStr), 0) : 0;
      let acc = leadMin;
      pieces.forEach((x, i) => {
        const u = x.u, k = x.k, mid = acc + mins[i] / 2; acc += mins[i];
        let ideal = fut[Math.min(fut.length - 1, Math.floor(mid * fut.length / (tot + leadMin)))];
        const p = prev.get(u.uid);
        const same = p && (p.k === k || (tema && ks.includes(p.k))); // mismo paso, o lectura → esquema del mismo tema: puede ser el mismo día
        if (p != null && (same ? ideal < p.d : ideal <= p.d)) { ideal = same ? p.d : p.d + 1; let g = 0; while (!okFor(ideal, s.id) && g++ < 400) ideal++; }
        prev.set(u.uid, { d: ideal, k });
        fixedStatic.push({ s, t: u.t, uid: u.uid, sub: u.sub, k, chain: tema && k !== ks[0], min: mins[i], part: x.part, parts: x.parts, ideal, deadline: late ? ideal : Math.max(ideal, block.to), release: late ? T : Math.max(T, block.from), late });
      });
      const pendU = new Set(pend.map(e => e.u.uid));
      for (const e of entries) if (!pendU.has(e.u.uid)) prev.delete(e.u.uid);
    }
    const fixedEnd = blocks.length ? blocks[blocks.length - 1].to : T;
    if (W != null && fixedEnd >= W) warnings.push({ type: 'fija-tarde', sid: s.id, day: fixedEnd });
    info.set(s.id, { E: e, W, blocks, fixedEnd });
    for (const t of ts) {
      const steps = topicSteps(s, t), us = unitsOf(t);
      // los repasos empiezan al acabar el esquema, sin esperar a los ejercicios
      const theory = steps.filter(k => k !== 'ejercicios');
      const all = theory.every(k => us.every(u => u.done(k)));
      const lastDone = all ? Math.max(...theory.flatMap(k => us.map(u => toDay(u.done(k))))) : null;
      const lg = sortLog(t.log);
      const level = levelOf(lg);
      const last = lg.length ? toDay(lg[lg.length - 1].date) : null, ok = vueltasDone(lg);
      const gap0 = last != null ? nextGap(s, t, { day: last, ok, res: lg[lg.length - 1].res, E: e, W }) : null;
      topicInit.push({ s, sx: hasEx(s, t) ? s : { ...s, exercises: false }, t, E: e, W, level, ok, gap0, last, lastDone, fail: lg.length ? lg[lg.length - 1].res === 1 : false, hist: lg.map(x => x.tech).filter(Boolean) });
    }
  }

  // ---------- planificador diario (se ejecuta dos veces: «lo justo» y luego equilibrado) ----------
  function run(budget, balance) {
    const days = new Map(), load = new Map(), subjectsOn = new Map(), slipped = new Set();
    const push = k => { if (!days.has(k.day)) days.set(k.day, []); days.get(k.day).push(k); load.set(k.day, (load.get(k.day) || 0) + k.min); };
    const items = fixedStatic.map(x => ({ ...x, day: null }));
    // byTopic: partes con lectura o esquema pendiente; exLeft: bloques de ejercicios pendientes de cada tema
    const byUnit = new Map(), byTopic = new Map(), exLeft = new Map();
    for (const it of items) {
      if (!byUnit.has(it.uid)) byUnit.set(it.uid, []);
      byUnit.get(it.uid).push(it);
      if (it.k === 'ejercicios') exLeft.set(it.t.id, (exLeft.get(it.t.id) || 0) + 1);
      else byTopic.set(it.t.id, (byTopic.get(it.t.id) || new Set()).add(it.uid));
    }
    for (const l of byUnit.values()) l.forEach((it, i) => { it.prev = l[i - 1] || null; it.next = l[i + 1] || null; it.lastTheory = it.k !== 'ejercicios' && (!it.next || it.next.k === 'ejercicios'); });
    const unitsLeft = new Map([...byTopic].map(([k, v]) => [k, v.size])), entryMax = new Map();
    const act = topicInit.map(x => {
      const pending = byTopic.has(x.t.id);
      const base = x.gap0 != null ? x.last + x.gap0 : null, enough = x.last != null && x.gap0 == null;
      const due = pending || enough ? null : base != null ? base : x.lastDone != null ? x.lastDone + 1 : T;
      return { ...x, hist: x.hist.slice(), due, realDue: due, gap: x.gap0 || 0, base, enough, override: x.t.next || null, lastDay: null, exFrom: exLeft.has(x.t.id) ? Infinity : T };
    });
    const actBy = new Map(act.map(a => [a.t.id, a]));
    // un bloque puede ir el mismo día que el anterior del mismo paso; un paso nuevo, al día siguiente
    const ready = (it, d) => it.day == null && it.release <= d && (!it.prev || (it.prev.day != null && (it.prev.day < d || (it.prev.day === d && (it.prev.k === it.k || it.chain)))));
    for (let d = T; d <= horizon; d++) {
      const c = cap(d);
      if (c <= 0) continue;
      const r = reserved.get(d);
      const subjects = new Set();
      const takeFixed = (it, why) => {
        it.day = d; subjects.add(it.s.id);
        if (d > it.deadline && !it.late) slipped.add(it.s.id);
        push({ day: d, sid: it.s.id, tid: it.t.id, sub: it.sub?.id || null, part: it.part, parts: it.parts, kind: it.k, tech: null, min: it.min, late: it.late || d > it.deadline || (why === 'due' && d > it.ideal && d === T), window: false });
        if (it.k === 'ejercicios') { const n = exLeft.get(it.t.id) - 1, a = actBy.get(it.t.id); exLeft.set(it.t.id, n); if (a && n === 0) a.exFrom = d + 1; }
        if (it.lastTheory) {
          const n = unitsLeft.get(it.t.id) - 1; unitsLeft.set(it.t.id, n); entryMax.set(it.t.id, Math.max(entryMax.get(it.t.id) ?? d, d));
          const a = actBy.get(it.t.id);
          if (a && n === 0 && !a.enough) { a.due = Math.max(a.base ?? 0, entryMax.get(it.t.id) + 1); a.realDue = a.due; a.gap = 0; }
        }
        return it.min;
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
      // tras un bloque, el siguiente del mismo tema y paso si también toca hoy y cabe
      const takeChain = (it, why, ok) => {
        left -= takeFixed(it, why);
        for (let nx = it.next; nx && (nx.k === it.k || nx.chain) && nx.day == null && nx.ideal <= d && ok(nx.min); nx = nx.next) left -= takeFixed(nx, why);
      };
      const sameDay = new Map();
      const takeSession = (a, room = null) => {
        const sd = sameDay.get(a.s.id) || new Set();
        // hasta que no hagas sus ejercicios, los repasos del tema son solo de teoría
        const tech = chooseTech(d >= a.exFrom ? a.sx : { ...a.sx, exercises: false }, a.hist, sd, a.override);
        const m = sessMin(a.s, a.t, tech, !a.ok);
        if (!(room == null ? fits(m) : (a.ok ? m : m / 2) <= room && m <= hard()) || !canSub(a.s.id) || a.lastDay === d) return false;
        left -= m; sd.add(tech); sameDay.set(a.s.id, sd); subjects.add(a.s.id);
        push({ day: d, sid: a.s.id, tid: a.t.id, kind: 'sesion', tech, min: m, late: d === T && a.realDue != null && a.realDue < T, window: false });
        a.hist.push(tech); a.override = null; a.lastDay = d;
        a.level = step(a.level, 3); a.ok++;
        const g = nextGap(a.s, a.t, { day: d, ok: a.ok, E: a.E, W: a.W }); a.gap = g || 0; a.due = g == null ? null : d + g;   // proyección: supone que te sale bien
        return true;
      };
      const valid = a => a.due != null && (a.W == null || d < a.W) && (a.E == null || d < a.E);
      // 1) hueco para repasos: hasta un tercio del día va a los que ya tocan, aunque queden esquemas o ejercicios
      //    por hacer; si no, los primeros temas se olvidarían mientras terminas los demás
      //    (la primera vuelta de un tema puede pasarse un poco de ese tercio: es la que no conviene retrasar)
      let room = c * REVIEW_SHARE - (d === T ? doneRev : 0);
      const wait = act.filter(a => valid(a) && a.due <= d).sort((x, y) => (y.fail && y.lastDay == null ? 1 : 0) - (x.fail && x.lastDay == null ? 1 : 0) || x.level - y.level || x.due - y.due || (x.E ?? 1e9) - (y.E ?? 1e9) || x.t.pos - y.t.pos);
      // los repasos no ocupan todos los huecos de asignatura si hay fase fija esperando
      const fixedDue = maxS && items.some(it => ready(it, d) && it.ideal <= d);
      for (const a of wait) {
        if (fixedDue && !subjects.has(a.s.id) && subjects.size >= maxS - 1) continue;
        const before = left; if (takeSession(a, room)) room -= before - left;
      }
      // 2) lo que no puede esperar (fin del bloque)
      for (const it of items) if (ready(it, d) && it.deadline <= d && it.min <= hard() && canSub(it.s.id)) left -= takeFixed(it, 'forced');
      // 3) lo que toca hoy o va con retraso
      const due = [
        ...items.filter(it => ready(it, d) && it.ideal <= d).map(it => ({ f: it, late: 1000 + d - it.ideal, E: E.get(it.s.id), pos: it.t.pos + (it.sub ? 0.001 : 0), o: 0 })), // la fase fija va primero
        ...act.filter(a => valid(a) && a.due <= d).map(a => ({ a, late: d - a.due, E: a.E, pos: a.t.pos, o: 1, fail: a.fail && a.lastDay == null }))
      ].sort((x, y) => (y.fail ? 1 : 0) - (x.fail ? 1 : 0) || y.late - x.late || x.o - y.o || (x.a?.level ?? 0) - (y.a?.level ?? 0) || (x.E ?? 1e9) - (y.E ?? 1e9) || x.pos - y.pos);
      for (const x of due) {
        if (x.f) { if (x.f.day == null && x.f.min <= hard() && canSub(x.f.s.id)) takeChain(x.f, 'due', m => m <= hard()); }
        else takeSession(x.a);
      }
      // 4) si sobra tiempo respecto al objetivo, adelantar un poco
      if (balance && left > 0) {
        const early = [
          ...items.filter(it => ready(it, d) && it.ideal > d).map(it => ({ f: it, at: it.ideal, pos: it.t.pos })),
          ...act.filter(a => valid(a) && a.due > d && a.due - Math.floor(a.gap * 0.3) <= d).map(a => ({ a, at: a.due, pos: a.t.pos }))
        ].sort((x, y) => x.at - y.at || x.pos - y.pos);
        for (const x of early) {
          if (left <= 0) break;
          if (x.f) { if (x.f.day == null && fits(x.f.min) && canSub(x.f.s.id)) takeChain(x.f, 'early', fits); }
          else takeSession(x.a);
        }
      }
      if (subjects.size) subjectsOn.set(d, subjects.size);
    }
    return { days, load, act, slipped, push };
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
  for (const sid of p2.slipped) warnings.push({ type: 'bloque-largo', sid });

  const actBy = new Map(act.map(a => [a.t.id, a]));
  // ---------- días de repaso antes de cada examen: cada día, todos los temas (flojos primero) ----------
  for (const s of upcoming) {
    const e = E.get(s.id), W = e - (s.reviewDays || 0);
    const wd = []; for (let d = Math.max(T, W); d < e; d++) if (reserved.get(d) === s.id && cap(d) > 0) wd.push(d);
    if (!wd.length) { if (s.reviewDays > 0 && W >= T) warnings.push({ type: 'sin-repaso', sid: s.id, day: W }); continue; }
    const ts = topicsOf(s.id).map(t => {
      const a = actBy.get(t.id);
      return { t, sx: hasEx(s, t) && !(a && a.exFrom === Infinity) ? s : { ...s, exercises: false }, level: a?.level ?? levelOf(t.log), ok: a?.ok ?? vueltasDone(t.log), hist: a ? a.hist.slice() : sortLog(t.log).map(x => x.tech).filter(Boolean), override: t.next || null };
    }).sort((x, y) => x.level - y.level || impOf(y.t) - impOf(x.t) || x.t.pos - y.t.pos);
    const firstTech = s.format?.test && !s.format?.desarrollo ? 'cuestionario' : 'examen';
    const mock = s.past && !(st.mocks || []).some(m => m.sid === s.id && toDay(m.date) >= W - 7);
    wd.forEach((d, r) => {
      let left = cap(d) - (load.get(d) || 0) - (d === T ? doneMin : 0);
      if (mock && r === 0) { push({ day: d, sid: s.id, tid: null, kind: 'simulacro', tech: null, min: s.mins.simulacro, late: false, window: true }); left -= s.mins.simulacro; }
      const sd = new Set(r === 0 && (s.techs || THEORY).includes(firstTech) ? [firstTech] : []);
      const practiceDay = s.exercises && (practiceHeavy(s) ? r % 3 !== 2 : r % 2 === 0);
      // con nota alta, los flojos dos veces; los temas clave, siempre dos veces; los de poca importancia, un día sí y otro no
      const hi = (Number(s.target) || 9) >= 9;
      const base = ts.filter(x => impOf(x.t) !== 1 || r % 2 === 0);
      const round = r > 0 ? [...base, ...base.filter(x => (hi && x.level < weakLevel(s)) || impOf(x.t) === 3)] : base;
      for (const x of round) {
        if (d === T && (x.t.log || []).some(l => l.date === fromDay(T))) continue;
        const tech = chooseTech(x.sx, x.hist, sd, x.override, practiceDay && x.sx.exercises ? 'practica' : 'teoria');
        const m = sessMin(s, x.t, tech, !x.ok);
        if (m > left) continue;
        left -= m; sd.add(tech); x.hist.push(tech); x.override = null; x.ok++;
        push({ day: d, sid: s.id, tid: x.t.id, kind: 'sesion', tech, min: m, late: false, window: true });
      }
    });
  }

  for (const [d, m] of load) if (d >= T && m > cap(d) + 15) warnings.push({ type: 'sobrecarga', day: d, load: m, cap: cap(d) });
  const KO = { simulacro: 0, lectura: 1, esquema: 2, ejercicios: 3, sesion: 4 };
  for (const l of days.values()) l.sort((a, b) => KO[a.kind] - KO[b.kind] || (a.tech || '').localeCompare(b.tech || ''));
  for (const s of subs) if (!info.has(s.id)) info.set(s.id, { E: E.get(s.id), W: null, blocks: [], fixedEnd: null, over: true });
  return { T, horizon, days, load, cap, gross, extra, reserved, info, warnings, factor, maxS };
}

/** Agrupa las tareas de un día: misma asignatura + mismo tipo + misma técnica. */
export function groupTasks(list) {
  const g = new Map();
  for (const k of list) {
    const key = `${k.sid}|${k.kind}|${k.tech || ''}${k.slot ? `|${k.slot}` : ''}`;
    if (!g.has(key)) g.set(key, { key, sid: k.sid, kind: k.kind, tech: k.tech, tasks: [], min: 0, late: false, window: false, slot: k.slot || null });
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
  return ts.every(t => topicSteps(s, t).every(k => unitsOf(t).every(u => u.done(k)))) ? 'variable' : 'fija';
}

/** Prompt para pedir a Claude material para una sesión (preguntas, tarjetas, ejercicios). */
/** Tipos de prompt para Claude (además de las técnicas de repaso). */
export const PROMPTS = {
  flashcards: { name: 'Flashcards (Anki)', emoji: '🃏' },
  mapa: { name: 'Mapa mental', emoji: '🧠' },
  esquema: { name: 'Esquema', emoji: '🗂️' },
  cuestionario: { name: 'Test', emoji: '☑️' },
  examen: { name: 'Preguntas de examen', emoji: '📝' },
  recitar: { name: 'Puntos para recitar', emoji: '🗣️' },
  feynman: { name: 'Explícamelo (Feynman)', emoji: '💡' },
  nuevos: { name: 'Ejercicios nuevos', emoji: '🧮' },
  rehacer: { name: 'Revisar ejercicios', emoji: '🔁' }
};
const NOTES = '[PEGA AQUÍ TUS APUNTES DE ESTE TEMA]';
/**
 * Prompt listo para copiar en Claude. Todo se basa SOLO en los apuntes que pegues: así lo que
 * estudias coincide con lo que te van a preguntar, y Claude marca lo que falta en vez de inventarlo.
 */
export function claudePrompt(s, topics, tech, opts = {}) {
  const names = topics.map(t => `«${t.name}»${opts.sub ? ` (apartado «${opts.sub}»)` : ''}`).join(', ');
  const fm = Object.keys(FORMATS).filter(k => s.format?.[k]).map(k => FORMATS[k].name.toLowerCase());
  const g = Number(s.target) || 9;
  const ctx = `Eres mi profesor/a particular de ${s.name} (grado en Biotecnología). Estoy preparando ${names}` +
    (fm.length ? ` para un examen de ${fm.join(' + ')}` : '') + ` y mi objetivo es un ${g}.`;
  const rules = `Reglas:
- Usa SOLO la información de mis apuntes (abajo). Si algo importante parece faltar o estar mal, márcalo con ⚠️ al final en vez de inventarlo.
- Español, pero conserva los términos científicos en inglés cuando sea lo habitual (p. ej. «primer», «knockout», «western blot»).
- Nivel universitario: no simplifiques hasta perder rigor.`;
  const ask = {
    flashcards: `Crea flashcards para Anki siguiendo los principios de información mínima:
- Una sola idea por tarjeta (atómicas); nada de listas largas en el reverso (si hay una lista, pártela en varias tarjetas).
- Mezcla tipos: definición ↔ término, mecanismo («¿cómo…?»), causa («¿por qué…?»), comparación («diferencia entre X e Y»), función, y datos clave (enzimas, genes, condiciones).
- Pregunta precisa con una única respuesta correcta; reverso de máximo 1-2 líneas.
- Cubre todo el tema en proporción a su importancia (unas ${Math.max(15, 12 * topics.length)}-${Math.max(30, 25 * topics.length)} tarjetas).
Formato de salida: un bloque de código con una tarjeta por línea «anverso;reverso» (sin cabecera), listo para importar en Anki con separador punto y coma. No uses «;» dentro del texto.`,
    mapa: `Haz un mapa mental del tema:
- Nodo central = el tema; 4-7 ramas principales = los grandes bloques; 2-3 niveles más como máximo.
- Palabras clave, no frases. Añade las relaciones importantes entre ramas (causa → efecto, regula, se opone a) en una lista aparte de «conexiones».
Formato: un bloque de código Mermaid \`mindmap\` (que pueda pegar en mermaid.live o Obsidian) y debajo la lista de conexiones.`,
    esquema: `Haz un esquema jerárquico para estudiar:
- Numeración 1., 1.1., 1.1.1 siguiendo el orden lógico del tema (no necesariamente el de mis apuntes si están desordenados; avísame si lo cambias).
- Cada punto en una línea, con lo esencial en **negrita**; procesos como secuencias de pasos con →; comparaciones como tabla.
- Al final: «5 cosas que seguro que preguntan» y los errores típicos de alumnos en este tema.`,
    cuestionario: `Hazme un test de ${fm.includes('tipo test') ? 20 : 15} preguntas al estilo de un examen universitario:
- 4 opciones, una sola correcta; distractores plausibles (errores conceptuales típicos, no opciones absurdas).
- Mezcla memoria, comprensión y aplicación (casos, datos, «qué pasaría si…»); dificultad progresiva.
- No me des las soluciones hasta que te conteste. Después corrígeme explicando por qué cada opción incorrecta lo es.`,
    examen: `Hazme 4 preguntas de examen de desarrollo/razonamiento (no de memoria pura), como las pondría un profesor universitario.
Espera a que responda. Luego corrígeme con una rúbrica sobre 10: qué ideas clave puntúan, qué me faltó, qué sobra, y cómo sería una respuesta de 10 (estructura + contenido) en máximo 15 líneas.`,
    recitar: `Dame la lista de 8-12 puntos clave que debería poder explicar de memoria, en orden de esquema, solo como títulos (sin desarrollar).
Después yo te los recito uno a uno: corrígeme lo que diga mal o incompleto y pregúntame un «¿por qué?» de seguimiento en cada uno.`,
    feynman: `Vamos a usar la técnica Feynman: te explicaré el tema como si fueras un compañero de primero. Hazme de alumno curioso:
- Pregúntame las dudas que tendría alguien que no sabe nada, de una en una.
- Cuando use jerga sin explicarla o me salte un paso lógico, páralo y pídeme que lo aclare.
- Al final, resume mis lagunas y errores (comparando con los apuntes) y qué repasar.`,
    nuevos: `Invéntame 4 ejercicios nuevos de este tema, del estilo de examen universitario y dificultad creciente, con datos realistas.
Dame solo los enunciados. Cuando te mande mis soluciones, corrígelas paso a paso señalando el primer error y el razonamiento correcto.`,
    rehacer: `Voy a rehacer ejercicios del tema. Dame:
1) los tipos de ejercicio que salen en estos apuntes y el procedimiento general de cada uno;
2) una lista de comprobación de errores típicos (unidades, factores de dilución, signos, supuestos…).
Luego revisaré contigo mis soluciones.`
  }[tech] || `Ayúdame a repasar el tema con preguntas activas, de una en una.`;
  return `${ctx}\n\n${ask}\n\n${rules}\n\nMis apuntes:\n${NOTES}`;
}

/** Prompt para sacar el índice de la asignatura en el formato que entiende la app. */
export function indexPrompt(s) {
  return `Te paso el temario/índice/guía docente de ${s?.name || 'una asignatura'} (grado en Biotecnología). Devuélveme SOLO el índice en este formato exacto, sin nada más, dentro de un bloque de código:
Tema 1. Título del tema
  - Subapartado
  - Subapartado
Tema 2. Título del tema
  - Subapartado

Reglas:
- Un tema por línea; sus subapartados debajo con dos espacios y guion.
- Agrupa en subapartados de un tamaño estudiable en una sesión (unas 1-2 h); si un apartado es enorme divídelo, si hay muchos minúsculos júntalos.
- Usa los títulos de mi documento; no añadas temas que no estén.
- Conserva los términos en inglés cuando sea lo habitual.

Mi documento:
[PEGA AQUÍ EL ÍNDICE, LA GUÍA DOCENTE O LAS DIAPOSITIVAS]`;
}

/* ---- cuándo empezar ---- */
/** Días de repaso final según la nota objetivo (heurística). */
export const reviewDaysFor = g => (g >= 10 ? 4 : g >= 8 ? 3 : 2);
/**
 * Recomienda cuándo empezar como muy tarde y cuántos días dar a cada bloque de la fase fija,
 * para que cada tema llegue al examen con los repasos espaciados que pide tu nota objetivo.
 * Cuenta con tus horas, tu ritmo y cuántas asignaturas compartes a la vez.
 */
export function recommend(st, s, todayIso) {
  const T = toDay(todayIso);
  const ts = (st.topics || []).filter(t => t.sid === s.id);
  if (!s.exam || !ts.length) return null;
  const E = toDay(s.exam), g = Number(s.target) || 9;
  const factor = Math.min(1, Math.max(0.5, Number(st.settings?.factor) || 1));
  const week = st.week || DEFAULT_WEEK, avg = week.reduce((a, b) => a + b, 0) / 7 * factor;
  const others = (st.subjects || []).filter(x => x.id !== s.id && x.exam && toDay(x.exam) > T).length;
  const share = Math.max(30, avg / Math.max(1, Math.min(st.settings?.maxSubjects || 3, others + 1)));
  const fixed = {}; let fixedDays = 0, exDays = 0;
  for (const ks of stagesOf(s)) {
    const k = ks.length > 1 ? 'tema' : ks[0];
    // solo lo que queda por hacer (los subapartados cuentan por separado)
    const total = ks.reduce((sum, kk) => sum + ts.filter(t => topicSteps(s, t).includes(kk)).reduce((a, t) => { const us = unitsOf(t); return a + us.filter(u => !u.done(kk)).length * fixedMin(s, t, kk, us.length); }, 0), 0);
    if (!total) { fixed[k] = k === 'tema' ? temaDays(s) : s.fixed?.[k] || 1; continue; }
    fixed[k] = Math.min(30, Math.max(1, Math.ceil(total / (share * 0.85))));
    if (k === 'ejercicios') exDays = fixed[k]; else fixedDays += fixed[k];
  }
  const R = reviewsFor(g), rd = reviewDaysFor(g);
  let varDays = 1; for (let i = 1; i < R; i++) varDays += iv(s, i);
  const need = Math.ceil((fixedDays + Math.max(varDays, exDays)) * 1.15) + rd; // +15 % por días libres e imprevistos
  const start = E - need, late = start < T;
  let fit = R;
  if (late) { const avail = E - rd - T - Math.ceil(fixedDays * 1.15); fit = 0; let acc = 1; while (fit < R && acc <= avail) { fit++; acc += iv(s, fit); } }
  return { start: fromDay(Math.max(T, start)), latest: fromDay(start), late, fixed, reviewDays: rd, reviews: R, fit, perDay: Math.round(share), need };
}

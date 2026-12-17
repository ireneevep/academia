/* Academia · cómo estudias. Perfil de estudiante, técnicas (con su evidencia), combinación recomendada
   por asignatura, vueltas personalizables, boletines y prioridades de temas y apartados (vía Claude). */

import * as P from './plan.js';

/* ------------------------------------------------------------- técnicas */
/**
 * ev: respaldo en la investigación sobre aprendizaje.
 *  alta     → Dunlosky et al. (2013): «alta utilidad» (autoevaluación y práctica distribuida).
 *  moderada → Dunlosky et al. (2013): «utilidad moderada» (autoexplicación, práctica intercalada…), o
 *             metaanálisis favorable (mapas conceptuales: Nesbit y Adesope, 2006).
 *  baja     → Dunlosky et al. (2013): «baja utilidad» (subrayar, releer, resumir).
 *  sin-dato → no evaluada directamente en esas revisiones.
 * role: encode (entender y organizar) · retrieve (sacarlo de memoria) · practice (ejercicios) · review (repasar)
 */
export const ACTIVITIES = [
  { k: 'lectura', name: 'Lectura', e: '📖', role: 'encode', ev: 'baja', note: 'Imprescindible para entrar en el tema, pero releer muchas veces rinde poco.' },
  { k: 'subrayado', name: 'Subrayado', e: '🖍️', role: 'encode', ev: 'baja', note: 'Ayuda a localizar ideas, pero por sí solo apenas mejora el recuerdo.' },
  { k: 'esquemas', name: 'Esquemas', e: '🗂️', role: 'encode', ev: 'sin-dato', note: 'Organizar tú la información obliga a entenderla; hazlos con tus palabras, no copiando.' },
  { k: 'mapas', name: 'Mapas conceptuales', e: '🕸️', role: 'encode', ev: 'moderada', note: 'Relacionar conceptos ayuda, sobre todo si después intentas rehacerlos de memoria.' },
  { k: 'resumen', name: 'Resúmenes', e: '📝', role: 'encode', ev: 'baja', note: 'Útiles si los escribes con tus palabras; copiar frases del libro aporta poco.' },
  { k: 'flashcards', name: 'Flashcards', e: '🃏', role: 'retrieve', ev: 'alta', note: 'Te obligan a recordar sin mirar: es autoevaluación, de lo que mejor funciona.' },
  { k: 'test', name: 'Tests y preguntas', e: '❓', role: 'retrieve', ev: 'alta', note: 'Responder preguntas sin mirar fija mucho más que releer.' },
  { k: 'memorizar', name: 'Recitar de memoria', e: '🗣️', role: 'retrieve', ev: 'alta', note: 'Funciona si de verdad lo dices sin mirar y luego compruebas; leer en voz alta no cuenta.' },
  { k: 'feynman', name: 'Explicarlo en voz alta', e: '👩‍🏫', role: 'retrieve', ev: 'moderada', note: 'Explicar el porqué (autoexplicación) destapa lo que no has entendido.' },
  { k: 'redactar', name: 'Redactar de memoria', e: '✍️', role: 'retrieve', ev: 'alta', note: 'Escribe la respuesta de desarrollo sin mirar y luego compárala con tus apuntes.' },
  { k: 'ejercicios', name: 'Ejercicios y problemas', e: '🧮', role: 'practice', ev: 'alta', note: 'En asignaturas prácticas es la forma de autoevaluarte; mezcla tipos de ejercicio.' },
  { k: 'rehacer', name: 'Rehacer ejercicios', e: '🔂', role: 'practice', ev: 'alta', note: 'Vuelve a resolver sin mirar la solución los que fallaste o te costaron.' },
  { k: 'consulta', name: 'Preparar apuntes para consultar', e: '🔖', role: 'encode', ev: 'sin-dato', note: 'Si puedes llevar apuntes: índice, pestañas y lo clave a mano para encontrarlo en segundos.' },
  { k: 'repasar', name: 'Repasar (espaciado)', e: '🔁', role: 'review', ev: 'alta', note: 'Volver al tema justo antes de olvidarlo: es lo que la app te programa.' }
];
export const ACT = Object.fromEntries(ACTIVITIES.map(a => [a.k, a]));
export const EV_LABEL = { alta: 'Evidencia alta', moderada: 'Evidencia moderada', baja: 'Evidencia baja', 'sin-dato': 'Sin estudios directos' };

export const SPEEDS = [['lento', 'Despacio'], ['medio', 'Normal'], ['rapido', 'Rápido']];
export const REVIEWS = [['pocos', 'Pocos'], ['normal', 'Normal'], ['muchos', 'Muchos']];
export const VUELTAS_PREF = [['si', 'Sí'], ['aveces', 'A veces'], ['no', 'No']];
export const KINDS = [['teorica', 'Teórica', 'Sobre todo conceptos y memoria'], ['practica', 'Práctica', 'Sobre todo problemas y ejercicios'], ['mixta', 'Mixta', 'Teoría y ejercicios']];
export const METHODS = [['vueltas', 'Por vueltas', 'Cada vuelta, todos los temas; luego la siguiente'], ['temas', 'Tema a tema', 'Terminas todos los pasos de un tema y pasas al siguiente'], ['libre', 'Libre', 'Marcas lo que haces sin orden fijo']];
export const IMPORTANCE = ['alta', 'media', 'baja'];
export const IMP_LABEL = { alta: 'Alta', media: 'Media', baja: 'Baja' };

export function emptyProfile() {
  return { done: false, speed: 'medio', reviews: 'normal', vueltas: 'si', likes: ['lectura', 'esquemas', 'flashcards', 'repasar'] };
}
export function normalizeProfile(p) {
  const d = emptyProfile();
  if (!p || typeof p !== 'object') return d;
  const pick = (v, list, def) => (list.some(([k]) => k === v) ? v : def);
  return {
    done: !!p.done,
    speed: pick(p.speed, SPEEDS, d.speed), reviews: pick(p.reviews, REVIEWS, d.reviews), vueltas: pick(p.vueltas, VUELTAS_PREF, d.vueltas),
    likes: Array.isArray(p.likes) ? p.likes.filter(k => ACT[k]) : d.likes
  };
}

/**
 * Lo que el perfil cambia en los repasos. Es un punto de partida: después mandan tus valoraciones.
 * - repasos: el % de recuerdo al que toca repasar (más alto = más repasos).
 * - velocidad: multiplica la estabilidad inicial (cuánto aguanta un tema recién estudiado).
 */
export const PROFILE_TARGET = { pocos: 0.8, normal: 0.85, muchos: 0.9 };
export const PROFILE_PACE = { lento: 0.8, medio: 1, rapido: 1.25 };

/* ------------------------------------------------- combinación recomendada */
const firstLiked = (likes, keys) => keys.find(k => likes.includes(k));

/**
 * Combinación recomendada (pasos de estudio, en orden) para una asignatura según su tipo y lo que te gusta.
 * Regla: entender (lo que prefieras) + sacarlo de memoria (siempre, aunque no lo hayas marcado) + repasar.
 * Devuelve { steps: [claves], why: [frases] }.
 */
export function recommend(profile, kind = 'teorica') {
  const p = normalizeProfile(profile);
  const likes = p.likes;
  const steps = ['lectura'];
  const why = [];
  const enc = firstLiked(likes, ['esquemas', 'mapas', 'resumen']) || 'esquemas';
  if (likes.includes('subrayado') && kind !== 'practica') steps.push('subrayado');
  steps.push(enc);
  if (!likes.some(k => ['esquemas', 'mapas', 'resumen'].includes(k))) why.push(`He añadido ${ACT[enc].name.toLowerCase()} para que organices el tema con tus palabras.`);
  if (likes.includes('subrayado')) why.push('Subrayar está bien para localizar ideas, pero no cuenta como estudiar: no lo uses como último paso.');
  const ret = firstLiked(likes, ['flashcards', 'test', 'memorizar', 'feynman']);
  if (kind !== 'practica' || !likes.includes('ejercicios')) {
    const r = ret || 'test';
    steps.push(r);
    if (!ret) why.push('No marcaste ninguna técnica de recordar sin mirar; te propongo tests porque la autoevaluación es de lo que mejor funciona.');
  }
  if (kind !== 'teorica') {
    steps.push('ejercicios');
    if (!likes.includes('ejercicios')) why.push('En una asignatura con ejercicios, hacerlos es la forma de comprobar que sabes aplicarlo.');
  }
  steps.push('repasar');
  if (p.speed === 'lento') why.push('Como dices que vas despacio, los primeros repasos llegan antes; si un tema te resulta fácil, valóralo así y se espaciarán solos.');
  if (p.speed === 'rapido') why.push('Como dices que aprendes rápido, los primeros repasos tardan algo más; si se te olvida, valóralo y la app lo corrige.');
  return { steps: [...new Set(steps)], why };
}

/** Pasos (vueltas) por defecto de una asignatura a partir de la recomendación. */
export function defaultPasses(profile, kind, uid) {
  return recommend(profile, kind).steps.map(k => ({ id: uid('v'), name: ACT[k].name, k }));
}

/* ------------------------------------------------------------- progreso */
/** Progreso de una asignatura con sus pasos: % hecho, vuelta actual y siguiente cosa que hacer. */
export function progressOf(subject, topics) {
  const passes = subject.passes || [];
  const total = passes.length * topics.length;
  let done = 0;
  for (const t of topics) for (const v of passes) if (t.passes?.[v.id]) done++;
  let next = null, round = null;
  if (passes.length && topics.length) {
    if (subject.method === 'temas') {
      for (const t of topics) { const v = passes.find(x => !t.passes?.[x.id]); if (v) { next = { topic: t, pass: v }; break; } }
    } else {
      for (let i = 0; i < passes.length && !next; i++) {
        const t = topics.find(x => !x.passes?.[passes[i].id]);
        if (t) { next = { topic: t, pass: passes[i] }; round = i; }
      }
    }
  }
  return { total, done, frac: total ? done / total : 0, next, round, passes: passes.length };
}

/** Boletines: ejercicios hechos/total. */
export function sheetsSummary(sheets = []) {
  const total = sheets.reduce((a, s) => a + (s.total || 0), 0), done = sheets.reduce((a, s) => a + Math.min(s.done || 0, s.total || 0), 0);
  return { total, done, frac: total ? done / total : 0 };
}

/* ------------------------------------------------- prioridades con Claude */
export function priorityPrompt(subject, topics) {
  const list = topics.length ? topics.map((t, i) => `${i + 1}. ${t.name}`).join('\n') : '(todavía no tengo la lista: sácala tú de los apuntes)';
  return `Eres mi profesor/a de «${subject}». Te adjunto mis apuntes y, si los tengo, exámenes de años anteriores.
Quiero saber qué temas y qué apartados son prioritarios para el examen, para repasarlos más los días previos.

Mis temas son:
${list}

Para cada tema:
1. Decide su importancia para el examen: alta, media o baja. Básate sobre todo en cuántas veces aparece en los exámenes que te adjunto y, si no hay exámenes, en el peso que tiene en los apuntes (y dímelo en el motivo).
2. Divide el tema en sus apartados TAL COMO aparecen en mis apuntes y da la importancia de cada apartado con el mismo criterio.

Responde SOLO con este formato, sin introducción ni comentarios al final:
# 1 | Nombre del tema | alta | motivo en pocas palabras
- Nombre del apartado | media
- Nombre del apartado | alta
# 2 | Nombre del tema | baja | motivo

Reglas:
- Usa el mismo número y nombre de tema que en mi lista.
- No inventes apartados ni preguntas de examen que no estén en lo que te adjunto.
- Si no puedes abrir o leer algún archivo, dímelo ANTES de la lista.`;
}

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(tema|t)\s*\d+\s*[.:)-]?\s*/, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
const impOf = s => { const x = norm(s); return x.startsWith('alt') ? 'alta' : x.startsWith('baj') ? 'baja' : x.startsWith('med') ? 'media' : null; };

/**
 * Lee la respuesta de Claude. Devuelve [{ n, name, importance, why, subs: [{ name, importance }] }].
 * Acepta pequeñas variaciones (negritas, viñetas, «Tema 3.», mayúsculas).
 */
export function parsePriorities(text) {
  const out = [];
  let cur = null;
  for (let raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\*\*/g, '').trim();
    if (!line) continue;
    if (/^#{1,6}\s*/.test(line)) {
      const parts = line.replace(/^#{1,6}\s*/, '').split('|').map(x => x.trim());
      let n = null, name, imp, why;
      if (/^\d+$/.test(parts[0]) && parts.length >= 2) { n = Number(parts[0]); [, name, imp, why] = parts; }
      else { const m = parts[0].match(/^(\d+)[.)]?\s+(.*)$/); if (m) { n = Number(m[1]); name = m[2]; } else name = parts[0]; [, imp, why] = parts; }
      if (!name) { cur = null; continue; }
      cur = { n, name: name.slice(0, 120), importance: impOf(imp), why: (why || '').slice(0, 160), subs: [] };
      out.push(cur);
    } else if (/^[-*•·]\s*/.test(line) && cur) {
      const parts = line.replace(/^[-*•·]\s*/, '').split('|').map(x => x.trim());
      if (!parts[0]) continue;
      cur.subs.push({ name: parts[0].slice(0, 120), importance: impOf(parts[1]) || 'media' });
    }
  }
  return out;
}

/** Empareja lo que dice Claude con tus temas: por número de la lista y, si no, por nombre. */
export function matchPriorities(parsed, topics) {
  const byName = new Map(topics.map(t => [norm(t.name), t]));
  return parsed.map(p => {
    let t = byName.get(norm(p.name)) || null;
    if (!t && p.n && topics[p.n - 1]) t = topics[p.n - 1];
    if (!t) { const k = norm(p.name); t = topics.find(x => { const a = norm(x.name); return a && k && (a.includes(k) || k.includes(a)); }) || null; }
    return { ...p, topic: t };
  });
}

/* ------------------------------------------------------- plan diseñado por la app */
const ENC_NOTE = {
  esquemas: 'Organizar el tema con tus palabras obliga a entenderlo.',
  mapas: 'Relacionar conceptos; rinde más si luego intentas rehacerlo de memoria.',
  resumen: 'Útil si lo escribes con tus palabras, no copiando.'
};
const DEFAULT_FORMATS = { teorica: { cortas: 100 }, practica: { problemas: 100 }, mixta: { cortas: 50, problemas: 50 } };

/**
 * La app elige las vueltas de una asignatura a partir de cómo es el examen, tus técnicas favoritas
 * y lo que quieres hacer «sí o sí». Reglas (propias, basadas en la investigación citada en ACTIVITIES):
 * - siempre: lectura → organizar (lo que elijas o te guste) → recordar sin mirar → repasos espaciados;
 * - el paso de recordar se elige por el FORMATO del examen: practicar como te van a evaluar es lo que
 *   mejor se transfiere (transfer-appropriate processing; Morris, Bransford y Franks, 1977);
 * - lo «sí o sí» nunca se quita; si no da tiempo, se quitan antes los pasos opcionales (dropOrder).
 * Devuelve { steps, names, why, core, dropOrder, unused, formats }.
 */
export function designPlan({ profile, kind = 'teorica', exam = {}, must = [] }) {
  const p = normalizeProfile(profile), likes = p.likes, ex = P.normalizeExamInfo(exam);
  const M = new Set(must.filter(k => ACT[k] && k !== 'repasar' && k !== 'lectura'));
  let fm = Object.entries(ex.formats).sort((a, b) => b[1] - a[1]);
  const guessed = !fm.length;
  if (guessed) fm = Object.entries(DEFAULT_FORMATS[kind] || DEFAULT_FORMATS.teorica);
  const total = fm.reduce((a, [, w]) => a + w, 0) || 1;
  const share = k => Math.round((ex.formats[k] || 0) / total * 100);
  const steps = [], why = {}, core = new Set(), names = {}, rank = {};
  const add = (k, text, { isCore = false, drop = 5, name } = {}) => {
    if (!steps.includes(k)) { steps.push(k); why[k] = text; rank[k] = drop; }
    if (isCore) core.add(k);
    if (name) names[k] = name;
  };
  // 1) lectura (con el subrayado dentro, si te gusta: no merece una vuelta propia)
  const sub = likes.includes('subrayado') || M.has('subrayado');
  add('lectura', sub ? 'Primer contacto con el tema. Subraya mientras lees, como te gusta; por sí solo rinde poco, así que no lo pongo como vuelta aparte.' : 'Primer contacto con el tema: entender de qué va antes de organizarlo.', { isCore: true, name: sub ? 'Lectura y subrayado' : 'Lectura' });
  M.delete('subrayado');
  // 2) organizar
  const encM = ['esquemas', 'mapas', 'resumen'].filter(k => M.has(k));
  if (encM.length) encM.forEach(k => add(k, `Lo quieres sí o sí. ${ENC_NOTE[k]}`, { isCore: true }));
  else {
    const k = firstLiked(likes, ['esquemas', 'mapas', 'resumen']) || 'esquemas';
    add(k, `${likes.includes(k) ? 'Te gusta y ' : ''}${likes.includes(k) ? ENC_NOTE[k].charAt(0).toLowerCase() + ENC_NOTE[k].slice(1) : ENC_NOTE[k]}`, { drop: 4 });
  }
  // apuntes permitidos: prepararlos para encontrar rápido
  if (ex.open === 'si') add('consulta', 'Puedes llevar apuntes: tenerlos organizados para encontrar en segundos lo que buscas. Aun así, practicar sin mirar sigue ayudando aunque el examen sea con apuntes (Agarwal y colaboradores, 2008).', { isCore: M.has('consulta'), drop: 1 });
  // 3) recordar sin mirar, según el formato (el que más pesa es imprescindible)
  const pct = k => (guessed ? '' : ` (${share(k)} % del examen)`);
  const RET = {
    test: () => ['test', `El examen es tipo test${pct('test')}: practicar con preguntas del mismo formato es lo que mejor se transfiere, y es recordar sin mirar (evidencia alta).${ex.penalty ? ' Como restan los fallos, apunta también lo segura que estás en cada respuesta: así sabrás cuándo dejarla en blanco.' : ''}`],
    cortas: () => {
      const k = M.has('memorizar') ? 'memorizar' : ex.open === 'si' ? 'test' : firstLiked(likes, ['flashcards', 'memorizar']) || 'flashcards';
      return [k, `${guessed ? 'Asignatura de conceptos' : `Hay preguntas cortas${pct('cortas')}`}: ${k === 'test' ? 'preguntas de definiciones y relaciones' : k === 'memorizar' ? 'decirlo de memoria y comprobar' : 'tarjetas de pregunta y respuesta'} para sacarlo sin mirar (evidencia alta).`];
    },
    desarrollo: () => ['redactar', `Hay preguntas de desarrollo${pct('desarrollo')}: escribir la respuesta sin mirar y compararla después entrena justo eso: recordar y estructurar (evidencia alta).`],
    problemas: () => ['ejercicios', `${guessed ? 'Asignatura con ejercicios' : `Hay problemas${pct('problemas')}`}: se aprenden haciéndolos, mezclando tipos.${ex.open === 'formulario' ? ' Con formulario no hace falta memorizar fórmulas: practica cuándo usar cada una.' : ''}`],
    practico: () => ['ejercicios', `Hay casos prácticos${pct('practico')}: aplicar lo aprendido a casos nuevos es lo que se evalúa.`],
    oral: () => ['feynman', `El examen es oral${pct('oral')}: explicarlo en voz alta sin mirar es practicar en el mismo formato.`]
  };
  const retr = fm.filter(([, w], i) => i === 0 || w / total >= 0.2).slice(0, 3);
  retr.forEach(([f], i) => { const [k, text] = RET[f](); add(k, text, { isCore: i === 0, drop: 2, name: f === 'practico' ? 'Casos prácticos' : undefined }); });
  if (steps.includes('ejercicios') && (share('problemas') >= 30 || ex.past || (guessed && kind === 'practica'))) add('rehacer', 'Rehacer sin mirar la solución los ejercicios que fallaste: ahí está lo que aún no dominas.', { drop: 3 });
  // 4) lo que quieres sí o sí y aún no está
  for (const k of M) if (!steps.includes(k)) add(k, 'Lo quieres sí o sí.', { isCore: true });
  else core.add(k);
  // 5) repasos espaciados
  add('repasar', 'Repasos espaciados hasta el examen: los coloca la curva del olvido.', { isCore: true });
  // orden natural: lectura, organizar, apuntes, recordar, practicar, repasar
  const ORDER = { lectura: 0, esquemas: 1, mapas: 1, resumen: 1, consulta: 2, flashcards: 3, test: 3, memorizar: 3, redactar: 3, feynman: 3, ejercicios: 4, rehacer: 5, repasar: 9 };
  const ordered = steps.map((k, i) => [k, i]).sort((a, b) => (ORDER[a[0]] ?? 6) - (ORDER[b[0]] ?? 6) || a[1] - b[1]).map(x => x[0]);
  const dropOrder = ordered.filter(k => !core.has(k)).sort((a, b) => rank[a] - rank[b]);
  const unused = likes.filter(k => !ordered.includes(k) && k !== 'subrayado' && ACT[k]);
  return { steps: ordered, names, why, core: [...core], dropOrder, unused, guessed };
}
export const stepName = (d, k) => d.names[k] || ACT[k]?.name || k;

/** Lectura sencilla de tu descripción del examen (palabras clave y porcentajes). Revísala siempre. */
export function readExamText(text) {
  const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const KEYS = {
    test: /tipo test|\btest\b|opcion multiple|respuesta multiple|verdadero.?falso/,
    cortas: /preguntas? cortas?|respuesta corta|definicion/,
    desarrollo: /desarrollo|redactar|preguntas? largas?|ensayo|tema a desarrollar/,
    problemas: /problemas?|ejercicios?|calculos?|numericos?/,
    practico: /casos? practicos?|supuestos? practicos?|laboratorio|practicas/,
    oral: /\boral\b|exposicion|defender/
  };
  const formats = {};
  for (const [k, re] of Object.entries(KEYS)) {
    const m = t.match(re); if (!m) continue;
    const i = m.index, win = t.slice(Math.max(0, i - 30), i + m[0].length + 30);
    const n = win.match(/(\d{1,3})\s*%/) || win.match(/(\d{1,3})\s*(?:por ?ciento)/);
    formats[k] = n ? Number(n[1]) : 1;
  }
  const open = /formulario|tabla de formulas/.test(t) && !/sin formulario/.test(t) ? 'formulario'
    : /(con|llevar|se pueden?|puedo|permite[n]?)[^.]{0,20}(apuntes|libro|material)|libro abierto|open book/.test(t) && !/\b(sin|no|nada de|prohibid[oa]s?)\b[^.,;]{0,30}(apuntes|material|libro)|(apuntes|material|libro)[^.,;]{0,12}\b(no|prohibid[oa]s?)\b/.test(t) ? 'si' : 'no';
  const penalty = /(resta|restan|penaliza|penalizan|descuenta|descuentan)/.test(t) && !/no (resta|restan|penaliza|penalizan|descuenta)/.test(t);
  const past = /examenes? (de )?(otros|anos|cursos) (anteriores|pasados)|examenes? anteriores|modelos? de examen|tengo examenes/.test(t);
  return { formats, open, penalty, past };
}

/** Prompt para que Claude lea la guía docente (o tu descripción) y devuelva el formato del examen. */
export function examPrompt(subject, notes = '') {
  return `Te paso la guía docente de «${subject}» (y quizá exámenes de otros años o lo que me ha contado el profesor). Quiero saber cómo es el examen para planificar cómo estudiar.
${notes ? `\nLo que sé yo del examen: ${notes}\n` : ''}
Responde SOLO con estas líneas, en este formato exacto (los números son el % de la nota del examen de cada tipo de pregunta; pon 0 si no hay):
TEST: 0
CORTAS: 0
DESARROLLO: 0
PROBLEMAS: 0
PRACTICO: 0
ORAL: 0
APUNTES: no | formulario | si
RESTA_FALLOS: si | no
RESUMEN: una frase con lo más importante del examen

Si algo no aparece en lo que te doy, no lo inventes: pon 0 o «no» y dilo en RESUMEN.`;
}
/** Lee la respuesta de Claude al prompt anterior. */
export function parseExamReply(text) {
  const out = { formats: {}, open: null, penalty: null, summary: '' };
  const map = { TEST: 'test', CORTAS: 'cortas', DESARROLLO: 'desarrollo', PROBLEMAS: 'problemas', PRACTICO: 'practico', 'PRÁCTICO': 'practico', ORAL: 'oral' };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\*\*/g, '').replace(/^[\s>*•-]+/, '').trim();
    const m = line.match(/^([A-ZÁÉÍÓÚ_]+)\s*:\s*(.*)$/i); if (!m) continue;
    const key = m[1].toUpperCase(), val = m[2].trim();
    if (map[key]) { const n = parseInt(val, 10); if (n > 0) out.formats[map[key]] = Math.min(100, n); }
    else if (key === 'APUNTES') { const v = val.toLowerCase(); out.open = /formulario/.test(v) ? 'formulario' : /^s[ií]/.test(v) ? 'si' : 'no'; }
    else if (key === 'RESTA_FALLOS') out.penalty = /^s[ií]/i.test(val);
    else if (key === 'RESUMEN') out.summary = val.slice(0, 300);
  }
  return out;
}

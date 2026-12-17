/* Academia · cómo estudias. Perfil de estudiante, técnicas (con su evidencia), combinación recomendada
   por asignatura, vueltas personalizables, boletines y prioridades de temas y apartados (vía Claude). */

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
  { k: 'ejercicios', name: 'Ejercicios y problemas', e: '🧮', role: 'practice', ev: 'alta', note: 'En asignaturas prácticas es la forma de autoevaluarte; mezcla tipos de ejercicio.' },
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

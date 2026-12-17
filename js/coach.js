/* Academia · entrenadora de estudio.
   Elige cómo estudiar cada tarea según la fase, cómo te sientes hoy y cuánto entendiste el tema.
   Las técnicas llevan su nivel de evidencia; las reglas que las combinan son criterio de la app
   (razonables, pero no probadas como tales): por eso se muestran como sugerencias, no como órdenes. */

/* -------------------------------------------------------------- técnicas */
/* Evidencia: «alta» y «moderada» siguen la valoración de Dunlosky et al. (2013, Psychological Science
   in the Public Interest, 14(1), 4–58) salvo donde se indica otra fuente. */
export const TECHNIQUES = {
  recall: {
    name: 'Recuerdo activo', ev: 'alta',
    src: 'Roediger y Karpicke (2006); Dunlosky et al. (2013): «practice testing»',
    how: 'Cierra los apuntes y escribe o di todo lo que recuerdes. Después compruebas y completas en otro color.'
  },
  test: {
    name: 'Test de práctica', ev: 'alta',
    src: 'Dunlosky et al. (2013): «practice testing», utilidad alta',
    how: 'Preguntas sin mirar, corrección inmediata y vuelta a lo que fallaste.'
  },
  flash: {
    name: 'Flashcards', ev: 'alta',
    src: 'Son recuerdo activo con repetición espaciada (Dunlosky et al., 2013)',
    how: 'Pregunta delante, respuesta detrás. Di la respuesta antes de girarla; las que fallas vuelven antes.'
  },
  spaced: {
    name: 'Repaso espaciado', ev: 'alta',
    src: 'Cepeda et al. (2006); Dunlosky et al. (2013): «distributed practice»',
    how: 'Mejor varias pasadas separadas por días que una larga seguida. La agenda ya lo hace por ti.'
  },
  explain: {
    name: 'Autoexplicación', ev: 'moderada',
    src: 'Chi et al. (1994); Dunlosky et al. (2013): «self-explanation»',
    how: 'Al acabar cada apartado, explica con tus palabras qué dice y cómo encaja con lo anterior.'
  },
  why: {
    name: 'Preguntas «¿por qué?»', ev: 'moderada',
    src: 'Dunlosky et al. (2013): «elaborative interrogation»',
    how: 'Para cada idea clave, pregúntate por qué es así y respóndete sin mirar.'
  },
  map: {
    name: 'Mapa conceptual de memoria', ev: 'moderada',
    src: 'Nesbit y Adesope (2006). Hacerlo de memoria rinde más que copiarlo (Karpicke y Blunt, 2011)',
    how: 'Dibuja los conceptos y sus flechas SIN mirar; luego abre los apuntes y corrige lo que falte.'
  },
  interleave: {
    name: 'Práctica intercalada', ev: 'moderada',
    src: 'Rohrer y Taylor (2007); Dunlosky et al. (2013): «interleaved practice»',
    how: 'Mezcla ejercicios de temas o tipos distintos: así practicas también elegir el método.'
  },
  worked: {
    name: 'Ejemplo resuelto primero', ev: 'moderada',
    src: 'Sweller y Cooper (1985): «worked examples», sobre todo al empezar un tipo de problema',
    how: 'Estudia un ejercicio resuelto paso a paso y después haz uno parecido sin mirar.'
  },
  feynman: {
    name: 'Técnica Feynman', ev: 'moderada',
    src: 'Variante de la autoexplicación (Chi et al., 1994)',
    how: 'Explícalo en voz alta y sencillo. Donde te atasques, ahí está lo que no entiendes: vuelve solo a eso.'
  },
  sim: {
    name: 'Simulacro de examen', ev: 'alta',
    src: 'Es un test de práctica en condiciones reales (Dunlosky et al., 2013)',
    how: 'Tiempo real, sin apuntes, y corrección al terminar.'
  },
  errors: {
    name: 'Análisis de errores', ev: 'moderada',
    src: 'Corrección con explicación tras un test (Dunlosky et al., 2013, sobre el «feedback»)',
    how: 'Clasifica cada fallo (concepto, cálculo, lectura) y rehaz los de concepto sin mirar.'
  }
};
export const EV_LABEL = { alta: 'Evidencia alta', moderada: 'Evidencia moderada' };

/* ---------------------------------------------------------- prompts Claude */
const q = s => `«${s}»`;
/** Prompts listos para copiar y pegar en Claude junto a tus apuntes. */
export const PROMPTS = {
  topicList: ({ subject, type }) => `Te adjunto mis apuntes (y los boletines de ejercicios, si los hay) de la asignatura ${q(subject || 'mi asignatura')}. El examen es de tipo ${type || 'desarrollo'}.
Necesito la lista de temas para mi planificador de estudio.

Devuélveme SOLO estas líneas, una por tema, con este formato exacto (sin encabezados ni explicaciones):
Nombre del tema | páginas | ejercicios | dificultad

Reglas:
- páginas: número de páginas de apuntes de ese tema en el documento (si un tema va de la página 12 a la 30, son 19).
- ejercicios: número de ejercicios o problemas prácticos de ese tema en los boletines; 0 si no hay.
- dificultad: fácil, media o difícil según la densidad de conceptos, mecanismos y fórmulas. Es una estimación tuya y la puedo cambiar.
- Si un boletín no corresponde a un tema concreto, ponlo en su propia línea: «Boletín 2 | 0 | 15 | media».
- No inventes números: si no puedes verlos, pon ? y los relleno yo.

Ejemplo:
Tema 1. Fotosíntesis | 23 | 0 | media
Tema 2. Ciclo de Calvin | 18 | 6 | difícil`,

  test15: ({ topic, subject }) => `Hazme un test de 15 preguntas sobre ${q(topic)} (${subject}). Usa los apuntes que te adjunto; si no te adjunto nada, avísame de que puede no ajustarse a mi temario.
- 10 preguntas tipo test de 4 opciones y 5 de respuesta corta, mezclando definiciones, mecanismos y aplicación.
- Hazme UNA pregunta cada vez y espera mi respuesta.
- Corrige cada respuesta explicando el porqué en 2–3 frases.
- Al final, dame mi % de aciertos y los 3 conceptos que más debo repasar.`,

  map: ({ topic, subject }) => `Quiero hacer un mapa conceptual de ${q(topic)} (${subject}) DE MEMORIA, sin mirar los apuntes.
1. Pídeme que escriba los conceptos clave que recuerde y cómo se relacionan (A → B porque…).
2. Compáralo con los apuntes que te adjunto y dime qué conceptos faltan y qué relaciones están mal o incompletas, sin darme todavía el mapa completo.
3. Cuando lo corrija, enséñame el mapa completo en formato de lista jerárquica para comprobarlo.`,

  flash: ({ topic, subject }) => `Crea 20 flashcards de ${q(topic)} (${subject}) a partir de mis apuntes.
- Formato: «P: … / R: …», una por línea; respuestas de 1–2 frases.
- Prioriza mecanismos, relaciones causa-efecto y diferencias entre conceptos parecidos, no solo definiciones.
- Después, pregúntamelas una a una sin enseñar la respuesta. Las que falle, vuelve a preguntármelas al final.`,

  feynman: ({ topic, subject }) => `Voy a explicarte ${q(topic)} (${subject}) como si fueras estudiante de primero. Hazme de alumno curioso:
- Interrúmpeme con «¿por qué?» o «¿y eso qué significa?» cuando algo no quede claro o use jerga sin explicarla.
- No me des tú la explicación hasta que acabe.
- Al final, dime qué partes expliqué mal, cuáles me salté y qué debería repasar.`,

  deep: ({ topic, subject }) => `No termino de entender ${q(topic)} (${subject}). Ayúdame a entenderlo a fondo, sin prisa:
1. La idea central en una frase.
2. Una analogía de la vida diaria (y dónde falla la analogía).
3. El mecanismo paso a paso, diciendo qué causa cada paso.
4. Un ejemplo concreto.
5. Los errores típicos al estudiarlo.
Después hazme 3 preguntas de comprobación, de una en una, y no sigas hasta que responda bien.`,

  worked: ({ topic, subject }) => `Resuélveme paso a paso un ejercicio modelo de ${q(topic)} (${subject}), del estilo de los de mis boletines. En cada paso explica POR QUÉ se hace, no solo qué se hace.
Después ponme un ejercicio parecido para hacerlo yo sola, sin la solución. Cuando te lo envíe, corrígelo señalando el primer paso donde me equivoqué.`,

  exam: ({ topic, subject }) => `Dame 3 ejercicios tipo examen de ${q(topic)} (${subject}), de dificultad creciente y de uno en uno, sin la solución. Espera mi respuesta, corrígela señalando el primer error y dame una pista antes de la solución completa.`
};
export const PROMPT_LABEL = {
  test15: 'Test de 15 preguntas', map: 'Mapa conceptual guiado', flash: '20 flashcards', feynman: 'Explicárselo a Claude',
  deep: 'Explicación a fondo', worked: 'Ejercicio modelo', exam: 'Ejercicios tipo examen', topicList: 'Lista de temas'
};

/* ---------------------------------------------------------- estado de ánimo */
/** energy y focus de 1 a 5 → 'bajo' | 'normal' | 'alto'. */
export function moodOf(c) {
  if (!c || !c.energy || !c.focus) return null;
  const lo = Math.min(c.energy, c.focus), avg = (c.energy + c.focus) / 2;
  if (lo <= 1 || avg <= 2) return 'bajo';
  if (lo >= 4) return 'alto';
  return 'normal';
}
export const ENERGY = { 1: 'Ninguna', 2: 'Pocas', 3: 'Normal', 4: 'Bastantes', 5: 'Muchas' };
export const FOCUS = { 1: 'Imposible', 2: 'Me cuesta', 3: 'Normal', 4: 'Buena', 5: 'Máxima' };

/** Consejo general del día según el check-in. */
export function dayAdvice(mood, ctx = {}) {
  if (mood === 'bajo') {
    const t = ctx.topic;
    return {
      title: 'Hoy, versión suave',
      text: `Con poca energía rinde más algo corto y activo que leer mucho rato sin enterarte.${t ? ` Prueba 20 min de recuerdo de memoria de ${q(t.name)} y un test corto con Claude.` : ''} Pomodoros de 15/5 y, si quieres, aligera el día: lo que no hagas se reparte en los demás.`,
      pomo: { work: 15, brk: 5 }
    };
  }
  if (mood === 'alto') {
    return {
      title: 'Día para lo difícil',
      text: `Aprovecha: empieza por lo que más te cuesta${ctx.hard ? ` (${ctx.hard})` : ''} y, si hay ejercicios, hazlos tipo examen y sin mirar la solución.`
    };
  }
  return null;
}

/* ------------------------------------------------- sugerencia por tarea */
/** ctx: { mood, understanding (media 1–5 o null), R (retención 0–1 o null), diff, examType } */
export function suggestFor(task, ctx = {}) {
  const lowMood = ctx.mood === 'bajo', highMood = ctx.mood === 'alto';
  const lowU = ctx.understanding != null && ctx.understanding <= 2;
  const hard = ctx.diff === 'dificil';
  const ph = task.phase;
  const kind = task.kind === 'free' ? (ph === 4 || ph === 6 ? 'review' : ph ? 'phase' : 'free') : task.kind;
  const S = (tech, text, prompt) => ({ tech, ...TECHNIQUES[tech], text, prompt });
  if (kind === 'phase') {
    if (ph === 1) {
      if (lowU) return S('feynman', 'Lo marcaste como poco entendido: hoy no avances páginas a ciegas. Explícalo en voz alta y, donde te atasques, pide a Claude una explicación a fondo.', 'deep');
      if (lowMood) return S('explain', 'Bloques cortos: lee un apartado y explícalo con tus palabras antes de pasar al siguiente. Si no entra, pide una analogía a Claude.', 'deep');
      return S('explain', 'Al acabar cada apartado, explícalo con tus palabras. Termina con 3 min escribiendo de memoria las ideas clave.', hard ? 'deep' : null);
    }
    if (ph === 2) return S('map', lowMood ? 'Hazlo pequeño: un mapa de memoria de este tema en 20 min y luego corrígelo con los apuntes.' : 'Haz el esquema de memoria primero y completa después con los apuntes: así el esquema ya es un repaso.', 'map');
    if (ph === 3) return S(lowMood ? 'recall' : 'flash', lowMood ? 'Repasa de memoria este tema durante 20 min: escribe todo lo que recuerdes y luego comprueba. Si quieres, sigue con flashcards de Claude.' : 'Convierte lo que memorizas en flashcards y repásalas sin mirar; las que falles, otra vez al final.', 'flash');
    if (ph === 5) {
      if (lowU || hard || lowMood) return S('worked', 'Empieza por un ejercicio resuelto, entiende cada paso y luego haz uno parecido sin mirar.', 'worked');
      return S(highMood ? 'test' : 'interleave', highMood ? 'Hoy, modo examen: sin mirar la solución y con tiempo.' : 'Hazlos sin mirar la solución; si puedes, mezcla tipos distintos.', highMood ? 'exam' : null);
    }
  }
  if (kind === 'review') {
    if (ph === 6 || task.rev6) return S('interleave', 'Rehaz los ejercicios clave sin mirar la solución, mezclando temas. Solo miras si llevas 5 min atascada.', 'exam');
    if (lowMood) return S('test', 'Repaso en modo fácil: un test de 15 preguntas con Claude. Apunta el % al acabar.', 'test15');
    return S('recall', `Antes de abrir los apuntes, escribe 5 min todo lo que recuerdes.${ctx.R != null && ctx.R < 0.7 ? ' Este tema se te está olvidando: es el momento justo para repasarlo.' : ''} Luego comprueba y cierra con un test corto.`, 'test15');
  }
  if (kind === 'directed') return S('test', 'Haz preguntas de examen sobre los puntos débiles y repasa solo lo que falles.', 'test15');
  if (kind === 'sim') return S('sim', 'Tiempo real, sin apuntes y sin móvil. Corrige al terminar y apunta la nota.', null);
  if (kind === 'errors') return S('errors', 'Clasifica cada fallo del simulacro y rehaz sin mirar los de concepto.', null);
  return S('recall', 'Cierra con 3 min de recuerdo: ¿qué has aprendido hoy?', null);
}

/* ------------------------------------------------------- frase y reto */
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
const PHRASES = [
  'Un poco cada día gana a mucho de golpe. Hoy toca tu poco.',
  'No hace falta ganas para empezar: las ganas vienen a los 10 minutos.',
  'Lo que hoy te cuesta, en el examen te sale solo.',
  'Equivocarte en un test hoy es la mejor manera de no equivocarte el día del examen.',
  'Hoy no tienes que acabarlo todo, solo lo de hoy.',
  'Tu yo del día del examen te lo va a agradecer muchísimo.',
  'Entender una cosa a fondo vale más que leer diez por encima.',
  'Pequeños pasos, plantita grande. 🌱',
  'Tú ya has aprobado cosas más difíciles que esto.',
  'Cierra el libro y pregúntate: ¿qué recuerdo? Ahí está el aprendizaje.',
  'Una sesión hecha es mejor que una sesión perfecta.',
  'Si hoy cuesta, haz la versión corta. Pero hazla.',
  'Cada pomodoro es un ladrillo. Hoy pones unos cuantos.',
  'Estudiar con preguntas es entrenar para el examen de verdad.',
  'La confusión es la señal de que estás aprendiendo algo nuevo.',
  'No compares tu capítulo 3 con el capítulo 20 de nadie.',
  'Hoy eres un poco más experta que ayer.',
  'Descansar también es parte del plan: los repasos espaciados funcionan porque olvidas un poco.',
  '¡Vamos! Ciencia, café y constancia. ☕',
  'Lo difícil primero, lo fácil después. Tu cerebro te lo agradecerá.',
  'Explícalo en voz alta: si te lo entiendes a ti, te lo entiende el examen.',
  'Hoy no es día de ser perfecta, es día de ser constante.',
  'La planta no crece si no la riegas. Tus apuntes tampoco. 💧',
  'Tienes un plan: hoy no tienes que decidir qué hacer, solo hacerlo.',
  'Cada tema repasado es un tema que ya no da miedo.',
  'Mañana te alegrarás de lo que hagas hoy.',
  'Concentración de 25 minutos, recompensa de 5. Trato hecho.',
  'Pregunta, responde, comprueba. Repite. Así se aprende.',
  'Ser científica es tener curiosidad. Hoy, curiosidad por este tema.',
  'Lo que no entiendes hoy es justo lo que más vas a aprender.',
  'Despacio también se llega, sobre todo si no te paras.',
  'Hoy toca ser la versión de ti que aprueba con nota. ✨',
  'Empieza por 5 minutos. Casi nunca se quedan en 5.',
  'Hoy no buscas motivación: buscas empezar. La motivación llega sola.',
  'Una página entendida de verdad vale más que diez subrayadas.',
  'Si te bloqueas, cambia de técnica, no de idea: hoy también se estudia.',
  'Tu cerebro no es un disco duro: es un músculo. Hoy toca entrenarlo.',
  'Los genios también releían sus apuntes. Bueno, sus cuadernos.',
  'Agrobacterium tardó millones de años en aprender a transformar plantas. Tú tienes hasta el examen. 🌿',
  'Hoy siembras horas; en junio recoges notas.',
  'Las dudas apuntadas hoy son preguntas resueltas mañana.',
  'Cada vez que recuerdas algo sin mirar, se te queda un poco más fijo.',
  'No pasa nada por ir lenta. Pasa algo si no vas.',
  'Si lo puedes dibujar sin mirar, lo entiendes.',
  'El examen no pregunta cuántas horas estudiaste, sino qué sabes. Hoy, aprende algo.',
  'Hoy, móvil lejos y cabeza cerca.',
  'Primero el café, luego la ciencia. ☕🧬',
  'La constancia es aburrida y funciona. Las dos cosas a la vez.',
  'Cada tarea tachada hoy es un sobre más cerca. 🎴',
  'Tu futura yo, con bata en el laboratorio, te está mirando. Hazla sentir orgullosa.',
  'Un error en el test de hoy es una pregunta que ya no fallarás.',
  'Que hoy cueste no significa que no sirva: suele significar lo contrario.',
  'Repasar no es releer: es intentar recordar y comprobar.',
  'El ADN se replica con un error cada muchos millones de bases. Tú no necesitas tanta precisión: solo constancia.',
  'Respira hondo. Un tema detrás de otro.',
  'Lo que hoy es un lío, en dos semanas será «esto ya lo sé».',
  'Haz hoy lo que dentro de un mes te gustaría haber hecho.',
  'Nadie entiende la fotosíntesis a la primera. Ni la PCR. Ni nada. Por eso se repasa.',
  'Estudiar bien no es estudiar mucho: es estudiar de forma activa.',
  'Termina el día con algo hecho, aunque sea pequeño.',
  'Hoy tu único rival es la versión de ti que no empezó.',
  'Los cromos no se consiguen solos. Las notas tampoco. 😉',
  'Mezcla temas cuando hagas ejercicios: así aprendes también a elegir el método.',
  'Antes de abrir los apuntes, escribe lo que recuerdas. Te sorprenderás.',
  'Hoy importa más terminar que hacerlo perfecto.',
  'Dormir bien también es estudiar: la memoria se consolida mientras duermes.',
  'Un mal día de estudio sigue siendo un día de estudio.',
  'Pregúntate «¿por qué?» una vez más de lo normal. Ahí está la comprensión.',
  'Eres más capaz de lo que crees cuando miras todo el temario de golpe. Mira solo lo de hoy.',
  'Bien hecho por abrir la app. El siguiente paso es la primera tarea.',
  'Las grandes científicas también tuvieron exámenes. Y también los aprobaron.',
  'Pequeñas victorias diarias, gran nota final.',
  'Hoy no es para ser brillante: es para ser constante. Lo brillante viene después.',
  'Lee, cierra, recuerda, comprueba. Cuatro pasos que valen oro.',
  'Si un tema se te resiste, hoy dale más tiempo, no más miedo.',
  'Tu esfuerzo de hoy no se ve todavía, pero está ahí. Como un gen que aún no se expresa.',
  'Cada repaso empuja la curva del olvido un poco más lejos.',
  'Haz que hoy cuente. Aunque sea un poco.',
  'Estás construyendo algo grande, ladrillo a ladrillo. 🧱',
  'Céntrate en la próxima tarea, no en todas.'
];
/** Frase del día: recorre todas en un orden barajado, así que no se repite ninguna hasta que salen todas. */
let ORDER = null;
export function dailyPhrase(date) {
  if (!ORDER) {
    ORDER = PHRASES.map((_, i) => i);
    let h = hashStr('frases');
    for (let i = ORDER.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; const j = h % (i + 1); [ORDER[i], ORDER[j]] = [ORDER[j], ORDER[i]]; }
  }
  const [y, m, d] = String(date).slice(0, 10).split('-').map(Number);
  const n = Math.round(Date.UTC(y, m - 1, d) / 86400000);
  return PHRASES[ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length]];
}
export const PHRASE_COUNT = PHRASES.length;

/** Reto del día, elegido según lo que tienes hoy en la agenda. ctx: { tasks, examTypes:Set, dueTopic, mood } */
export function dailyChallenge(date, ctx = {}) {
  const tasks = ctx.tasks || [];
  const has = f => tasks.some(f);
  const c = [];
  if (has(t => t.phase === 5 || t.phase === 6) || ctx.examTypes?.has('ejercicios')) {
    c.push('Hoy haz dos ejercicios tipo examen sin mirar la solución. ¡Siéntete lista! 💪');
    c.push('Mezcla ejercicios de dos temas distintos en vez de hacerlos por bloques.');
  }
  if (ctx.dueTopic) c.push(`Antes de abrir apuntes, escribe 5 min todo lo que recuerdes de ${q(ctx.dueTopic)}. Luego compruébalo.`);
  if (has(t => t.phase === 1)) c.push('Al terminar cada apartado, explícalo en voz alta como si se lo contaras a alguien de primero.');
  if (has(t => t.phase === 2)) c.push('Haz el esquema de hoy de memoria y solo después ábrelo para corregir.');
  if (has(t => t.phase === 3)) c.push('Hazte 10 flashcards de lo de hoy y repásalas otra vez antes de dormir.');
  if (has(t => t.kind === 'review' || t.kind === 'directed')) c.push('Haz un test de 15 preguntas con Claude y apunta el % de aciertos.');
  if (has(t => t.kind === 'sim')) c.push('Simulacro con el tiempo real, sin apuntes y con el móvil en otra habitación.');
  if (ctx.mood === 'bajo') c.push('Solo un pomodoro de 15 min. Si después quieres seguir, genial; si no, también vale.');
  c.push('Termina la sesión escribiendo 3 preguntas que podrían caer en el examen.');
  c.push('Pregúntate «¿por qué?» tres veces sobre el concepto más importante de hoy.');
  c.push('Primer pomodoro con el móvil fuera de la habitación.');
  return c[hashStr('r' + date) % c.length];
}

/* ------------------------------------------------------- comprensión profunda */
/** Tema que conviene trabajar «solo para entender» hoy: entendimiento medio ≤ 2 en sus últimas sesiones. */
export function deepDayCandidate(rows) {
  // rows: [{ topic, exam, understanding: {avg, n, last}, daysToExam }]
  const c = rows.filter(r => r.understanding && r.understanding.avg <= 2 && r.daysToExam > 1)
    .sort((a, b) => a.understanding.avg - b.understanding.avg || a.daysToExam - b.daysToExam);
  return c[0] || null;
}

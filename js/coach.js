/* Academia · frases del día y prompts para repasar con Claude (recuperación activa). */

/* ---------------------------------------------------------- prompts Claude */
const q = s => `«${s}»`;
/** Prompts listos para copiar y pegar en Claude junto a tus apuntes. Todos te obligan a recordar antes de mirar. */
export const PROMPTS = {
  topicList: ({ subject }) => `Te adjunto el temario o mis apuntes de la asignatura ${q(subject || 'mi asignatura')}.
Necesito la lista de temas para mi app de repasos espaciados.

Devuélveme SOLO estas líneas, una por tema, con este formato exacto (sin encabezados ni explicaciones):
Nombre del tema | dificultad

Reglas:
- dificultad: fácil, media o difícil según la densidad de conceptos, mecanismos y fórmulas. Es una estimación tuya y la puedo cambiar.
- Respeta el orden y los nombres del temario; no inventes temas que no estén.

Ejemplo:
Tema 1. Fotosíntesis | media
Tema 2. Ciclo de Calvin | difícil`,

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
  test15: 'Test de 15 preguntas', map: 'Mapa conceptual de memoria', flash: '20 flashcards', feynman: 'Explicárselo a Claude',
  deep: 'Explicación a fondo', worked: 'Ejercicio modelo', exam: 'Ejercicios tipo examen', topicList: 'Lista de temas'
};
/** Los que tienen sentido en un repaso (recuperar de memoria). */
export const REVIEW_PROMPTS = ['test15', 'flash', 'map', 'feynman'];

/* ------------------------------------------------------- frase del día */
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
  'Cada repaso de hoy es un sobre más cerca. 🎴',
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
  'Bien hecho por abrir la app. El siguiente paso es el primer repaso.',
  'Las grandes científicas también tuvieron exámenes. Y también los aprobaron.',
  'Pequeñas victorias diarias, gran nota final.',
  'Hoy no es para ser brillante: es para ser constante. Lo brillante viene después.',
  'Lee, cierra, recuerda, comprueba. Cuatro pasos que valen oro.',
  'Si un tema se te resiste, hoy dale más tiempo, no más miedo.',
  'Tu esfuerzo de hoy no se ve todavía, pero está ahí. Como un gen que aún no se expresa.',
  'Cada repaso empuja la curva del olvido un poco más lejos.',
  'Haz que hoy cuente. Aunque sea un poco.',
  'Estás construyendo algo grande, ladrillo a ladrillo. 🧱',
  'Céntrate en el próximo repaso, no en todos.'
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

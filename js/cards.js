/* Academia · cromos. Premian la constancia, no la cantidad de tareas:
   uno por cada día en que terminas lo que tocaba y otro por cada 5 h estudiadas.
   Las curiosidades son hechos bien establecidos; si ves alguna que no te cuadra, dímelo. */
import { toDay } from './engine.js';

/** Colecciones de temporada: [mes, día] de inicio y fin (ambos incluidos). */
export const SETS = {
  base: { name: 'Biotecnología', emoji: '🧬' },
  arquitectura: { name: 'Arquitectura', emoji: '🏛️' },
  navidad: { name: 'Especial Navidad', emoji: '🎄', from: [12, 15], to: [1, 7] },
  sanvalentin: { name: 'San Valentín', emoji: '💘', from: [2, 7], to: [2, 15] },
  entroido: { name: 'Entroido', emoji: '🎭', carnaval: true },
  primavera: { name: 'Primavera', emoji: '🌸', from: [3, 20], to: [4, 30] },
  verano: { name: 'Verano', emoji: '☀️', from: [6, 21], to: [9, 15] },
  samain: { name: 'Samaín', emoji: '🎃', from: [10, 20], to: [11, 2] },
  magosto: { name: 'Magosto', emoji: '🌰', from: [11, 3], to: [11, 15] }
};

export const CARDS = [
  // ---- base
  { id: 'dna', set: 'base', emoji: '🧬', name: 'Doble hélice', fact: 'Watson y Crick propusieron el modelo de doble hélice del ADN en 1953, apoyándose en los datos de difracción de rayos X de Rosalind Franklin.' },
  { id: 'pcr', set: 'base', emoji: '🌡️', name: 'PCR', fact: 'Kary Mullis ideó la PCR en 1983 y recibió por ella el Nobel de Química de 1993.' },
  { id: 'taq', set: 'base', emoji: '♨️', name: 'Taq polimerasa', fact: 'Procede de Thermus aquaticus, una bacteria aislada en fuentes termales de Yellowstone: por eso aguanta los ciclos de desnaturalización de la PCR.' },
  { id: 'crispr', set: 'base', emoji: '✂️', name: 'CRISPR-Cas9', fact: 'Emmanuelle Charpentier y Jennifer Doudna recibieron el Nobel de Química de 2020 por desarrollar CRISPR-Cas9 como herramienta de edición genómica.' },
  { id: 'agro', set: 'base', emoji: '🦠', name: 'Agrobacterium', fact: 'Agrobacterium tumefaciens transfiere un fragmento de su plásmido Ti, el T-DNA, al genoma de la planta. Esa capacidad natural es la base de muchas plantas transgénicas.' },
  { id: 'arabidopsis', set: 'base', emoji: '🌱', name: 'Arabidopsis', fact: 'Arabidopsis thaliana fue la primera planta con el genoma secuenciado (publicado en 2000).' },
  { id: 'gfp', set: 'base', emoji: '💚', name: 'GFP', fact: 'La proteína verde fluorescente viene de la medusa Aequorea victoria. Shimomura, Chalfie y Tsien recibieron por ella el Nobel de Química de 2008.' },
  { id: 'restr', set: 'base', emoji: '🔪', name: 'Enzimas de restricción', fact: 'Las bacterias las usan para defenderse de los bacteriófagos. Su descubrimiento se premió con el Nobel de Medicina de 1978 (Arber, Nathans y Smith).' },
  { id: 'insulina', set: 'base', emoji: '💉', name: 'Insulina recombinante', fact: 'Fue la primera proteína humana recombinante aprobada como fármaco (1982), producida en E. coli.' },
  { id: 'totip', set: 'base', emoji: '🧫', name: 'Totipotencia', fact: 'Una célula vegetal puede regenerar una planta entera: es la base del cultivo in vitro y de la regeneración de plantas transformadas.' },
  { id: 'ribo', set: 'base', emoji: '🏭', name: 'Ribosoma', fact: 'Ramakrishnan, Steitz y Yonath recibieron el Nobel de Química de 2009 por resolver la estructura del ribosoma.' },
  { id: 'sanger', set: 'base', emoji: '🔤', name: 'Secuenciación Sanger', fact: 'Frederick Sanger ganó dos Nobel de Química: en 1958 por la secuencia de la insulina y en 1980 por su método de secuenciación de ADN.' },
  { id: 'dolly', set: 'base', emoji: '🐑', name: 'Dolly', fact: 'La oveja Dolly (1996) fue el primer mamífero clonado a partir de una célula de un individuo adulto.' },
  { id: 'mendel', set: 'base', emoji: '🫛', name: 'Mendel', fact: 'Gregor Mendel publicó sus experimentos con guisantes en 1866; su trabajo no se redescubrió hasta 1900.' },
  { id: 'golden', set: 'base', emoji: '🍚', name: 'Arroz dorado', fact: 'Es un arroz modificado para producir β-caroteno (provitamina A) en el endospermo.' },
  { id: 'rubisco', set: 'base', emoji: '🍃', name: 'RuBisCO', fact: 'Fija el CO₂ en el ciclo de Calvin y se considera la proteína más abundante de la Tierra.' },
  { id: 'bt', set: 'base', emoji: '🐛', name: 'Bacillus thuringiensis', fact: 'Produce proteínas Cry tóxicas para larvas de ciertos insectos. Sus genes se usan en los cultivos Bt.' },
  { id: 'southern', set: 'base', emoji: '🧭', name: 'Southern blot', fact: 'Lleva el nombre de Edwin Southern (1975). «Northern» y «western» blot son juegos de palabras a partir de su apellido.' },
  { id: 'okazaki', set: 'base', emoji: '🧩', name: 'Fragmentos de Okazaki', fact: 'Son los trozos cortos de ADN que se sintetizan en la hebra retardada durante la replicación y que luego une la ADN ligasa.' },
  { id: 'peni', set: 'base', emoji: '🍄', name: 'Penicilina', fact: 'Alexander Fleming observó en 1928 que el hongo Penicillium inhibía el crecimiento de Staphylococcus.' },
  // ---- Arquitectura
  { id: 'obradoiro', set: 'arquitectura', emoji: '⛪', name: 'Fachada del Obradoiro', fact: 'La fachada barroca de la Catedral de Santiago es obra de Fernando de Casas Novoa (siglo XVIII) y protege detrás el Pórtico da Gloria, románico.' },
  { id: 'portico', set: 'arquitectura', emoji: '🗿', name: 'Pórtico da Gloria', fact: 'Lo talló el Maestro Mateo. Una inscripción en el dintel lleva la fecha de 1188.' },
  { id: 'gaias', set: 'arquitectura', emoji: '🏔️', name: 'Cidade da Cultura', fact: 'La diseñó el arquitecto estadounidense Peter Eisenman en el monte Gaiás, en Santiago. Sus edificios imitan ondulaciones del terreno.' },
  { id: 'horreo', set: 'arquitectura', emoji: '🌽', name: 'Hórreo', fact: 'Los hórreos gallegos se elevan sobre pies rematados con losas planas («tornarratos») que impiden a los roedores subir al grano.' },
  { id: 'lugo', set: 'arquitectura', emoji: '🧱', name: 'Muralla de Lugo', fact: 'Es una muralla romana del siglo III que conserva todo su perímetro, más de 2 km. Es Patrimonio de la Humanidad desde 2000.' },
  { id: 'hercules', set: 'arquitectura', emoji: '🗼', name: 'Torre de Hércules', fact: 'En A Coruña. Es el único faro de época romana que sigue funcionando, y Patrimonio de la Humanidad desde 2009.' },
  { id: 'sagrada', set: 'arquitectura', emoji: '🏰', name: 'Sagrada Família', fact: 'Las obras empezaron en 1882. Gaudí se hizo cargo un año después y trabajó en ella hasta su muerte, en 1926.' },
  { id: 'alhambra', set: 'arquitectura', emoji: '🕌', name: 'Alhambra', fact: 'Es la ciudad palatina de la dinastía nazarí, en Granada. Sus muros están cubiertos de yeserías con inscripciones en árabe.' },
  { id: 'segovia', set: 'arquitectura', emoji: '🌉', name: 'Acueducto de Segovia', fact: 'Es romano y está hecho con bloques de granito encajados sin argamasa.' },
  { id: 'guggen', set: 'arquitectura', emoji: '🐟', name: 'Guggenheim Bilbao', fact: 'Es obra de Frank Gehry, se inauguró en 1997 y está revestido de placas de titanio.' },
  { id: 'panteon', set: 'arquitectura', emoji: '🔘', name: 'Panteón de Roma', fact: 'Su cúpula sigue siendo la mayor del mundo hecha de hormigón sin armar. Arriba tiene un óculo abierto de unos 9 m.' },
  { id: 'coliseo', set: 'arquitectura', emoji: '🏟️', name: 'Coliseo', fact: 'Este anfiteatro de Roma se inauguró en el año 80 d. C., bajo el emperador Tito.' },
  { id: 'partenon', set: 'arquitectura', emoji: '🏛️', name: 'Partenón', fact: 'Es un templo dedicado a Atenea en la Acrópolis de Atenas, del siglo V a. C.' },
  { id: 'piramide', set: 'arquitectura', emoji: '🔺', name: 'Gran Pirámide de Guiza', fact: 'Fue la construcción humana más alta durante más de 3800 años.' },
  { id: 'santasofia', set: 'arquitectura', emoji: '🕍', name: 'Santa Sofía', fact: 'Se terminó en el año 537, bajo Justiniano. Su cúpula se apoya sobre una corona de ventanas que la hace parecer flotar.' },
  { id: 'tajmahal', set: 'arquitectura', emoji: '🤍', name: 'Taj Mahal', fact: 'Es el mausoleo que el emperador mogol Shah Jahan mandó construir para su esposa, Mumtaz Mahal.' },
  { id: 'eiffel', set: 'arquitectura', emoji: '🗼', name: 'Torre Eiffel', fact: 'Se construyó para la Exposición Universal de París de 1889.' },
  { id: 'sidney', set: 'arquitectura', emoji: '🎶', name: 'Ópera de Sídney', fact: 'Es un proyecto del arquitecto danés Jørn Utzon y Patrimonio de la Humanidad desde 2007.' },
  { id: 'fallingwater', set: 'arquitectura', emoji: '💧', name: 'Casa de la Cascada', fact: 'Frank Lloyd Wright la construyó en los años 30 sobre una cascada, en Pensilvania.' },
  { id: 'eastgate', set: 'arquitectura', emoji: '🐜', name: 'Eastgate Centre', fact: 'Este edificio de Harare (Zimbabue), de Mick Pearce, se ventila imitando los termiteros: un ejemplo de biomimética.' },
  // ---- Navidad
  { id: 'pascua', set: 'navidad', emoji: '🌺', name: 'Flor de Pascua', fact: 'En Euphorbia pulcherrima lo rojo no son pétalos sino brácteas, hojas modificadas. Las flores son las estructuras amarillas pequeñas del centro (ciatios).' },
  { id: 'muerdago', set: 'navidad', emoji: '🌿', name: 'Muérdago', fact: 'Viscum album es hemiparásito: hace la fotosíntesis, pero toma agua y sales minerales del árbol huésped con haustorios.' },
  { id: 'abeto', set: 'navidad', emoji: '🎄', name: 'Abeto', fact: 'Los abetos son gimnospermas: sus semillas no quedan encerradas en un ovario, sino expuestas en las escamas de las piñas.' },
  { id: 'acebo', set: 'navidad', emoji: '🔴', name: 'Acebo', fact: 'Ilex aquifolium es una especie dioica: solo los pies femeninos dan las bayas rojas.' },
  { id: 'canela', set: 'navidad', emoji: '🪵', name: 'Canela', fact: 'La canela es la corteza interna de árboles del género Cinnamomum.' },
  { id: 'reno', set: 'navidad', emoji: '🦌', name: 'Reno', fact: 'El reno es el único cérvido en el que las hembras también desarrollan cuernas de forma habitual.' },
  // ---- San Valentín
  { id: 'rosa', set: 'sanvalentin', emoji: '🌹', name: 'Rosa', fact: 'La rosa es de la familia Rosaceae, igual que el manzano, el fresal y el almendro.' },
  { id: 'oxitocina', set: 'sanvalentin', emoji: '🫶', name: 'Oxitocina', fact: 'Es un péptido de 9 aminoácidos que se sintetiza en el hipotálamo y se libera desde la neurohipófisis.' },
  // ---- Entroido
  { id: 'camaleon', set: 'entroido', emoji: '🦎', name: 'Camaleón', fact: 'Los camaleones cambian de color reorganizando nanocristales de guanina en unas células de la piel llamadas iridóforos.' },
  { id: 'pulpo', set: 'entroido', emoji: '🐙', name: 'Pulpo', fact: 'El pulpo tiene tres corazones y la sangre azul, porque transporta el oxígeno con hemocianina, que contiene cobre.' },
  { id: 'pavo', set: 'entroido', emoji: '🦚', name: 'Pavo real', fact: 'Los colores de sus plumas son estructurales: salen de la interferencia de la luz en microestructuras, no de pigmentos.' },
  // ---- Primavera
  { id: 'ft', set: 'primavera', emoji: '🌼', name: 'Florígeno', fact: 'Muchas plantas florecen según la duración del día. Parte de la señal es la proteína FT, que viaja desde la hoja hasta el meristemo apical.' },
  { id: 'abeja', set: 'primavera', emoji: '🐝', name: 'Abeja', fact: 'Las abejas ven en el ultravioleta, y muchas flores tienen guías de néctar que solo se ven en UV.' },
  // ---- Verano
  { id: 'c4', set: 'verano', emoji: '🌽', name: 'Maíz C4', fact: 'El maíz es una planta C4: concentra CO₂ alrededor de la RuBisCO y así reduce la fotorrespiración en climas cálidos.' },
  { id: 'tardi', set: 'verano', emoji: '🐻', name: 'Tardígrado', fact: 'Los tardígrados sobreviven a la desecación entrando en criptobiosis, en un estado contraído llamado «tun».' },
  // ---- Samaín
  { id: 'calabaza', set: 'samain', emoji: '🎃', name: 'Calabaza', fact: 'Cucurbita es un género americano: las calabazas llegaron a Europa después de 1492.' },
  { id: 'murcielago', set: 'samain', emoji: '🦇', name: 'Murciélago', fact: 'Los murciélagos son los únicos mamíferos capaces de volar de forma activa.' },
  { id: 'luci', set: 'samain', emoji: '✨', name: 'Luciferasa', fact: 'Las luciérnagas producen luz con la enzima luciferasa, que oxida la luciferina gastando ATP. Se usa como gen indicador en el laboratorio.' },
  // ---- Magosto
  { id: 'castana', set: 'magosto', emoji: '🌰', name: 'Castaño', fact: 'Las castañas de Castanea sativa maduran dentro de una cúpula espinosa, el erizo.' }
];
export const cardOf = id => CARDS.find(c => c.id === id) || null;
/** Colecciones de todo el año (sin temporada). */
export const isPermanent = k => !!SETS[k] && !SETS[k].from && !SETS[k].carnaval;

/** Martes de Carnaval = Pascua − 47 días (algoritmo de Meeus/Jones/Butcher para el calendario gregoriano). */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}
export function activeSets(iso) {
  const [y, mo, d] = iso.split('-').map(Number), md = mo * 100 + d, out = [];
  for (const [k, s] of Object.entries(SETS)) {
    if (s.carnaval) { const t = toDay(easter(y)) - 47, n = toDay(iso); if (n >= t - 10 && n <= t + 1) out.push(k); continue; }
    if (!s.from) continue;
    const a = s.from[0] * 100 + s.from[1], b = s.to[0] * 100 + s.to[1];
    if (a <= b ? md >= a && md <= b : md >= a || md <= b) out.push(k);
  }
  return out;
}

export const emptyCards = () => ({ owned: {}, days: {}, hours: 0, last: null });
export function normCards(c) {
  const out = emptyCards();
  if (!c || typeof c !== 'object') return out;
  for (const [k, v] of Object.entries(c.owned || {})) if (cardOf(k) && v && typeof v === 'object') out.owned[k] = { n: Math.max(1, Math.round(Number(v.n) || 1)), date: String(v.date || '').slice(0, 10) };
  for (const [k, v] of Object.entries(c.days || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v) out.days[k] = true;
  out.hours = Math.max(0, Math.round(Number(c.hours) || 0));
  out.last = cardOf(c.last) ? c.last : null;
  return out;
}

/** Elige un cromo: si hay colección de temporada activa, sale de ahí con prioridad;
    siempre se prefieren los que aún no tienes. Determinista con `seed` (para las pruebas). */
export function draw(cards, iso, seed = Math.random()) {
  const seas = activeSets(iso);
  const pools = [];
  const missing = c => !cards.owned[c.id];
  const seasonal = CARDS.filter(c => seas.includes(c.set)), perm = CARDS.filter(c => isPermanent(c.set));
  if (seasonal.some(missing)) pools.push(seasonal.filter(missing));
  if (perm.some(missing)) pools.push(perm.filter(missing));
  pools.push(seasonal.length ? seasonal : perm); // todo completo: repetido
  // de temporada el 60 % de las veces si quedan de ambas
  const pool = pools.length > 2 && seed >= 0.6 ? pools[1] : pools[0];
  return pool[Math.floor((seed * 997) % 1 * pool.length)];
}
function give(cards, card, iso) {
  const o = cards.owned[card.id];
  cards.owned[card.id] = o ? { n: o.n + 1, date: o.date } : { n: 1, date: iso };
  cards.last = card.id;
  return { card, dup: !!o };
}
/**
 * Comprueba los premios pendientes y los da. `dayDone` = hoy has terminado todo lo que tocaba
 * (y había algo), `totalMin` = minutos estudiados en total. Devuelve los cromos nuevos.
 */
export function award(cards, { iso, dayDone, totalMin }, rnd = Math.random) {
  const got = [];
  if (dayDone && !cards.days[iso]) { cards.days[iso] = true; got.push(give(cards, draw(cards, iso, rnd()), iso)); }
  const h5 = Math.floor((totalMin || 0) / 300);
  while (cards.hours < h5) { cards.hours++; got.push(give(cards, draw(cards, iso, rnd()), iso)); }
  return got;
}
export const ownedCount = cards => Object.keys(cards.owned).length;

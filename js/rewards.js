/* Academia · Biocromos: el minijuego de recompensas.
   - Completar todas las tareas del día → abres un sobre con un cromo común (a veces, raro).
   - Cada 7 días completos seguidos → un cromo raro.
   - Superar la nota objetivo de un examen o de una asignatura → un cromo legendario y tu premio.
   Código puro: decide qué se gana; la app lo muestra. */

export const RARITY = { comun: 'Común', rara: 'Rara', legendaria: 'Legendaria' };

export const CARDS = [
  // comunes
  { id: 'arabidopsis', r: 'comun', e: '🌱', name: 'Arabidopsis thaliana', fact: 'La planta modelo por excelencia: ciclo corto y genoma pequeño. Fue el primer genoma vegetal secuenciado (2000).' },
  { id: 'ecoli', r: 'comun', e: '🦠', name: 'Escherichia coli', fact: 'Bacteria modelo y fábrica de proteínas: la insulina humana recombinante producida en E. coli se aprobó en 1982.' },
  { id: 'levadura', r: 'comun', e: '🍞', name: 'Saccharomyces cerevisiae', fact: 'La levadura del pan y la cerveza fue el primer eucariota con el genoma secuenciado completo (1996).' },
  { id: 'agro', r: 'comun', e: '🧫', name: 'Agrobacterium tumefaciens', fact: 'Transfiere el T-DNA de su plásmido Ti al genoma de la planta. La biotecnología vegetal lo convirtió en herramienta para transformar plantas.' },
  { id: 'plasmido', r: 'comun', e: '⭕', name: 'Plásmido', fact: 'ADN circular extracromosómico que se replica de forma independiente. Base de los vectores de clonación.' },
  { id: 'ecori', r: 'comun', e: '✂️', name: 'EcoRI', fact: 'Enzima de restricción que corta en la secuencia palindrómica GAATTC y deja extremos cohesivos.' },
  { id: 'pcr', r: 'comun', e: '🔁', name: 'PCR', fact: 'Amplifica un fragmento de ADN por ciclos de desnaturalización, hibridación y extensión. Kary Mullis, Nobel de Química 1993.' },
  { id: 'gfp', r: 'comun', e: '💚', name: 'GFP', fact: 'Proteína verde fluorescente de la medusa Aequorea victoria. Nobel de Química 2008 (Shimomura, Chalfie y Tsien).' },
  { id: 'ribosoma', r: 'comun', e: '🧶', name: 'Ribosoma', fact: 'Traduce el ARNm a proteína. Su estructura atómica dio el Nobel de Química 2009 (Ramakrishnan, Steitz y Yonath).' },
  { id: 'cloroplasto', r: 'comun', e: '🍃', name: 'Cloroplasto', fact: 'Procede de una cianobacteria por endosimbiosis y conserva su propio genoma.' },
  { id: 'rubisco', r: 'comun', e: '🌬️', name: 'Rubisco', fact: 'Fija el CO₂ en el ciclo de Calvin. Suele considerarse la proteína más abundante de la Tierra.' },
  { id: 'callo', r: 'comun', e: '🌿', name: 'Callo vegetal', fact: 'Masa de células indiferenciadas. Con mucha auxina respecto a citoquinina forma raíces; con poca, brotes (Skoog y Miller).' },
  { id: 'elegans', r: 'comun', e: '🪱', name: 'Caenorhabditis elegans', fact: 'Gusano modelo con un linaje celular conocido célula a célula: 959 células somáticas en el hermafrodita adulto.' },
  { id: 'drosophila', r: 'comun', e: '🪰', name: 'Drosophila melanogaster', fact: 'Con ella Thomas H. Morgan mostró que los genes están en los cromosomas. Nobel de Medicina 1933.' },
  { id: 'arni', r: 'comun', e: '🔇', name: 'ARN de interferencia', fact: 'El ARN de doble cadena silencia genes de forma específica. Fire y Mello lo descubrieron en C. elegans: Nobel 2006.' },
  { id: 'sanger', r: 'comun', e: '📜', name: 'Secuenciación Sanger', fact: 'Usa didesoxinucleótidos que terminan la síntesis de la cadena. Frederick Sanger, 1977.' },
  { id: 'western', r: 'comun', e: '🧪', name: 'Western blot', fact: 'Separa proteínas por electroforesis, las transfiere a una membrana y las detecta con anticuerpos.' },
  { id: 'masas', r: 'comun', e: '⚖️', name: 'Espectrometría de masas', fact: 'Mide la relación masa/carga de iones. Es la base de la identificación de proteínas en proteómica.' },
  // raras
  { id: 'crispr', r: 'rara', e: '🧬', name: 'CRISPR-Cas9', fact: 'Un sistema inmune bacteriano convertido en editor de genomas. Charpentier y Doudna, Nobel de Química 2020.' },
  { id: 'arroz', r: 'rara', e: '🍚', name: 'Arroz dorado', fact: 'Arroz modificado para producir β-caroteno (provitamina A) en el endospermo.' },
  { id: 'ips', r: 'rara', e: '🔮', name: 'Células iPS', fact: 'Células adultas reprogramadas a pluripotentes con cuatro factores (Oct4, Sox2, Klf4 y c-Myc). Yamanaka, Nobel 2012.' },
  { id: 'alphafold', r: 'rara', e: '🧩', name: 'AlphaFold', fact: 'Predice la estructura 3D de proteínas a partir de su secuencia. Hassabis y Jumper, Nobel de Química 2024, junto a Baker.' },
  { id: 'genoma', r: 'rara', e: '🗺️', name: 'Genoma humano', fact: 'Borrador en 2001 y versión «completa» en 2003. La secuencia de extremo a extremo (T2T) llegó en 2022.' },
  { id: 'dolly', r: 'rara', e: '🐑', name: 'Dolly', fact: 'Primer mamífero clonado a partir de una célula adulta por transferencia nuclear (1996).' },
  { id: 'taq', r: 'rara', e: '♨️', name: 'Taq polimerasa', fact: 'ADN polimerasa termoestable de Thermus aquaticus, aislada de fuentes termales de Yellowstone. Hizo práctica la PCR.' },
  // legendarias
  { id: 'helice', r: 'legendaria', e: '🌀', name: 'La doble hélice', fact: 'Watson y Crick (1953) propusieron el modelo apoyándose en la difracción de rayos X de Rosalind Franklin, como la «Foto 51».' },
  { id: 'mendel', r: 'legendaria', e: '🫛', name: 'Gregor Mendel', fact: 'Con sus cruces de guisantes formuló las leyes de la herencia, publicadas en 1866.' },
  { id: 'mcclintock', r: 'legendaria', e: '🌽', name: 'Barbara McClintock', fact: 'Descubrió los elementos transponibles estudiando el maíz. Nobel de Medicina 1983.' },
  { id: 'arnm', r: 'legendaria', e: '💉', name: 'Vacunas de ARNm', fact: 'Los nucleósidos modificados evitan que el ARNm dispare la inflamación. Karikó y Weissman, Nobel de Medicina 2023.' },
  { id: 'borlaug', r: 'legendaria', e: '🌾', name: 'Norman Borlaug', fact: 'Sus trigos semienanos impulsaron la Revolución Verde. Nobel de la Paz 1970.' }
];
export const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

export function emptyRewards() { return { days: {}, cards: {}, exams: {}, subjects: {}, streaks: {} }; }

function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Elige un cromo de la rareza pedida, priorizando los que aún no tienes; determinista por semilla. */
export function pickCard(rw, rarity, seed) {
  const order = rarity === 'legendaria' ? ['legendaria', 'rara', 'comun'] : rarity === 'rara' ? ['rara', 'legendaria', 'comun'] : ['comun', 'rara', 'legendaria'];
  for (const r of order) {
    const pool = CARDS.filter(c => c.r === r && !rw.cards[c.id]);
    if (pool.length) return pool[hash(seed) % pool.length];
  }
  const pool = CARDS.filter(c => c.r === rarity);       // álbum completo: repetido
  return pool[hash(seed) % pool.length];
}

function grant(rw, card, date, why) {
  const cur = rw.cards[card.id];
  if (cur) cur.n = (cur.n || 1) + 1; else rw.cards[card.id] = { date, why, n: 1 };
  return { card, why, dup: !!cur };
}

/** ¿Está el día completo? Al menos una tarea o sesión hecha, ninguna saltada y nada pendiente ese día. */
export function dayComplete(log, pendingTasks, date) {
  const logs = log.filter(l => l.date === date);
  if (!logs.some(l => l.status !== 'skipped' && (l.minutes || 0) > 0)) return false;
  if (logs.some(l => l.status === 'skipped')) return false;
  return pendingTasks === 0;
}

export function streakOf(rw, today, addDays) {
  let n = 0, d = today;
  while (rw.days[d]) { n++; d = addDays(d, -1); }
  return n;
}

/**
 * Revisa qué se ha ganado. Modifica `rw` y devuelve la lista de premios nuevos.
 * ctx: { today, log, pendingToday, addDays, exams: [{id, subject, target, grade, reward}], subjects: [{id, name, reached, reward}] }
 */
export function checkRewards(rw, ctx) {
  const out = [];
  const { today } = ctx;
  if (!rw.days[today] && dayComplete(ctx.log, ctx.pendingToday, today)) {
    const st = streakOf(rw, ctx.addDays(today, -1), ctx.addDays) + 1;
    const lucky = hash('suerte' + today) % 100 < 12;   // 12 % de sobres traen una rara
    const g = grant(rw, pickCard(rw, lucky ? 'rara' : 'comun', 'dia' + today), today, 'day');
    rw.days[today] = g.card.id;
    out.push({ ...g, kind: 'day', streak: st });
    if (st % 7 === 0 && !rw.streaks[today]) {
      const g2 = grant(rw, pickCard(rw, 'rara', 'racha' + today), today, 'streak');
      rw.streaks[today] = g2.card.id;
      out.push({ ...g2, kind: 'streak', streak: st });
    }
  }
  for (const e of ctx.exams || []) {
    if (rw.exams[e.id] || e.grade == null || e.target == null || e.grade < e.target - 1e-9) continue;
    const g = grant(rw, pickCard(rw, 'legendaria', 'examen' + e.id), today, 'exam');
    rw.exams[e.id] = g.card.id;
    out.push({ ...g, kind: 'exam', label: e.subject, grade: e.grade, target: e.target, reward: e.reward || '' });
  }
  for (const s of ctx.subjects || []) {
    if (rw.subjects[s.id] || !s.reached) continue;
    const g = grant(rw, pickCard(rw, 'legendaria', 'asig' + s.id), today, 'subject');
    rw.subjects[s.id] = g.card.id;
    out.push({ ...g, kind: 'subject', label: s.name, grade: s.grade, target: s.target, reward: s.reward || '' });
  }
  return out;
}

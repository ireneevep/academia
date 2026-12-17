/* Academia · notas de una asignatura.
   Código puro: recibe la ficha de notas y devuelve la nota final o provisional y lo que te falta.

   Modelo: la asignatura tiene apartados de evaluación (continua, prácticas, examen…) con su
   porcentaje. Cada apartado tiene notas (trabajos, parciales, final…) con un peso relativo
   dentro del apartado. Una nota sin valor es una prueba que aún no se ha hecho.
   Peso efectivo de una nota = % del apartado × peso de la nota ÷ suma de pesos del apartado.
   Un apartado sin ninguna nota cuenta entero como pendiente. */

export const DEFAULT_COMPONENTS = [
  { name: 'Evaluación continua', weight: 20 },
  { name: 'Prácticas', weight: 20 },
  { name: 'Examen final', weight: 60 }
];

const num = x => (x === '' || x == null || !Number.isFinite(Number(x)) ? null : Number(x));

export function emptyGrades(target = 7) {
  let k = 0;
  return { target, components: DEFAULT_COMPONENTS.map(c => ({ id: 'gc' + (++k), name: c.name, weight: c.weight, min: null })), items: [] };
}

/** Calcula la situación de la asignatura. Notas en escala 0–10, porcentajes en 0–100. */
export function computeGrades(g) {
  const comps = (g?.components || []).map(c => ({ ...c, weight: Math.max(0, num(c.weight) ?? 0), min: num(c.min) }));
  const items = g?.items || [];
  const weightSum = comps.reduce((t, c) => t + c.weight, 0);
  let secured = 0, gradedW = 0, pendingW = 0;
  const out = comps.map(c => {
    const its = items.filter(i => i.compId === c.id).map(i => ({ ...i, grade: num(i.grade), weight: Math.max(0, num(i.weight) ?? 1) }));
    const W = its.reduce((t, i) => t + i.weight, 0);
    let cGradedW = 0, cPoints = 0;
    if (!its.length || W === 0) pendingW += c.weight;
    else for (const i of its) {
      const ew = c.weight * i.weight / W;
      if (i.grade == null) pendingW += ew;
      else { cGradedW += ew; cPoints += ew * i.grade; }
    }
    secured += cPoints / 100; gradedW += cGradedW;
    const done = its.length > 0 && W > 0 && its.every(i => i.grade != null || i.weight === 0);
    const avg = cGradedW > 0 ? cPoints / cGradedW : null;           // media de lo calificado del apartado
    const belowMin = done && c.min != null && avg != null && avg < c.min - 1e-9;
    return { ...c, items: its, avg, done, gradedWeight: cGradedW, belowMin };
  });
  const finished = pendingW < 1e-9 && gradedW > 0;
  const provisional = gradedW > 0 ? secured / (gradedW / 100) : null;
  const target = num(g?.target);
  const maxPossible = secured + pendingW / 10;
  let needed = null;
  if (!finished && pendingW > 0 && target != null) needed = (target - secured) / (pendingW / 100);
  const passNeeded = !finished && pendingW > 0 ? (5 - secured) / (pendingW / 100) : null;
  return {
    components: out, weightSum, secured, gradedWeight: gradedW, pendingWeight: pendingW,
    finished, final: finished ? secured : null, provisional, maxPossible, needed, passNeeded,
    belowMin: out.filter(c => c.belowMin), target,
    reachedTarget: finished && target != null && secured >= target - 1e-9 && !out.some(c => c.belowMin)
  };
}

/** Redondeo a dos decimales sin arrastrar errores de coma flotante. */
export const r2 = x => Math.round(x * 100 + 1e-9) / 100;

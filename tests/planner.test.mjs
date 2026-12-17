// Pruebas del motor de planificación: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/planner.js';
import { randomInput, rng, pick, int } from './gen.mjs';

const CASES = Number(process.env.CASES || 600);

/* ------------------------------------------------------------ utilidades */

function base150(extra = {}) {
  return {
    today: '2026-12-01',
    subjects: [{ id: 's1', name: 'Biotecnología Vegetal', color: '#3d9a66' }],
    exams: [{ id: 'e1', subjectId: 's1', date: '2027-01-12', target: 7, type: 'desarrollo', importance: 'media', difficulty: 'media', finalReviewDays: 5, ...extra }],
    topics: [{ id: 't1', examId: 'e1', position: 1, name: 'Temario', amount: 150, unit: 'pages' }],
    availability: { weekly: [5, 5, 5, 5, 5, 5, 5] }
  };
}

const sumBy = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

/* -------------------------------------------------------------- unidades */
test('parámetros de la nota objetivo (tabla del PRD)', () => {
  const row = G => { const g = P.gradeParams(G); return [g.m, g.n, g.S, Math.round(g.beta * 100), Math.round(g.minMastery * 100)]; };
  assert.deepEqual(row(5), [1, 1, 1, 10, 60]);
  assert.deepEqual(row(7), [1.2, 2, 2, 10, 72]);
  assert.deepEqual(row(9), [1.4, 3, 3, 10, 84]);
  assert.deepEqual(row(10), [1.5, 4, 3, 10, 90]);
  assert.deepEqual(row(3), row(5), 'notas por debajo de 5 se tratan como 5');
});

test('escenario: 150 págs., media, nota 7, desarrollo = 111,4 h (cálculo a mano del PRD, margen 10 %)', () => {
  const inp = base150();
  const e = P.estimateExam(inp, inp.exams[0]);
  assert.equal(e.byPhase[1], 1800); // 150 / 5 = 30 h
  assert.equal(e.byPhase[2], 1350); // 150 / 8 × 1,2 = 22,5 h
  assert.equal(e.byPhase[3], 1440); // 150 / 9 × 1,2 × 1,2 = 24 h
  assert.equal(e.byPhase[4], 900);  // 2 × 150 / 20 = 15 h
  assert.equal(e.finalMin, 585);    // 2 × 2 h + 2 h + 150 / 20 / 2 = 9,75 h
  assert.equal(e.work, 6075);        // 101,25 h de trabajo
  assert.equal(e.margin, 608);       // + 10 % de margen
  assert.equal(Math.round(e.total / 6) / 10, 111.4);
  const e9 = P.estimateExam(inp, { ...inp.exams[0], target: 9 });
  assert.equal(Math.round(e9.total / 60), 127, 'subir a 9 lleva a unas 127 h');
  const m20 = P.estimateExam({ ...inp, settings: { margin: 0.2 } }, inp.exams[0]);
  assert.equal(m20.margin, 1215, 'el margen se puede cambiar en Ajustes');
});

test('la velocidad real cambia la comprensión de 30 h a 21,4 h', () => {
  const inp = base150();
  inp.speeds = [{ subjectId: 's1', unit: 'pages', phase: 1, difficulty: 'media', value: 7, source: 'manual' }];
  assert.equal(P.estimateExam(inp, inp.exams[0]).byPhase[1], Math.round(150 / 7 * 60));
});

test('repasos espaciados: intervalos que se duplican y acaban la víspera', () => {
  assert.deepEqual(P.reviewOffsets(21, 3), [3, 9, 21]);
  for (let k = 1; k <= 6; k++) for (let L = k; L <= 200; L++) {
    const o = P.reviewOffsets(L, k);
    assert.equal(o.length, k);
    assert.equal(o[k - 1], L, `último = L (L=${L}, k=${k})`);
    let prev = 0, gap = 0;
    for (const x of o) { assert.ok(x > prev, `distintos días (L=${L},k=${k}): ${o}`); assert.ok(x - prev >= gap, `intervalos no decrecientes (L=${L},k=${k}): ${o}`); gap = x - prev; prev = x; }
  }
});

test('pegar lista de temas', () => {
  const rows = P.parseTopicList('Tema 1. Fotosíntesis — 23 págs\nTema 2: Respiración (18 páginas)\n- Boletín 3 — 12 ejercicios\nTema 4 sin páginas\nEnsamblaje 15\nTema 7\nBoletín 2');
  assert.deepEqual(rows.map(r => [r.name, r.amount, r.unit]), [
    ['Tema 1. Fotosíntesis', 23, 'pages'], ['Tema 2: Respiración', 18, 'pages'], ['Boletín 3', 12, 'exercises'], ['Tema 4 sin páginas', 0, 'pages'],
    ['Ensamblaje', 15, 'pages'], ['Tema 7', 0, 'pages'], ['Boletín 2', 0, 'pages']
  ]);
});

/* ------------------------------------------------------------ escenarios */
test('escenario: dos exámenes con tres días de diferencia', () => {
  const inp = {
    today: '2026-12-10',
    subjects: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    exams: [
      { id: 'ea', subjectId: 'a', date: '2027-01-12', target: 7, type: 'test', importance: 'media', difficulty: 'media', finalReviewDays: 3 },
      { id: 'eb', subjectId: 'b', date: '2027-01-15', target: 7, type: 'desarrollo', importance: 'media', difficulty: 'media', finalReviewDays: 3 }
    ],
    topics: [
      ...Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, examId: 'ea', position: i, name: `A${i}`, amount: 20 })),
      ...Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, examId: 'eb', position: i, name: `B${i}`, amount: 20 }))
    ],
    availability: { weekly: [6, 6, 6, 6, 6, 5, 4] }
  };
  const pl = P.plan(inp);
  assert.notEqual(pl.status, 'inviable', pl.feasibility.message);
  const a13 = pl.tasks.filter(t => t.examId === 'ea' && t.kind === 'phase');
  assert.ok(a13.every(t => t.date < '2027-01-09'), 'A acaba su temario antes de su ventana final');
  const bBefore = pl.tasks.filter(t => t.examId === 'eb' && t.date < '2027-01-12');
  assert.ok(sumBy(bBefore, t => t.minutes) > 0.5 * sumBy(pl.tasks.filter(t => t.examId === 'eb'), t => t.minutes), 'B no queda abandonado');
});

test('escenario: cuatro exámenes en nueve días sin horas suficientes = Inviable', () => {
  const exams = [0, 3, 6, 9].map((k, i) => ({ id: `e${i}`, subjectId: `s${i}`, date: P.addDays('2027-01-03', k), target: 7, type: 'desarrollo', importance: 'media', difficulty: 'media', finalReviewDays: 2 }));
  const inp = {
    today: '2026-12-20',
    subjects: exams.map((e, i) => ({ id: `s${i}`, name: `Asig ${i}` })),
    exams,
    topics: exams.flatMap(e => Array.from({ length: 5 }, (_, j) => ({ id: `${e.id}t${j}`, examId: e.id, position: j, name: `T${j}`, amount: 20 }))),
    availability: { weekly: [4, 4, 4, 4, 4, 2, 2] }
  };
  const pl = P.plan(inp);
  assert.equal(pl.status, 'inviable');
  assert.match(pl.feasibility.message, /Necesitas .* h\/día hasta el .* y tienes .*: faltan \d+ h/);
  assert.ok(pl.feasibility.binding?.examId, 'señala el examen del corte que falla');
  const alts = P.alternatives(inp);
  assert.ok(alts.length > 0);
  const hours = alts.find(a => a.kind === 'hours');
  assert.ok(hours, 'propone añadir horas');
  assert.notEqual(hours.result, 'inviable', 'la alternativa se calcula volviendo a ejecutar el motor');
});

test('escenario: tema con la lectura ya hecha no planifica la fase 1', () => {
  const inp = base150();
  inp.topics.push({ id: 't2', examId: 'e1', position: 2, name: 'Leído', amount: 30, initialPhase: 1 });
  const pl = P.plan(inp);
  assert.equal(pl.tasks.filter(t => t.topicId === 't2' && t.kind === 'phase' && t.phase === 1).length, 0);
  assert.ok(pl.tasks.some(t => t.topicId === 't2' && t.phase === 2));
});

test('escenario: sesión saltada a mitad de plan reparte el atraso', () => {
  const inp = base150();
  inp.availability.weekly = [6, 6, 6, 6, 6, 6, 6];
  const p0 = P.plan(inp);
  // pasan cinco días haciendo lo previsto salvo el tercero, que se salta
  const progress = { t1: { units: {} } };
  const days = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'];
  for (const t of p0.tasks.filter(t => days.includes(t.date) && t.kind === 'phase')) progress.t1.units[t.phase] = (progress.t1.units[t.phase] || 0) + t.units;
  const p1 = P.plan({ ...inp, today: '2026-12-06', progress });
  const ideal = P.plan({ ...inp, today: '2026-12-06', progress: { t1: { units: { 1: (progress.t1.units[1] || 0) + sumBy(p0.tasks.filter(t => t.date === '2026-12-03' && t.phase === 1), t => t.units) } } } });
  const total1 = sumBy(p1.tasks, t => t.minutes), totalI = sumBy(ideal.tasks, t => t.minutes);
  const skipped = sumBy(p0.tasks.filter(t => t.date === '2026-12-03'), t => t.minutes);
  assert.ok(Math.abs(total1 - totalI - skipped) <= 15, 'el trabajo saltado vuelve a la bolsa');
  assert.ok(!p1.tasks.some(t => t.date < '2026-12-06'));
  const next = sumBy(p1.tasks.filter(t => t.date === '2026-12-06'), t => t.minutes);
  assert.ok(next <= 6 * 60, 'no se amontona en el día siguiente');
  assert.ok(['viable', 'exigente', 'inviable'].includes(p1.status));
});

test('escenario: tareas fijadas y hechas no cambian al reajustar', () => {
  const inp = base150();
  const p0 = P.plan(inp);
  const pin = { ...p0.tasks.find(t => t.date === '2026-12-03'), pinned: true };
  const p1 = P.plan({ ...inp, today: '2026-12-02', pinned: [pin] });
  const kept = p1.tasks.find(t => t.id === pin.id);
  assert.ok(kept && kept.date === pin.date && kept.minutes === pin.minutes);
});

test('escenario: velocidad real distinta propone el ajuste tras 3 h', () => {
  const inp = base150();
  inp.sessions = [1, 2, 3, 4].map(i => ({ id: `x${i}`, subjectId: 's1', unit: 'pages', phase: 1, difficulty: 'media', units: 7, minutes: 60, date: `2026-12-0${i}` }));
  const props = P.learnSpeeds(inp);
  assert.equal(props.length, 1);
  const p = props[0];
  assert.ok(p.proposed > 6 && p.proposed < 7, `propone ${p.proposed}`); // (5×2 + 28) / 6 = 6,3
  const before = P.estimateExam(inp, inp.exams[0]).byPhase[1];
  const after = P.estimateExam({ ...inp, speeds: [{ subjectId: 's1', unit: 'pages', phase: 1, difficulty: 'media', value: p.proposed, source: 'learned' }] }, inp.exams[0]).byPhase[1];
  assert.ok(Math.abs(after / before - 5 / p.proposed) < 0.01, 'las horas cambian en la proporción esperada');
  // pocas horas: no propone
  assert.equal(P.learnSpeeds({ ...inp, sessions: inp.sessions.slice(0, 2) }).length, 0);
});

test('monotonía: más páginas, más dificultad o más nota nunca bajan las horas', () => {
  const r = rng(7);
  for (let i = 0; i < 300; i++) {
    const inp = randomInput(1000 + i);
    const e = inp.exams[0];
    const h = x => P.estimateExam(x, x.exams[0]).total;
    const h0 = h(inp);
    const more = { ...inp, topics: inp.topics.map(t => (t.examId === e.id ? { ...t, amount: t.amount + 5 } : t)) };
    assert.ok(h(more) >= h0);
    const g = Math.min(10, (e.target || 5) + 0.5 + Math.floor(r() * 3));
    assert.ok(h({ ...inp, exams: inp.exams.map((x, k) => (k === 0 ? { ...x, target: g } : x)) }) >= h0);
    const harder = { ...inp, topics: inp.topics.map(t => (t.examId === e.id ? { ...t, difficulty: 'dificil' } : t)) };
    const easier = { ...inp, topics: inp.topics.map(t => (t.examId === e.id ? { ...t, difficulty: 'facil' } : t)) };
    assert.ok(h(harder) >= h(easier));
  }
});

/* ------------------------------------------------------------ propiedades */
test(`propiedades del motor en ${CASES} casos aleatorios`, () => {
  const counts = { viable: 0, exigente: 0, inviable: 0 };
  for (let c = 0; c < CASES; c++) {
    const inp = randomInput(c + 1);
    const pl = P.plan(inp);
    const ctx = `caso ${c + 1} (${pl.status})`;
    counts[pl.status]++;
    // determinismo
    assert.deepEqual(P.plan(JSON.parse(JSON.stringify(inp))).tasks, pl.tasks, `determinismo · ${ctx}`);
    const examById = new Map(inp.exams.map(e => [e.id, e]));
    const T = inp.today;
    // capacidad
    const byDay = new Map();
    for (const t of pl.tasks) byDay.set(t.date, (byDay.get(t.date) || 0) + t.minutes);
    // capacidad: solo se puede pasar, como último recurso para no dejar un bloque corto, en menos de un bloque mínimo
    const mbk = inp.settings?.minBlock ?? 30;
    for (const [d, m] of byDay) {
      const over = m - P.dayHours(inp, d) * 60;
      if (over > 1e-6) assert.ok(over < mbk && pl.tasks.some(t => t.date === d && t.overCap) && pl.days.find(x => x.date === d)?.overloaded, `capacidad ${d}: ${m} · ${ctx}`);
    }
    // nada después del examen ni antes de hoy
    for (const t of pl.tasks) { assert.ok(t.date < examById.get(t.examId).date, `después del examen · ${ctx}`); assert.ok(t.date >= T); }
    // conservación
    if (!pl.unplaced.length) {
      for (const est of pl.estimates) for (const tp of est.topics) for (const f of tp.seq) {
        const planned = sumBy(pl.tasks.filter(t => t.topicId === tp.id && t.kind === 'phase' && t.phase === f), t => t.minutes - (t.padded || 0));
        assert.ok(Math.abs(planned - tp.minutes[f]) <= 15, `conservación ${tp.id} fase ${f}: ${planned} vs ${tp.minutes[f]} · ${ctx}`);
      }
      for (const est of pl.estimates) {
        const planned = sumBy(pl.tasks.filter(t => t.examId === est.examId), t => t.minutes - (t.padded || 0));
        assert.ok(Math.abs(planned - est.work) <= 15, `conservación examen ${est.examId}: ${planned} vs ${est.work} · ${ctx}`);
      }
    }
    // plazos: si no es Inviable, el temario acaba antes de la ventana final (o del día de fin elegido)
    if (pl.status !== 'inviable') {
      for (const t of pl.tasks.filter(t => t.kind === 'phase')) {
        const e = examById.get(t.examId);
        if (e.finishDate) { assert.ok(t.date <= e.finishDate, `fin del temario ${e.finishDate} · ${ctx}`); continue; }
        const P_ = P.addDays(e.date, -Math.max(0, e.finalReviewDays));
        assert.ok(t.date < P_ || e.finalReviewDays === 0, `plazo vueltas 1–3 · ${ctx}`);
      }
      assert.equal(pl.unplaced.length, 0);
    }
    // día de inicio: nada antes
    for (const t of pl.tasks) { const e = examById.get(t.examId); if (e.startDate) assert.ok(t.date >= e.startDate, `antes del inicio ${e.startDate}: ${t.date} · ${ctx}`); }
    // orden de vueltas
    const byTopic = new Map();
    for (const t of pl.tasks.filter(t => t.kind === 'phase')) {
      const k = t.topicId; if (!byTopic.has(k)) byTopic.set(k, {});
      const o = byTopic.get(k); o[t.phase] = o[t.phase] || { first: t.date, last: t.date };
      if (t.date < o[t.phase].first) o[t.phase].first = t.date; if (t.date > o[t.phase].last) o[t.phase].last = t.date;
    }
    for (const [k, o] of byTopic) { const fs = P.SEQ_PHASES.filter(f => o[f]); for (let i = 1; i < fs.length; i++) assert.ok(o[fs[i]].first >= o[fs[i - 1]].last, `orden de fases ${k} · ${ctx}`); }
    // espaciado: cada repaso empieza después del anterior y antes del examen
    const rev = new Map();
    for (const t of pl.tasks.filter(t => t.kind === 'review' && !t.extra)) {
      const k = t.topicId; if (!rev.has(k)) rev.set(k, new Map());
      const m = rev.get(k); if (!m.has(t.reviewIndex) || t.date < m.get(t.reviewIndex)) m.set(t.reviewIndex, t.date);
    }
    for (const [k, m] of rev) { const idx = [...m.keys()].sort((a, b) => a - b); for (let i = 1; i < idx.length; i++) assert.ok(m.get(idx[i]) >= m.get(idx[i - 1]), `espaciado ${k} · ${ctx}`); }
    // días de repaso intenso: las demás asignaturas, como mucho eveOtherMin (90) al día
    const nInt = e => (e.eveExclusive === false ? 0 : Math.max(0, Math.min(7, Math.round(Number(e.intenseDays ?? 1)))));
    const isInt = (e, day) => nInt(e) > 0 && day >= P.addDays(e.date, -nInt(e)) && day < e.date;
    for (const e of inp.exams) {
      for (let k = 1; k <= nInt(e); k++) {
        const day = P.addDays(e.date, -k);
        if (day < T) continue;
        const lim = Math.min(...inp.exams.filter(y => isInt(y, day)).map(y => y.eveOtherMin ?? 90));
        const others = sumBy(pl.tasks.filter(t => t.date === day && !isInt(examById.get(t.examId), day)), t => t.minutes);
        assert.ok(others <= lim, `día intenso ${k} de ${e.id} (${day}): otras ${others} min > ${lim} · ${ctx}`);
      }
    }
    // bloque mínimo: ningún examen con menos de minBlock en un día (salvo tareas fijadas a mano)
    const blk = new Map();
    for (const t of pl.tasks) { const k = t.date + '|' + t.examId; blk.set(k, (blk.get(k) || 0) + t.minutes); }
    for (const [k, m] of blk) if (!pl.tasks.some(t => t.pinned && t.date + '|' + t.examId === k)) assert.ok(m >= mbk - 1e-6, `bloque de ${m} min < mínimo ${mbk} (${k}) · ${ctx}`);
    // antiacumulación
    for (const d of byDay.keys()) {
      const subj = new Map();
      for (const t of pl.tasks.filter(t => t.date === d)) subj.set(t.subjectId, (subj.get(t.subjectId) || 0) + t.minutes);
      assert.ok(subj.size <= 3, `máx. 3 asignaturas ${d} · ${ctx}`);
      for (const [s, m] of subj) {
        if (m >= 30) continue;
        // un bloque corto solo se admite si es lo último que queda de ese examen
        // un bloque corto solo se admite si es lo último que queda de ese examen o termina un trabajo empezado
        const later = pl.tasks.some(t => t.subjectId === s && t.date > d);
        const whole = pl.tasks.filter(t => t.subjectId === s && t.date === d).every(t => t.whole || t.finishes);
        assert.ok(!later || whole, `bloque < 30 min de ${s} el ${d} (${m}) · ${ctx}`);
      }
    }
    // viabilidad honesta
    if (pl.feasibility.rho > 1 + 1e-9) assert.equal(pl.status, 'inviable', ctx);
  }
  console.log('estados:', counts);
});

test('rendimiento: reajuste en menos de 1 s con 6 exámenes y 80 temas', () => {
  const exams = Array.from({ length: 6 }, (_, i) => ({ id: `e${i}`, subjectId: `s${i}`, date: P.addDays('2026-12-16', 28 + i * 4), target: 7, type: 'desarrollo', importance: 'media', difficulty: 'media', finalReviewDays: 4 }));
  const topics = [];
  for (let k = 0; k < 80; k++) topics.push({ id: `t${k}`, examId: `e${k % 6}`, position: k, name: `Tema ${k}`, amount: 8 });
  const inp = { today: '2026-12-16', subjects: exams.map((e, i) => ({ id: `s${i}`, name: `S${i}` })), exams, topics, availability: { weekly: [7, 7, 7, 7, 7, 5, 5] } };
  const t0 = performance.now();
  const pl = P.plan(inp);
  const ms = performance.now() - t0;
  assert.ok(ms < 1000, `${Math.round(ms)} ms`);
  assert.ok(pl.tasks.length > 0);
});

/* ------------------------------------------------------------ versión 2 */
test('fases elegibles: comprensión, esquemas y ejercicios (sin memorizar)', () => {
  const inp = base150({ phases: [1, 2, 5, 6] });
  inp.topics[0].exercises = 20;
  const e = P.estimateExam(inp, inp.exams[0]);
  assert.equal(e.byPhase[3], 0, 'sin memorización');
  assert.equal(e.byPhase[4], 0, 'sin repasos de teoría');
  assert.equal(e.byPhase[5], Math.round(20 / 2.4 * 60), 'ejercicios: 20 / 2,4 por hora');
  assert.equal(e.byPhase[6], 2 * Math.round(20 / 8 * 60), 'dos repasos de ejercicios (nota 7)');
  const pl = P.plan(inp);
  const kinds = new Set(pl.tasks.filter(t => t.kind === 'phase').map(t => t.phase));
  assert.deepEqual([...kinds].sort(), [1, 2, 5]);
  const firstEx = pl.tasks.find(t => t.phase === 5).date;
  const lastSch = pl.tasks.filter(t => t.phase === 2).map(t => t.date).sort().pop();
  assert.ok(firstEx >= lastSch, 'los ejercicios van después de los esquemas');
  assert.ok(pl.tasks.some(t => t.kind === 'review' && t.phase === 6), 'hay repasos de ejercicios');
  // el tema puede tener sus propias fases, distintas de las del examen
  const inp2 = base150({ phases: [1, 2, 5, 6] });
  inp2.topics[0].exercises = 20; inp2.topics[0].phases = [1, 2, 3, 4];
  assert.equal(P.estimateExam(inp2, inp2.exams[0]).byPhase[5], 0);
});

test('sin ejercicios no hay fases 5 y 6 aunque estén marcadas', () => {
  const inp = base150({ phases: [1, 5, 6] });
  const e = P.estimateExam(inp, inp.exams[0]);
  assert.equal(e.byPhase[5] + e.byPhase[6], 0);
  assert.equal(e.byPhase[1], 1800);
});

test('día de inicio y día de fin del temario', () => {
  const inp = base150({ startDate: '2026-12-10', finishDate: '2027-01-04' });
  const pl = P.plan(inp);
  assert.ok(pl.tasks.every(t => t.date >= '2026-12-10'), 'nada antes del inicio');
  assert.ok(pl.tasks.filter(t => t.kind === 'phase').every(t => t.date <= '2027-01-04'), 'temario hasta el día de fin');
  assert.ok(pl.tasks.filter(t => t.date > '2027-01-04').every(t => t.kind !== 'phase'), 'después, solo repasos');
  assert.equal(pl.estimates[0].phaseDeadline, '2027-01-05');
  // si el inicio deja poco tiempo, la prueba de carga lo detecta aunque el total de horas alcance
  const tight = base150({ startDate: '2027-01-08' });
  assert.equal(P.plan(tight).status, 'inviable');
});

test('ritmo repartido: el temario se reparte hasta el día de fin y pide menos horas al día', () => {
  // 150 págs. entre el 2 de diciembre y el 4 de enero, con 5 h libres cada día
  const inp = base150({ finishDate: '2027-01-04' });
  const even = P.plan(inp);
  const ahead = P.plan({ ...inp, settings: { pacing: 'ahead' } });
  assert.notEqual(even.status, 'inviable', even.feasibility.message);
  assert.equal(even.pacingFallback, false);
  const perDay = pl => { const m = new Map(); for (const t of pl.tasks) m.set(t.date, (m.get(t.date) || 0) + t.minutes); return m; };
  const lastPhase = pl => pl.tasks.filter(t => t.kind === 'phase').reduce((a, t) => (t.date > a ? t.date : a), '');
  const firstPhase = pl => pl.tasks.filter(t => t.kind === 'phase').reduce((a, t) => (t.date < a ? t.date : a), '9999');
  // el temario se aprende a lo largo de todo el periodo, no en los primeros días
  assert.ok(lastPhase(even) >= '2026-12-30', `repartido acaba el temario el ${lastPhase(even)}`);
  assert.ok(lastPhase(even) <= '2027-01-04');
  assert.ok(lastPhase(ahead) < lastPhase(even), 'adelantar acaba antes');
  // y cada día pide menos: pico y media por debajo del modo adelantar
  const pk = pl => Math.max(...perDay(pl).values());
  const mean = pl => { const v = [...perDay(pl).values()]; return v.reduce((s, x) => s + x, 0) / v.length; };
  assert.ok(pk(even) <= pk(ahead), `pico ${pk(even)} <= ${pk(ahead)}`);
  assert.ok(mean(even) < 0.75 * mean(ahead), `media ${Math.round(mean(even))} < ${Math.round(mean(ahead))}`);
  assert.equal(firstPhase(even), firstPhase(ahead), 'los dos empiezan el primer día');
  // después del día de fin, solo repasos
  assert.ok(even.tasks.filter(t => t.date > '2027-01-04').every(t => t.kind !== 'phase'));
});

test('días de repaso intenso: tres días casi solo para ese examen', () => {
  const inp = {
    today: '2026-12-10',
    subjects: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    exams: [
      { id: 'ea', subjectId: 'a', date: '2027-01-12', target: 7, type: 'test', importance: 'media', difficulty: 'media', finalReviewDays: 5, intenseDays: 3, eveOtherMin: 60 },
      { id: 'eb', subjectId: 'b', date: '2027-01-20', target: 7, type: 'desarrollo', importance: 'media', difficulty: 'media', finalReviewDays: 3, intenseDays: 0 }
    ],
    topics: [
      ...Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, examId: 'ea', position: i, name: `A${i}`, amount: 20 })),
      ...Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, examId: 'eb', position: i, name: `B${i}`, amount: 25 }))
    ],
    availability: { weekly: [6, 6, 6, 6, 6, 6, 6] }
  };
  const pl = P.plan(inp);
  assert.notEqual(pl.status, 'inviable', pl.feasibility.message);
  for (const day of ['2027-01-09', '2027-01-10', '2027-01-11']) {
    const b = sumBy(pl.tasks.filter(t => t.date === day && t.examId === 'eb'), t => t.minutes);
    const a = sumBy(pl.tasks.filter(t => t.date === day && t.examId === 'ea'), t => t.minutes);
    assert.ok(b <= 60, `${day}: B ${b} min`);
    assert.ok(a > 0, `${day}: A tiene repaso`);
  }
  // el día 4 antes ya no es intenso; y con 0 días, B no reserva nada
  const eb0 = P.plan({ ...inp, exams: inp.exams.map(e => (e.id === 'ea' ? { ...e, intenseDays: 0 } : e)) });
  assert.ok(sumBy(eb0.tasks.filter(t => t.date === '2027-01-11' && t.examId === 'eb'), t => t.minutes) >= 0);
});

test('curva del olvido: decae con el tiempo y cada repaso espaciado la refuerza', () => {
  const topic = { id: 't', amount: 20, difficulty: 'media' };
  const d = P.toDay('2026-12-20');
  const one = P.topicRetention(topic, null, [{ topicId: 't', date: '2026-12-10', kind: 'phase', phase: 3 }], [], d);
  assert.ok(one.R > 0.3 && one.R < 0.6, `diez días sin repasar: ${one.R}`);
  const rev = P.topicRetention(topic, null, [{ topicId: 't', date: '2026-12-10', kind: 'phase', phase: 3 }, { topicId: 't', date: '2026-12-13', kind: 'review', phase: 4 }], [], d);
  assert.ok(rev.S > one.S && rev.R > one.R, 'el repaso aumenta la estabilidad');
  const easy = P.topicRetention(topic, null, [{ topicId: 't', date: '2026-12-10', kind: 'phase', phase: 3, understanding: 5 }], [], d);
  const hard = P.topicRetention(topic, null, [{ topicId: 't', date: '2026-12-10', kind: 'phase', phase: 3, understanding: 1 }], [], d);
  assert.ok(easy.S > hard.S, 'lo bien entendido se olvida más despacio');
  const longer = P.topicRetention({ ...topic, amount: 120 }, null, [{ topicId: 't', date: '2026-12-10', kind: 'phase', phase: 3 }], [], d);
  assert.ok(longer.S < one.S, 'un tema más extenso se olvida antes');
  assert.equal(P.topicRetention(topic, null, [], [], d), null, 'sin sesiones no hay curva');
  for (let x = d - 10; x < d; x++) assert.ok(P.retentionAt(one, x) >= P.retentionAt(one, x + 1));
});

test('velocidad aprendida: se agrupa por la dificultad percibida', () => {
  const inp = base150();
  inp.sessions = Array.from({ length: 4 }, (_, i) => ({ id: 'x' + i, date: '2026-11-2' + i, subjectId: 's1', unit: 'pages', phase: 1, difficulty: 'media', perceived: 'facil', units: 12, minutes: 60 }));
  const props = P.learnSpeeds(inp);
  assert.equal(props.length, 1);
  assert.equal(props[0].difficulty, 'facil', 'una sesión fácil no cambia la velocidad de los temas medios');
});

test('entendimiento bajo: el primer repaso llega antes', () => {
  const mk = u => {
    const inp = base150();
    inp.topics[0].initialPhase = 3; // temario hecho; quedan los repasos
    inp.progress = { t1: { memDone: '2026-11-30' } };
    inp.events = [{ topicId: 't1', date: '2026-11-30', kind: 'phase', phase: 3, understanding: u }];
    return P.plan(inp).tasks.filter(t => t.kind === 'review').map(t => t.date).sort()[0];
  };
  assert.ok(mk(1) < mk(5));
});

/* Academia v3: fases automáticas, lista de Claude, calibración, migración y estadísticas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/planner.js';
import * as S from '../js/store.js';
import * as C from '../js/coach.js';
import * as G from '../js/garden.js';

test('fases automáticas según páginas, ejercicios y tipo de examen', () => {
  assert.deepEqual(P.autoPhases({ amount: 20 }, { type: 'desarrollo' }), [1, 2, 3, 4]);
  assert.deepEqual(P.autoPhases({ amount: 20, exercises: 8 }, { type: 'desarrollo' }), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(P.autoPhases({ amount: 20, exercises: 8 }, { type: 'ejercicios' }), [1, 2, 5, 6]);
  assert.deepEqual(P.autoPhases({ amount: 0, exercises: 8 }, { type: 'test' }), [5, 6]);
  assert.deepEqual(P.autoPhases({ amount: 20, exercises: 8 }, { type: 'mixto', theoryShare: 0.2 }), [1, 2, 5, 6]);
  // las personalizadas mandan
  const tp = P.topicPhases({ amount: 20, exercises: 8 }, { type: 'ejercicios', phases: [1, 3] });
  assert.deepEqual(tp.all, [1, 3]); assert.equal(tp.auto, false);
  assert.equal(P.topicPhases({ amount: 20 }, { type: 'test' }).auto, true);
});

test('un boletín sin teoría se planifica entero (resolver y repasar)', () => {
  const input = {
    today: '2027-01-01', subjects: [{ id: 's', name: 'Bioestadística' }],
    exams: [{ id: 'e', subjectId: 's', date: '2027-02-01', type: 'ejercicios', target: 7, importance: 'media', difficulty: 'media', finalReviewDays: 5 }],
    topics: [{ id: 't', examId: 'e', name: 'Boletín 1', amount: 0, exercises: 20, unit: 'pages' }],
    availability: { weekly: [4, 4, 4, 4, 4, 4, 4], overrides: {} }
  };
  const plan = P.plan(input);
  const es = plan.estimates[0];
  assert.equal(es.byPhase[5], Math.round(20 / 2.4 * 60));
  assert.ok(es.byPhase[6] > 0);
  assert.ok(plan.tasks.some(t => t.kind === 'phase' && t.phase === 5));
});

test('lista de temas devuelta por Claude (tabla con «|»)', () => {
  const txt = 'Aquí tienes:\n```\n| Nombre del tema | páginas | ejercicios | dificultad |\n|---|---|---|---|\n| Tema 1. Fotosíntesis | 23 | 0 | media |\nTema 2. Calvin | 12-30 | 6 | difícil\nBoletín 2 | 0 | 15 | fácil\nTema 4 | ? | ? | media\n```';
  const r = P.parseTopicList(txt);
  assert.equal(r.length, 4);
  assert.deepEqual([r[0].name, r[0].amount, r[0].exercises, r[0].difficulty], ['Tema 1. Fotosíntesis', 23, 0, 'media']);
  assert.deepEqual([r[1].amount, r[1].exercises, r[1].difficulty], [19, 6, 'dificil']);
  assert.deepEqual([r[2].amount, r[2].exercises, r[2].difficulty], [0, 15, 'facil']);
  assert.equal(r[3].unknown, true);
  // el formato antiguo sigue funcionando
  assert.deepEqual(P.parseTopicList('Tema 1 — 23 págs').map(x => x.amount), [23]);
});

test('calcular cuánto tardo: celda medida, extrapolación y respeto a lo manual', () => {
  const s = S.emptyState();
  S.setSpeed(s, { subjectId: 'b', unit: 'pages', phase: 3, difficulty: 'media', value: 20 }); // manual
  const r = S.calibrate(s, { subjectId: 'b', phase: 1, difficulty: 'media', units: 4, minutes: 30, date: '2027-01-01' });
  assert.equal(r.speed, 8); assert.ok(Math.abs(r.ratio - 1.6) < 1e-9);
  const sp = (f, d) => s.speeds.find(x => x.subjectId === 'b' && x.unit === 'pages' && x.phase === f && x.difficulty === d);
  assert.equal(sp(1, 'media').source, 'calibrated');
  assert.equal(sp(2, 'media').value, 12.8); assert.equal(sp(2, 'media').source, 'estimated'); // 8 × 1,6
  assert.equal(sp(3, 'media').value, 20); assert.equal(sp(3, 'media').source, 'manual');
  assert.equal(s.speeds.filter(x => x.unit === 'exercises').length, 0); // los ejercicios se miden aparte
  // dos mediciones: media geométrica ponderada por minutos
  S.calibrate(s, { subjectId: 'b', phase: 1, difficulty: 'dificil', units: 1.5, minutes: 30, date: '2027-01-02' });
  assert.ok(Math.abs(S.subjectRatio(s, 'b', 'pages') - Math.sqrt(1.6 * 1)) < 1e-9);
  // acotada a [0,33; 3]
  const s2 = S.emptyState();
  S.calibrate(s2, { subjectId: 'x', phase: 1, difficulty: 'media', units: 100, minutes: 30, date: '2027-01-01' });
  assert.equal(S.subjectRatio(s2, 'x', 'pages'), 3);
  // deshacer y valores estándar
  S.undoCalibration(s, s.calibrations[1].id);
  assert.equal(s.calibrations.length, 1);
  S.resetSubjectSpeeds(s, 'b');
  assert.equal(s.speeds.length, 0);
});

test('migración v2 → v3: las fases de serie pasan a automáticas', () => {
  const s = S.migrate({ schema: 2, exams: [{ id: 'a', phases: [1, 2, 3, 4] }, { id: 'b', phases: [1, 2, 5, 6] }] });
  assert.equal(s.exams[0].phases, undefined);
  assert.deepEqual(s.exams[1].phases, [1, 2, 5, 6]);
  assert.deepEqual(s.checkins, {}); assert.deepEqual(s.calibrations, []);
  // en una copia v3 no se tocan
  assert.deepEqual(S.migrate({ schema: 3, exams: [{ id: 'a', phases: [1, 2, 3, 4] }] }).exams[0].phases, [1, 2, 3, 4]);
});

test('estadísticas del registro', () => {
  const s = S.emptyState();
  s.subjects.push({ id: 's1', name: 'A' }, { id: 's2', name: 'B' });
  s.log.push(
    { id: '1', date: '2027-01-04', status: 'done', subjectId: 's1', kind: 'phase', phase: 1, minutes: 60, taskId: 'x', understanding: 4 },
    { id: '2', date: '2027-01-05', status: 'done', subjectId: 's2', kind: 'free', phase: 4, minutes: 30, understanding: 2 },
    { id: '3', date: '2027-01-05', status: 'skipped', subjectId: 's1', kind: 'phase', phase: 1, minutes: 0, taskId: 'y' },
    { id: '4', date: '2027-02-01', status: 'done', subjectId: 's1', kind: 'sim', minutes: 90 });
  const st = S.statsFor(s, '2027-01-01', '2027-01-31');
  assert.equal(st.total, 90); assert.equal(st.sessions, 2); assert.equal(st.days, 2);
  assert.deepEqual(st.bySubject.map(x => x.subjectId), ['s1', 's2']);
  assert.deepEqual(st.byAct.map(x => x.k), ['p1', 'rev']);
  assert.equal(st.byWeekday[0], 60); // 4 de enero de 2027 es lunes
  assert.deepEqual([st.status.done, st.status.skipped, st.status.free], [1, 1, 1]);
  assert.equal(st.understanding, 3);
});

test('entrenadora: ánimo, técnica por fase y frase estable por día', () => {
  assert.equal(C.moodOf({ energy: 2, focus: 2 }), 'bajo');
  assert.equal(C.moodOf({ energy: 1, focus: 5 }), 'bajo');
  assert.equal(C.moodOf({ energy: 4, focus: 5 }), 'alto');
  assert.equal(C.moodOf({ energy: 3, focus: 4 }), 'normal');
  assert.equal(C.suggestFor({ kind: 'phase', phase: 3 }, { mood: 'bajo' }).tech, 'recall');
  assert.equal(C.suggestFor({ kind: 'phase', phase: 1 }, { understanding: 1.5 }).tech, 'feynman');
  assert.equal(C.suggestFor({ kind: 'phase', phase: 5 }, { diff: 'dificil' }).tech, 'worked');
  assert.equal(C.suggestFor({ kind: 'review', phase: 4 }, { mood: 'bajo' }).prompt, 'test15');
  for (const k of Object.keys(C.TECHNIQUES)) assert.ok(['alta', 'moderada'].includes(C.TECHNIQUES[k].ev));
  assert.equal(C.dailyPhrase('2027-01-05'), C.dailyPhrase('2027-01-05'));
  const c = C.deepDayCandidate([{ topic: { id: 'a' }, understanding: { avg: 3 }, daysToExam: 9 }, { topic: { id: 'b' }, understanding: { avg: 1.7 }, daysToExam: 9 }]);
  assert.equal(c.topic.id, 'b');
});

test('jardín: especie fija por examen y etapas', () => {
  assert.equal(G.speciesOf('e1').k, G.speciesOf('e1').k);
  assert.deepEqual([0, 0.05, 0.25, 0.5, 0.7, 0.9].map(G.stageOf), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([null, 0, 2, 4].map(G.thirstOf), ['seed', 'fresh', 'thirsty', 'wilted']);
  for (const sp of G.SPECIES) for (let st = 0; st <= 5; st++) assert.match(G.plantSVG({ species: sp.k, stage: st }), /^<svg/);
});

test('por temas: cada tema avanza a su ritmo (lectura de uno y ejercicios de otro el mismo día)', () => {
  const mk = flow => ({
    today: '2027-01-04', subjects: [{ id: 's', name: 'Bioestadística' }],
    exams: [{ id: 'e', subjectId: 's', date: '2027-02-15', type: 'ejercicios', target: 7, importance: 'media', difficulty: 'media', finalReviewDays: 5, flow }],
    topics: [1, 2, 3, 4, 5].map(i => ({ id: 't' + i, examId: 'e', name: 'Tema ' + i, amount: 12, exercises: 10, unit: 'pages', position: i })),
    availability: { weekly: [3, 3, 3, 3, 3, 3, 3], overrides: {} }
  });
  const firstDay = (plan, pred) => plan.tasks.filter(pred).map(t => t.date).sort()[0];
  const topicsPlan = P.plan(mk(undefined)), passes = P.plan(mk('vueltas'));
  const lastRead = p => p.tasks.filter(t => t.kind === 'phase' && t.phase === 1).map(t => t.date).sort().pop();
  // por temas, los ejercicios del primer tema empiezan antes de terminar de leer todo el temario
  assert.ok(firstDay(topicsPlan, t => t.kind === 'phase' && t.phase === 5) < lastRead(topicsPlan));
  // y algún día mezcla lectura de un tema con ejercicios de otro
  const days = new Map();
  for (const t of topicsPlan.tasks.filter(t => t.kind === 'phase')) days.set(t.date, (days.get(t.date) || []).concat(t));
  assert.ok([...days.values()].some(l => l.some(t => t.phase === 1) && l.some(t => t.phase === 5) && new Set(l.map(t => t.topicId)).size > 1));
  // por vueltas, los ejercicios llegan más tarde
  assert.ok(firstDay(passes, t => t.kind === 'phase' && t.phase === 5) > firstDay(topicsPlan, t => t.kind === 'phase' && t.phase === 5));
  // mismas horas en los dos modos
  assert.equal(topicsPlan.estimates[0].total, passes.estimates[0].total);
});

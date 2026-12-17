import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGrades, emptyGrades, r2 } from '../js/grades.js';
import * as R from '../js/rewards.js';
import { migrate } from '../js/store.js';
import { addDays } from '../js/planner.js';

const G = (items, comps = [{ id: 'a', name: 'Continua', weight: 20 }, { id: 'b', name: 'Prácticas', weight: 20 }, { id: 'c', name: 'Examen', weight: 60, min: 4 }], target = 7) => ({ target, components: comps, items });

test('notas: nota final con 20/20/60', () => {
  const c = computeGrades(G([{ id: 1, compId: 'a', grade: 8 }, { id: 2, compId: 'b', grade: 9 }, { id: 3, compId: 'c', grade: 6 }]));
  assert.equal(c.finished, true);
  assert.equal(r2(c.final), 7);            // 1,6 + 1,8 + 3,6
  assert.equal(c.reachedTarget, true);
});

test('notas: lo que necesito en el examen', () => {
  const c = computeGrades(G([{ id: 1, compId: 'a', grade: 8 }, { id: 2, compId: 'b', grade: 9 }]));
  assert.equal(c.finished, false);
  assert.equal(r2(c.secured), 3.4);
  assert.equal(c.pendingWeight, 60);
  assert.equal(r2(c.needed), 6);            // (7 − 3,4) / 0,6
  assert.equal(r2(c.provisional), 8.5);
  assert.equal(r2(c.maxPossible), 9.4);
  assert.equal(r2(c.passNeeded), 2.67);
});

test('notas: pesos dentro del apartado y pruebas sin nota', () => {
  // continua: dos parciales con peso 1 y 2; el segundo aún sin nota
  const c = computeGrades(G([{ id: 1, compId: 'a', grade: 6, weight: 1 }, { id: 2, compId: 'a', grade: null, weight: 2 }], [{ id: 'a', name: 'Continua', weight: 100 }], 8));
  assert.equal(r2(c.secured), 2);           // 6 × 1/3
  assert.equal(r2(c.pendingWeight), 66.67);
  assert.equal(r2(c.needed), 9);            // (8 − 2) / (2/3)
});

test('notas: mínimo no alcanzado y porcentajes que no suman 100', () => {
  const c = computeGrades(G([{ id: 1, compId: 'a', grade: 10 }, { id: 2, compId: 'b', grade: 10 }, { id: 3, compId: 'c', grade: 3.5 }]));
  assert.equal(c.belowMin.length, 1);
  assert.equal(c.reachedTarget, false);
  const d = computeGrades(G([], [{ id: 'a', name: 'x', weight: 30 }, { id: 'b', name: 'y', weight: 60 }]));
  assert.equal(d.weightSum, 90);
  assert.equal(d.provisional, null);
  assert.equal(emptyGrades().components.reduce((t, c) => t + c.weight, 0), 100);
});

const day = (d, extra = {}) => ({ today: d, log: [], pendingToday: 0, addDays, exams: [], subjects: [], ...extra });
const logDone = d => ({ date: d, status: 'done', minutes: 50 });

test('cromos: día completo da un sobre una sola vez; saltar o dejar tareas no', () => {
  const rw = R.emptyRewards();
  assert.equal(R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01')], pendingToday: 1 })).length, 0);
  assert.equal(R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01'), { date: '2026-12-01', status: 'skipped', minutes: 0 }] })).length, 0);
  const w = R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01')] }));
  assert.equal(w.length, 1); assert.equal(w[0].kind, 'day');
  assert.equal(R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01')] })).length, 0);
});

test('cromos: 7 días seguidos dan además un cromo raro; sin repetidos hasta completar', () => {
  const rw = R.emptyRewards();
  let all = [];
  for (let i = 0; i < 7; i++) { const d = addDays('2026-12-01', i); all = all.concat(R.checkRewards(rw, day(d, { log: [logDone(d)] }))); }
  const streak = all.filter(w => w.kind === 'streak');
  assert.equal(streak.length, 1); assert.equal(streak[0].streak, 7); assert.equal(streak[0].card.r, 'rara');
  assert.equal(new Set(all.map(w => w.card.id)).size, all.length);   // ninguno repetido
  for (let i = 7; i < 60; i++) { const d = addDays('2026-12-01', i); R.checkRewards(rw, day(d, { log: [logDone(d)] })); }
  assert.ok(Object.keys(rw.cards).length >= R.CARDS.filter(c => c.r !== 'legendaria').length);
});

test('cromos: superar el objetivo da un legendario con tu premio, una vez', () => {
  const rw = R.emptyRewards();
  const ex = [{ id: 'e1', subject: 'Biotecnología Vegetal', target: 7, grade: 6.9, reward: 'cine' }];
  assert.equal(R.checkRewards(rw, day('2026-12-01', { exams: ex })).length, 0);
  ex[0].grade = 7.4;
  const w = R.checkRewards(rw, day('2026-12-01', { exams: ex }));
  assert.equal(w.length, 1); assert.equal(w[0].card.r, 'legendaria'); assert.equal(w[0].reward, 'cine');
  assert.equal(R.checkRewards(rw, day('2026-12-02', { exams: ex })).length, 0);
});

test('migración a v4: añade notas y cromos sin tocar lo demás', () => {
  const s = migrate({ schema: 3, exams: [{ id: 'e', subjectId: 's', date: '2027-01-10' }], subjects: [{ id: 's', name: 'X' }] });
  assert.deepEqual(s.grades, {});
  assert.deepEqual(s.rewards.cards, {});
  assert.equal(s.exams.length, 1);
  assert.equal(R.CARDS.length, new Set(R.CARDS.map(c => c.id)).size);
});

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

test('cromos: día completo da un sobre de 5 una sola vez; saltar o dejar tareas no', () => {
  const rw = R.emptyRewards();
  assert.equal(R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01')], pendingToday: 1 })).length, 0);
  assert.equal(R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01'), { date: '2026-12-01', status: 'skipped', minutes: 0 }] })).length, 0);
  const w = R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01')] }));
  assert.equal(w.length, 1); assert.equal(w[0].kind, 'day'); assert.equal(w[0].cards.length, R.PACK_SIZE);
  assert.equal(new Set(w[0].cards.map(x => x.card.id)).size, R.PACK_SIZE);   // sin repetir dentro del sobre
  assert.equal(R.checkRewards(rw, day('2026-12-01', { log: [logDone('2026-12-01')] })).length, 0);
});

test('cromos: álbum grande, muchos repetidos y racha de 7 con raro seguro', () => {
  assert.ok(R.CARDS.length >= 140);
  assert.equal(new Set(R.CARDS.map(c => c.id)).size, R.CARDS.length);
  for (const c of R.CARDS) assert.ok(R.COLLECTION[c.col] && R.RARITY[c.r] && c.fact.length > 20, c.id);
  const rw = R.emptyRewards();
  let all = [];
  for (let i = 0; i < 60; i++) { const d = addDays('2026-12-01', i); all = all.concat(R.checkRewards(rw, day(d, { log: [logDone(d)] }))); }
  const streak = all.filter(w => w.kind === 'streak');
  assert.equal(streak.length, 8);
  assert.ok(streak.every(w => w.cards.some(x => x.card.r === 'rara')));
  const cards = all.flatMap(w => w.cards);
  const dupRate = cards.filter(x => x.dup).length / cards.length;
  assert.ok(dupRate > 0.5, 'repetidos ' + dupRate);
  // mismo día, mismo sobre (determinista)
  const a = R.openPack(R.emptyRewards(), 'dia2027-01-01', '2027-01-01', 'day').map(x => x.card.id);
  const b = R.openPack(R.emptyRewards(), 'dia2027-01-01', '2027-01-01', 'day').map(x => x.card.id);
  assert.deepEqual(a, b);
});

test('cromos: cambiar repetidos por uno nuevo', () => {
  const rw = R.emptyRewards();
  rw.cards.ecoli = { n: 4 }; rw.cards.pcr = { n: 3 };       // 5 repetidos
  assert.equal(R.dupCount(rw), 5);
  assert.ok(R.canTrade(rw, 'comun')); assert.ok(!R.canTrade(rw, 'rara'));
  const c = R.trade(rw, 'comun', '2026-12-01');
  assert.equal(c.r, 'comun'); assert.equal(rw.cards[c.id].n, 1);
  assert.equal(R.dupCount(rw), 0);
});

test('cromos: superar el objetivo da un legendario nuevo con tu premio, una vez', () => {
  const rw = R.emptyRewards();
  const ex = [{ id: 'e1', subject: 'Biotecnología Vegetal', target: 7, grade: 6.9, reward: 'cine' }];
  assert.equal(R.checkRewards(rw, day('2026-12-01', { exams: ex })).length, 0);
  ex[0].grade = 7.4;
  const w = R.checkRewards(rw, day('2026-12-01', { exams: ex }));
  assert.equal(w.length, 1); assert.equal(w[0].reward, 'cine');
  assert.ok(w[0].cards.some(x => x.card.r === 'legendaria' && !x.dup));
  assert.equal(R.checkRewards(rw, day('2026-12-02', { exams: ex })).length, 0);
});

test('cromos: colección completa da un sobre de regalo; datos de la v3.3 se convierten', () => {
  const rw = R.emptyRewards();
  for (const c of R.CARDS.filter(c => c.col === 'hit')) rw.cards[c.id] = { n: 1 };
  const w = R.checkRewards(rw, day('2026-12-01'));
  assert.ok(w.some(x => x.kind === 'collection' && x.label === R.COLLECTION.hit));
  const old = R.normalizeRewards({ days: { '2026-12-01': 'ecoli' }, cards: { ecoli: { n: 1 }, inventado: { n: 1 } } });
  assert.deepEqual(old.days['2026-12-01'], ['ecoli']); assert.ok(!old.cards.inventado); assert.deepEqual(old.cols, {});
});

test('frase del día: no se repite hasta que salen todas', async () => {
  const C = await import('../js/coach.js');
  const seen = new Set();
  for (let i = 0; i < C.PHRASE_COUNT; i++) seen.add(C.dailyPhrase(addDays('2026-12-01', i)));
  assert.equal(seen.size, C.PHRASE_COUNT);
});

test('migración a v4: añade notas y cromos sin tocar lo demás', () => {
  const s = migrate({ schema: 3, exams: [{ id: 'e', subjectId: 's', date: '2027-01-10' }], subjects: [{ id: 's', name: 'X' }] });
  assert.deepEqual(s.grades, {});
  assert.deepEqual(s.rewards.cards, {});
  assert.equal(s.exams.length, 1);
  assert.equal(R.CARDS.length, new Set(R.CARDS.map(c => c.id)).size);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';

const T0 = '2026-12-22', T = E.toDay(T0);
function world(hours, n, mode = 'asignatura') {
  const s = S.emptyState(); s.week = Array(7).fill(hours * 60);
  for (let j = 0; j < n; j++) {
    const sj = S.addSubject(s, { name: 'S' + j, exam: E.fromDay(E.toDay('2027-01-20') + j * 3), exercises: j % 2 === 0, fixedMode: mode }, T0);
    S.addTopics(s, sj.id, Array.from({ length: 7 }, (_, i) => `T${i}`));
  }
  return s;
}
const all = p => [...p.days.values()].flat();
const sum = l => (l || []).reduce((a, k) => a + k.min, 0);

test('cada tema se repasa al poco de su esquema aunque queden esquemas de otros, también con poco tiempo', () => {
  for (const [h, n, mode] of [[7, 1, 'asignatura'], [4, 2, 'asignatura'], [4, 2, 'tema'], [6, 4, 'asignatura']]) {
    const s = world(h, n, mode), p = E.buildPlan(s, T0);
    for (const t of s.topics) {
      const mine = all(p).filter(k => k.tid === t.id);
      const esq = Math.max(...mine.filter(k => k.kind === 'esquema').map(k => k.day)), ses = Math.min(...mine.filter(k => k.kind === 'sesion').map(k => k.day));
      assert.ok(ses > esq && ses <= esq + 2, `${h} h, ${n} asignaturas, ${t.name}: ${ses - esq} días`);
    }
    for (const [d, l] of p.days) { assert.ok(sum(l) <= p.cap(d)); assert.ok(new Set(l.map(k => k.sid)).size <= 3); }
  }
});

test('tema con esquema hecho y ejercicios pendientes: entra ya en repasos, solo de teoría', () => {
  const s = world(7, 1), t = s.topics[0];
  t.done = { lectura: '2026-12-20', esquema: '2026-12-21' };
  const ses = all(E.buildPlan(s, T0)).filter(k => k.tid === t.id && k.kind === 'sesion');
  assert.equal(ses[0].day, T); assert.equal(E.catOf(ses[0].tech), 'teoria');
});

test('tarea imprevista: quita tiempo al estudio de ese día y no se pierde nada', () => {
  const s = world(6, 2), a = E.buildPlan(s, T0);
  const x = S.saveExtra(s, { title: 'Informe', date: T0, min: 240 });
  const b = E.buildPlan(s, T0);
  assert.equal(b.cap(T), 120); assert.equal(b.gross(T), 360);
  assert.ok(sum(b.days.get(T)) <= 120 && sum(a.days.get(T)) > 120);
  const fijas = p => all(p).filter(k => E.FIXED.includes(k.kind)).length;
  assert.equal(fijas(b), fijas(a), 'todo lo fijo sigue en el plan');
  S.setExtraDone(s, x.id, T0);
  assert.equal(E.buildPlan(s, T0).cap(T), 120, 'hecha, ese tiempo ya está gastado');
  S.deleteExtra(s, x.id);
  assert.equal(E.buildPlan(s, T0).cap(T), 360);
});

test('tarea imprevista: la que no hiciste pasa a hoy; más larga que el día, no rompe el plan', () => {
  const s = world(6, 1);
  const x = S.saveExtra(s, { title: 'Recado', date: '2026-12-21', min: 60, sid: s.subjects[0].id });
  assert.equal(E.buildPlan(s, T0).cap(T), 300);
  assert.deepEqual(S.extrasOn(s, T0, T0).map(v => v.id), [x.id]);
  S.saveExtra(s, { ...x, min: 900 }); assert.equal(s.extras.length, 1);
  const p = E.buildPlan(s, T0); assert.equal(p.cap(T), 0); assert.equal(sum(p.days.get(T)), 0);
  const back = S.importText(S.exportText(s)); assert.deepEqual(back.extras, s.extras);
  S.deleteSubject(s, s.subjects[0].id); assert.equal(s.extras[0].sid, null);
});

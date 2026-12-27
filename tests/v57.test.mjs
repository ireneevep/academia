import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as O from '../js/own.js';

const T0 = '2027-03-01', at = (p, iso) => p.days.get(E.toDay(iso)) || [];
const TXT = `A = Asignatura Alfa; examen 2027-03-08; 4 temas; ejercicios
Beta: 
2027-03-01
A: repaso ejercicios 1-2 (25 min)
A: esquema 3
Beta: repaso 1-2
2027-03-02 libre
2027-03-03
A: boletín 4 (1/2)
2027-03-04
A: boletín 4 (1/2)
A: repaso 1-2, mañana
A: repaso ejercicios 1, tarde
A: simulacro
2027-03-05
Beta: repaso 1 flojos`.replace('Beta: \n', '');
function world() {
  const s = S.emptyState();
  const a = S.addSubject(s, { name: 'Alfa', exam: '2027-03-08', exercises: true }, T0); S.addTopics(s, a.id, ['Tema 1. Uno', 'Tema 2. Dos', 'Tema 3. Tres', 'Tema 4. Cuatro']);
  const b = S.addSubject(s, { name: 'Beta avanzada', exam: '2027-03-12' }, T0); S.addTopics(s, b.id, ['Uno', 'Dos']);
  return { s, a, b };
}

test('mi calendario: sale lo escrito y nada más, sin duplicar asignaturas', () => {
  const { s, a, b } = world();
  assert.deepEqual(S.checkOwn(s, TXT).errors, []);
  assert.ok(S.useOwn(s, TXT, T0)); assert.equal(s.subjects.length, 2); assert.equal(s.topics.length, 6);
  const p = O.buildPlan(s, T0), l = at(p, T0);
  assert.deepEqual(l.map(k => [k.sid === a.id ? 'A' : 'B', k.kind]), [['A', 'sesion'], ['A', 'sesion'], ['A', 'esquema'], ['B', 'sesion'], ['B', 'sesion']]);
  assert.equal(l[0].min, 25); assert.equal(l[0].tech, 'rehacer');
  assert.equal(at(p, '2027-03-02').length, 0); assert.equal(p.gross(E.toDay('2027-03-02')), 0);
  assert.deepEqual([at(p, '2027-03-03')[0].part, at(p, '2027-03-04')[0].part], [1, 2]);
  assert.equal(p.reserved.has(E.toDay('2027-03-05')), false);
  assert.equal(S.migrate(JSON.parse(S.exportText(s))).own.items.length, s.own.items.length);
  assert.equal(b.name, 'Beta avanzada');
});

test('mi calendario: teoría y ejercicios del mismo tema el mismo día se marcan por separado', () => {
  const { s } = world(); S.useOwn(s, TXT, T0);
  const d = '2027-03-04', t1 = s.topics[0].id, mine = () => at(O.buildPlan(s, d), d).filter(k => k.tid === t1 && k.kind === 'sesion').map(k => E.catOf(k.tech));
  assert.deepEqual(mine(), ['teoria', 'practica']);
  S.logSession(s, t1, 'rehacer', 3, d); assert.deepEqual(mine(), ['teoria']);
  S.logSession(s, t1, 'recitar', 3, d); assert.deepEqual(mine(), []);
  assert.equal(E.groupTasks(at(O.buildPlan(s, d), d)).filter(g => g.kind === 'sesion').every(g => g.slot), true);
});

test('mi calendario: esquemas y boletines sin hacer pasan a hoy; los repasos saltados no', () => {
  const { s, a } = world(); S.useOwn(s, TXT, T0);
  const d = '2027-03-04', l = () => at(O.buildPlan(s, d), d).filter(k => k.late);
  assert.deepEqual(l().map(k => k.kind), ['esquema', 'ejercicios']);
  const t4 = s.topics[3].id;
  S.addPart(s, t4, 'ejercicios', d, null, 1 / 2);
  assert.equal(at(O.buildPlan(s, d), d).filter(k => k.kind === 'ejercicios').length, 1);
  S.addPart(s, t4, 'ejercicios', d, null, 1 / 2);
  assert.equal(at(O.buildPlan(s, d), d).filter(k => k.kind === 'ejercicios').length, 0);
  assert.ok(s.topics[3].done.ejercicios); assert.ok(a);
});

test('mi calendario: los más flojos, errores claros y asignaturas nuevas', () => {
  const { s, b } = world(); S.useOwn(s, TXT, T0);
  const [u, v] = S.topicsOf(s, b.id), d = '2027-03-05';
  S.logSession(s, u.id, 'recitar', 3, T0); S.logSession(s, v.id, 'recitar', 1, T0);
  assert.deepEqual(at(O.buildPlan(s, d), d).filter(k => k.sid === b.id).map(k => k.tid), [v.id]);
  S.logSession(s, v.id, 'recitar', 3, d);
  assert.equal(at(O.buildPlan(s, d), d).filter(k => k.sid === b.id).length, 0);
  assert.equal(S.checkOwn(s, '2027-02-30\nA: bailar 3').errors.length, 2);
  assert.equal(S.useOwn(s, 'A: repaso 1', T0), null);
  const e = S.emptyState(); S.useOwn(e, TXT, T0);
  assert.deepEqual(e.subjects.map(x => x.name), ['Asignatura Alfa', 'Beta']); assert.equal(S.topicsOf(e, e.subjects[0].id).length, 4);
  const p = O.buildPlan(e, '2027-03-09'); assert.equal(p.own, undefined);
});

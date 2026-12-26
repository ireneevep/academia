import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';

const T0 = '2026-12-26', T = E.toDay(T0);
const mk = (exam, target = 9, n = 1) => {
  const s = S.emptyState(); s.week = Array(7).fill(360);
  const sj = S.addSubject(s, { name: 'BV', exam, target }, T0); S.addTopics(s, sj.id, Array.from({ length: n }, (_, i) => 'T' + i));
  S.updateSubject(s, sj.id, { target, reviewDays: 3 }, T0);
  for (const t of s.topics) t.done = { lectura: '2026-12-24', esquema: '2026-12-25' };
  return s;
};
const ses = (s, t = s.topics[0]) => [...E.buildPlan(s, T0).days.values()].flat().filter(k => k.tid === t.id && k.kind === 'sesion' && !k.window);

test('vueltas: primera sesión + 3 repasos; la primera lleva más tiempo', () => {
  const s = mk('2027-01-23'), l = ses(s);
  assert.equal(l.length, 4); assert.equal(l[0].day, T);
  assert.ok(l[0].min > l[1].min);
  for (let i = 2; i < l.length; i++) assert.ok(l[i].day - l[i - 1].day >= 3, 'bien espaciados');
  assert.equal(ses(mk('2027-01-23', 10)).length, 5);
  s.topics[0].imp = 1; assert.equal(ses(s).length, 3);
});

test('solo cuenta recordar, y una vez al día', () => {
  const e = (date, res) => ({ date, res, tech: 'recitar' });
  assert.equal(E.vueltasDone([e('2026-12-20', 3), e('2026-12-20', 3), e('2026-12-20', 3)]), 1);
  assert.equal(E.vueltasDone([e('2026-12-20', 3), e('2026-12-22', 3), e('2026-12-24', 1)]), 2);
  const s = mk('2027-01-23'); s.topics[0].log = [e('2026-12-25', 1)];
  assert.equal(ses(s)[0].day, T, '«no me lo sé» vuelve mañana'); assert.equal(ses(s).length, 4, 'fallar no suma vuelta');
});

test('huecos: 20-40 % a una semana, 5-10 % a un año, y dentro del margen al planificar', () => {
  assert.deepEqual(E.gapRange(7).map(v => +(v / 7).toFixed(2)), [0.2, 0.4]);
  assert.deepEqual(E.gapRange(365).map(v => +(v / 365).toFixed(2)), [0.05, 0.1]);
  const s = { target: 9 }, t = {};
  for (let D = 4; D < 200; D++) for (let ok = 1; ok < 4; ok++) {
    const g = E.nextGap(s, t, { day: 0, ok, E: D, W: Math.max(1, D - 3) }), [lo, hi] = E.gapRange(D);
    assert.ok(g >= 1 && g >= Math.floor(lo) && g <= Math.max(1, Math.ceil(hi)), `${D} ${ok}: ${g}`);
  }
});

test('vueltas completas: descansa hasta el repaso final, o mantenimiento si falta mucho', () => {
  const log = ['2026-12-10', '2026-12-14', '2026-12-19', '2026-12-25'].map(date => ({ date, res: 3, tech: 'recitar' }));
  const a = mk('2027-01-10'); a.topics[0].log = log.map(x => ({ ...x }));
  assert.equal(ses(a).length, 0);
  assert.ok([...E.buildPlan(a, T0).days.values()].flat().some(k => k.window), 'pero sí en el repaso final');
  const b = mk('2027-04-20'); b.topics[0].log = log.map(x => ({ ...x }));
  assert.ok(ses(b).length >= 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/store.js';
import * as SR from '../js/srs.js';
import * as St from '../js/study.js';

const TODAY = '2027-01-04';
const all = ag => [...ag.byDay.values()].flat();

function world({ days = 30, likes = ['lectura', 'subrayado', 'mapas', 'flashcards', 'repasar'] } = {}) {
  const s = S.emptyState(); S.applyProfile(s, { likes });
  const sj = S.saveSubject(s, { name: 'Biotecnología Vegetal', kind: 'teorica' });
  S.addTopics(s, sj.id, Array.from({ length: 8 }, (_, i) => ({ name: `Tema ${i + 1}` })), TODAY);
  S.saveExam(s, { subjectId: sj.id, date: SR.addDays(TODAY, days) });
  return { s, sj };
}

test('designPlan: el formato del examen manda; lo «sí o sí» siempre entra', () => {
  const d = St.designPlan({ profile: { likes: ['lectura', 'subrayado', 'mapas', 'flashcards', 'repasar'] }, kind: 'teorica', exam: { formats: { test: 60, desarrollo: 40 } }, must: ['esquemas'] });
  assert.deepEqual(d.steps, ['lectura', 'esquemas', 'test', 'redactar', 'repasar']);
  assert.equal(St.stepName(d, 'lectura'), 'Lectura y subrayado');
  assert.ok(!d.dropOrder.includes('esquemas'), 'lo obligatorio no se puede quitar');
  assert.ok(d.unused.includes('flashcards'));
  const p = St.designPlan({ profile: { likes: [] }, kind: 'teorica', exam: { formats: { problemas: 100 }, open: 'si' }, must: [] });
  assert.ok(p.steps.includes('ejercicios') && p.steps.includes('rehacer') && p.steps.includes('consulta'));
});

test('readExamText entiende formatos, apuntes (también negados) y fallos que restan', () => {
  const r = St.readExamText('El examen es 60% tipo test, los fallos restan, y 40% de preguntas de desarrollo. No se pueden llevar apuntes. Tengo exámenes de otros años.');
  assert.equal(r.formats.test, 60); assert.equal(r.formats.desarrollo, 40);
  assert.equal(r.open, 'no'); assert.equal(r.penalty, true); assert.equal(r.past, true);
  assert.equal(St.readExamText('Se pueden llevar apuntes al examen').open, 'si');
  assert.equal(St.readExamText('Sin apuntes. Puedes llevar formulario').open, 'formulario');
});

test('parseExamReply lee la respuesta de Claude', () => {
  const r = St.parseExamReply('TEST: 70\nCORTAS: 0\nDESARROLLO: 30\nPROBLEMAS: 0\nPRACTICO: 0\nORAL: 0\nAPUNTES: no\nRESTA_FALLOS: sí\nRESUMEN: 40 preguntas');
  assert.equal(r.formats.test, 70); assert.equal(r.formats.desarrollo, 30);
  assert.equal(r.open, 'no'); assert.equal(r.penalty, true);
});

test('designPlanFor + applyDesign: agenda intercalada, simulacro y fecha de fin', () => {
  const { s, sj } = world();
  const end = SR.addDays(TODAY, 20);
  const opts = { exam: { formats: { test: 60, desarrollo: 40 }, past: true }, must: ['esquemas'], start: TODAY, end, reviewDays: 3 };
  const d = S.designPlanFor(s, sj.id, opts, TODAY);
  assert.ok(d.steps.includes('esquemas'));
  S.applyDesign(s, sj.id, d, opts);
  const x = S.subjectOf(s, sj.id);
  assert.deepEqual(x.passes.map(v => v.k), d.steps);
  const ag = S.agendaOf(s, TODAY), tasks = all(ag).filter(k => k.sid === sj.id);
  assert.ok(tasks.filter(k => k.kind === 'pass').every(k => k.day <= SR.toDay(end)), 'ninguna vuelta después de la fecha de fin');
  const first = ag.byDay.get(SR.toDay(TODAY)) || [];
  assert.ok(first.length >= 1 && first.length <= 4);
  const mock = tasks.filter(k => k.kind === 'mock');
  assert.equal(mock.length, 1);
  assert.equal(mock[0].day, SR.toDay(SR.addDays(TODAY, 30)) - 3, 'el simulacro abre los días de repaso');
  S.markMock(s, sj.id, SR.fromDay(mock[0].day), 7.5);
  assert.equal(all(S.agendaOf(s, TODAY)).filter(k => k.kind === 'mock').length, 0, 'hecho, desaparece');
  // rediseñar conserva los ids de las vueltas que siguen
  const ids = new Map(x.passes.map(v => [v.k, v.id]));
  const d2 = S.designPlanFor(s, sj.id, { ...opts, must: ['esquemas', 'mapas'] }, TODAY);
  S.applyDesign(s, sj.id, d2, opts);
  for (const v of S.subjectOf(s, sj.id).passes) if (ids.has(v.k)) assert.equal(v.id, ids.get(v.k));
});

test('si falta tiempo, quita pasos opcionales pero nunca los obligatorios', () => {
  const { s, sj } = world({ days: 9 });
  const d = S.designPlanFor(s, sj.id, { exam: { formats: { test: 60, desarrollo: 40 } }, must: ['esquemas', 'mapas'], start: TODAY, reviewDays: 2 }, TODAY);
  assert.ok(d.dropped.length >= 1);
  assert.ok(d.steps.includes('esquemas') && d.steps.includes('mapas') && d.steps.includes('lectura'));
});

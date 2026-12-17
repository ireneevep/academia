import test from 'node:test';
import assert from 'node:assert/strict';
import * as St from '../js/study.js';
import * as SR from '../js/srs.js';
import * as S from '../js/store.js';

test('recomendación: siempre hay un paso de recordar sin mirar y uno de repaso', () => {
  for (const likes of [[], ['lectura', 'subrayado'], ['mapas', 'flashcards'], ['ejercicios']]) {
    for (const [k] of St.KINDS) {
      const r = St.recommend({ likes }, k);
      assert.equal(r.steps[0], 'lectura');
      assert.equal(r.steps.at(-1), 'repasar');
      assert.ok(r.steps.some(x => ['retrieve', 'practice'].includes(St.ACT[x].role)), `${k} ${likes}`);
      if (k !== 'teorica') assert.ok(r.steps.includes('ejercicios'));
      assert.equal(new Set(r.steps).size, r.steps.length);
    }
  }
  const sub = St.recommend({ likes: ['lectura', 'subrayado'] }, 'teorica');
  assert.ok(sub.steps.includes('test') && sub.why.some(w => /autoevaluación/.test(w)));
  assert.ok(St.recommend({ likes: ['mapas', 'flashcards'] }, 'teorica').steps.includes('mapas'));
});

test('perfil: cambia el % de repaso y el ritmo inicial', () => {
  const s = S.emptyState();
  S.saveSubject(s, { name: 'A' });
  S.applyProfile(s, { speed: 'lento', reviews: 'muchos', vueltas: 'si', likes: ['flashcards'] });
  assert.equal(s.settings.srs.target, 0.9); assert.equal(s.settings.srs.pace, 0.8); assert.ok(s.profile.done);
  assert.ok(s.subjects[0].passes.some(v => v.k === 'flashcards'));
  const slow = SR.previewIntervals(s.settings.srs), base = SR.previewIntervals({});
  assert.ok(slow[0] <= base[0] && slow.at(-1) < base.at(-1));
});

test('vueltas: progreso, vuelta actual y siguiente paso según el método', () => {
  const s = S.emptyState();
  const sj = S.saveSubject(s, { name: 'Genética', passes: [{ id: 'v1', name: 'Leer' }, { id: 'v2', name: 'Esquemas' }], method: 'vueltas' });
  const ts = S.addTopics(s, sj.id, [{ name: 'T1' }, { name: 'T2' }], '2026-12-01');
  S.togglePass(s, ts[0].id, 'v1', '2026-12-01');
  let pr = St.progressOf(sj, S.topicsOfSubject(s, sj.id));
  assert.equal(pr.done, 1); assert.equal(pr.total, 4); assert.equal(pr.round, 0);
  assert.equal(pr.next.topic.id, ts[1].id); assert.equal(pr.next.pass.id, 'v1');
  sj.method = 'temas';
  pr = St.progressOf(sj, S.topicsOfSubject(s, sj.id));
  assert.equal(pr.next.topic.id, ts[0].id); assert.equal(pr.next.pass.id, 'v2');
  assert.equal(S.togglePass(s, ts[0].id, 'v1', '2026-12-02'), false, 'volver a tocar desmarca');
  // quitar un paso borra sus marcas
  S.togglePass(s, ts[0].id, 'v2', '2026-12-02');
  S.saveSubject(s, { id: sj.id, passes: [{ id: 'v1', name: 'Leer' }] });
  assert.deepEqual(ts[0].passes, {});
  // al registrar una sesión se pueden marcar pasos
  S.recordSession(s, { date: '2026-12-03', items: [{ topicId: ts[1].id, kind: 'learn', rating: 3, passes: ['v1', 'inventado'] }] });
  assert.deepEqual(Object.keys(ts[1].passes), ['v1']);
});

test('boletines: suma sin pasarse del total', () => {
  const s = S.emptyState();
  const sj = S.saveSubject(s, { name: 'Bioestadística', kind: 'practica' });
  const b = S.saveSheet(s, sj.id, { name: 'Boletín 1', total: 3 });
  for (let i = 0; i < 5; i++) S.bumpSheet(s, sj.id, b.id, 1);
  assert.equal(b.done, 3);
  S.bumpSheet(s, sj.id, b.id, -1);
  assert.deepEqual(St.sheetsSummary(sj.sheets), { total: 3, done: 2, frac: 2 / 3 });
  S.saveSheet(s, sj.id, { id: b.id, name: 'B1', total: 1 });
  assert.equal(b.done, 1);
});

test('prioridades: lee la respuesta de Claude y la empareja con tus temas', () => {
  const text = `No pude abrir nada raro.
**# 1 | Tema 1. Fotosíntesis | Alta | sale en 4 de 5 exámenes**
- Fase luminosa | alta
- Fotorrespiración | media
# 2 | Respiración | baja | poco peso
* Glucólisis | baja
# 3 | Hormonas vegetales | media | -
# 9 | Tema 9. Algo nuevo | alta | aparece siempre`;
  const p = St.parsePriorities(text);
  assert.equal(p.length, 4);
  assert.deepEqual(p[0].subs.map(x => x.importance), ['alta', 'media']);
  assert.equal(p[0].importance, 'alta'); assert.equal(p[1].importance, 'baja');
  const s = S.emptyState();
  const sj = S.saveSubject(s, { name: 'Vegetal' });
  const ts = S.addTopics(s, sj.id, [{ name: 'Fotosíntesis' }, { name: 'Respiración celular' }, { name: 'Hormonas vegetales' }], '2026-12-01');
  const m = St.matchPriorities(p, S.topicsOfSubject(s, sj.id));
  assert.deepEqual(m.map(x => x.topic?.id || null), [ts[0].id, ts[1].id, ts[2].id, null]);
  const r = S.applyPriorities(s, sj.id, m, '2026-12-01');
  assert.deepEqual(r, { updated: 3, created: 1 });
  assert.equal(ts[0].importance, 'alta'); assert.equal(ts[0].subs.length, 2);
  assert.equal(S.topicsOfSubject(s, sj.id).at(-1).name, 'Tema 9. Algo nuevo');
  assert.ok(St.priorityPrompt('Vegetal', ts).includes('1. Fotosíntesis'));
});

test('prioridad: alta repasa más a menudo y va más cerca del examen', () => {
  const s = S.emptyState();
  const sj = S.saveSubject(s, { name: 'X' });
  const ts = S.addTopics(s, sj.id, [{ name: 'A' }, { name: 'B' }, { name: 'C' }], '2026-12-01');
  for (const t of ts) S.recordSession(s, { date: '2026-12-01', items: [{ topicId: t.id, kind: 'learn', rating: 3 }] });
  ts[0].importance = 'alta'; ts[2].importance = 'baja';
  let sch = S.scheduleOf(s, '2026-12-01');
  assert.ok(sch.get(ts[0].id).due <= sch.get(ts[1].id).due && sch.get(ts[1].id).due <= sch.get(ts[2].id).due);
  for (const t of ts) S.recordSession(s, { date: '2026-12-04', items: [{ topicId: t.id, kind: 'review', rating: 4 }] });
  S.saveExam(s, { subjectId: sj.id, date: '2026-12-09' });
  sch = S.scheduleOf(s, '2026-12-05');
  const d = ts.map(t => sch.get(t.id).dueDate);
  assert.ok(d.every(x => x < '2026-12-09'));
  assert.ok(d[0] >= d[1] && d[0] >= d[2], 'la alta, lo más cerca del examen');
});

test('migración a v4.1: perfil, pasos por defecto y la copia de la v3 no se pisa', () => {
  const v4 = { schema: 5, subjects: [{ id: 's', name: 'X', color: '#000' }], topics: [{ id: 't', subjectId: 's', name: 'T' }], log: [] };
  const s = S.migrate(v4);
  assert.equal(s.schema, S.SCHEMA); assert.equal(s.profile.done, false);
  assert.ok(s.subjects[0].passes.length >= 3); assert.equal(s.subjects[0].method, 'vueltas');
  assert.deepEqual(s.topics[0].passes, {}); assert.deepEqual(s.topics[0].subs, []);
  const again = S.migrate(JSON.parse(S.exportJSON(s)));
  assert.deepEqual(again.subjects, s.subjects);
});

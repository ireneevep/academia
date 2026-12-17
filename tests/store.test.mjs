import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/store.js';

test('migración desde la v4: asignaturas, temas, examen, pasos hechos y repasos', () => {
  const old = {
    schema: 7,
    subjects: [{ id: 's1', name: 'BV', color: '#20a98a', kind: 'teorica', passes: [{ id: 'v1', k: 'lectura' }, { id: 'v2', k: 'esquemas' }, { id: 'v3', k: 'flashcards' }] },
               { id: 's2', name: 'TM', kind: 'practica', passes: [{ id: 'w1', k: 'lectura' }] }],
    exams: [{ id: 'e1', subjectId: 's1', date: '2027-01-16' }],
    topics: [{ id: 't1', subjectId: 's1', name: 'Tema 1', position: 0, passes: { v1: '2026-12-10', v2: '2026-12-12', v3: '2026-12-13' } }, { id: 't2', subjectId: 's1', name: 'Tema 2', position: 1, passes: {} }],
    log: [{ topicId: 't1', date: '2026-12-14', rating: 4, kind: 'review' }, { topicId: 't1', date: '2026-12-10', rating: 3, kind: 'learn' }],
    rewards: { cromos: 3 }
  };
  const s = S.migrate(old, '2026-12-17');
  assert.equal(s.schema, S.SCHEMA);
  assert.equal(s.subjects[0].exam, '2027-01-16');
  assert.equal(s.subjects[1].exercises, true);
  const t1 = S.topicOf(s, 't1');
  assert.deepEqual(t1.done, { lectura: '2026-12-10', esquema: '2026-12-12' });
  assert.deepEqual(t1.log, [{ date: '2026-12-14', tech: null, res: 3 }]);
  assert.equal(s.rewards, undefined, 'los cromos ya no están en el estado');
  assert.deepEqual(S.migrate(JSON.parse(JSON.stringify(s)), '2026-12-17'), s, 'migrar dos veces no cambia nada');
});

test('lista de temas pegada', () => {
  assert.deepEqual(S.parseTopicList('1. Cultivo in vitro\n- Agrobacterium\n\n  • CRISPR  \nTema 4. Biorreactores'), ['Cultivo in vitro', 'Agrobacterium', 'CRISPR', 'Tema 4. Biorreactores']);
});

test('copia de seguridad: exportar e importar', () => {
  const s = S.emptyState();
  const sj = S.addSubject(s, { name: 'BV', exam: '2027-01-16' }, '2026-12-17');
  S.addTopics(s, sj.id, ['A', 'B']);
  const back = S.importText(S.exportText(s));
  assert.equal(back.topics.length, 2);
  assert.throws(() => S.importText('{"x":1}'));
});

test('límites de los ajustes', () => {
  const s = S.emptyState();
  const sj = S.addSubject(s, { name: 'BV' }, '2026-12-17');
  S.updateSubject(s, sj.id, { fixed: { lectura: 0 }, reviewDays: 99, mins: { sesion: 1 } }, '2026-12-17');
  const x = S.subjectOf(s, sj.id);
  assert.equal(x.fixed.lectura, 1); assert.equal(x.reviewDays, 14); assert.equal(x.mins.sesion, 5);
  assert.equal(x.fixed.start, '2026-12-17');
});

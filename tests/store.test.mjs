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
  assert.deepEqual(S.parseTopicList('1. Cultivo in vitro\nTema 2. CRISPR\n\nTema 4. Biorreactores'), ['Cultivo in vitro', 'Tema 2. CRISPR', 'Tema 4. Biorreactores']);
});

test('índice con subapartados', () => {
  const idx = S.parseIndex('Tema 1. Transformación\n- Agrobacterium\n  • Biolística\nTema 2. Cultivo\n2.1 Medios\n2.2 Hormonas');
  assert.deepEqual(idx, [{ name: 'Tema 1. Transformación', subs: ['Agrobacterium', 'Biolística'] }, { name: 'Tema 2. Cultivo', subs: ['2.1 Medios', '2.2 Hormonas'] }]);
  const s = S.emptyState(); const sj = S.addSubject(s, { name: 'BV', exam: '2027-01-16' }, '2026-12-17');
  const [t] = S.addTopics(s, sj.id, idx);
  assert.equal(t.subs.length, 2);
  S.setFixed(s, t.id, 'lectura', '2026-12-18', t.subs[0].id);
  assert.ok(!t.done.lectura, 'el tema no está leído hasta acabar todos los subapartados');
  S.setFixed(s, t.id, 'lectura', '2026-12-19', t.subs[1].id);
  assert.equal(t.done.lectura, '2026-12-19');
  S.setFixed(s, t.id, 'esquema', '2026-12-19');
  assert.ok(t.subs.every(x => x.done.esquema), 'marcar el tema entero marca sus subapartados');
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

test('cronómetro y pomodoro: los descansos no cuentan como estudio', () => {
  const s = S.emptyState();
  S.startTimer(s, { mode: 'pomo' }, 0);
  const min = m => m * 60000;
  assert.equal(S.pomoInfo(s.timer, min(10)).phase, 'work');
  assert.equal(S.pomoInfo(s.timer, min(27)).phase, 'break');
  assert.equal(S.studiedMs(s.timer, min(27)), min(25));
  assert.equal(S.studiedMs(s.timer, min(40)), min(35));
  S.pauseTimer(s, min(40));
  assert.equal(S.elapsedMs(s.timer, min(90)), min(40), 'en pausa no corre');
  S.resumeTimer(s, min(90));
  assert.equal(S.elapsedMs(s.timer, min(95)), min(45));
});

test('tiempo por día y cómo llevas la carga', () => {
  const s = S.emptyState();
  S.addTime(s, { date: '2026-12-16', min: 90 }); S.addTime(s, { date: '2026-12-16', min: 30 });
  assert.equal(S.minutesByDay(s).get('2026-12-16'), 120);
  S.setFeel(s, '2026-12-16', -1); assert.equal(s.settings.factor, 0.9);
  S.setFeel(s, '2026-12-16', 0); assert.equal(s.settings.factor, 1, 'cambiar la respuesta deshace el ajuste');
  S.setFeel(s, '2026-12-15', -1); S.setFeel(s, '2026-12-16', -1);
  assert.equal(S.heavyStreak(s, '2026-12-17'), 2);
  const back = S.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(back.time.length, 2); assert.equal(back.settings.factor, 0.8);
});

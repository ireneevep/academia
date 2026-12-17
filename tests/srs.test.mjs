import test from 'node:test';
import assert from 'node:assert/strict';
import * as SR from '../js/srs.js';
import * as S from '../js/store.js';

const cfg = SR.normalizeSrs({});
const seq = (difficulty, learn, ratings, settings = {}) => SR.previewIntervals(settings, { difficulty, learn, ratings });

test('curva: R = 90 % cuando t = S y el intervalo baja al objetivo', () => {
  assert.ok(Math.abs(SR.retrievability(5, 5) - 0.9) < 1e-12);
  assert.equal(SR.retrievability(0, 3), 1);
  const S = 4, t = SR.daysToTarget(S, 0.85);
  assert.ok(Math.abs(SR.retrievability(t, S) - 0.85) < 1e-12);
});

test('intervalos: crecen si va bien y la dificultad los acorta', () => {
  const media = seq('media', 3, [3, 3, 3, 3, 3]);
  assert.deepEqual(media, [3, 7, 15, 33, 73, 161]);
  for (let i = 1; i < media.length; i++) assert.ok(media[i] > media[i - 1]);
  const facil = seq('facil', 3, [3, 3, 3, 3, 3]), dificil = seq('dificil', 3, [3, 3, 3, 3, 3]);
  for (let i = 0; i < media.length; i++) { assert.ok(facil[i] >= media[i]); assert.ok(dificil[i] <= media[i]); }
  assert.ok(facil.at(-1) > media.at(-1) && dificil.at(-1) < media.at(-1));
});

test('valoraciones: fácil espacia más que bien, y me costó menos', () => {
  const f = seq('media', 3, [4, 4, 4]), b = seq('media', 3, [3, 3, 3]), c = seq('media', 3, [2, 2, 2]);
  for (let i = 1; i < 4; i++) { assert.ok(f[i] > b[i]); assert.ok(b[i] > c[i]); }
  // la valoración al estudiarlo por primera vez cambia el primer intervalo
  const first = [1, 2, 3, 4].map(r => seq('media', r, [])[0]);
  for (let i = 1; i < 4; i++) assert.ok(first[i] >= first[i - 1]);
  assert.ok(first[3] > first[0]);
});

test('olvido: «no lo recordaba» acorta el intervalo y cuenta como olvido', () => {
  const s = seq('media', 3, [3, 1, 3, 3]);
  assert.ok(s[2] < s[1]);
  const st = SR.replay({ difficulty: 'media' }, [
    { date: '2026-01-01', kind: 'learn', rating: 3 }, { date: '2026-01-04', kind: 'review', rating: 1 }], cfg);
  assert.equal(st.lapses, 1); assert.equal(st.reps, 1);
  assert.ok(st.S < 2);
});

test('objetivo de retención: más alto = repasos más frecuentes', () => {
  const a = seq('media', 3, [3, 3, 3], { target: 0.9 }), b = seq('media', 3, [3, 3, 3], { target: 0.8 });
  for (let i = 0; i < a.length; i++) assert.ok(a[i] <= b[i]);
  assert.ok(a.at(-1) < b.at(-1));
});

test('intervalos fijos: siguen tus pasos y vuelven al principio si olvidas', () => {
  const p = { mode: 'pasos', steps: [2, 5, 10, 20] };
  assert.deepEqual(seq('media', 3, [3, 3, 3, 3], p), [2, 5, 10, 20, 20]);
  assert.deepEqual(seq('media', 3, [3, 2, 4, 1], p), [2, 5, 5, 20, 2]);
  // los pasos se ordenan y se limpian
  assert.deepEqual(SR.normalizeSrs({ steps: [30, 'x', 1, 0, 7] }).steps, [1, 7, 30]);
});

test('ajustes: valores absurdos se acotan', () => {
  const c = SR.normalizeSrs({ target: 2, lapse: -1, grow: { 3: 0 }, maxDays: 1, examWindow: 99 });
  assert.equal(c.target, 0.95); assert.equal(c.lapse, 0.1); assert.equal(c.grow[3], 1); assert.equal(c.maxDays, 7); assert.equal(c.examWindow, 14);
  const big = seq('facil', 4, Array(12).fill(4));
  assert.ok(big.every(n => n <= 180));
});

test('replay: el orden de entrada no importa (determinista)', () => {
  const evs = [
    { date: '2026-01-10', kind: 'review', rating: 3 }, { date: '2026-01-01', kind: 'learn', rating: 2 },
    { date: '2026-01-04', kind: 'review', rating: 4 }];
  const a = SR.replay({ difficulty: 'dificil' }, evs, cfg), b = SR.replay({ difficulty: 'dificil' }, [...evs].reverse(), cfg);
  assert.deepEqual(a, b);
  assert.equal(a.lastDate, '2026-01-10'); assert.equal(a.history[0].kind, 'learn');
});

function mk() {
  const s = S.emptyState();
  const sj = S.saveSubject(s, { name: 'Bioquímica' });
  const ts = S.addTopics(s, sj.id, S.parseTopicList('Tema 1 | fácil\nTema 2\nTema 3 | difícil\nTema 4'), '2026-12-01');
  return { s, sj, ts };
}

test('agenda: estados nuevo, hoy, atrasado y pendiente', () => {
  const { s, ts } = mk();
  S.recordSession(s, { date: '2026-12-01', items: [{ topicId: ts[0].id, kind: 'learn', rating: 3 }, { topicId: ts[1].id, kind: 'learn', rating: 3 }] });
  S.recordSession(s, { date: '2026-12-09', items: [{ topicId: ts[2].id, kind: 'learn', rating: 3 }] });
  const sch = S.scheduleOf(s, '2026-12-10');
  assert.equal(sch.get(ts[3].id).status, 'nuevo');
  assert.equal(sch.get(ts[1].id).status, 'atrasado'); // media: 3 días
  assert.equal(sch.get(ts[2].id).status, 'pendiente');
  const x = sch.get(ts[0].id);
  assert.ok(x.R < 1 && x.R > 0.5);
  const fc = SR.forecast(sch, '2026-12-10', '2026-12-20');
  assert.equal(fc.get('2026-12-10'), 2); // los atrasados cuentan para hoy
});

test('examen: los repasos que caerían después se adelantan y se reparten', () => {
  const { s, sj, ts } = mk();
  for (const t of ts) S.recordSession(s, { date: '2026-12-01', items: [{ topicId: t.id, kind: 'learn', rating: 4 }] });
  S.saveExam(s, { subjectId: sj.id, date: '2026-12-05' });
  const sch = S.scheduleOf(s, '2026-12-02');
  const dues = ts.map(t => sch.get(t.id).dueDate);
  for (const d of dues) assert.ok(d < '2026-12-05' && d >= '2026-12-02');
  assert.ok(new Set(dues).size >= 2, 'no caen todos la víspera');
  assert.ok(ts.every(t => sch.get(t.id).guarded));
  // el más frágil (difícil) va más cerca del examen que el fácil
  assert.ok(sch.get(ts[2].id).dueDate >= sch.get(ts[0].id).dueDate);
  // sin protección de examen, cae cuando diga la curva
  s.settings.srs.examGuard = false;
  assert.ok(S.scheduleOf(s, '2026-12-02').get(ts[0].id).dueDate > '2026-12-05');
});

test('mover a mano: vale hasta la siguiente sesión', () => {
  const { s, ts } = mk();
  const id = ts[1].id;
  S.recordSession(s, { date: '2026-12-01', items: [{ topicId: id, kind: 'learn', rating: 3 }] });
  S.setManualDue(s, id, '2026-12-08', '2026-12-01');
  let x = S.scheduleOf(s, '2026-12-02').get(id);
  assert.equal(x.dueDate, '2026-12-08'); assert.ok(x.manual);
  S.recordSession(s, { date: '2026-12-08', items: [{ topicId: id, kind: 'review', rating: 3 }] });
  x = S.scheduleOf(s, '2026-12-08').get(id);
  assert.ok(!x.manual); assert.equal(ts[1].manualDue, null);
});

test('registro: reparte los minutos, deshacer y borrar recalculan', () => {
  const { s, ts } = mk();
  const made = S.recordSession(s, { date: '2026-12-01', minutes: 50, items: [{ topicId: ts[0].id, kind: 'learn', rating: 3 }, { topicId: ts[1].id, kind: 'learn', rating: 2 }, { topicId: ts[2].id, kind: 'learn', rating: 4 }] });
  assert.equal(made.reduce((a, l) => a + l.minutes, 0), 50);
  assert.equal(S.minutesByDay(s).get('2026-12-01'), 50);
  S.recordSession(s, { date: '2026-12-02', minutes: 30 });
  assert.equal(S.minutesByDay(s).get('2026-12-02'), 30);
  assert.equal(S.recordSession(s, { date: '2026-12-02' }).length, 0, 'sin temas ni minutos no se guarda nada');
  S.deleteSessionGroup(s, made[0].sid);
  assert.equal(S.scheduleOf(s, '2026-12-03').get(ts[0].id).status, 'nuevo');
  const st = S.statsFor(s, '2026-12-01', '2026-12-31');
  assert.equal(st.total, 30); assert.equal(st.learns, 0);
});

test('estadísticas: recordados y racha', () => {
  const { s, ts } = mk();
  S.recordSession(s, { date: '2026-12-01', items: [{ topicId: ts[0].id, kind: 'learn', rating: 3 }] });
  S.recordSession(s, { date: '2026-12-02', items: [{ topicId: ts[0].id, kind: 'review', rating: 1 }] });
  S.recordSession(s, { date: '2026-12-03', items: [{ topicId: ts[0].id, kind: 'review', rating: 3 }] });
  const st = S.statsFor(s, '2026-12-01', '2026-12-31');
  assert.equal(st.reviews, 2); assert.equal(st.recall, 0.5);
  assert.equal(S.activityStreak(s, '2026-12-03'), 3);
  assert.equal(S.activityStreak(s, '2026-12-04'), 3);
  assert.equal(S.activityStreak(s, '2026-12-05'), 0);
});

test('lista de temas: dificultad por línea y por defecto', () => {
  const l = S.parseTopicList('- Tema 1 | Difícil\nTema 2\n\nNombre | dificultad\nTema 3 | fácil', 'facil');
  assert.deepEqual(l.map(x => x.difficulty), ['dificil', 'facil', 'facil']);
  assert.equal(l.length, 3);
});

test('migración desde la v3: temas a su asignatura y sesiones a la curva', () => {
  const old = {
    schema: 4, onboarded: true,
    subjects: [{ id: 's1', name: 'Genética', color: '#20a98a' }],
    exams: [{ id: 'e1', subjectId: 's1', date: '2027-01-20', target: 8 }],
    topics: [{ id: 't1', examId: 'e1', name: 'Mendel', difficulty: 'dificil' }, { id: 't2', examId: 'e1', name: 'Ligamiento' }],
    log: [
      { id: 'a', date: '2026-11-01', topicId: 't1', minutes: 40, phase: 1, perceived: 'dificil' },
      { id: 'b', date: '2026-11-05', topicId: 't1', minutes: 20, kind: 'review', understanding: 5 },
      { id: 'c', date: '2026-11-06', minutes: 30 },
      { id: 'd', date: '2026-11-07', topicId: 't2', minutes: 0, status: 'skipped' }
    ],
    settings: { heat: [2, 3, 5], speeds: { x: 1 } },
    grades: { s1: { target: 8, components: [], items: [] } }
  };
  const s = S.migrate(old);
  assert.equal(s.schema, S.SCHEMA);
  assert.deepEqual(s.topics.map(t => [t.subjectId, t.difficulty]), [['s1', 'dificil'], ['s1', 'media']]);
  const ev = S.eventsByTopic(s).get('t1');
  assert.deepEqual(ev.map(e => [e.kind, e.rating]), [['learn', 2], ['review', 4]]);
  assert.ok(!S.eventsByTopic(s).get('t2'), 'las tareas saltadas no cuentan');
  assert.equal(S.minutesByDay(s).get('2026-11-06'), 30);
  assert.equal(s.settings.srs.mode, 'curva');
  assert.ok(!('speeds' in s.settings));
  assert.equal(s.grades.s1.target, 8);
  assert.equal(S.scheduleOf(s, '2026-11-10').get('t1').status !== 'nuevo', true);
  // una copia de la v4 se restaura igual
  const again = S.importJSON(S.exportJSON(s));
  assert.deepEqual(again.log, s.log); assert.deepEqual(again.topics, s.topics);
});

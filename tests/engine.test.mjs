import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';

const TODAY = '2026-12-17';
const D = iso => E.toDay(iso);
const all = p => [...p.days.values()].flat();

function world({ n = 8, exam = '2027-01-16', exercises = false, past = false, offs = [], week } = {}) {
  const s = S.emptyState();
  if (week) s.week = week;
  for (const d of offs) S.setDay(s, d, 0);
  const sj = S.addSubject(s, { name: 'Biotecnología Vegetal', exam, exercises, past }, TODAY);
  S.addTopics(s, sj.id, Array.from({ length: n }, (_, i) => `Tema ${i + 1}`));
  return { s, sj, ts: S.topicsOf(s, sj.id) };
}

test('fase fija: 3 días de lectura y luego 4 de esquemas, cada esquema después de su lectura', () => {
  const { s, sj, ts } = world();
  const p = E.buildPlan(s, TODAY);
  const fx = all(p).filter(k => k.sid === sj.id && k.kind !== 'sesion');
  const T = D(TODAY);
  for (const t of ts) {
    const l = fx.find(k => k.tid === t.id && k.kind === 'lectura'), e = fx.find(k => k.tid === t.id && k.kind === 'esquema');
    assert.ok(l.day >= T && l.day <= T + 2, 'lectura en los 3 primeros días');
    assert.ok(e.day >= T + 3 && e.day <= T + 6, 'esquema en los 4 siguientes');
    assert.ok(e.day > l.day);
  }
  assert.deepEqual([0, 1, 2].map(i => fx.filter(k => k.day === T + i && k.kind === 'lectura').length), [3, 3, 2], '8 temas en 3 días: 3, 3, 2');
  assert.ok(!all(p).some(k => k.kind === 'ejercicios'), 'sin ejercicios si la asignatura no los tiene');
});

test('un día libre alarga el bloque en vez de amontonar', () => {
  const { s, sj } = world({ offs: ['2026-12-18'] });
  const p = E.buildPlan(s, TODAY);
  assert.equal((p.days.get(D('2026-12-18')) || []).length, 0);
  const reads = all(p).filter(k => k.kind === 'lectura').map(k => k.day);
  assert.equal(Math.max(...reads), D('2026-12-20'));
  assert.equal(p.info.get(sj.id).blocks[0].to, D('2026-12-20'));
});

test('con ejercicios: van tras los esquemas y la fase variable alterna teoría y ejercicios', () => {
  const { s, sj, ts } = world({ exercises: true, n: 4 });
  const p = E.buildPlan(s, TODAY), T = D(TODAY);
  const ex = all(p).filter(k => k.kind === 'ejercicios');
  assert.equal(new Set(ex.map(k => k.tid)).size, 4); // 90 min: puede ir en 2 bloques
  assert.ok(ex.every(k => k.day >= T + 7 && k.day <= T + 8));
  for (const t of ts) {
    const ses = all(p).filter(k => k.tid === t.id && k.kind === 'sesion' && !k.window).sort((a, b) => a.day - b.day);
    assert.ok(ses.length >= 2);
    const esq = Math.max(...all(p).filter(k => k.tid === t.id && k.kind === 'esquema').map(k => k.day)), exEnd = Math.max(...ex.filter(k => k.tid === t.id).map(k => k.day));
    assert.equal(ses[0].day, esq + 1, 'primer repaso al día siguiente del esquema');
    assert.ok(ses.filter(k => k.day <= exEnd).every(k => E.catOf(k.tech) === 'teoria'), 'antes de hacer sus ejercicios, solo teoría');
    const post = ses.filter(k => k.day > exEnd);
    for (let i = 1; i < post.length; i++) assert.notEqual(E.catOf(post[i].tech), E.catOf(post[i - 1].tech), 'después alterna teoría y ejercicios');
  }
});

test('fase variable: nunca la misma técnica dos veces seguidas y respeta las horas del día', () => {
  const { s, sj, ts } = world({ week: [240, 240, 240, 240, 240, 240, 240] });
  const p = E.buildPlan(s, TODAY);
  for (const t of ts) {
    const ses = all(p).filter(k => k.tid === t.id && k.kind === 'sesion' && !k.window).sort((a, b) => a.day - b.day);
    for (let i = 1; i < ses.length; i++) assert.notEqual(ses[i].tech, ses[i - 1].tech);
  }
  for (const [d, l] of p.days) {
    const fixed = l.filter(k => k.kind !== 'sesion').reduce((a, k) => a + k.min, 0);
    const var_ = l.filter(k => k.kind === 'sesion' && !k.window).reduce((a, k) => a + k.min, 0);
    if (var_) assert.ok(fixed + var_ <= p.cap(d), `día ${E.fromDay(d)} dentro de las horas`);
  }
});

test('lo que respondes decide cuándo vuelve el tema', () => {
  const { s, ts } = world();
  for (const t of ts) { S.setFixed(s, t.id, 'lectura', '2026-12-10'); S.setFixed(s, t.id, 'esquema', '2026-12-12'); }
  S.logSession(s, ts[0].id, 'recitar', 1, TODAY);
  S.logSession(s, ts[1].id, 'recitar', 3, TODAY);
  S.logSession(s, ts[1].id, 'flashcards', 3, '2026-12-15');
  const p = E.buildPlan(s, TODAY);
  const first = tid => all(p).filter(k => k.tid === tid && k.kind === 'sesion').sort((a, b) => a.day - b.day)[0].day;
  assert.equal(first(ts[0].id), D(TODAY) + 1, '«no me lo sé»: mañana');
  assert.ok(first(ts[1].id) >= D(TODAY) + 4, '«me lo sé» dos veces: se aleja');
  assert.notEqual(all(p).find(k => k.tid === ts[0].id && k.kind === 'sesion').tech, 'recitar', 'rota la técnica');
});

test('hacer la tarea de hoy no mete otra nueva hoy', () => {
  const { s, ts } = world();
  const T = D(TODAY);
  const before = E.buildPlan(s, TODAY).days.get(T).map(k => k.tid);
  S.setFixed(s, before[0], 'lectura', TODAY);
  const after = E.buildPlan(s, TODAY).days.get(T).map(k => k.tid);
  assert.deepEqual(after, before.slice(1));
  // fase variable
  const w = world();
  for (const t of w.ts) { S.setFixed(w.s, t.id, 'lectura', '2026-12-10'); S.setFixed(w.s, t.id, 'esquema', '2026-12-12'); }
  const b2 = E.buildPlan(w.s, TODAY).days.get(T).filter(k => k.kind === 'sesion');
  S.logSession(w.s, b2[0].tid, b2[0].tech, 3, TODAY);
  const a2 = E.buildPlan(w.s, TODAY).days.get(T).filter(k => k.kind === 'sesion');
  assert.deepEqual(a2.map(k => k.tid), b2.slice(1).map(k => k.tid));
});

test('un bloque atrasado se recoloca desde hoy, al ritmo del bloque', () => {
  const { s, sj, ts } = world();
  S.updateSubject(s, sj.id, { fixed: { start: '2026-12-01' } }, TODAY);
  S.setFixed(s, ts[0].id, 'lectura', '2026-12-01');
  const p = E.buildPlan(s, TODAY), T = D(TODAY);
  const reads = all(p).filter(k => k.kind === 'lectura');
  assert.equal(reads.length, 7);
  assert.ok(reads.every(k => k.day >= T && k.late));
  assert.ok(reads.filter(k => k.day === T).length >= 3, 'al menos al ritmo del bloque');
  assert.ok(Math.max(...reads.map(k => k.day)) <= T + 2);
});

test('días de repaso: solo esa asignatura, todos los temas, simulacro el primero', () => {
  const { s, sj } = world({ past: true });
  const other = S.addSubject(s, { name: 'Genética', exam: '2027-01-30' }, TODAY);
  S.addTopics(s, other.id, ['Mendel', 'Ligamiento']);
  const p = E.buildPlan(s, TODAY), Ex = D('2027-01-16');
  for (let d = Ex - 3; d < Ex; d++) {
    const l = p.days.get(d) || [];
    assert.ok(l.length && l.every(k => k.sid === sj.id), 'solo Biotecnología Vegetal');
    assert.equal(new Set(l.filter(k => k.tid).map(k => k.tid)).size, 8, 'todos los temas cada día');
  }
  assert.equal(p.days.get(Ex - 3)[0].kind, 'simulacro');
  assert.equal((p.days.get(Ex) || []).length, 0, 'el día del examen no hay tareas');
  S.addMock(s, sj.id, '2027-01-12', 6.5);
  assert.ok(!all(E.buildPlan(s, TODAY)).some(k => k.kind === 'simulacro' && k.sid === sj.id));
});

test('se puede elegir la técnica del próximo repaso', () => {
  const { s, ts } = world();
  for (const t of ts) { S.setFixed(s, t.id, 'lectura', '2026-12-10'); S.setFixed(s, t.id, 'esquema', '2026-12-12'); }
  S.setNext(s, ts[2].id, 'examen');
  const k = all(E.buildPlan(s, TODAY)).filter(x => x.tid === ts[2].id && x.kind === 'sesion').sort((a, b) => a.day - b.day)[0];
  assert.equal(k.tech, 'examen');
  S.logSession(s, ts[2].id, 'examen', 2, TODAY);
  assert.equal(S.topicOf(s, ts[2].id).next, null);
});

test('agrupa las tareas del día por técnica', () => {
  const g = E.groupTasks([{ sid: 'a', kind: 'sesion', tech: 'flashcards', tid: '1', min: 30 }, { sid: 'a', kind: 'sesion', tech: 'flashcards', tid: '2', min: 30 }, { sid: 'a', kind: 'lectura', tech: null, tid: '3', min: 60 }]);
  assert.equal(g.length, 2);
  assert.equal(g[0].tasks.length, 2); assert.equal(g[0].min, 60);
});

test('varias asignaturas: como mucho N al día, carga pareja y nunca más que tus horas', () => {
  const s = S.emptyState(); s.settings.maxSubjects = 2;
  const defs = [['BV', '2027-01-16', 8], ['TM', '2027-01-20', 6], ['GEN', '2027-01-23', 7], ['BQ', '2027-01-28', 10]];
  for (const [n, ex, k] of defs) { const sj = S.addSubject(s, { name: n, exam: ex }, TODAY); S.addTopics(s, sj.id, Array.from({ length: k }, (_, i) => `T${i + 1}`)); }
  const p = E.buildPlan(s, TODAY);
  for (const [d, l] of p.days) {
    assert.ok(l.reduce((a, k) => a + k.min, 0) <= p.cap(d), `${E.fromDay(d)} dentro de tus horas`);
    assert.ok(new Set(l.map(k => k.sid)).size <= 2, `${E.fromDay(d)}: como mucho 2 asignaturas`);
  }
});

test('el ritmo (cómo llevas la carga) reduce las horas que usa el plan', () => {
  const { s } = world();
  s.settings.factor = 0.8;
  const p = E.buildPlan(s, TODAY);
  assert.equal(p.cap(E.toDay(TODAY)), 336);
});

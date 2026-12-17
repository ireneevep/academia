import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/plan.js';
import * as SR from '../js/srs.js';
import * as S from '../js/store.js';

const TODAY = '2027-01-04'; // lunes
const PASSES = [{ id: 'v1', name: 'Lectura', k: 'lectura' }, { id: 'v2', name: 'Esquemas', k: 'esquemas' }, { id: 'v3', name: 'Flashcards', k: 'flashcards' }, { id: 'r', name: 'Repasar', k: 'repasar' }];

function world({ n = 8, days = 30, reviewDays = 3, style = 'escalonado', perDay = 4, extra = {} } = {}) {
  const s = S.emptyState();
  const sj = S.saveSubject(s, { name: 'Biotecnología Vegetal', method: 'vueltas', passes: PASSES.map(v => ({ ...v })) });
  S.addTopics(s, sj.id, Array.from({ length: n }, (_, i) => ({ name: `Tema ${i + 1}` })), TODAY);
  S.saveExam(s, { subjectId: sj.id, date: SR.addDays(TODAY, days), target: 7 });
  S.savePlan(s, sj.id, { start: TODAY, reviewDays, style });
  s.settings.load = P.normalizeLoad({ perDay, ...extra });
  return { s, sj };
}
const all = ag => [...ag.byDay.values()].flat();

test('vueltas escalonadas: en orden, espaciadas, a la par y antes de los días de repaso', () => {
  const { s, sj } = world();
  const ag = S.agendaOf(s, TODAY), inf = ag.info.get(sj.id);
  assert.equal(inf.overflow.length, 0);
  const E = SR.toDay(SR.addDays(TODAY, 30)), W = E - 3;
  const tasks = all(ag).filter(k => k.sid === sj.id);
  for (const t of S.topicsOfSubject(s, sj.id)) {
    const ps = tasks.filter(k => k.tid === t.id && k.kind === 'pass').sort((a, b) => a.day - b.day);
    assert.deepEqual(ps.map(k => k.passId), ['v1', 'v2', 'v3'], 'las tres vueltas, en orden (la de repasar no es vuelta)');
    for (let i = 1; i < ps.length; i++) assert.ok(ps[i].day > ps[i - 1].day, 'cada vuelta otro día');
    assert.ok(ps.at(-1).day < W, 'termina antes de los días de repaso');
    assert.ok(tasks.some(k => k.tid === t.id && k.kind === 'final' && k.day >= W && k.day < E), 'repaso en los días de repaso');
  }
  // a la par: antes de que el último tema empiece, el primero ya ha hecho su segunda vuelta
  const first = tasks.filter(k => k.passId === 'v1').sort((a, b) => a.day - b.day);
  const v2first = tasks.find(k => k.tid === first[0].tid && k.passId === 'v2');
  assert.ok(v2first.day < first.at(-1).day, 'se intercalan vueltas de temas viejos con temas nuevos');
  // los temas no entran todos de golpe
  assert.ok(first.at(-1).day - first[0].day >= 8, 'las entradas se reparten');
  // nunca más tareas que huecos un día normal
  for (const [d, l] of ag.byDay) if (d < W) assert.ok(l.length <= ag.cap(d), `día ${SR.fromDay(d)}`);
});

test('con poco tiempo el espaciado se comprime; si no cabe, avisa', () => {
  const holgado = S.agendaOf(world({ n: 4, days: 60 }).s, TODAY);
  const justo = S.agendaOf(world({ n: 10, days: 18 }).s, TODAY);
  const fH = [...holgado.info.values()][0].f, fJ = [...justo.info.values()][0].f;
  assert.ok(fJ < fH, `${fJ} < ${fH}`);
  const imposible = S.agendaOf(world({ n: 20, days: 6, perDay: 2 }).s, TODAY);
  assert.ok([...imposible.info.values()][0].overflow.length > 0);
});

test('prioridad alta: entra antes y se repasa dos veces en los días de repaso', () => {
  const { s, sj } = world({ n: 6 });
  const ts = S.topicsOfSubject(s, sj.id); ts[5].importance = 'alta';
  const ag = S.agendaOf(s, TODAY), tasks = all(ag);
  const firstIn = tasks.filter(k => k.passId === 'v1').sort((a, b) => a.day - b.day)[0];
  assert.equal(firstIn.tid, ts[5].id);
  assert.equal(tasks.filter(k => k.tid === ts[5].id && k.kind === 'final').length, 2);
  assert.equal(tasks.filter(k => k.tid === ts[0].id && k.kind === 'final').length, 1);
  // con «orden de la lista» manda la lista
  S.savePlan(s, sj.id, { order: 'orden' });
  const ag2 = S.agendaOf(s, TODAY);
  assert.equal(all(ag2).filter(k => k.passId === 'v1').sort((a, b) => a.day - b.day)[0].tid, ts[0].id);
});

test('días de repaso de un examen: las demás asignaturas no ponen nada', () => {
  const { s, sj } = world({ n: 6, days: 14, reviewDays: 3 });
  const other = S.saveSubject(s, { name: 'Genética', method: 'vueltas', passes: PASSES.map(v => ({ ...v, id: v.id + 'g' })) });
  S.addTopics(s, other.id, Array.from({ length: 6 }, (_, i) => ({ name: `G${i}` })), TODAY);
  S.saveExam(s, { subjectId: other.id, date: SR.addDays(TODAY, 30) });
  S.savePlan(s, other.id, { start: TODAY, reviewDays: 2 });
  // y una tercera sin plan, con un repaso que caería en esos días
  const third = S.saveSubject(s, { name: 'Química', method: 'libre', passes: [] });
  const [q] = S.addTopics(s, third.id, [{ name: 'Q1' }], TODAY);
  S.recordSession(s, { date: SR.addDays(TODAY, -2), items: [{ topicId: q.id, kind: 'learn', rating: 4 }] });
  const ag = S.agendaOf(s, TODAY);
  const E = SR.toDay(SR.addDays(TODAY, 14));
  for (let d = E - 3; d < E; d++) {
    assert.deepEqual(ag.reserved.get(d), [sj.id]);
    assert.ok((ag.byDay.get(d) || []).every(k => k.sid === sj.id), `solo ${sj.name} el ${SR.fromDay(d)}`);
  }
  assert.equal(ag.info.get(other.id).overflow.length, 0);
});

test('días con muchas clases: caben menos tareas; vacaciones sin clase', () => {
  const { s, sj } = world({ n: 8, days: 30, extra: { heavyFrom: 3 } });
  s.subjects[0].slots = [{ id: 'h', wd: 0, from: '08:00', to: '15:00', kind: '' }]; // lunes, 7 h
  s.term = { start: '2026-09-15', end: '2027-01-29' };
  const ag = S.agendaOf(s, TODAY);
  const lunes = SR.toDay('2027-01-11'), martes = lunes + 1;
  assert.equal(ag.hours(lunes), 7);
  assert.ok(ag.cap(lunes) < ag.cap(martes));
  assert.ok((ag.byDay.get(lunes) || []).length <= ag.cap(lunes));
  s.holidays = [{ id: 'v', from: '2027-01-11', to: '2027-01-11', name: 'Puente' }];
  const ag2 = S.agendaOf(s, TODAY);
  assert.equal(ag2.hours(lunes), 0);
  assert.equal(ag2.cap(lunes), ag2.cap(martes));
  // días que no estudias
  s.settings.load.offDays = [6];
  const ag3 = S.agendaOf(s, TODAY);
  const domingo = SR.toDay('2027-01-10');
  assert.equal((ag3.byDay.get(domingo) || []).length, 0);
  void sj;
});

test('se adapta: lo hecho hoy desaparece y no sale otra tarea nueva hoy', () => {
  const { s, sj } = world({ n: 8 });
  const T = SR.toDay(TODAY);
  const before = S.agendaOf(s, TODAY).byDay.get(T) || [];
  assert.ok(before.length >= 1);
  const k = before[0];
  S.recordSession(s, { date: TODAY, items: [{ topicId: k.tid, kind: 'learn', rating: 3, passes: [k.passId] }] });
  const after = S.agendaOf(s, TODAY).byDay.get(T) || [];
  assert.ok(!after.some(x => x.tid === k.tid), 'el tema hecho ya no está hoy');
  assert.ok(after.length <= before.length - 1, 'no aparece otra entrada nueva');
  // y su siguiente vuelta queda más adelante
  const next = [...S.agendaOf(s, TODAY).byDay].flatMap(([, l]) => l).filter(x => x.tid === k.tid && x.kind === 'pass').sort((a, b) => a.day - b.day)[0];
  assert.equal(next.passId, 'v2'); assert.ok(next.day > T);
  // si me salto días, lo pendiente pasa a hoy marcado como atrasado
  const later = SR.addDays(TODAY, 6);
  const lateList = S.agendaOf(s, later).byDay.get(SR.toDay(later)) || [];
  assert.ok(lateList.some(x => x.late));
  void sj;
});

test('nota objetivo: más alta, repasos antes', () => {
  assert.equal(SR.gradeOffset(7), 0);
  assert.ok(SR.gradeOffset(9) > 0 && SR.gradeOffset(5) < 0);
  assert.equal(SR.gradeOffset(null), 0);
  const s = S.emptyState();
  const a = S.saveSubject(s, { name: 'A' }), b = S.saveSubject(s, { name: 'B' });
  const [ta] = S.addTopics(s, a.id, [{ name: 'x' }], TODAY), [tb] = S.addTopics(s, b.id, [{ name: 'y' }], TODAY);
  S.saveExam(s, { subjectId: a.id, date: '2027-06-01', target: 9.5 });
  S.saveExam(s, { subjectId: b.id, date: '2027-06-01', target: 5 });
  for (const t of [ta, tb]) S.recordSession(s, { date: TODAY, items: [{ topicId: t.id, kind: 'learn', rating: 4 }, { topicId: t.id, kind: 'review', rating: 3 }] });
  S.recordSession(s, { date: SR.addDays(TODAY, 10), items: [{ topicId: ta.id, kind: 'review', rating: 3 }, { topicId: tb.id, kind: 'review', rating: 3 }] });
  const sch = S.scheduleOf(s, TODAY);
  assert.ok(sch.get(ta.id).st.interval < sch.get(tb.id).st.interval);
});

test('repaso con las vueltas hechas marca el paso «repasar»; etiquetas', () => {
  const { s, sj } = world({ n: 1 });
  const [t] = S.topicsOfSubject(s, sj.id);
  assert.equal(P.stepLabel(sj, 'v2'), 'V2 · Esquemas');
  assert.equal(P.stepLabel(sj, 'r'), 'Repaso');
  S.recordSession(s, { date: TODAY, items: [{ topicId: t.id, kind: 'learn', rating: 3, passes: ['v1', 'v2', 'v3'] }] });
  assert.equal(P.nextPass(sj, t), null);
  assert.ok(!t.passes.r);
  S.recordSession(s, { date: SR.addDays(TODAY, 3), items: [{ topicId: t.id, kind: 'review', rating: 3 }] });
  assert.ok(t.passes.r);
});

test('sesiones del profesor, asistencia y migración', () => {
  const list = P.parseSessions('**2027-02-10 | Ciclo de Calvin | Clave | sale siempre**\n- 2027-02-12 | Presentación | prescindible | en el campus\n2027-02-13 | Hormonas | normal\nNota: revisa la fecha del 13');
  assert.deepEqual(list.map(v => v.rel), ['clave', 'prescindible', 'normal']);
  assert.equal(list[0].title, 'Ciclo de Calvin');
  const s = S.emptyState(); const sj = S.saveSubject(s, { name: 'A' });
  assert.equal(S.applySessions(s, sj.id, list), 3);
  S.applySessions(s, sj.id, [{ date: '2027-02-10', title: 'Calvin (cambiada)', rel: 'normal', why: '' }]);
  assert.equal(sj.sessions.length, 3); assert.equal(sj.sessions[0].title, 'Calvin (cambiada)');
  // asistencia: dos clases por semana, 4 semanas, con una semana de vacaciones
  S.addSlot(s, sj.id, { wd: 0, from: '09:00', to: '11:00' }); S.addSlot(s, sj.id, { wd: 2, from: '09:00', to: '10:30' });
  const term = { start: '2027-02-01', end: '2027-02-28' }, hol = [{ from: '2027-02-15', to: '2027-02-21', name: 'x' }];
  sj.attendance.min = 80; S.toggleMissed(s, sj.id, '2027-02-03');
  const att = P.attendanceOf(sj, term, hol, '2027-02-28');
  assert.equal(att.held, 6); assert.equal(att.missed, 1);
  assert.ok(Math.abs(att.pct - 5 / 6) < 1e-9);
  assert.equal(att.left, Math.floor(6 * 0.2) - 1);
  // migración desde la v4.1
  const m = S.migrate({ schema: 6, subjects: [{ id: 's', name: 'X', passes: [{ id: 'a', name: 'Leer' }] }], topics: [], log: [] });
  assert.equal(m.schema, S.SCHEMA);
  assert.deepEqual(m.subjects[0].plan, P.normalizePlan({}));
  assert.deepEqual(m.subjects[0].slots, []); assert.deepEqual(m.term, { start: null, end: null });
  assert.deepEqual(m.settings.load, P.normalizeLoad({}));
  const again = S.migrate(JSON.parse(S.exportJSON(m)));
  assert.deepEqual(again.subjects, m.subjects);
});

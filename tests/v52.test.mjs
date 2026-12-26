import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as S from '../js/store.js';
import * as C from '../js/cards.js';

const T0 = '2026-12-19';
function setup(extra = {}, n = 5) {
  const s = S.emptyState();
  const sj = S.addSubject(s, { name: 'BV', exam: '2027-01-20', exercises: true, ...extra }, T0);
  S.addTopics(s, sj.id, Array.from({ length: n }, (_, i) => `Tema ${i + 1}`));
  return { s, sj, ts: S.topicsOf(s, sj.id) };
}
const all = p => [...p.days.values()].flat();

test('temas sin ejercicios no tienen tarea de ejercicios', () => {
  const { s, ts } = setup();
  S.setTopic(s, ts[0].id, { ex: false }); S.setTopic(s, ts[1].id, { ex: false });
  const p = E.buildPlan(s, T0), ej = all(p).filter(k => k.kind === 'ejercicios').map(k => k.tid);
  assert.ok(!ej.includes(ts[0].id) && !ej.includes(ts[1].id));
  assert.ok(ej.includes(ts[2].id) && ej.includes(ts[4].id));
});

test('subapartados: cada uno es una tarea de la fase fija y cuenta por separado', () => {
  const { s, sj } = setup({ exercises: false }, 0);
  const [t] = S.addTopics(s, sj.id, [{ name: 'Tema 1', subs: ['1.1', '1.2', '1.3'] }]);
  let p = E.buildPlan(s, T0);
  const lec = all(p).filter(k => k.kind === 'lectura');
  assert.equal(lec.length, 3);
  assert.deepEqual(new Set(lec.map(k => k.sub)), new Set(t.subs.map(x => x.id)));
  S.setFixed(s, t.id, 'lectura', T0, t.subs[0].id);
  p = E.buildPlan(s, T0);
  assert.equal(all(p).filter(k => k.kind === 'lectura').length, 2);
});

test('nota objetivo: un 10 acerca los repasos', () => {
  assert.ok(E.iv({ target: 10 }, 3) < E.iv({ target: 7 }, 3));
});

test('recomendación: más temas o más nota = empezar antes; avisa si es tarde', () => {
  const a = setup({ target: 7 }, 5), b = setup({ target: 10 }, 5), c = setup({ target: 10 }, 15);
  const ra = E.recommend(a.s, a.sj, T0), rb = E.recommend(b.s, b.sj, T0), rc = E.recommend(c.s, c.sj, T0);
  assert.ok(rb.latest < ra.latest && rc.latest <= rb.latest);
  assert.ok(rb.reviews > ra.reviews);
  const d = setup({ target: 10, exam: '2026-12-28' }, 15);
  const rd = E.recommend(d.s, d.sj, T0);
  assert.ok(rd.late && rd.fit < rd.reviews);
});

test('formato tipo test prioriza cuestionarios', () => {
  const { s } = setup({ exercises: false, format: { test: true } }, 6);
  const p = E.buildPlan(s, T0), ses = all(p).filter(k => k.kind === 'sesion');
  const n = k => ses.filter(x => x.tech === k).length;
  assert.ok(n('cuestionario') >= Math.max(...['recitar', 'flashcards', 'examen'].map(n)));
});

test('prompts para Claude: piden basarse en los apuntes', () => {
  const { sj, ts } = setup({ format: { desarrollo: true } });
  for (const k of Object.keys(E.PROMPTS)) assert.match(E.claudePrompt(sj, ts.slice(0, 1), k), /PEGA AQUÍ TUS APUNTES/);
  assert.match(E.claudePrompt(sj, ts.slice(0, 1), 'flashcards'), /anverso;reverso/);
  assert.match(E.indexPrompt(sj), /  - Subapartado/);
});

test('cromos: uno por día completado y uno cada 5 h; temporada primero', () => {
  const s = S.emptyState();
  let got = C.award(s.cards, { iso: '2026-12-19', dayDone: true, totalMin: 0 }, () => 0.1);
  assert.equal(got.length, 1);
  assert.equal(C.cardOf(got[0].card.id).set, 'navidad');
  assert.ok(C.isPermanent(C.draw(s.cards, '2026-12-19', 0.9).set), 'a veces también sale de las colecciones de todo el año');
  assert.equal(S.awardCards(s, '2026-12-19', true).length, 0, 'el mismo día no repite');
  S.addTime(s, { date: '2026-12-19', min: 610 });
  assert.equal(S.awardCards(s, '2026-12-19', false).length, 2);
  assert.deepEqual(C.activeSets('2027-02-02'), ['entroido']); // martes de Carnaval 2027: 9 feb (Pascua 28 mar)
  assert.deepEqual(C.activeSets('2026-07-10'), ['verano']);
  const back = S.importText(S.exportText(s));
  assert.equal(C.ownedCount(back.cards), C.ownedCount(s.cards));
});

test('bloques: una lectura de 1 h 30 se parte en 2 × 45 y se puede hacer por partes', () => {
  const { s, sj, ts } = setup({ exercises: false }, 4);
  S.updateSubject(s, sj.id, { mins: { lectura: 90 } }, T0);
  s.settings.block = 60;
  let lec = all(E.buildPlan(s, T0)).filter(k => k.kind === 'lectura');
  assert.equal(lec.length, 8);
  assert.ok(lec.every(k => k.min === 45 && k.parts === 2));
  // por cada tema, el bloque 2 nunca va antes que el 1
  for (const t of ts) { const l = lec.filter(k => k.tid === t.id); assert.ok(l[0].part === 1 && l[0].day <= l[1].day); }
  S.addPart(s, ts[0].id, 'lectura', T0, null, 1 / 2);
  lec = all(E.buildPlan(s, T0)).filter(k => k.kind === 'lectura' && k.tid === ts[0].id);
  assert.deepEqual(lec.map(k => k.part), [2]);
  assert.ok(!ts[0].done.lectura);
  S.addPart(s, ts[0].id, 'lectura', T0, null, 1 / 2);
  assert.equal(ts[0].done.lectura, T0);
  S.undoPart(s, ts[0].id, 'lectura', T0, null);
  assert.ok(!ts[0].done.lectura && ts[0].prog.lectura.length === 1);
  s.settings.block = 0; // sin partir
  assert.equal(all(E.buildPlan(s, T0)).filter(k => k.kind === 'lectura').length, 4);
});

test('bloques: partir las tareas largas hace que la fase fija quepa en sus días', () => {
  const mk = block => {
    const s = S.emptyState(); s.week = Array(7).fill(350); s.settings.block = block;
    const a = S.addSubject(s, { name: 'BV', exam: '2027-01-20', exercises: true }, T0); S.addTopics(s, a.id, Array.from({ length: 6 }, (_, i) => 'A' + i));
    S.updateSubject(s, a.id, { mins: { lectura: 90, esquema: 120, ejercicios: 90, sesion: 5, practica: 5 } }, T0); // repasos mínimos: aquí solo se mide la fase fija
    const b = S.addSubject(s, { name: 'GEN', exam: '2027-01-25' }, T0); S.addTopics(s, b.id, Array.from({ length: 5 }, (_, i) => 'B' + i));
    const p = E.buildPlan(s, T0);
    return { p, slip: p.warnings.some(w => w.type === 'bloque-largo') };
  };
  assert.ok(mk(0).slip, 'enteras no caben');
  const sp = mk(60);
  assert.ok(!sp.slip, 'en bloques sí');
  for (const [d, l] of sp.p.days) if (!sp.p.reserved.get(d)) assert.ok(l.reduce((a, k) => a + k.min, 0) <= sp.p.cap(d));
});

test('de madrugada: pregunta si sigue siendo ayer; a partir de las 6, día nuevo', () => {
  const s = S.emptyState();
  const at = (h, m = 0) => new Date(2026, 11, 21, h, m);
  assert.deepEqual(S.studyDay(s, at(1, 30)), { iso: '2026-12-20', ask: true });
  s.night = { date: '2026-12-21', keep: true };
  assert.deepEqual(S.studyDay(s, at(2)), { iso: '2026-12-20', ask: false });
  s.night = { date: '2026-12-21', keep: false };
  assert.deepEqual(S.studyDay(s, at(2)), { iso: '2026-12-21', ask: false });
  s.night = { date: '2026-12-21', keep: true };
  assert.deepEqual(S.studyDay(s, at(6, 1)), { iso: '2026-12-21', ask: false });
  s.night = null; s.settings.nightUntil = 0;
  assert.deepEqual(S.studyDay(s, at(0, 30)), { iso: '2026-12-21', ask: false });
  assert.equal(S.studyDay(s, new Date(2027, 0, 1, 1)).iso, '2027-01-01'); // con 0, sin preguntar
  s.settings.nightUntil = 6;
  assert.equal(S.studyDay(s, new Date(2027, 0, 1, 1)).iso, '2026-12-31'); // cambio de año
  assert.equal(S.importText(S.exportText({ ...s, night: { date: '2026-12-21', keep: true } })).night.keep, true);
});

test('importancia: los temas clave se repasan antes y más en el repaso final', () => {
  const { s, ts } = setup({ exercises: false, exam: '2027-01-20' }, 3);
  for (const t of ts) { t.done = { lectura: '2026-12-10', esquema: '2026-12-11' }; t.log = [{ date: '2026-12-15', tech: 'recitar', res: 3 }, { date: '2026-12-18', tech: 'cuestionario', res: 3 }]; }
  S.setTopic(s, ts[0].id, { imp: 3 }); S.setTopic(s, ts[2].id, { imp: 1 });
  assert.equal(ts[0].imp, 3);
  const p = E.buildPlan(s, T0), first = id => all(p).filter(k => k.tid === id && k.kind === 'sesion' && !k.window).map(k => k.day).sort((a, b) => a - b)[0];
  assert.ok(first(ts[0].id) < first(ts[1].id) && first(ts[1].id) < first(ts[2].id));
  const win = id => all(p).filter(k => k.tid === id && k.window).length;
  assert.ok(win(ts[0].id) > win(ts[1].id) && win(ts[1].id) > win(ts[2].id));
});

test('vueltas por tema: lectura y esquema de cada tema seguidos; ejercicios todos al final', () => {
  const { s, sj, ts } = setup({ exercises: true, exam: '2027-01-30' }, 4);
  S.updateSubject(s, sj.id, { fixedMode: 'tema', fixed: { tema: 4, ejercicios: 2 } }, T0);
  assert.equal(S.subjectOf(s, sj.id).fixed.tema, 4);
  const p = E.buildPlan(s, T0), fx = all(p).filter(k => ['lectura', 'esquema', 'ejercicios'].includes(k.kind));
  const dayOf = (tid, k) => fx.find(x => x.tid === tid && x.kind === k).day;
  for (const t of ts) assert.ok(dayOf(t.id, 'lectura') <= dayOf(t.id, 'esquema'), 'esquema tras su lectura');
  // tema a tema: el esquema del tema 1 llega antes que la lectura del tema 4
  assert.ok(dayOf(ts[0].id, 'esquema') < dayOf(ts[3].id, 'lectura'));
  // los ejercicios, todos después del último esquema
  const lastEsq = Math.max(...ts.map(t => dayOf(t.id, 'esquema')));
  assert.ok(fx.filter(k => k.kind === 'ejercicios').every(k => k.day > lastEsq));
  assert.deepEqual(p.info.get(sj.id).blocks.map(b => b.k), ['tema', 'ejercicios']);
  // por asignatura (por defecto): todas las lecturas antes que cualquier esquema
  S.updateSubject(s, sj.id, { fixedMode: 'asignatura' }, T0);
  const q = all(E.buildPlan(s, T0));
  assert.ok(Math.max(...q.filter(k => k.kind === 'lectura').map(k => k.day)) < Math.min(...q.filter(k => k.kind === 'esquema').map(k => k.day)));
  const r = E.recommend(s, { ...S.subjectOf(s, sj.id), fixedMode: 'tema' }, T0);
  assert.ok(r.fixed.tema >= 1 && r.fixed.lectura == null);
});

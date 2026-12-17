// Generador de casos aleatorios reproducibles para las pruebas de propiedades.
import * as P from '../js/planner.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));

export function randomInput(seed) {
  const r = rng(seed);
  const today = P.addDays('2026-11-01', int(r, 0, 60));
  const nS = int(r, 1, 4);
  const subjects = [], exams = [], topics = [];
  for (let i = 0; i < nS; i++) {
    subjects.push({ id: `s${i}`, name: `Asignatura ${i}`, color: '#888' });
    const type = pick(r, ['test', 'desarrollo', 'ejercicios', 'casos', 'mixto']);
    const e = {
      id: `e${i}`, subjectId: `s${i}`, date: P.addDays(today, int(r, 5, 70)),
      target: pick(r, [5, 6, 6.5, 7, 8, 9, 10]), type, theoryShare: r(),
      importance: pick(r, ['baja', 'media', 'alta']), difficulty: pick(r, P.DIFFS),
      finalReviewDays: int(r, 0, 8), eveExclusive: r() < 0.8, intenseDays: int(r, 0, 3),
      dailyCapHours: r() < 0.15 ? int(r, 2, 5) : null
    };
    exams.push(e);
    const nT = int(r, 1, 8);
    for (let j = 0; j < nT; j++) {
      topics.push({
        id: `t${i}_${j}`, examId: e.id, position: j, name: `Tema ${j + 1}`,
        unit: r() < 0.15 ? 'exercises' : 'pages', amount: int(r, 3, 28),
        difficulty: r() < 0.5 ? null : pick(r, P.DIFFS), importance: pick(r, ['baja', 'media', 'alta']),
        initialPhase: r() < 0.2 ? int(r, 1, 4) : 0, initialProgress: 0
      });
    }
  }
  // novedades v2 (con otro generador para no alterar los casos de siempre)
  const r2 = rng(seed * 7919 + 13);
  const PH = [[1, 2, 3, 4], [1, 2, 5, 6], [1, 2, 3, 4, 5, 6], [1, 5, 6], [1, 2, 3], [2, 3, 4], [1, 2, 5]];
  for (const e of exams) {
    if (r2() < 0.35) e.phases = pick(r2, PH);
    if (r2() < 0.3) e.flow = 'vueltas';
    const span = P.toDay(e.date) - P.toDay(today);
    if (r2() < 0.25) e.startDate = P.addDays(today, int(r2, 0, Math.max(0, Math.floor(span / 3))));
    if (r2() < 0.25) { e.finishDate = P.addDays(e.date, -int(r2, 1, Math.max(1, Math.min(10, Math.floor(span / 3))))); }
  }
  for (const t of topics) {
    if (r2() < 0.4) t.exercises = int(r2, 2, 15);
    if (r2() < 0.2) t.phases = pick(r2, PH);
  }
  const events = [];
  for (const t of topics) if (r2() < 0.25) {
    events.push({ topicId: t.id, date: P.addDays(today, -int(r2, 1, 20)), kind: 'phase', phase: 1, understanding: int(r2, 1, 5) });
  }
  const weekly = Array.from({ length: 7 }, () => (r() < 0.12 ? 0 : int(r, 2, 9)));
  const overrides = {};
  if (r() < 0.4) overrides[P.addDays(today, int(r, 0, 20))] = { hours: 0, free: true };
  return { today, subjects, exams, topics, events, availability: { weekly, overrides } };
}


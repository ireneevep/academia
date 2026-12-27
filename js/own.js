/* Academia · «Mi calendario»: un plan escrito por ti que manda sobre el automático entre su primer
   y su último día. Puro: no toca el DOM. El texto se guarda tal cual para poder editarlo.

   Formato (una cosa por línea):
     Biotec = Biotecnología Vegetal; examen 2027-01-12; 7 temas; ejercicios
     2026-12-28
     Biotec: repaso ejercicios 1-3 (25 min)     ← minutos por tema; si no los pones, los de la app
     Biotec: boletín 6 (1/2)
     Biotec: esquema 6  ·  lectura 6  ·  repaso 1-4  ·  repaso 3 flojos  ·  simulacro
     Biotec: repaso 1-5, mañana
     2027-01-01 libre */
import * as E from './engine.js';

const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && E.fromDay(E.toDay(v)) === v;

function numbers(txt) {
  const out = [];
  for (const m of txt.matchAll(/(\d+)(?:\s*[-–a]\s*[tb]?(\d+))?/g)) {
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || b > 80) return null;
    for (let i = a; i <= b; i++) if (!out.includes(i)) out.push(i);
  }
  return out;
}

/** Texto → { subjects: [{ key, name, exam, topics, exercises }], items, free: [días], errors: [] }. */
export function parsePlan(text) {
  const subjects = [], items = [], free = [], errors = [];
  let date = null;
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/^\s*[-•*]\s+/, '').trim(), bad = why => errors.push(`Línea ${i + 1}: ${why} («${line.slice(0, 50)}»)`);
    if (!line || line.startsWith('#') || line.startsWith('```')) return;
    const dm = /^(\d{4}-\d{2}-\d{2})\s*:?\s*(libre)?$/i.exec(line);
    if (dm) { if (!isDate(dm[1])) { date = null; return bad('esa fecha no existe'); } date = dm[1]; if (dm[2]) free.push(date); return; }
    if (line.includes('=')) {
      const [key, rest] = [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).split(';').map(x => x.trim())];
      const s = { key, name: rest[0] || key, exam: null, topics: 0, exercises: false };
      for (const p of rest.slice(1)) {
        const q = plain(p), ex = /^examen (\S+)$/.exec(q), n = /^(\d+) temas?$/.exec(q);
        if (ex && isDate(ex[1])) s.exam = ex[1]; else if (n) s.topics = Math.min(80, Number(n[1])); else if (q === 'ejercicios') s.exercises = true; else if (q) bad(`no entiendo «${p}»`);
      }
      subjects.push(s); return;
    }
    const c = line.indexOf(':');
    if (c < 1) return bad('falta «asignatura: tarea»');
    if (!date) return bad('va antes de cualquier fecha');
    const key = line.slice(0, c).trim(); let q = plain(line.slice(c + 1));
    if (!subjects.some(s => plain(s.key) === plain(key))) subjects.push({ key, name: key, exam: null, topics: 0, exercises: false });
    const it = { date, key, kind: null, cat: null, nums: [], pick: 0, part: 1, parts: 1, min: null, slot: null };
    q = q.replace(/\b(manana|tarde)\b/, (_, v) => { it.slot = v === 'tarde' ? 'tarde' : 'mañana'; return ''; });
    q = q.replace(/\(?\s*(\d+)\s*min[a-z]*\.?\s*\)?/, (_, v) => { it.min = Math.min(600, Math.max(5, Number(v))); return ''; });
    q = q.replace(/\(?\s*(\d)\s*\/\s*(\d)\s*\)?/, (_, a, b) => { it.part = Number(a); it.parts = Number(b); return ''; });
    if (it.part < 1 || it.part > it.parts) return bad('esa fracción no vale');
    const kind = [[/^simulacro/, 'simulacro'], [/^repaso( de)? (ejercicios|ejs?\b\.?|boletin(es)?)/, 'sesion', 'practica'], [/^repaso/, 'sesion', 'teoria'],
      [/^(boletin(es)?|ejercicios)/, 'ejercicios'], [/^esquemas?/, 'esquema'], [/^lectura/, 'lectura']].find(k => k[0].test(q));
    if (!kind) return bad('no sé qué tarea es');
    it.kind = kind[1]; it.cat = kind[2] || null; q = q.replace(kind[0], '');
    const fl = /(\d+)\s*(temas?\s*)?flojos?/.exec(q);
    if (fl && it.cat === 'teoria') it.pick = Math.min(20, Number(fl[1]));
    else if (it.kind !== 'simulacro') { it.nums = numbers(q); if (!it.nums?.length) return bad('faltan los temas'); }
    if (it.parts > 1 && it.kind !== 'ejercicios' && it.kind !== 'esquema' && it.kind !== 'lectura') return bad('solo se parten lecturas, esquemas y boletines');
    items.push(it);
  });
  // una fracción que se repite otro día es la siguiente: ½ el sábado y ½ el domingo son 1/2 y 2/2
  const seen = new Map();
  for (const it of items) if (it.parts > 1) { const k = `${plain(it.key)}|${it.kind}|${it.nums}|${it.parts}`, n = (seen.get(k) || 0) + 1; seen.set(k, n); it.part = Math.min(it.parts, Math.max(it.part, n)); }
  if (!items.length && !errors.length) errors.push('No hay ninguna tarea');
  return { subjects, items, free, errors };
}

/** Asignatura de la app que corresponde a un nombre: igual, contenida o con la misma primera palabra, si solo hay una. */
export function matchSubject(list, s) {
  for (const n of [plain(s.name), plain(s.key)]) {
    const word = n.split(/\s+/)[0].slice(0, 6);
    for (const f of [x => x === n, x => n.length > 3 && (x.includes(n) || (x.length > 3 && n.includes(x))), x => word.length > 3 && x.split(/\s+/)[0].startsWith(word)]) {
      const hit = list.filter(x => f(plain(x.name)));
      if (hit.length === 1) return hit[0];
      if (hit.length > 1) return null;
    }
  }
  return null;
}
/** El tema n: el que se llama «Tema n…» o, si ninguno lleva número, el que está en la posición n. */
export function topicN(ts, n) {
  const num = t => { const m = /^\s*(?:tema|t|unidad)?\s*\.?\s*(\d+)\b/i.exec(t.name); return m ? Number(m[1]) : null; };
  return ts.some(t => num(t) != null) ? ts.find(t => num(t) === n) || null : ts[n - 1] || null;
}

export function normOwn(o, topics = [], subjects = []) {
  if (!o || !Array.isArray(o.items)) return null;
  const sids = new Set(subjects.map(s => s.id)), tids = new Set(topics.map(t => t.id));
  const items = o.items.filter(x => x && isDate(x.date) && sids.has(x.sid) && (x.kind === 'simulacro' || x.kind === 'sesion' || E.FIXED.includes(x.kind))).map(x => ({
    date: x.date, sid: x.sid, kind: x.kind, cat: x.kind === 'sesion' ? (x.cat === 'practica' ? 'practica' : 'teoria') : null,
    tids: (x.tids || []).filter(id => tids.has(id)), pick: Math.max(0, Math.min(20, Number(x.pick) || 0)),
    part: Math.max(1, Number(x.part) || 1), parts: Math.max(1, Number(x.parts) || 1),
    min: Number(x.min) > 0 ? Math.min(600, Number(x.min)) : null, slot: ['mañana', 'tarde'].includes(x.slot) ? x.slot : null
  })).filter(x => x.kind === 'simulacro' || x.pick || x.tids.length);
  if (!items.length || !isDate(o.from) || !isDate(o.to)) return null;
  return { text: String(o.text || '').slice(0, 40000), from: o.from, to: o.to, items };
}

/** ¿Manda tu calendario ese día? */
export const ownOn = (st, iso) => !!st.own && iso >= st.own.from && iso <= st.own.to;
/** Sesión de un tema ya apuntada ese día. Con tu calendario, teoría y ejercicios del mismo tema cuentan aparte. */
export const isEntry = (st, day, tech) => l => l.date === day && (!ownOn(st, day) || E.catOf(l.tech) === E.catOf(tech));
const frac = (t, k) => (t.done?.[k] ? 1 : (t.prog?.[k] || []).reduce((a, e) => a + (Number(e.f) || 0), 0));

/** El plan automático con tu calendario encima. */
export function buildPlan(st, todayIso) {
  const p = E.buildPlan(st, todayIso), o = st.own;
  if (!o || todayIso > o.to) return p;
  const T = p.T, a = Math.max(T, E.toDay(o.from)), z = E.toDay(o.to);
  const subj = new Map(st.subjects.map(s => [s.id, s])), topic = new Map(st.topics.map(t => [t.id, t]));
  const exams = new Set(st.subjects.filter(s => s.exam).map(s => E.toDay(s.exam)));
  const hist = new Map(st.topics.map(t => [t.id, E.sortLog(t.log).map(e => e.tech).filter(Boolean)]));
  const okc = new Map(st.topics.map(t => [t.id, E.vueltasDone(t.log)]));
  p.horizon = Math.max(p.horizon, z);
  for (let d = a; d <= z; d++) { p.days.delete(d); p.load.delete(d); p.reserved.delete(d); }
  for (let d = a; d <= z; d++) {
    const iso = E.fromDay(d), list = [], same = new Map();
    const its = o.items.filter(x => x.date === iso);
    // lo que se estudia por primera vez no se pierde: si quedó sin hacer, pasa a hoy. Un repaso saltado, no: ya vendrá el siguiente
    if (d === T) its.unshift(...o.items.filter(x => x.date < iso && E.FIXED.includes(x.kind)));
    for (const x of its) {
      const s = subj.get(x.sid); if (!s || (x.date < iso && s.exam && s.exam <= iso)) continue;
      const base = { day: d, sid: s.id, late: x.date < iso, window: false, own: true, slot: x.slot };
      if (x.kind === 'simulacro') { if (!st.mocks.some(m => m.sid === s.id && m.date === iso)) list.push({ ...base, tid: null, kind: 'simulacro', tech: null, min: x.min || s.mins.simulacro }); continue; }
      let ts = x.tids.map(id => topic.get(id)).filter(Boolean);
      if (x.kind !== 'sesion') {
        for (const t of ts) if (frac(t, x.kind) < x.part / x.parts - 0.01) list.push({ ...base, tid: t.id, sub: null, part: x.part, parts: x.parts, kind: x.kind, tech: null, min: x.min || E.fixedMin(s, t, x.kind, x.parts) });
        continue;
      }
      const did = t => t.log.some(l => l.date === iso && E.catOf(l.tech) === x.cat);
      if (x.pick) { // los más flojos: menos nivel y, a igualdad, los que hace más que no ves
        const all = st.topics.filter(t => t.sid === s.id), last = t => E.sortLog(t.log).pop()?.date || '';
        const seen = all.filter(t => t.done?.esquema || t.log.length || o.items.some(i => i.kind === 'esquema' && i.date < iso && i.tids.includes(t.id)));
        ts = (seen.length ? seen : all).filter(t => !did(t)).sort((m, n) => E.levelOf(m.log) - E.levelOf(n.log) || (last(m) < last(n) ? -1 : last(m) > last(n) ? 1 : m.pos - n.pos)).slice(0, Math.max(0, x.pick - all.filter(did).length));
      }
      for (const t of ts) {
        if (did(t)) continue;
        const h = hist.get(t.id), sk = s.id + x.cat, sd = same.get(sk) || new Set(), next = t.next && E.catOf(t.next) === x.cat ? t.next : null;
        const tech = x.cat === 'practica' ? next || 'rehacer' : next || E.chooseTech({ ...s, exercises: false }, h, sd, null, 'teoria');
        sd.add(tech); same.set(sk, sd); h.push(tech);
        list.push({ ...base, tid: t.id, kind: 'sesion', tech, min: x.min || E.sessMin(s, t, tech, x.cat === 'teoria' && !okc.get(t.id)) });
      }
      if (x.cat === 'teoria') for (const t of ts) okc.set(t.id, okc.get(t.id) + 1);
    }
    if (list.length) { p.days.set(d, list); p.load.set(d, list.reduce((n, k) => n + k.min, 0)); }
  }
  p.warnings = p.warnings.filter(w => (w.type === 'sobrecarga' ? w.day < a || w.day > z : false));
  for (let d = a; d <= z; d++) { const m = p.load.get(d) || 0; if (!exams.has(d) && m > p.cap(d) + 15) p.warnings.push({ type: 'sobrecarga', day: d, load: m, cap: p.cap(d) }); }
  p.own = { from: o.from, to: o.to };
  return p;
}

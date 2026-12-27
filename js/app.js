/* Academia v5 · interfaz. Cuatro pestañas: Hoy, Calendario, Asignaturas y Ajustes.
   El plan se recalcula en cada cambio (engine.js), así que se adapta solo a lo que haces. */
import * as E from './engine.js';
import * as S from './store.js';
import * as C from './cards.js';
import * as O from './own.js';

const VERSION = '5.7.0';
let state, today, plan;
const ui = { view: 'hoy', sid: null, stack: [], sheet: null, calMonth: null, calDay: null, calMode: 'plan', heatYear: null, animate: false, lastPhase: null, hday: null, reveal: null };

/* ------------------------------------------------------------ utilidades */
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MSHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DSHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const P = iso => iso.split('-').map(Number);
const dlong = iso => `${DAYS[E.weekday(E.toDay(iso))]} ${P(iso)[2]} de ${MONTHS[P(iso)[1] - 1]}`;
const dshort = iso => `${P(iso)[2]} ${MSHORT[P(iso)[1] - 1]}`;
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
function range(a, b) {
  if (a == null) return '';
  const x = E.fromDay(a), y = E.fromDay(b);
  if (a === b) return dshort(x);
  return P(x)[1] === P(y)[1] ? `${P(x)[2]}–${dshort(y)}` : `${dshort(x)} – ${dshort(y)}`;
}
function fmtMin(m) {
  m = Math.round(m || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r}` : `${h} h`;
}
function rel(iso) {
  const n = E.toDay(iso) - E.toDay(today);
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 0 ? `en ${n} días` : `hace ${-n} días`;
}
const subj = id => S.subjectOf(state, id) || { id, name: '—', color: '#999', mins: E.DEFAULT_MINS };
const tName = id => S.topicOf(state, id)?.name || 'Tema';
const subName = (tid, sub) => S.topicOf(state, tid)?.subs.find(x => x.id === sub)?.name || '';
const unitName = (tid, sub, part, parts) => (sub ? `${shortName(tName(tid))} · ${subName(tid, sub)}` : tName(tid)) + (parts > 1 ? ` (${part}/${parts})` : '');
const dot = c => `<i class="dot" style="--c:${esc(c)}"></i>`;
const chev = `<svg class="chev" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const taskName = g => (g.kind === 'sesion' ? E.TECHS[g.tech]?.name : g.kind === 'simulacro' ? 'Simulacro de examen' : E.FIXED_INFO[g.kind].name);
const taskEmoji = g => (g.kind === 'sesion' ? E.TECHS[g.tech]?.emoji : g.kind === 'simulacro' ? '🎯' : E.FIXED_INFO[g.kind].emoji);

/* ------------------------------------------------------------ arranque */
async function init() {
  state = await S.load();
  today = S.studyDay(state).iso;
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  await S.save(state);
  render();
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('touchstart', () => {}, { passive: true });
  sheetDrag();
  daySwipe();
  addEventListener('scroll', () => $('#top').classList.toggle('scrolled', scrollY > 24), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { dayCheck(); tick(); } });
  registerSW();
  setInterval(tick, 1000); tick();
  if (!maybeAskNight()) maybeAskFeel();
  if (checkCards().length) S.save(state);
}

async function commit(msg) {
  render();
  if (ui.sheet) renderSheet();
  const got = checkCards();
  await S.save(state);
  if (msg && !got.length) toast(msg);
}
/** Cromos: uno por terminar lo que tocaba hoy y otro por cada 5 h estudiadas. */
function checkCards() {
  if (!state.subjects.length) return [];
  const left = (plan.days.get(plan.T) || []).length + extrasDay(plan.T).length, done = doneToday().length;
  const got = S.awardCards(state, today, !left && done > 0);
  if (got.length) { ui.reveal = [...(ui.reveal || []), ...got]; if (!ui.sheet) showReveal(); else toast('🃏 ¡Cromo nuevo! Te lo enseño al cerrar'); }
  return got;
}
function showReveal() { if (!ui.reveal?.length) return; ui.sheet = { kind: 'reveal', list: ui.reveal }; ui.reveal = null; renderSheet(); navigator.vibrate?.(60); }

/* ------------------------------------------------------------ render */
const TABS = ['hoy', 'calendario', 'asignaturas', 'ajustes'];
function render() {
  plan = O.buildPlan(state, today);
  const v = ui.view;
  const html = v === 'hoy' ? viewHoy() : v === 'calendario' ? viewCal() : v === 'asignaturas' ? viewSubjects() : v === 'asignatura' ? viewSubject() : v === 'cromos' ? viewAlbum() : viewSettings();
  main.innerHTML = html;
  const sub = v === 'asignatura' || v === 'cromos';
  $('#back').hidden = !sub;
  $('#ttl').textContent = v === 'asignatura' ? subj(ui.sid).name : v === 'cromos' ? 'Cromos' : cap1(v);
  $('#top').classList.toggle('sub', sub);
  $('#topAct').innerHTML = v === 'cromos' ? '' : sub ? `<button class="pill-btn" data-act="subj-edit">Editar</button>` : (v === 'hoy' || v === 'calendario') && state.subjects.length ? `<button class="icon-btn plus" data-act="log-new" aria-label="Registrar una sesión"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>` : '';
  document.body.classList.toggle('sub', sub);
  const tabs = [...document.querySelectorAll('.tabs button')];
  tabs.forEach((b, i) => { const on = b.dataset.tab === v || (v === 'asignatura' && b.dataset.tab === 'asignaturas') || (v === 'cromos' && b.dataset.tab === 'hoy'); if (on) { b.setAttribute('aria-current', 'page'); $('#tabs').style.setProperty('--i', i); } else b.removeAttribute('aria-current'); });
  if (ui.animate) { main.classList.remove('nav'); void main.offsetWidth; main.classList.add('nav'); ui.animate = false; }
}
function go(view, extra = {}) {
  if (TABS.includes(view)) ui.stack = []; else ui.stack.push({ view: ui.view, sid: ui.sid });
  Object.assign(ui, extra, { view, animate: true });
  render(); scrollTo(0, 0);
}
function back() { Object.assign(ui, ui.stack.pop() || { view: 'hoy' }, { animate: true }); render(); }

/* ------------------------------------------------------------ HOY */
function doneToday(day = today) {
  const out = [];
  for (const t of state.topics) {
    const s = subj(t.sid);
    const us = E.unitsOf(t);
    for (const k of E.FIXED) for (const u of us) {
      const m = E.minDoneOn(E.fixedMin(s, t, k, us.length), u, k, day); if (!m) continue;
      const whole = u.done(k) === day && !u.prog(k).some(e => e.date !== day);
      out.push({ sid: t.sid, tid: t.id, kind: k, min: m, label: `${E.FIXED_INFO[k].emoji} ${E.FIXED_INFO[k].name}${whole ? '' : ` · ${fmtMin(m)}`}`, sub: u.sub?.name });
    }
    for (const e of t.log) if (e.date === day) out.push({ sid: t.sid, tid: t.id, kind: 'sesion', min: E.sessMin(s, t, e.tech, !E.vueltasDone(t.log, e.date)), label: `${E.TECHS[e.tech]?.emoji || '🔁'} ${E.TECHS[e.tech]?.name || 'Repaso'}`, res: e.res });
  }
  for (const m of state.mocks) if (m.date === day) out.push({ sid: m.sid, tid: null, kind: 'simulacro', min: subj(m.sid).mins.simulacro, label: '🎯 Simulacro', grade: m.grade });
  for (const x of state.extras) if (x.done === day) out.push({ sid: x.sid, tid: null, xid: x.id, kind: 'extra', min: x.min, label: `📌 ${x.title}` });
  return out;
}
function doneRow(d) {
  const sm = d.tid ? (d.sub ? `${shortName(tName(d.tid))} · ${d.sub}` : tName(d.tid)) : d.sid ? subj(d.sid).name : 'Tarea';
  return `<button class="row" ${d.xid ? `data-act="extra-open" data-id="${d.xid}"` : `data-act="topic" data-id="${d.tid || ''}"${d.tid ? '' : ' disabled'}`}>${dot(d.sid ? subj(d.sid).color : '#9aa0ae')}<span class="tl"><b>${esc(d.label)}</b><small>${esc(sm)}${d.grade != null ? ` · ${String(d.grade).replace('.', ',')}` : ''}</small></span><span class="res">${d.res ? E.RESULTS[d.res].emoji : '✓'}</span></button>`;
}
/* ---- tareas concretas de un día (un trabajo imprevisto, un recado…) ---- */
const extrasDay = d => S.extrasOn(state, E.fromDay(d), today);
function extrasCard(d) {
  const l = extrasDay(d), iso = E.fromDay(d);
  const add = `<button class="btn tint small" data-act="extra-new" data-d="${iso}">＋ Tarea imprevista</button>`;
  if (!l.length) return `<div class="row-btns xadd">${add}</div>`;
  return `<section class="card sgroup"><h3 class="sgh">📌 Tareas del día <small>${fmtMin(l.reduce((a, x) => a + x.min, 0))}</small></h3><div class="list in">${l.map(x => `<div class="row"><button class="xt" data-act="extra-open" data-id="${x.id}"><b>${esc(x.title)}</b><small>${x.sid ? `${dot(subj(x.sid).color)} ${esc(subj(x.sid).name)} · ` : ''}${fmtMin(x.min)}${x.date < today ? ` · <span class="bad">de ${esc(rel(x.date) === 'ayer' ? 'ayer' : `el ${dshort(x.date)}`)}</span>` : ''}</small></button>${d === plan.T ? `<button class="btn small" data-act="extra-done" data-id="${x.id}">Hecho</button>` : ''}</div>`).join('')}</div><div class="row-btns">${add}</div></section>`;
}
function newExtra(date) { ui.sheet = { kind: 'extra', id: null, title: '', min: 120, date: date && date >= today ? date : today, sid: null, done: null }; renderSheet(); }
function extraSheet() {
  const x = ui.sheet, tm = E.fromDay(E.toDay(today) + 1);
  return `<h2>📌 ${x.id ? 'Tarea' : 'Nueva tarea'}</h2><p class="sub">Un trabajo, una práctica, un recado… Le quita ese tiempo al estudio del día y el plan se recoloca.</p>
    <label class="field"><span>Qué es</span><input class="inp" data-sheet="xtitle" value="${esc(x.title)}" placeholder="Terminar el informe de prácticas" autocomplete="off"></label>
    <div class="arow"><span><b>Cuánto te lleva</b><small>aprox.</small></span><div class="stepper"><button data-act="x-min" data-v="-15" aria-label="Menos">−</button><b>${fmtMin(x.min)}</b><button data-act="x-min" data-v="15" aria-label="Más">+</button></div></div>
    ${x.done ? `<p class="ok">✓ Hecha el ${dshort(x.done)}</p>` : `<label class="arow"><span><b>Qué día</b></span><input type="date" class="inp date" data-sheet="xdate" min="${today}" value="${x.date}"></label>
    <div class="chips"><button class="chip${x.date === today ? ' on' : ''}" data-act="x-date" data-d="${today}">Hoy</button><button class="chip${x.date === tm ? ' on' : ''}" data-act="x-date" data-d="${tm}">Mañana</button></div>`}
    <p class="lbl">Asignatura <small>opcional</small></p><div class="chips">${state.subjects.map(v => `<button class="chip${v.id === x.sid ? ' on' : ''}" data-act="x-sid" data-id="${v.id}">${dot(v.color)} ${esc(v.name)}</button>`).join('')}</div>
    <div class="actions">${x.done ? '<button class="btn sec" data-act="extra-undo">No está hecha</button>' : '<button class="btn sec" data-act="close">Cancelar</button>'}<button class="btn" data-act="extra-save">Guardar</button>${x.id ? '<button class="btn ghost danger wide" data-act="extra-del">Eliminar tarea</button>' : ''}</div>`;
}
/** Guarda en la hoja lo escrito antes de volver a pintarla. */
function syncExtra() { const x = ui.sheet; x.title = sheetVal('xtitle')?.value ?? x.title; const d = sheetVal('xdate')?.value; if (d) x.date = d < today ? today : d; }
const studyLoad = iso => (plan.days.get(E.toDay(iso)) || []).reduce((a, k) => a + k.min, 0);
/** Qué hacer en esta vuelta del tema. */
function vueltaTip(s, t) {
  const n = E.vueltasDone(t.log, today), R = E.vueltasOf(s, t);
  return !n ? `<b>Vuelta 1 de ${R}</b> · recuerda cada idea clave sin mirar hasta acertarla <b>3 veces</b>, dejando otras ideas en medio`
    : n < R ? `<b>Vuelta ${n + 1} de ${R}</b> · basta con acertar cada idea <b>una vez</b> sin mirar; repite solo las que falles` : `<b>Mantenimiento</b> · ya tienes tus ${R} vueltas: acierta cada idea una vez sin mirar`;
}
function groupRow(g, day) {
  const s = subj(g.sid);
  const names = g.tasks.map(k => (k.tid ? unitName(k.tid, k.sub, k.part, k.parts) : 'Examen de otro año'));
  const tag = g.slot && !g.late ? `<span class="tag">${g.slot}</span>` : g.late ? '<span class="tag bad">atrasada</span>' : g.window ? '<span class="tag">repaso final</span>' : '';
  return `<button class="trow" data-act="group" data-day="${day}" data-key="${esc(g.key)}" style="--c:${esc(s.color)}">
    <span class="temo" aria-hidden="true">${taskEmoji(g)}</span>
    <span class="tl"><b>${esc(taskName(g))}${g.tasks.length > 1 ? ` <small>× ${g.tasks.length}</small>` : ''}</b><small>${esc(names.join(' · '))}</small></span>
    <span class="tr">${tag}<small>${fmtMin(g.min)}</small></span>${chev}</button>`;
}
function bySubject(groups, day) {
  const order = [...new Set(groups.map(g => g.sid))];
  return order.map(sid => { const s = subj(sid); return `<section class="card sgroup"><h3 class="sgh">${dot(s.color)}${esc(s.name)}</h3><div class="trows">${groups.filter(g => g.sid === sid).map(g => groupRow(g, day)).join('')}</div></section>`; }).join('');
}
function strip(sel) {
  const T = plan.T, mins = S.minutesByDay(state, Date.now(), today);
  const exams = new Map(state.subjects.filter(s => s.exam).map(s => [E.toDay(s.exam), s]));
  let h = '';
  for (let d = sel - 3; d <= sel + 3; d++) {
    const iso = E.fromDay(d), ex = exams.get(d), l = d >= T ? plan.days.get(d) || [] : [];
    const sids = d >= T ? [...new Set(l.map(k => k.sid))] : [...new Set(doneToday(iso).map(k => k.sid).filter(Boolean))];
    const pl = l.reduce((a, k) => a + k.min, 0) + (d >= T ? extrasDay(d).reduce((a, x) => a + x.min, 0) : 0);
    const v = d < T ? mins.get(iso) || 0 : d === T ? Math.max(mins.get(iso) || 0, pl) : pl;
    const cls = ['sd', d === T && 'today', d === sel && 'sel', d < T && 'past', ex && 'exam'].filter(Boolean).join(' ');
    h += `<button class="${cls}" data-act="h-day" data-d="${d}"${ex ? ` style="--c:${esc(ex.color)}"` : ''}><small>${DSHORT[E.weekday(d)]}</small><b>${P(iso)[2]}</b><span class="dots">${ex ? '📝' : sids.slice(0, 3).map(id => dot(subj(id).color)).join('')}</span><em>${ex ? 'examen' : v ? `${String(Math.round(v / 6) / 10).replace('.', ',')} h` : plan.gross(d) === 0 && d >= T ? 'libre' : ''}</em></button>`;
  }
  return `<nav class="strip" aria-label="Semana">${h}</nav>`;
}
function viewHoy() {
  const T = plan.T;
  if (ui.hday != null && ui.hday !== T) return viewOtherDay(ui.hday);
  const head = `<header class="hero"><p class="eyebrow">${cap1(dlong(today))}</p><h1 class="lt">Hoy</h1></header>` + (state.subjects.length ? strip(T) : '');
  if (!state.subjects.length) return head + `<section class="card welcome"><span class="big">📚</span><b>Empieza por una asignatura</b>
    <p>Pon la fecha del examen y sus temas. Decide en cuántos días quieres leerlo todo y en cuántos hacer los esquemas (la <b>fase fija</b>); a partir de ahí la app te dice cada día qué repasar y con qué técnica (la <b>fase variable</b>).</p>
    <button class="btn" data-act="subj-new">Añadir asignatura</button></section>`;
  const tasks = plan.days.get(T) || [], groups = E.groupTasks(tasks), done = doneToday();
  const xs = extrasDay(T), xmin = xs.reduce((a, x) => a + x.min, 0);
  const cap = plan.cap(T), gross = plan.gross(T), planned = tasks.reduce((a, k) => a + k.min, 0) + xmin, doneMin = done.reduce((a, k) => a + k.min, 0);
  const total = planned + doneMin;
  const exams = state.subjects.filter(s => s.exam && s.exam >= today).sort((a, b) => (a.exam < b.exam ? -1 : 1));
  let html = head;
  if (exams.length) html += `<div class="chips exams">${exams.map(s => `<button class="echip" data-act="subj" data-id="${s.id}" style="--c:${esc(s.color)}">${dot(s.color)}${esc(s.name)} <b>${s.exam === today ? 'hoy' : rel(s.exam)}</b></button>`).join('')}</div>`;
  if (today !== S.todayISO()) html += `<div class="note calm night">🌙 De madrugada: sigues en el día del ${DAYS[E.weekday(T)]} hasta que te acuestes. <button class="btn small tint" data-act="night" data-k="0">Empezar el ${DAYS[E.weekday(T + 1)]}</button></div>`;
  if (O.ownOn(state, today)) html += `<p class="hint first">📌 Hoy manda <b>tu calendario</b> (hasta el ${dshort(state.own.to)}).</p>`;
  const r = plan.reserved.get(T);
  if (r) html += `<div class="banner" style="--c:${esc(subj(r).color)}"><b>Día de repaso de ${esc(subj(r).name)}</b><span>Hoy solo esta asignatura: todos sus temas, empezando por los que llevas peor.</span></div>`;
  const studied = S.minutesByDay(state, Date.now(), today).get(today) || 0;
  if (total || studied) html += `<section class="card sum">${total ? `<div class="sumrow"><span>Tareas hechas: <b>${fmtMin(doneMin)}</b> de ${fmtMin(total)}</span><small>${!gross ? 'día libre' : state.settings.factor < 1 ? `ritmo ${Math.round(state.settings.factor * 100)} %` : `tienes ${fmtMin(gross)}`}</small></div><div class="bar"><i style="width:${Math.min(100, Math.round(doneMin / total * 100))}%"></i></div>` : ''}
    <div class="sumrow studied"><span>⏱ Hoy llevas <b id="studied">${fmtMin(studied)}</b> estudiadas</span>${state.timer ? '' : '<button class="btn tint small" data-act="log-new" data-mode="timer">Cronómetro</button>'}</div></section>`;
  const streak = S.heavyStreak(state, today);
  if (streak >= 2) html += `<div class="note calm">💛 Llevas ${streak} días diciendo que la carga es muy pesada. He bajado tu ritmo al ${Math.round(state.settings.factor * 100)} % de tus horas. Si lo necesitas, tómate un día libre: el plan se reajusta solo. <button class="btn small tint" data-act="day-off" data-d="${E.fromDay(T + 1)}">Mañana, día libre</button></div>`;
  if (xs.length) html += extrasCard(T);
  if (xmin && xmin > gross) html += `<div class="note calm">📌 Tus tareas de hoy ocupan más que tus horas (${fmtMin(xmin)} de ${fmtMin(gross)}). El estudio pasa a los próximos días; si puedes, mueve alguna tarea.</div>`;
  if (groups.length) html += bySubject(groups, T);
  else if (!xs.length) {
    const free = gross === 0;
    html += `<section class="card empty"><span class="big">${free ? '🌿' : done.length ? '🎉' : '☕'}</span><b>${free ? 'Hoy es día libre' : done.length ? '¡Hecho por hoy!' : 'Hoy no toca nada'}</b><p>${free ? 'Lo has marcado sin estudio. El plan ya lo tiene en cuenta.' : done.length ? 'Has terminado lo previsto. Descansar también es parte del plan.' : 'Tus temas están recientes: repasarlos hoy aportaría poco. Si quieres, adelanta algo de abajo.'}</p></section>`;
  }
  if (!xs.length) html += extrasCard(T);
  const over = plan.warnings.filter(w => w.type === 'sobrecarga' && w.day <= T + 7);
  if (over.length) html += `<div class="note warn">⚠️ ${over.length === 1 ? 'Un día' : `${over.length} días`} de esta semana tiene${over.length === 1 ? '' : 'n'} más tareas que tiempo (${over.map(w => `${dshort(E.fromDay(w.day))}: ${fmtMin(w.load)} de ${fmtMin(w.cap)}`).join(', ')}). ${plan.own ? 'Es tu calendario, así que no lo muevo yo: cambia algo de día en Calendario → Mi calendario o ajusta cuánto te lleva cada cosa.' : 'Lo de la fase fija no se mueve solo: dale más días al bloque o más horas a esos días.'}</div>`;
  const slip = plan.warnings.filter(w => w.type === 'bloque-largo').map(w => subj(w.sid).name);
  if (slip.length) html += `<div class="note warn">⚠️ La fase fija de ${esc(slip.join(', '))} no cabe en sus días con tus horas${plan.maxS ? ` y el máximo de ${plan.maxS} asignaturas al día` : ''}: se alarga un poco. Puedes darle más días al bloque o subir el máximo en Ajustes.</div>`;
  if (done.length) html += `<h2 class="sh">Hecho hoy</h2><section class="card list">${done.map(doneRow).join('')}</section>`;
  if (!groups.length && !xs.length && cap > 0) {
    let nd = null; for (let d = T + 1; d <= plan.horizon; d++) if ((plan.days.get(d) || []).length) { nd = d; break; }
    if (nd != null) html += `<h2 class="sh">Adelantar <small>${rel(E.fromDay(nd))}</small></h2>` + bySubject(E.groupTasks(plan.days.get(nd)).slice(0, 4), nd);
  }
  html += albumRow();
  return html;
}
function albumRow() {
  const vis = visibleSets(), tot = C.CARDS.filter(c => vis.includes(c.set)).length, n = C.CARDS.filter(c => vis.includes(c.set) && state.cards.owned[c.id]).length;
  const seas = C.activeSets(today).map(k => C.SETS[k]);
  return `<button class="card albumrow" data-act="album"><span class="aem">🃏</span><span class="tl"><b>Tus cromos <small>${n} de ${tot}</small></b><small>${seas.length ? `${seas.map(x => `${x.emoji} ${x.name}`).join(' · ')}: ¡colección de temporada!` : 'Uno por terminar el día y otro cada 5 h estudiadas'}</small></span>${chev}</button>`;
}
function viewOtherDay(d) {
  const T = plan.T, iso = E.fromDay(d);
  const name = d === T + 1 ? 'Mañana' : d === T - 1 ? 'Ayer' : cap1(DAYS[E.weekday(d)]);
  let html = `<header class="hero"><p class="eyebrow">${cap1(dlong(iso))} · ${rel(iso)}</p><h1 class="lt">${name}</h1></header>${strip(d)}`;
  const ex = state.subjects.find(s => s.exam === iso);
  if (ex) html += `<div class="banner" style="--c:${esc(ex.color)}"><b>📝 Examen de ${esc(ex.name)}</b><span>¡Mucha suerte!</span></div>`;
  if (d < T) {
    const done = doneToday(iso), studied = S.minutesByDay(state).get(iso) || 0;
    html += `<section class="card sum"><div class="sumrow studied"><span>⏱ Estudiaste <b>${fmtMin(studied)}</b></span>${state.cards.days[iso] ? '<small>🃏 día completado</small>' : ''}</div></section>`;
    html += done.length ? `<h2 class="sh">Lo que hiciste</h2><section class="card list">${done.map(doneRow).join('')}</section>` : '<section class="card empty"><span class="big">🌿</span><p>No registraste tareas ese día.</p></section>';
  } else {
    const xs = extrasDay(d), l = plan.days.get(d) || [], cap = plan.gross(d), load = l.reduce((a, k) => a + k.min, 0) + xs.reduce((a, x) => a + x.min, 0), r = plan.reserved.get(d);
    if (r && !ex) html += `<div class="banner" style="--c:${esc(subj(r).color)}"><b>Día de repaso de ${esc(subj(r).name)}</b><span>Solo esta asignatura.</span></div>`;
    if (!ex) html += `<section class="card sum"><div class="sumrow"><span>Previsto: <b>${fmtMin(load)}</b>${cap ? ` de ${fmtMin(cap)}` : ''}</span><small>${cap ? '' : 'día libre'}</small></div>${cap ? `<div class="bar ghost"><i style="width:${Math.min(100, Math.round(load / cap * 100))}%"></i></div>` : ''}</section>`;
    if (xs.length) html += extrasCard(d);
    if (l.length) html += bySubject(E.groupTasks(l), d);
    else if (!ex && !xs.length) html += `<section class="card empty"><span class="big">${cap ? '☕' : '🌿'}</span><p>${cap ? 'Nada previsto (por ahora).' : 'Día libre.'}</p></section>`;
    if (!xs.length) html += extrasCard(d);
    html += `<p class="hint">Supone que los repasos de antes te salen bien; si no, el plan se reajusta solo. Puedes adelantar cualquier tarea tocándola.</p>`;
  }
  html += `<button class="btn tint wide addbtn" data-act="h-day" data-d="${T}">Volver a hoy</button>`;
  return html;
}
/* ------------------------------------------------------------ CROMOS */
function visibleSets() { const act = C.activeSets(today); return [...act, ...Object.keys(C.SETS).filter(k => !act.includes(k) && (C.isPermanent(k) || C.CARDS.some(c => c.set === k && state.cards.owned[c.id])))]; }
const fmtMD = ([m, d]) => `${d} ${MSHORT[m - 1]}`;
function viewAlbum() {
  const vis = visibleSets(), act = C.activeSets(today), own = state.cards.owned;
  let html = `<header class="hero"><p class="eyebrow">${C.ownedCount(state.cards) === 1 ? '1 cromo' : `${C.ownedCount(state.cards)} cromos`}</p><h1 class="lt">Cromos</h1></header>
    <p class="hint first">Premian la constancia, no la cantidad: uno por cada día en que terminas lo que tocaba y otro por cada 5 h estudiadas (cronómetro o <b>+</b>). En temporada salen cromos especiales.</p>`;
  for (const k of vis) {
    const set = C.SETS[k], cs = C.CARDS.filter(c => c.set === k), n = cs.filter(c => own[c.id]).length;
    html += `<h2 class="sh">${set.emoji} ${set.name} <small>${n}/${cs.length}${act.includes(k) ? ' · ¡ahora!' : ''}</small></h2><section class="cgrid${C.isPermanent(k) ? '' : ' seas'}">${cs.map(c => own[c.id] ? `<button class="ccard" data-act="card" data-k="${c.id}"><span>${c.emoji}</span><b>${esc(c.name)}</b>${own[c.id].n > 1 ? `<i>×${own[c.id].n}</i>` : ''}</button>` : `<span class="ccard off"><span>?</span></span>`).join('')}</section>`;
  }
  const next = Object.entries(C.SETS).filter(([k]) => !vis.includes(k));
  if (next.length) html += `<h2 class="sh">Otras temporadas</h2><section class="card list">${next.map(([k, x]) => `<div class="row"><span class="aem sm">${x.emoji}</span><span class="tl"><b>${x.name}</b><small>${x.carnaval ? 'los días de Entroido' : `del ${fmtMD(x.from)} al ${fmtMD(x.to)}`} · ${C.CARDS.filter(c => c.set === k).length} cromos</small></span></div>`).join('')}</section>`;
  html += `<p class="hint">Las curiosidades son hechos bien establecidos; aun así, si alguna no te cuadra con lo que dais en clase, fíate de tus apuntes.</p>`;
  return html;
}
const bigCard = (c, extra = '') => `<div class="bigcard${C.isPermanent(c.set) ? '' : ' seas'}${c.set === 'arquitectura' ? ' arq' : ''}"><span class="bce">${c.emoji}</span><small>${C.SETS[c.set].emoji} ${C.SETS[c.set].name}</small><b>${esc(c.name)}</b><p>${esc(c.fact)}</p>${extra}</div>`;
function revealSheet() {
  const list = ui.sheet.list;
  return `<h2 class="center">${list.length > 1 ? `¡${list.length} cromos nuevos!` : '¡Cromo nuevo!'}</h2>
    <div class="reveal">${list.map(g => bigCard(g.card, g.dup ? `<em>Repetido · ya tienes ${state.cards.owned[g.card.id].n}</em>` : '<em class="new">Nuevo</em>')).join('')}</div>
    <div class="actions"><button class="btn sec" data-act="album">Ver álbum</button><button class="btn" data-act="close">¡Genial!</button></div>`;
}
function cardSheet() { const c = C.cardOf(ui.sheet.id), o = state.cards.owned[c.id]; return bigCard(c, `<em>Conseguido el ${dshort(o.date)}${o.n > 1 ? ` · ×${o.n}` : ''}</em>`) + `<div class="actions"><button class="btn sec wide" data-act="close">Cerrar</button></div>`; }

/* ------------------------------------------------------------ hoja de una tarea (grupo) */
function openGroup(day, key) {
  const g = E.groupTasks(plan.days.get(Number(day)) || []).find(x => x.key === key);
  if (!g) return;
  ui.sheet = { kind: 'group', day: Number(day), sid: g.sid, type: g.kind, tech: g.tech, own: !!g.tasks[0].own, tids: [...new Set(g.tasks.map(k => k.tid).filter(Boolean))], units: g.tasks.filter(k => k.tid).map(k => ({ tid: k.tid, sub: k.sub || null, part: k.part || 1, parts: k.parts || 1, min: k.min })), mock: g.kind === 'simulacro', grade: '' };
  renderSheet();
}
function groupSheet() {
  const x = ui.sheet, s = subj(x.sid), dayIso = E.fromDay(x.day);
  const when = x.day === plan.T ? 'hoy' : dlong(dayIso);
  if (x.mock) {
    const done = state.mocks.some(m => m.sid === s.id && m.date === today);
    return `<h2>🎯 Simulacro de examen</h2><p class="sub">${esc(s.name)} · ${when}</p>
      <div class="tip">Coge un examen de otro año y hazlo como si fuera el de verdad: con el tiempo real y sin apuntes. Al corregir, apunta por qué fallaste cada pregunta (no lo sabía, lo confundí, leí mal, me faltó tiempo) y repasa eso primero.</div>
      ${done ? '<p class="ok">✓ Hecho hoy</p>' : `<label class="field"><span>Nota (opcional)</span><input class="inp" inputmode="decimal" data-sheet="grade" placeholder="Sobre 10"></label>
      <div class="actions"><button class="btn sec" data-act="close">Ahora no</button><button class="btn" data-act="mock-done">Hecho</button></div>`}`;
  }
  const ts = x.tids.map(id => S.topicOf(state, id)).filter(Boolean);
  if (x.type !== 'sesion') {
    const k = x.type, info = E.FIXED_INFO[k];
    return `<h2>${info.emoji} ${info.name}</h2><p class="sub">${esc(s.name)} · ${when} · fase fija</p>
      ${state.timer ? '' : `<div class="row-btns"><button class="btn tint small" data-act="g-timer">⏱ Cronometrar</button></div>`}
      <div class="list in">${x.units.map((u, i) => { const t = S.topicOf(state, u.tid); if (!t) return ''; const sb = u.sub && t.subs.find(v => v.id === u.sub), un = sb || t;
        const multi = u.parts > 1, pr = (un.prog[k] || []), doneNow = multi ? pr.filter(e => e.date === today).length > x.units.slice(0, i).filter(v => v.tid === u.tid && v.sub === u.sub).length : !!un.done[k];
        const dn = !multi && un.done[k];
        const info = [sb ? esc(t.name) : '', multi ? `bloque ${u.part} de ${u.parts} · ${fmtMin(u.min)}` : '', dn ? `Hecho ${rel(dn)}` : doneNow ? 'Hecho hoy' : ''].filter(Boolean).join(' · ');
        return `<div class="row"><span class="tl"><b>${esc(sb ? sb.name : t.name)}</b>${info ? `<small>${info}</small>` : ''}</span>${doneNow ? `<button class="btn small ghost" data-act="${multi ? 'part-undo' : 'fix-undo'}" data-id="${t.id}" data-sub="${u.sub || ''}" data-k="${k}">Deshacer</button>` : `<button class="btn small" data-act="${multi ? 'part-done' : 'fix-done'}" data-id="${t.id}" data-sub="${u.sub || ''}" data-k="${k}" data-n="${u.parts}">Hecho</button>`}</div>`; }).join('')}</div>
      ${x.units.some(u => u.parts > 1) ? '<p class="hint">Las tareas largas van en bloques para que cada día quede parecido. Si un día te apetece seguir, haz el siguiente bloque: el plan se reajusta.</p>' : ''}
      ${k === 'esquema' || k === 'lectura' ? `<p class="lbl">Prompts para Claude</p>${promptChips(k === 'lectura' ? ['esquema', 'mapa'] : ['esquema', 'mapa', 'flashcards'])}` : ''}
      <div class="actions"><button class="btn sec wide" data-act="close">Cerrar</button></div>`;
  }
  const tech = x.tech, info = E.TECHS[tech];
  // en tu calendario, teoría y ejercicios van aparte: se cambia de técnica dentro de lo mismo
  const opts = [...s.techs, ...(s.exercises ? E.PRACTICE : [])].filter(k => !x.own || E.catOf(k) === E.catOf(tech));
  const pending = ts.filter(t => !t.log.some(O.isEntry(state, today, tech)));
  return `<h2>${info.emoji} ${info.name}</h2><p class="sub">${esc(s.name)} · ${when}</p>
    <div class="tip">${esc(info.how)}</div>
    <p class="lbl">¿Prefieres otra técnica?</p>
    <div class="chips">${opts.map(k => `<button class="chip${k === tech ? ' on' : ''}" data-act="g-tech" data-k="${k}">${E.TECHS[k].emoji} ${E.TECHS[k].name}</button>`).join('')}</div>
    <div class="row-btns">${pending.length ? `<button class="btn tint small" data-act="prompt">📋 Prompt para Claude</button>` : ''}${state.timer ? '' : `<button class="btn tint small" data-act="g-timer">⏱ Cronometrar</button>`}</div>
    <p class="lbl">Al terminar cada tema, ¿cómo te ha ido?</p>
    <div class="list in">${ts.map(t => {
      const e = t.log.find(O.isEntry(state, today, tech));
      return `<div class="row col"><b>${esc(t.name)}</b>${!e ? `<small class="vt">${vueltaTip(s, t)}</small>` : ''}${e ? `<div class="donel"><span>${E.RESULTS[e.res].emoji} ${E.RESULTS[e.res].name}${e.tech && e.tech !== tech ? ` · ${esc(E.TECHS[e.tech].name)}` : ''}</span><button class="btn small ghost" data-act="res-undo" data-id="${t.id}">Deshacer</button></div>`
        : `<div class="resb">${[3, 2, 1].map(r => `<button class="rb r${r}" data-act="res" data-id="${t.id}" data-r="${r}"><span>${E.RESULTS[r].emoji}</span>${E.RESULTS[r].name}</button>`).join('')}</div>`}</div>`;
    }).join('')}</div>
    <p class="hint">Solo cuenta como vuelta si lo has recordado <b>sin mirar</b> («me lo sé»); releer no cuenta. «A medias» lo trae antes y «no me lo sé», mañana.</p>
    <div class="actions"><button class="btn sec wide" data-act="close">Cerrar</button></div>`;
}

/* ------------------------------------------------------------ CALENDARIO */
function viewCal() {
  const T = plan.T;
  const m = ui.calMonth || today.slice(0, 7);
  const [y, mo] = P(m + '-01');
  const first = E.toDay(`${m}-01`), dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const sel = ui.calDay || today, sd = E.toDay(sel);
  const exams = new Map(state.subjects.filter(s => s.exam).map(s => [E.toDay(s.exam), s]));
  let cells = '';
  for (let i = 0; i < E.weekday(first); i++) cells += '<span></span>';
  for (let i = 0; i < dim; i++) {
    const d = first + i, l = plan.days.get(d) || [], cap = plan.gross(d), ex = exams.get(d), r = plan.reserved.get(d);
    const sids = [...new Set(l.map(k => k.sid))];
    const cls = ['cd', d === T && 'today', d === sd && 'sel', d < T && 'past', cap === 0 && !ex && 'off', ex && 'exam', r && 'resv'].filter(Boolean).join(' ');
    const c = ex ? ex.color : r ? subj(r).color : '';
    cells += `<button class="${cls}" data-act="cal-day" data-d="${E.fromDay(d)}"${c ? ` style="--c:${esc(c)}"` : ''}><b>${i + 1}</b>${ex ? '<em>examen</em>' : `<span class="dots">${sids.slice(0, 4).map(id => dot(subj(id).color)).join('')}${d >= T && extrasDay(d).length ? dot('#9aa0ae') : ''}</span>`}</button>`;
  }
  const prevM = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7), nextM = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  const seg = `<div class="seg big"><button aria-pressed="${ui.calMode === 'plan'}" data-act="cal-mode" data-k="plan">📅 Plan</button><button aria-pressed="${ui.calMode === 'horas'}" data-act="cal-mode" data-k="horas">🟩 Horas</button></div>`;
  if (ui.calMode === 'horas') return `<header class="hero"><h1 class="lt">Calendario</h1></header>${seg}` + viewHeat();
  let html = `<header class="hero"><h1 class="lt">Calendario</h1></header>${seg}
    <section class="card cal"><div class="calh"><button class="icon-btn" data-act="cal-m" data-m="${prevM}" aria-label="Mes anterior"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b>${cap1(MONTHS[mo - 1])} ${y}</b><button class="icon-btn" data-act="cal-m" data-m="${nextM}" aria-label="Mes siguiente">${chev}</button></div>
    <div class="wk">${DSHORT.map(d => `<span>${d}</span>`).join('')}</div><div class="grid">${cells}</div></section>`;
  // detalle del día elegido
  const cap = E.capOf(state, sd), custom = state.days[sel] != null, ex = exams.get(sd);
  const l = plan.days.get(sd) || [], load = l.reduce((a, k) => a + k.min, 0);
  html += `<h2 class="sh">${cap1(dlong(sel))}${sd === T ? ' <small>hoy</small>' : ''}</h2>`;
  if (ex) html += `<div class="banner" style="--c:${esc(ex.color)}"><b>📝 Examen de ${esc(ex.name)}</b></div>`;
  else if (plan.reserved.get(sd)) html += `<div class="banner" style="--c:${esc(subj(plan.reserved.get(sd)).color)}"><b>Día de repaso de ${esc(subj(plan.reserved.get(sd)).name)}</b><span>Solo esta asignatura.</span></div>`;
  if (sd >= T && !ex) html += `<section class="card avail"><div class="arow"><span><b>Tiempo para estudiar</b><small>${custom ? 'solo este día' : `como todos los ${DAYS[E.weekday(sd)]}`}</small></span>
      <div class="stepper"><button data-act="day-step" data-d="${sel}" data-v="-30" aria-label="Menos">−</button><b>${cap ? fmtMin(cap) : 'Libre'}</b><button data-act="day-step" data-d="${sel}" data-v="30" aria-label="Más">+</button></div></div>
      <div class="chips"><button class="chip${cap === 0 ? ' on' : ''}" data-act="day-off" data-d="${sel}">🌿 Día libre</button><button class="chip" data-act="day-half" data-d="${sel}">½ Medio día</button>${custom ? `<button class="chip" data-act="day-reset" data-d="${sel}">↺ Como siempre</button>` : ''}</div>
      ${load ? `<p class="hint">Plan: ${fmtMin(load)}${load > plan.cap(sd) + 15 ? ' · <span class="bad">más de lo que tienes</span>' : ''}</p>` : ''}</section>`;
  if (sd < T) {
    const past = [];
    for (const t of state.topics) { for (const k of E.FIXED) if (t.done[k] === sel) past.push(`${E.FIXED_INFO[k].emoji} ${E.FIXED_INFO[k].name} · ${esc(t.name)}`); for (const e of t.log) if (e.date === sel) past.push(`${E.TECHS[e.tech]?.emoji || '🔁'} ${E.TECHS[e.tech]?.name || 'Repaso'} · ${esc(t.name)} ${E.RESULTS[e.res].emoji}`); }
    for (const x of state.extras) if (x.done === sel) past.push(`📌 ${esc(x.title)}`);
    html += past.length ? `<section class="card list">${past.map(p => `<div class="row"><span class="tl">${p}</span></div>`).join('')}</section>` : '<p class="hint">Nada registrado ese día.</p>';
  } else {
    html += extrasCard(sd);
    if (l.length) html += bySubject(E.groupTasks(l), sd);
    else if (!ex && !extrasDay(sd).length) html += `<p class="hint">${cap ? 'Nada previsto.' : 'Día libre.'}</p>`;
  }
  const ow = state.own, live = ow && today <= ow.to;
  html += `<h2 class="sh">Mi calendario</h2><section class="card list"><button class="row" data-act="own-open"><span class="tl"><b>📌 ${live ? 'Sigues tu propio plan' : 'Usar mi propio plan'}</b><small>${live ? `Del ${dshort(ow.from)} al ${dshort(ow.to)} · toca para cambiarlo` : 'Pega un calendario hecho por ti y la app lo respeta día a día'}</small></span>${chev}</button></section>`;
  html += `<p class="hint">${plan.own ? 'En los días de tu calendario la app no cambia nada: solo pasa a hoy los esquemas y boletines que se queden sin hacer.' : 'Los días lejanos suponen que cada repaso te sale bien; si no, ese tema vuelve antes y el plan se reajusta solo.'}</p>`;
  return html;
}

/* ------------------------------------------------------------ ASIGNATURAS */
const PHASE = { fija: 'Fase fija', variable: 'Fase variable', repaso: 'Días de repaso', hecho: 'Examen hecho', vacia: 'Sin temas' };
function progressOf(s) {
  const ts = S.topicsOf(state, s.id);
  return E.stepsOf(s).map(k => { const tk = ts.filter(t => E.topicSteps(s, t).includes(k)); return { k, n: tk.filter(t => t.done[k]).length, of: tk.length }; }).filter(p => p.of || p.k === 'lectura');
}
function viewSubjects() {
  let html = `<header class="hero"><h1 class="lt">Asignaturas</h1></header>`;
  for (const s of state.subjects) {
    const ph = E.phaseOf(state, s, today), pr = progressOf(s);
    html += `<button class="card scard" data-act="subj" data-id="${s.id}" style="--c:${esc(s.color)}"><span class="sct">${dot(s.color)}<b>${esc(s.name)}</b><span class="tag">${PHASE[ph]}</span></span>
      <small>${s.exam ? `Examen ${dshort(s.exam)} · ${rel(s.exam)}` : 'Sin fecha de examen'}</small>
      ${pr[0].of ? `<span class="mini">${pr.map(p => `<span><i style="--p:${p.n / p.of}"></i>${E.FIXED_INFO[p.k].emoji} ${p.n}/${p.of}</span>`).join('')}</span>` : ''}</button>`;
  }
  html += `<button class="btn wide addbtn" data-act="subj-new">Añadir asignatura</button>`;
  return html;
}
function stepper(f, value, label, { sid, d = 1, fmt = v => v, sub = '' } = {}) {
  return `<div class="arow"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><div class="stepper"><button data-act="s-step" data-sid="${sid}" data-f="${f}" data-v="${-d}" aria-label="Menos">−</button><b>${fmt(value)}</b><button data-act="s-step" data-sid="${sid}" data-f="${f}" data-v="${d}" aria-label="Más">+</button></div></div>`;
}
const sw = (f, on, label, sid, sub = '') => `<label class="arow"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="switch" data-sf="${f}" data-sid="${sid}"${on ? ' checked' : ''}></label>`;
function viewSubject() {
  const s = S.subjectOf(state, ui.sid);
  if (!s) { ui.view = 'asignaturas'; return viewSubjects(); }
  const inf = plan.info.get(s.id) || {}, ts = S.topicsOf(state, s.id);
  const days = n => `${n} día${n === 1 ? '' : 's'}`;
  let html = `<header class="hero"><p class="eyebrow">${dot(s.color)} ${PHASE[E.phaseOf(state, s, today)]}</p><h1 class="lt">${esc(s.name)}</h1></header>`;
  // resumen del plan
  const lines = [];
  for (const b of inf.blocks || []) lines.push(`<li><span>${E.FIXED_INFO[b.k].emoji} ${E.FIXED_INFO[b.k].name}</span><b>${range(b.from, b.to)}</b></li>`);
  // los repasos empiezan al acabar el esquema de cada tema, así que se solapan con la fase fija
  const ses = [...ts.flatMap(t => t.log.map(e => E.toDay(e.date))), ...[...plan.days].filter(([, l]) => l.some(k => k.sid === s.id && k.kind === 'sesion' && !k.window)).map(([d]) => d)];
  if (ses.length) { const a = Math.min(...ses), z = inf.W != null ? inf.W - 1 : null; if (z == null || z >= a) lines.push(`<li><span>🔁 Repasos espaciados</span><b>${z == null ? `desde ${dshort(E.fromDay(a))}` : range(a, z)}</b></li>`); }
  if (inf.W != null && s.reviewDays) lines.push(`<li><span>🎯 Días de repaso</span><b>${range(inf.W, inf.E - 1)}</b></li>`);
  if (s.exam) lines.push(`<li><span>📝 Examen</span><b>${dshort(s.exam)}</b></li>`);
  if (plan.own && !inf.over) html += `<section class="card"><p class="ct">Tu plan</p><p class="hint first">📌 Sigues tu calendario del ${dshort(plan.own.from)} al ${dshort(plan.own.to)}. La fase fija y los días de repaso de abajo no cambian esos días.</p></section>`;
  else if (!inf.over && ts.length) html += `<section class="card"><p class="ct">Tu plan</p><ul class="tline">${lines.join('')}</ul>${plan.warnings.some(w => w.type === 'fija-tarde' && w.sid === s.id) ? '<p class="note warn">⚠️ La fase fija acaba dentro de los días de repaso o después. Dale menos días a los bloques o empieza antes.</p>' : ''}</section>`;
  if (!ts.length) html += `<section class="card empty"><span class="big">📝</span><b>Añade los temas</b><p>Pega el índice (un tema por línea) y la app hace el resto.</p><button class="btn" data-act="topics-add">Añadir temas</button></section>`;
  // fase fija
  const perDay = k => { const n = ts.filter(t => E.topicSteps(s, t).includes(k)).length; return n ? Math.ceil(n / s.fixed[k]) : 0; };
  const exN = ts.filter(t => E.hasEx(s, t)).length;
  html += `<h2 class="sh">Fase fija</h2><section class="card form">
    <label class="arow"><span><b>Empiezo el</b></span><input type="date" class="inp date" data-sf="fixed.start" data-sid="${s.id}" value="${s.fixed.start}"></label>
    <p class="lbl in">Cómo hacer las vueltas</p>
    <div class="seg"><button aria-pressed="${s.fixedMode !== 'tema'}" data-act="s-mode" data-sid="${s.id}" data-k="asignatura">Por asignatura</button><button aria-pressed="${s.fixedMode === 'tema'}" data-act="s-mode" data-sid="${s.id}" data-k="tema">Por tema</button></div>
    <p class="hint first">${s.fixedMode === 'tema' ? 'Lees y esquematizas cada tema seguido (tema 1: lectura → esquema; luego el tema 2…). Los ejercicios van todos juntos al final.' : 'Primero lees todos los temas, luego haces todos los esquemas y después los ejercicios.'}</p>
    ${s.fixedMode === 'tema' ? stepper('fixed.tema', E.temaDays(s), '📖🗂️ Leer y esquematizar todo', { sid: s.id, fmt: days, sub: ts.length ? (ts.length > E.temaDays(s) ? `≈ ${Math.ceil(ts.length / E.temaDays(s))} temas al día` : E.temaDays(s) / ts.length < 1.5 ? '≈ 1 tema al día' : `≈ 1 tema cada ${Math.round(E.temaDays(s) / ts.length)} días`) : '' })
    : `${stepper('fixed.lectura', s.fixed.lectura, '📖 Leer todos los temas', { sid: s.id, fmt: days, sub: ts.length ? `≈ ${perDay('lectura')} temas al día` : '' })}
    ${stepper('fixed.esquema', s.fixed.esquema, '🗂️ Hacer los esquemas', { sid: s.id, fmt: days, sub: ts.length ? `≈ ${perDay('esquema')} al día` : '' })}`}
    ${sw('exercises', s.exercises, 'Tiene ejercicios', s.id, 'Van después de los esquemas y luego se repasan en la fase variable')}
    ${s.exercises && ts.length ? `<p class="lbl in">Temas con ejercicios <small>${exN} de ${ts.length} · toca para cambiar</small></p><div class="chips">${ts.map(t => `<button class="chip${E.hasEx(s, t) ? ' on' : ''}" data-act="t-ex" data-id="${t.id}" title="${esc(t.name)}">${E.hasEx(s, t) ? '🧮 ' : ''}${esc(shortName(t.name))}</button>`).join('')}</div>` : ''}
    ${s.exercises && exN ? stepper('fixed.ejercicios', s.fixed.ejercicios, '🧮 Hacer los ejercicios', { sid: s.id, fmt: days, sub: `≈ ${perDay('ejercicios')} temas al día` }) : ''}
    <p class="hint">Cuentan solo los días en que estudias: si marcas un día libre, el bloque se alarga uno.</p></section>`;
  // examen
  html += `<h2 class="sh">Examen</h2><section class="card form">
    <label class="arow"><span><b>Fecha</b></span><input type="date" class="inp date" data-sf="exam" data-sid="${s.id}" value="${s.exam || ''}"></label>
    ${stepper('target', s.target, '⭐ Nota objetivo', { sid: s.id, fmt: v => (v >= 10 ? '10' : String(v)), sub: `1.ª sesión + ${E.reviewsFor(s.target) - 1} repasos espaciados por tema${s.target >= 9 ? '; los flojos, dos veces al día en el repaso final' : ''}` })}
    <p class="lbl in">Tipo de examen <small>puedes marcar varios</small></p><div class="chips">${Object.entries(E.FORMATS).map(([k, f]) => `<button class="chip${s.format[k] ? ' on' : ''}" data-act="s-fmt" data-sid="${s.id}" data-k="${k}">${f.emoji} ${f.name}</button>`).join('')}</div>
    ${stepper('reviewDays', s.reviewDays, '🎯 Días de repaso antes', { sid: s.id, fmt: v => (v ? days(v) : 'Ninguno'), sub: 'Solo esta asignatura esos días' })}
    ${sw('past', s.past, 'Tengo exámenes de otros años', s.id, 'Te pondré un simulacro el primer día de repaso')}</section>`;
  html += recCard(s);
  // técnicas
  html += `<h2 class="sh">Fase variable</h2><section class="card form"><p class="ct">Técnicas para repasar</p><p class="hint first">La app las va rotando tema a tema (y siempre puedes cambiarla al hacer la tarea).${s.exercises ? ' Como tiene ejercicios, cuando hayas hecho los de un tema alterna cada sesión de teoría con 🔁 repasar ejercicios o 🧮 ejercicios nuevos.' : ''}</p>
    <div class="chips">${E.THEORY.map(k => `<button class="chip${s.techs.includes(k) ? ' on' : ''}" data-act="s-tech" data-sid="${s.id}" data-k="${k}">${E.TECHS[k].emoji} ${E.TECHS[k].name}</button>`).join('')}</div></section>`;
  // temas
  html += `<h2 class="sh">Temas <small>${ts.length}</small></h2>`;
  if (ts.length) html += `<section class="card list">${ts.map(t => topicRow(s, t)).join('')}</section><button class="btn tint wide addbtn" data-act="topics-add">Añadir temas</button>`;
  // tiempos
  const mm = v => fmtMin(v);
  html += `<h2 class="sh">Cuánto te lleva <small>aprox.</small></h2><section class="card form">
    ${stepper('mins.lectura', s.mins.lectura, '📖 Leer un tema', { sid: s.id, d: 15, fmt: mm })}
    ${stepper('mins.esquema', s.mins.esquema, '🗂️ Esquema de un tema', { sid: s.id, d: 15, fmt: mm })}
    ${s.exercises ? stepper('mins.ejercicios', s.mins.ejercicios, '🧮 Ejercicios de un tema', { sid: s.id, d: 15, fmt: mm }) : ''}
    ${stepper('mins.sesion', s.mins.sesion, '🔁 Repaso de un tema', { sid: s.id, d: 5, fmt: mm })}
    ${s.exercises ? stepper('mins.practica', s.mins.practica, '🧮 Sesión de ejercicios', { sid: s.id, d: 5, fmt: mm }) : ''}
    ${s.past ? stepper('mins.simulacro', s.mins.simulacro, '🎯 Simulacro', { sid: s.id, d: 15, fmt: mm }) : ''}
    <p class="hint">Sirve para no meterte más tareas de las que caben en tus horas.</p></section>
    <button class="btn ghost danger wide addbtn" data-act="subj-del">Eliminar asignatura</button>`;
  return html;
}
function recCard(s) {
  const r = E.recommend(state, s, today); if (!r) return '';
  const steps = Object.entries(r.fixed).map(([k, n]) => `${E.FIXED_INFO[k].emoji} ${n} día${n === 1 ? '' : 's'}`).join(' · ');
  const same = s.fixed.start === r.start && Object.entries(r.fixed).every(([k, n]) => s.fixed[k] === n) && s.reviewDays === r.reviewDays;
  const msg = !r.late ? `Para un <b>${s.target}</b>, con tus horas${r.perDay < 400 ? ` (≈ ${fmtMin(r.perDay)} al día para esta asignatura, compartiendo con las demás)` : ''}, empieza como tarde el <b>${dlong(r.latest)}</b>.`
    : r.fit >= r.reviews ? `Vas justa: tendrías que haber empezado el <b>${dshort(r.latest)}</b>. Si empiezas hoy caben las ${r.reviews} vueltas de cada tema, pero sin margen para días malos.`
    : r.fit > 0 ? `Vas tarde para un <b>${s.target}</b>: empezando hoy caben unas <b>${r.fit} vueltas</b> por tema de las ${r.reviews} que buscamos. Sube horas, quita días libres o acorta los bloques.`
    : `Con tus horas no da tiempo ni a la fase fija completa antes del examen. Sube horas, junta pasos (p. ej. lectura + esquema) o prioriza temas.`;
  return `<section class="card rec"><p class="ct">✨ Cuándo empezar</p><p>${msg}</p>
    <ul class="tline"><li><span>Empezar</span><b>${dshort(r.start)}</b></li><li><span>Fase fija</span><b>${steps}</b></li><li><span>🔁 Vueltas por tema (1.ª + repasos)</span><b>${r.late && r.fit < r.reviews ? `${r.fit} de ${r.reviews}` : r.reviews}</b></li><li><span>🎯 Días de repaso final</span><b>${r.reviewDays}</b></li></ul>
    ${same ? '<p class="ok">✓ Es tu plan actual</p>' : `<button class="btn wide" data-act="rec-apply" data-sid="${s.id}">Aplicar a mi plan</button>`}
    <p class="hint">Cálculo aproximado con tus horas, tu ritmo y cuánto te lleva cada paso (+15 % de margen). Es una heurística, no una garantía.</p></section>`;
}
const promptChips = keys => `<div class="chips">${keys.map(k => `<button class="chip" data-act="pr" data-k="${k}">${E.PROMPTS[k].emoji} ${E.PROMPTS[k].name}</button>`).join('')}</div>`;
function topicRow(s, t) {
  const steps = E.topicSteps(s, t).map(k => `<span class="st${t.done[k] ? ' on' : ''}" title="${E.FIXED_INFO[k].name}">${E.FIXED_INFO[k].emoji}</span>`).join('');
  const extra = [t.done.esquema || t.log.length ? `🔁 ${Math.min(E.vueltasDone(t.log), E.vueltasOf(s, t))}/${E.vueltasOf(s, t)}` : '', E.impOf(t) === 3 ? '⭐ clave' : E.impOf(t) === 1 ? 'poca importancia' : '', t.subs.length ? `${t.subs.length} subapartados` : '', t.w !== 1 ? `tamaño ×${String(t.w).replace('.', ',')}` : ''].filter(Boolean).join(' · ');
  const last = E.sortLog(t.log).pop();
  const next = nextTaskOf(t.id);
  return `<button class="row" data-act="topic" data-id="${t.id}"><span class="tl"><b>${esc(t.name)}</b><small>${next ? `${next.kind === 'sesion' ? E.TECHS[next.tech].name : E.FIXED_INFO[next.kind].name} ${rel(E.fromDay(next.day))}` : 'Nada previsto'}${last ? ` · último: ${E.RESULTS[last.res].emoji}` : ''}${extra ? ` · ${extra}` : ''}</small></span><span class="steps">${steps}</span>${chev}</button>`;
}
function nextTaskOf(tid, kind = null) {
  for (let d = plan.T; d <= plan.horizon; d++) { const k = (plan.days.get(d) || []).find(x => x.tid === tid && (!kind || x.kind === kind)); if (k) return k; }
  return null;
}

/* ------------------------------------------------------------ hojas */
function topicSheet() {
  const t = S.topicOf(state, ui.sheet.id); if (!t) return '<p>Tema eliminado.</p>';
  const s = subj(t.sid), next = nextTaskOf(t.id), log = E.sortLog(t.log).map((e, i) => ({ ...e })).reverse();
  const opts = [...s.techs, ...(s.exercises ? E.PRACTICE : [])];
  return `<label class="field"><span>${esc(s.name)}</span><input class="inp big" data-sheet="tname" value="${esc(t.name)}"></label>
    <p class="lbl">Fase fija</p><div class="list in">${E.topicSteps(s, t).map(k => { const n = t.subs.filter(x => x.done[k]).length; return `<div class="row"><span class="tl"><b>${E.FIXED_INFO[k].emoji} ${E.FIXED_INFO[k].name}</b><small>${t.done[k] ? `Hecho el ${dshort(t.done[k])}` : t.subs.length ? `${n} de ${t.subs.length} subapartados` : t.prog[k]?.length ? `${Math.round(t.prog[k].reduce((a, e) => a + e.f, 0) * 100)} % hecho (por bloques)` : 'Pendiente'}</small></span>${t.done[k] ? `<button class="btn small ghost" data-act="fix-undo" data-id="${t.id}" data-k="${k}">Deshacer</button>` : `<button class="btn small" data-act="fix-done" data-id="${t.id}" data-k="${k}">${t.subs.length ? 'Todo hecho' : 'Hecho'}</button>`}</div>`; }).join('')}</div>
    <p class="lbl">Importancia <small>cuánto cuenta en el examen</small></p>
    <div class="seg">${[1, 2, 3].map(v => `<button aria-pressed="${E.impOf(t) === v}" data-act="t-imp" data-id="${t.id}" data-v="${v}">${E.IMPORTANCE[v].emoji} ${E.IMPORTANCE[v].name}</button>`).join('')}</div>
    <p class="hint first">${E.impOf(t) === 3 ? 'Tema clave: una vuelta más, y en los días de repaso final sale dos veces al día.' : E.impOf(t) === 1 ? 'Poca importancia: una vuelta menos y en el repaso final, un día sí y otro no.' : 'Importancia normal.'}</p>
    <div class="card form in">${s.exercises ? `<label class="arow"><span><b>Tiene ejercicios</b><small>Si no, se salta el paso de ejercicios y sus repasos son solo de teoría</small></span><input type="checkbox" class="switch" data-tex="${t.id}"${E.hasEx(s, t) ? ' checked' : ''}></label>` : ''}
      <div class="arow"><span><b>Tamaño</b><small>${t.w > 1 ? 'Más largo que un tema normal: más tiempo en cada paso' : t.w < 1 ? 'Más corto que un tema normal' : 'Un tema normal'}</small></span><div class="stepper"><button data-act="t-w" data-id="${t.id}" data-v="-0.5" aria-label="Menos">−</button><b>×${String(t.w).replace('.', ',')}</b><button data-act="t-w" data-id="${t.id}" data-v="0.5" aria-label="Más">+</button></div></div></div>
    <p class="lbl">Subapartados <small>para partir un tema largo en trozos de un día</small></p>
    ${t.subs.length ? `<div class="list in">${t.subs.map(x => `<div class="row"><span class="tl"><b>${esc(x.name)}</b></span><span class="steps">${E.topicSteps(s, t).map(k => `<button class="st${x.done[k] ? ' on' : ''}" data-act="sub-fix" data-id="${t.id}" data-sub="${x.id}" data-k="${k}" aria-label="${E.FIXED_INFO[k].name}">${E.FIXED_INFO[k].emoji}</button>`).join('')}</span><button class="icon-btn sm" data-act="sub-del" data-id="${t.id}" data-sub="${x.id}" aria-label="Quitar">×</button></div>`).join('')}</div><p class="hint first">Toca 📖 🗂️ 🧮 para marcar cada paso de un subapartado.</p>` : ''}
    <div class="addrow"><input class="inp" data-sheet="subname" placeholder="${t.subs.length ? 'Otro subapartado' : 'p. ej. 3.1 Vectores binarios'}"><button class="btn small" data-act="sub-add" data-id="${t.id}">Añadir</button></div>
    <p class="lbl">Prompts para Claude <small>pega tus apuntes donde te indica</small></p>${promptChips(Object.keys(E.PROMPTS).filter(k => E.hasEx(s, t) || !['nuevos', 'rehacer'].includes(k)))}
    <p class="lbl">Próxima tarea</p><p class="nexttxt">${next ? `${next.kind === 'sesion' ? `${E.TECHS[next.tech].emoji} ${E.TECHS[next.tech].name}` : `${E.FIXED_INFO[next.kind].emoji} ${E.FIXED_INFO[next.kind].name}`} · <b>${rel(E.fromDay(next.day))}</b>` : 'Nada previsto'}</p>
    <p class="lbl">Técnica para el próximo repaso</p><div class="chips"><button class="chip${!t.next ? ' on' : ''}" data-act="t-next" data-id="${t.id}" data-k="">✨ Que elija la app</button>${opts.map(k => `<button class="chip${t.next === k ? ' on' : ''}" data-act="t-next" data-id="${t.id}" data-k="${k}">${E.TECHS[k].emoji} ${E.TECHS[k].name}</button>`).join('')}</div>
    <p class="lbl">Vueltas <small>${E.vueltasDone(t.log)} de ${E.vueltasOf(s, t)} recordadas sin mirar</small></p><div class="vbar">${Array.from({ length: E.vueltasOf(s, t) }, (_, i) => `<i class="${i < E.vueltasDone(t.log) ? 'on' : ''}"></i>`).join('')}</div>
    <p class="lbl">Historial</p>${log.length ? `<div class="list in">${log.map(e => `<div class="row"><span class="tl"><b>${E.TECHS[e.tech]?.emoji || '🔁'} ${E.TECHS[e.tech]?.name || 'Repaso'}</b><small>${dshort(e.date)} · ${E.RESULTS[e.res].name}</small></span><span class="res">${E.RESULTS[e.res].emoji}</span><button class="icon-btn sm" data-act="log-del" data-id="${t.id}" data-date="${e.date}" data-tech="${e.tech || ''}" data-r="${e.res}" aria-label="Borrar">×</button></div>`).join('')}</div>` : '<p class="hint first">Aún no has repasado este tema.</p>'}
    <div class="actions"><button class="btn sec" data-act="t-up" data-id="${t.id}">↑ Subir</button><button class="btn sec" data-act="t-down" data-id="${t.id}">↓ Bajar</button><button class="btn ghost danger wide" data-act="t-del" data-id="${t.id}">Eliminar tema</button></div>`;
}
function newSubjectSheet() {
  return `<h2>Nueva asignatura</h2>
    <label class="field"><span>Nombre</span><input class="inp" data-sheet="name" placeholder="Biotecnología Vegetal" autocomplete="off"></label>
    <label class="field"><span>Fecha del examen</span><input type="date" class="inp" data-sheet="exam"></label>
    <label class="arow"><span><b>Tiene ejercicios</b><small>Problemas, cálculos, casos…</small></span><input type="checkbox" class="switch" data-sheet="exercises"></label>
    <label class="arow"><span><b>Tengo exámenes de otros años</b></span><input type="checkbox" class="switch" data-sheet="past"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="subj-create">Crear</button></div>`;
}
function editSubjectSheet() {
  const s = subj(ui.sheet.id);
  return `<h2>Editar asignatura</h2><label class="field"><span>Nombre</span><input class="inp" data-sheet="name" value="${esc(s.name)}"></label>
    <p class="lbl">Color</p><div class="colors">${S.COLORS.map(c => `<button class="cdot${c === s.color ? ' on' : ''}" data-act="s-color" data-c="${c}" style="--c:${c}" aria-label="Color"></button>`).join('')}</div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="subj-save">Guardar</button></div>`;
}
function addTopicsSheet() {
  return `<h2>Añadir temas</h2><p class="sub">${esc(subj(ui.sheet.id).name)}</p>
    <button class="btn tint wide" data-act="idx-prompt">📋 Copiar prompt para sacar el índice con Claude</button>
    <p class="hint first">Pégalo en Claude con la guía docente o las diapositivas y copia aquí lo que te devuelva.</p>
    <label class="field"><span>Un tema por línea · los subapartados debajo, empezando por «-» o con sangría</span><textarea class="inp" rows="8" data-sheet="list" placeholder="Tema 1. Cultivo in vitro&#10;  - Medios de cultivo&#10;  - Reguladores del crecimiento&#10;Tema 2. Transformación con Agrobacterium&#10;…"></textarea></label>
    <p class="lbl">O créalos numerados</p><div class="arow"><span><b>Tema 1 … Tema</b></span><input class="inp num" inputmode="numeric" data-sheet="n" placeholder="10"></div>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="topics-save">Añadir</button></div>`;
}
/* ---- mi calendario ---- */
const OWN_HELP = `Biotec = Biotecnología Vegetal; examen 2027-01-12; 7 temas; ejercicios
2026-12-28
Biotec: repaso ejercicios 1-3 (25 min)
Biotec: boletín 4`;
function ownSheet() {
  const x = ui.sheet, c = x.check;
  let h = `<h2>📌 Mi calendario</h2><p class="sub">Entre su primer y su último día, la app sigue este plan en vez del automático.</p>
    <label class="field"><span>Una fecha por línea y debajo sus tareas</span><textarea class="inp" rows="${c && !c.errors.length ? 5 : 11}" data-sheet="own" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${esc(OWN_HELP)}">${esc(x.text)}</textarea></label>`;
  if (c?.errors.length) h += `<div class="note warn">⚠️ ${c.errors.slice(0, 6).map(esc).join('<br>')}${c.errors.length > 6 ? `<br>y ${c.errors.length - 6} más` : ''}</div>`;
  else if (c) h += `<p class="lbl">Así quedaría</p><div class="list in">${c.subjects.map(v => { const n = c.items.filter(i => i.key.toLowerCase() === v.key.toLowerCase()).length, ms = v.missing;
    return `<div class="row"><span class="tl"><b>${v.sj ? `${dot(v.sj.color)} ${esc(v.sj.name)}` : `＋ ${esc(v.name)}`}</b><small>${v.sj ? '' : 'asignatura nueva · '}${n} tareas${ms.length ? ` · añade ${ms.length === 1 ? `el tema ${ms[0]}` : `${ms.length} temas`}` : ''}${v.examDiff ? ` · <span class="bad">en la app el examen es el ${dshort(v.examDiff)}</span>` : ''}</small></span></div>`; }).join('')}</div>
    <p class="hint">${c.items.length} tareas del ${dshort(c.from)} al ${dshort(c.to)}. Lo que ya tienes hecho en la app se conserva.</p>`;
  h += `<div class="actions"><button class="btn sec" data-act="close">Cancelar</button>${c && !c.errors.length ? '<button class="btn" data-act="own-use">Usar este plan</button>' : '<button class="btn" data-act="own-check">Comprobar</button>'}${state.own ? '<button class="btn ghost danger wide" data-act="own-drop">Volver al plan automático</button>' : ''}</div>`;
  return h;
}
function renderSheet() {
  const k = ui.sheet?.kind;
  const html = k === 'group' ? groupSheet() : k === 'topic' ? topicSheet() : k === 'subj-new' ? newSubjectSheet() : k === 'subj-edit' ? editSubjectSheet() : k === 'topics-add' ? addTopicsSheet()
    : k === 'own' ? ownSheet() : k === 'extra' ? extraSheet() : k === 'night' ? nightSheet() : k === 'log' ? logSheet() : k === 'timer' ? timerSheet() : k === 'feel' ? feelSheet() : k === 'reveal' ? revealSheet() : k === 'cardinfo' ? cardSheet() : '';
  openSheet(html);
}
let sheetKind = null, sheetTimer = null;
function openSheet(html) {
  const wrap = $('#sheet'), body = $('#sheetBody');
  clearTimeout(sheetTimer);
  const closing = wrap.classList.contains('closing');
  wrap.classList.remove('closing');
  const same = !wrap.hidden && !closing && sheetKind === ui.sheet?.kind;
  const y = body.scrollTop;
  body.innerHTML = `<div class="grab"></div>` + html;
  resetDrag();
  wrap.hidden = false;
  body.scrollTop = same ? y : 0;
  sheetKind = ui.sheet?.kind ?? null;
}
function closeSheet() {
  const was = ui.sheet?.kind;
  ui.sheet = null; sheetKind = null;
  if (ui.reveal?.length && was !== 'reveal') setTimeout(() => { if (!ui.sheet) showReveal(); }, 420);
  const wrap = $('#sheet');
  if (wrap.hidden || wrap.classList.contains('closing')) return;
  wrap.classList.add('closing');
  sheetTimer = setTimeout(() => { wrap.hidden = true; wrap.classList.remove('closing'); $('#sheetBody').innerHTML = ''; resetDrag(); }, 280);
}
/* En Hoy, deslizar a los lados cambia de día (de 2 semanas atrás a 4 adelante). */
function daySwipe() {
  let x0 = 0, y0 = 0, on = false;
  main.addEventListener('touchstart', e => { on = ui.view === 'hoy' && e.touches.length === 1 && !e.target.closest('.chips, input, textarea') && state.subjects.length; if (on) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
  main.addEventListener('touchend', e => {
    if (!on) return; on = false;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const T = plan.T, cur = ui.hday ?? T, nd = Math.max(T - 14, Math.min(T + 28, cur + (dx < 0 ? 1 : -1)));
    if (nd === cur) return;
    ui.hday = nd === T ? null : nd;
    main.classList.remove('sl', 'sr'); void main.offsetWidth; main.classList.add(dx < 0 ? 'sl' : 'sr');
    render(); scrollTo(0, 0);
  }, { passive: true });
}
/* Deslizar hacia abajo para cerrar, como en iOS. */
const drag = { on: false, y0: 0, x0: 0, dy: 0, lock: null, top: false, hist: [] };
function resetDrag() {
  const b = $('#sheetBody'), sc = $('#sheet .scrim');
  b.style.transform = b.style.transition = ''; sc.style.opacity = sc.style.transition = '';
  drag.on = false; drag.lock = null; drag.dy = 0;
}
function sheetDrag() {
  const b = $('#sheetBody'), sc = $('#sheet .scrim');
  b.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || $('#sheet').classList.contains('closing')) return;
    if (e.target.closest('textarea, select')) return;
    const t = e.touches[0];
    Object.assign(drag, { on: true, y0: t.clientY, x0: t.clientX, dy: 0, lock: null, top: b.scrollTop <= 0 || !!e.target.closest('.grab'), hist: [[t.clientY, e.timeStamp]] });
  }, { passive: true });
  b.addEventListener('touchmove', e => {
    if (!drag.on) return;
    const t = e.touches[0], dy = t.clientY - drag.y0, dx = t.clientX - drag.x0;
    if (drag.lock === null) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      drag.lock = drag.top && dy > 0 && Math.abs(dy) > Math.abs(dx) ? 'y' : 'no';
      if (drag.lock === 'y') { b.style.transition = 'none'; sc.style.transition = 'none'; document.activeElement?.blur?.(); }
    }
    if (drag.lock !== 'y') { drag.on = false; return; }
    e.preventDefault();
    drag.dy = Math.max(0, dy);
    drag.hist.push([t.clientY, e.timeStamp]); if (drag.hist.length > 4) drag.hist.shift();
    b.style.transform = `translateY(${drag.dy}px)`;
    sc.style.opacity = String(Math.max(0, 1 - drag.dy / (b.offsetHeight || 1)));
  }, { passive: false });
  const end = () => {
    if (!drag.on || drag.lock !== 'y') { drag.on = false; return; }
    drag.on = false;
    const [a, z] = [drag.hist[0], drag.hist[drag.hist.length - 1]];
    const v = z && a && z[1] > a[1] ? (z[0] - a[0]) / (z[1] - a[1]) : 0;
    if (drag.dy > Math.min(140, b.offsetHeight * .3) || (v > .4 && drag.dy > 30)) { b.style.transition = sc.style.transition = ''; closeSheet(); return; }
    b.style.transition = 'transform .45s cubic-bezier(.2,1.1,.3,1)'; sc.style.transition = 'opacity .3s';
    b.style.transform = ''; sc.style.opacity = '';
  };
  b.addEventListener('touchend', end); b.addEventListener('touchcancel', end);
}


/* ------------------------------------------------------------ registrar una sesión por tu cuenta */
const shortName = n => { const m = /^(tema\s*\d+)/i.exec(n); return m ? m[1] : n.length > 26 ? n.slice(0, 25) + '…' : n; };
function newLog(extra = {}) {
  const sid = extra.sid || (ui.view === 'asignatura' ? ui.sid : null) || state.subjects[0]?.id || null;
  ui.sheet = { kind: 'log', sid, what: 'sesion', tech: null, tids: [], res: {}, mode: 'done', tmode: 'crono', min: null, date: today, fromTimer: false, note: '', ...extra };
  renderSheet();
}
function logEstimate(x) {
  const s = S.subjectOf(state, x.sid); if (!s || x.what === 'otra') return 60;
  const n = Math.max(1, x.tids.length);
  return x.what === 'sesion' ? E.minOf(s, 'sesion', x.tech || 'recitar') * n : E.minOf(s, x.what) * n;
}
function logSheet() {
  const x = ui.sheet, s = S.subjectOf(state, x.sid);
  if (x.what === 'ejercicios' && !s?.exercises) x.what = 'sesion';
  const whats = [['sesion', '🔁', 'Repaso'], ['lectura', '📖', 'Lectura'], ['esquema', '🗂️', 'Esquema'], ...(s?.exercises ? [['ejercicios', '🧮', 'Ejercicios']] : []), ['otra', '✳️', 'Otra cosa']];
  const techs = s ? [...s.techs, ...(s.exercises ? E.PRACTICE : [])] : E.THEORY;
  if (x.what === 'sesion' && !techs.includes(x.tech)) x.tech = techs[0];
  const ts = s ? S.topicsOf(state, s.id) : [];
  const timer = x.mode === 'timer';
  let h = `<h2>${x.fromTimer ? 'Guardar la sesión' : 'Registrar una sesión'}</h2><p class="sub">${x.fromTimer ? 'Dime qué has hecho y lo apunto en tu plan y en tus horas.' : 'Algo que no estaba en el plan o que ya has hecho por tu cuenta: el plan se reajusta con ello.'}</p>`;
  if (!x.fromTimer) h += `<div class="seg big"><button aria-pressed="${timer}" data-act="lg-mode" data-k="timer">⏱ Empezar</button><button aria-pressed="${!timer}" data-act="lg-mode" data-k="done">✅ Ya lo hice</button><button aria-pressed="false" data-act="extra-new">📌 Tarea</button></div>`;
  h += `<p class="lbl">Asignatura</p><div class="chips">${state.subjects.map(v => `<button class="chip${v.id === x.sid ? ' on' : ''}" data-act="lg-sid" data-id="${v.id}">${dot(v.color)} ${esc(v.name)}</button>`).join('')}</div>`;
  h += `<p class="lbl">${timer ? 'Qué vas a hacer' : 'Qué hiciste'}</p><div class="chips">${whats.map(([k, e, n]) => `<button class="chip${k === x.what ? ' on' : ''}" data-act="lg-what" data-k="${k}">${e} ${n}</button>`).join('')}</div>`;
  if (x.what === 'sesion') h += `<p class="lbl">Técnica</p><div class="chips">${techs.map(k => `<button class="chip${k === x.tech ? ' on' : ''}" data-act="lg-tech" data-k="${k}">${E.TECHS[k].emoji} ${E.TECHS[k].name}</button>`).join('')}</div>`;
  if (x.what !== 'otra') h += ts.length ? `<p class="lbl">Temas</p><div class="chips">${ts.map(t => `<button class="chip${x.tids.includes(t.id) ? ' on' : ''}" data-act="lg-topic" data-id="${t.id}" title="${esc(t.name)}">${esc(shortName(t.name))}${x.what !== 'sesion' && t.done[x.what] ? ' ✓' : ''}</button>`).join('')}</div>` : '<p class="hint">Esta asignatura aún no tiene temas.</p>';
  else h += `<label class="field"><span>¿Qué? (opcional)</span><input class="inp" data-sheet="note" value="${esc(x.note)}" placeholder="Boletín, clase, tutoría…"></label>`;
  if (timer) {
    const pm = state.settings.pomo;
    h += `<p class="lbl">Modo</p><div class="seg"><button aria-pressed="${x.tmode === 'crono'}" data-act="lg-tmode" data-k="crono">Cronómetro</button><button aria-pressed="${x.tmode === 'pomo'}" data-act="lg-tmode" data-k="pomo">🍅 Pomodoro ${pm.work}/${pm.brk}</button></div>
      <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="lg-start">Empezar</button></div>`;
    return h;
  }
  const min = x.min ?? logEstimate(x);
  h += `<p class="lbl">Tiempo</p><div class="arow"><span><b>${x.fromTimer ? 'Del cronómetro' : 'Cuánto estuviste'}</b><small>${x.fromTimer ? 'puedes corregirlo' : 'aprox.'}</small></span><div class="stepper"><button data-act="lg-min" data-v="-5" aria-label="Menos">−</button><b>${fmtMin(min)}</b><button data-act="lg-min" data-v="5" aria-label="Más">+</button></div></div>`;
  if (!x.fromTimer) { const y = E.fromDay(E.toDay(today) - 1); h += `<div class="chips"><button class="chip${x.date === today ? ' on' : ''}" data-act="lg-date" data-d="${today}">Hoy</button><button class="chip${x.date === y ? ' on' : ''}" data-act="lg-date" data-d="${y}">Ayer</button></div>`; }
  if (x.what === 'sesion' && x.tids.length) h += `<p class="lbl">¿Cómo te fue? <small>solo si lo recordaste sin mirar; si has releído, apúntalo como «Lectura»</small></p><div class="list in">${x.tids.map(id => `<div class="row col"><b>${esc(tName(id))}</b><div class="resb">${[3, 2, 1].map(r => `<button class="rb r${r}${x.res[id] === r ? ' on' : ''}" data-act="lg-res" data-id="${id}" data-r="${r}"><span>${E.RESULTS[r].emoji}</span>${E.RESULTS[r].name}</button>`).join('')}</div></div>`).join('')}</div>`;
  if (['lectura', 'esquema', 'ejercicios'].includes(x.what) && x.tids.length) h += `<p class="hint">Se marcarán como hechos (${E.FIXED_INFO[x.what].name.toLowerCase()}) y el plan dejará de pedírtelos.</p>`;
  h += `<div class="actions"><button class="btn sec" data-act="close">${x.fromTimer ? 'Luego' : 'Cancelar'}</button><button class="btn" data-act="lg-save">Guardar</button></div>`;
  return h;
}

/* ------------------------------------------------------------ cronómetro / pomodoro */
const clockTxt = ms => { const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`; };
function timerWhat(c) {
  if (!c) return 'Estudio';
  if (c.what === 'sesion') return `${E.TECHS[c.tech]?.emoji || '🔁'} ${E.TECHS[c.tech]?.name || 'Repaso'}`;
  if (E.FIXED_INFO[c.what]) return `${E.FIXED_INFO[c.what].emoji} ${E.FIXED_INFO[c.what].name}`;
  return c.note || 'Estudio';
}
function timerSheet() {
  const tm = state.timer;
  if (!tm) return '<h2>Cronómetro</h2><p class="sub">No hay ninguno en marcha.</p>';
  const s = S.subjectOf(state, tm.sid), c = tm.ctx || {};
  const topics = (c.tids || []).map(tName).join(' · ');
  return `<div class="timer"><p class="sub">${s ? `${dot(s.color)} ${esc(s.name)}` : ''}</p><p class="tw">${esc(timerWhat(c))}</p>${topics ? `<p class="sub small">${esc(topics)}</p>` : ''}
    <p class="tphase" id="tphase">${tm.mode === 'pomo' ? '' : tm.running ? 'En marcha' : 'En pausa'}</p><p class="clock${tm.running ? '' : ' paused'}" id="tclock">0:00</p><p class="sub" id="tsub"></p></div>
    <div class="actions"><button class="btn sec" data-act="t-pause">${tm.running ? 'Pausar' : 'Reanudar'}</button><button class="btn" data-act="t-finish">Terminar</button><button class="btn ghost danger wide" data-act="t-discard">Descartar</button></div>
    <p class="hint">Puedes cerrar la app: el tiempo sigue contando y lo verás arriba.</p>`;
}
/* ------------------------------------------------------------ de madrugada: ¿sigue siendo ayer? */
function dayCheck() {
  const sd = S.studyDay(state);
  if (sd.iso !== today) { today = sd.iso; ui.hday = null; render(); if (!maybeAskNight()) maybeAskFeel(); return; }
  maybeAskNight();
}
function maybeAskNight() {
  if (!S.studyDay(state).ask || !state.subjects.length) return false;
  if (ui.sheet) return ui.sheet.kind === 'night';
  ui.sheet = { kind: 'night' }; renderSheet(); return true;
}
function nightSheet() {
  const now = new Date(), cal = S.todayISO(now), y = E.fromDay(E.toDay(cal) - 1);
  const hh = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
  return `<h2 class="center">🌙 Son las ${hh}</h2><p class="sub center">¿Sigues con el día de ayer o ya empiezas el nuevo?</p>
    <div class="feelb">
      <button data-act="night" data-k="1"><span>🦉</span><b>Sigo con el ${DAYS[E.weekday(E.toDay(y))]}</b><small>Aún no me he acostado: lo que haga cuenta para ayer</small></button>
      <button data-act="night" data-k="0"><span>☀️</span><b>Empiezo el ${DAYS[E.weekday(E.toDay(cal))]} ${P(cal)[2]}</b><small>Ya he dormido: día nuevo</small></button>
    </div>
    <p class="hint center">Hasta las ${state.settings.nightUntil}:00 te lo pregunto; a partir de esa hora siempre es el día nuevo. Puedes cambiar la hora en Ajustes.</p>`;
}
function tick() {
  if (!state) return;
  if (Date.now() % 60000 < 1000 || !ui.ticked) { ui.ticked = true; dayCheck(); }
  const tm = state.timer, pill = $('#tpill');
  if (!tm) { pill.hidden = true; ui.lastPhase = null; return; }
  const now = Date.now();
  pill.hidden = false; pill.classList.toggle('paused', !tm.running);
  let txt;
  if (tm.mode === 'pomo') {
    const pi = S.pomoInfo(tm, now, state.settings.pomo), ph = pi.phase + pi.n;
    txt = clockTxt(pi.left);
    if (ui.lastPhase && ui.lastPhase !== ph && tm.running) { toast(pi.phase === 'work' ? `¡A concentrarse! Pomodoro ${pi.n} 🍅` : `Descanso de ${state.settings.pomo.brk} min ☕`); navigator.vibrate?.(300); }
    ui.lastPhase = ph;
    pill.classList.toggle('brk', pi.phase === 'break');
    const p = $('#tphase'); if (p) p.textContent = tm.running ? (pi.phase === 'work' ? `Concentración · pomodoro ${pi.n}` : 'Descanso') : 'En pausa';
    const sb = $('#tsub'); if (sb) sb.textContent = `Estudiado: ${fmtMin(S.studiedMs(tm, now, state.settings.pomo) / 60000)}`;
  } else txt = clockTxt(S.elapsedMs(tm, now));
  pill.querySelector('b').textContent = txt;
  const c = $('#tclock'); if (c) c.textContent = txt;
  const st = $('#studied'); if (st) st.textContent = fmtMin(S.minutesByDay(state, now, today).get(today) || 0);
}

/* ------------------------------------------------------------ ¿qué tal ayer? */
function maybeAskFeel() {
  const y = E.fromDay(E.toDay(today) - 1);
  if (!state.subjects.length || state.asked === today || state.feel[y] != null || ui.sheet) return;
  const created = String(state.createdAt || '').slice(0, 10);
  const had = state.time.some(x => x.date === y) || state.topics.some(t => Object.values(t.done).includes(y) || t.log.some(l => l.date === y));
  if (!had && created >= y) return;
  ui.sheet = { kind: 'feel', date: y };
  renderSheet();
}
function feelSheet() {
  const y = ui.sheet.date;
  const studied = S.minutesByDay(state).get(y) || 0;
  return `<h2 class="center">¿Qué tal llevaste ayer?</h2><p class="sub center">${cap1(dlong(y))}${studied ? ` · estudiaste ${fmtMin(studied)}` : ''}</p>
    <div class="feelb">
      <button data-act="feel" data-v="-1"><span>😮‍💨</span><b>Muy pesado</b><small>Necesito menos carga</small></button>
      <button data-act="feel" data-v="0"><span>🙂</span><b>Bien</b><small>Lo voy llevando</small></button>
      <button data-act="feel" data-v="1"><span>💪</span><b>Me sobró energía</b><small>Puedo con algo más</small></button>
    </div>
    <p class="hint center">Con esto ajusto qué parte de tus horas lleno con tareas (ahora, el ${Math.round(state.settings.factor * 100)} %). Un 10 sin quemarte.</p>
    <div class="actions"><button class="btn ghost wide" data-act="feel-skip">Ahora no</button></div>`;
}

/* ------------------------------------------------------------ mapa de horas */
const lvl = m => (!m ? 0 : m < 120 ? 1 : m < 240 ? 2 : m < 360 ? 3 : 4);
function viewHeat() {
  const mins = S.minutesByDay(state, Date.now(), today), T = E.toDay(today);
  const m = ui.calMonth || today.slice(0, 7), [y, mo] = P(m + '-01');
  const first = E.toDay(`${m}-01`), dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const sel = ui.calDay || today;
  let cells = '', tot = 0, n = 0, best = 0;
  for (let i = 0; i < E.weekday(first); i++) cells += '<span></span>';
  for (let i = 0; i < dim; i++) {
    const d = first + i, iso = E.fromDay(d), v = mins.get(iso) || 0;
    tot += v; if (v) n++; best = Math.max(best, v);
    cells += `<button class="hd l${lvl(v)}${d > T ? ' fut' : ''}${iso === sel ? ' sel' : ''}${d === T ? ' today' : ''}" data-act="heat-day" data-d="${iso}" aria-label="${i + 1}: ${fmtMin(v)}"><b>${i + 1}</b>${v ? `<small>${Math.round(v / 6) / 10}h</small>` : ''}</button>`;
  }
  const prevM = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7), nextM = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  let html = `<section class="card cal"><div class="calh"><button class="icon-btn" data-act="cal-m" data-m="${prevM}" aria-label="Mes anterior"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b>${cap1(MONTHS[mo - 1])} ${y}</b><button class="icon-btn" data-act="cal-m" data-m="${nextM}" aria-label="Mes siguiente">${chev}</button></div>
    <div class="wk">${DSHORT.map(d => `<span>${d}</span>`).join('')}</div><div class="grid">${cells}</div>${legend()}
    <div class="stats"><span><b>${fmtMin(tot)}</b><small>en el mes</small></span><span><b>${n}</b><small>días estudiados</small></span><span><b>${n ? fmtMin(tot / n) : '—'}</b><small>media por día</small></span></div></section>`;
  // detalle del día
  const list = state.time.filter(x => x.date === sel);
  const live = sel === today && state.timer ? Math.floor(S.studiedMs(state.timer, Date.now(), state.settings.pomo) / 60000) : 0;
  html += `<h2 class="sh">${cap1(dlong(sel))} <small>${fmtMin((mins.get(sel) || 0))}</small></h2>`;
  html += list.length || live ? `<section class="card list">${list.map(x => `<div class="row">${x.sid ? dot(subj(x.sid).color) : ''}<span class="tl"><b>${esc(x.what || 'Estudio')}</b><small>${x.sid ? esc(subj(x.sid).name) : ''}</small></span><b class="tmin">${fmtMin(x.min)}</b><button class="icon-btn sm" data-act="time-del" data-id="${x.id}" aria-label="Borrar">×</button></div>`).join('')}${live ? `<div class="row"><span class="tl"><b>⏱ En marcha</b></span><b class="tmin">${fmtMin(live)}</b></div>` : ''}</section>` : '<p class="hint">Sin tiempo registrado ese día.</p>';
  // año
  const yy = ui.heatYear || Number(today.slice(0, 4));
  let ytot = 0, months = '';
  for (let k = 1; k <= 12; k++) {
    const f = E.toDay(`${yy}-${String(k).padStart(2, '0')}-01`), dm = new Date(Date.UTC(yy, k, 0)).getUTCDate();
    let c = '', mt = 0;
    for (let i = 0; i < E.weekday(f); i++) c += '<i class="e"></i>';
    for (let i = 0; i < dm; i++) { const v = mins.get(E.fromDay(f + i)) || 0; mt += v; c += `<i class="l${lvl(v)}${f + i > T ? ' fut' : ''}"></i>`; }
    ytot += mt;
    months += `<button class="mm" data-act="cal-m" data-m="${yy}-${String(k).padStart(2, '0')}" data-top="1"><span><b>${cap1(MSHORT[k - 1])}</b><small>${mt ? `${Math.round(mt / 60)} h` : ''}</small></span><span class="mg">${c}</span></button>`;
  }
  html += `<h2 class="sh">Año ${yy} <small>${fmtMin(ytot)}</small></h2><section class="card year"><div class="calh"><button class="icon-btn" data-act="heat-y" data-y="${yy - 1}" aria-label="Año anterior"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><b>${yy}</b><button class="icon-btn" data-act="heat-y" data-y="${yy + 1}" aria-label="Año siguiente">${chev}</button></div><div class="months">${months}</div>${legend()}</section>
    <p class="hint">Cuenta el tiempo del cronómetro y el que apuntas con <b>+</b>. Marcar una tarea como hecha no suma horas: si no usas el cronómetro, apúntalo con <b>+</b>.</p>`;
  return html;
}
const legend = () => `<div class="legend"><small>Menos</small>${[0, 1, 2, 3, 4].map(i => `<i class="l${i}"></i>`).join('')}<small>Más</small><small class="lg-k">0 · &lt;2 · 2–4 · 4–6 · 6+ h</small></div>`;

/* ------------------------------------------------------------ AJUSTES */
function viewSettings() {
  const week = state.week;
  const offs = Object.entries(state.days).filter(([d]) => d >= today).sort();
  return `<header class="hero"><h1 class="lt">Ajustes</h1></header>
    <h2 class="sh">Tu tiempo de estudio</h2><section class="card form">${DAYS.map((d, i) => `<div class="arow"><span><b>${cap1(d)}</b></span><div class="stepper"><button data-act="w-step" data-i="${i}" data-v="-30" aria-label="Menos">−</button><b>${week[i] ? fmtMin(week[i]) : 'Libre'}</b><button data-act="w-step" data-i="${i}" data-v="30" aria-label="Más">+</button></div></div>`).join('')}
    <p class="hint">Cuenta solo el tiempo de estudio de verdad (sin descansos largos). Los festivos o días que quedas se cambian tocando el día en el Calendario.</p></section>
    ${offs.length ? `<h2 class="sh">Días cambiados</h2><section class="card list">${offs.map(([d, m]) => `<div class="row"><span class="tl"><b>${cap1(dlong(d))}</b><small>${m ? fmtMin(m) : 'Libre'}</small></span><button class="btn small ghost" data-act="day-reset" data-d="${d}">Quitar</button></div>`).join('')}</section>` : ''}
    <h2 class="sh">Organización</h2><section class="card form">
      <div class="arow"><span><b>Asignaturas como mucho al día</b><small>No hace falta tocarlas todas cada día</small></span><div class="stepper"><button data-act="set-max" data-v="-1" aria-label="Menos">−</button><b>${state.settings.maxSubjects || 'Sin límite'}</b><button data-act="set-max" data-v="1" aria-label="Más">+</button></div></div>
      <div class="arow"><span><b>Mi día acaba a las</b><small>${state.settings.nightUntil ? `Si abres la app entre las 0:00 y las ${state.settings.nightUntil}:00 te pregunto si sigues con el día anterior (para quien estudia de noche)` : 'A medianoche, sin preguntar'}</small></span><div class="stepper"><button data-act="set-night" data-v="-1" aria-label="Menos">−</button><b>${state.settings.nightUntil ? `${state.settings.nightUntil}:00` : '0:00'}</b><button data-act="set-night" data-v="1" aria-label="Más">+</button></div></div>
      <div class="arow"><span><b>Bloque máximo</b><small>Las tareas de la fase fija más largas se parten en bloques iguales (p. ej. 1 h 30 → 2 × 45 min) y se reparten para que los días queden parejos</small></span><div class="stepper"><button data-act="set-block" data-v="-15" aria-label="Menos">−</button><b>${state.settings.block ? fmtMin(state.settings.block) : 'Sin partir'}</b><button data-act="set-block" data-v="15" aria-label="Más">+</button></div></div>
      <div class="arow"><span><b>Ritmo</b><small>Qué parte de tus horas lleno con tareas. Cambia con lo que respondes cada mañana sobre el día anterior</small></span><b class="big-n">${Math.round(state.settings.factor * 100)} %</b></div>
      ${state.settings.factor < 1 ? '<button class="btn tint small" data-act="factor-reset">Volver al 100 %</button>' : ''}
      <p class="hint">El plan reparte la carga para que cada día se parezca al siguiente (salvo los días que tú cambias), adelantando un poco algún repaso si un día queda flojo.</p></section>
    <h2 class="sh">Pomodoro</h2><section class="card form">
      <div class="arow"><span><b>Concentración</b></span><div class="stepper"><button data-act="set-pomo" data-k="work" data-v="-5" aria-label="Menos">−</button><b>${state.settings.pomo.work} min</b><button data-act="set-pomo" data-k="work" data-v="5" aria-label="Más">+</button></div></div>
      <div class="arow"><span><b>Descanso</b></span><div class="stepper"><button data-act="set-pomo" data-k="brk" data-v="-1" aria-label="Menos">−</button><b>${state.settings.pomo.brk} min</b><button data-act="set-pomo" data-k="brk" data-v="1" aria-label="Más">+</button></div></div>
      <p class="hint">En el mapa de horas solo cuentan los minutos de concentración, no los descansos.</p></section>
    <h2 class="sh">Cómo decide el plan</h2><section class="card prose">
      <p><b>Fase fija.</b> Lectura de todos los temas en los días que digas, luego los esquemas y, si hay, los ejercicios. Un tema no pasa al siguiente paso hasta haber hecho el anterior. Si te retrasas, lo pendiente se recoloca en los días que quedan del bloque.</p>
      <p><b>Fase variable.</b> Desde el día siguiente a terminar el esquema de un tema, ese tema vuelve con sesiones de recuperación activa, aunque sigas con los esquemas o ejercicios de otros. Hasta un tercio de cada día se reserva para esos repasos. Los de ejercicios empiezan cuando hayas hecho los de ese tema. La técnica rota (nunca la misma dos veces seguidas) y, si puede, agrupa temas con la misma técnica.</p>
      <p><b>Vueltas.</b> Cada tema busca una primera sesión (acertar cada idea 3 veces) y 3 repasos espaciados (acertarla una vez). Solo cuentan los días en que lo recuerdas sin mirar; leer o repetir el mismo día no suma. El hueco hasta la siguiente depende de lo que falte para el examen: un 20-40 % de ese plazo si queda una semana y un porcentaje menor si queda más. Si completas tus vueltas y aún falta mucho, sale un repaso de mantenimiento. Con «a medias» el tema vuelve en 1-3 días; con «no me lo sé», mañana. Sin fecha de examen, los huecos van creciendo.</p>
      <p><b>Nota objetivo y tipo de examen.</b> Con un 10 o en un tema clave se busca una vuelta más; con un 7 o en un tema de poca importancia, una menos. Desde el 9, los temas flojos salen dos veces al día en el repaso final. El tipo de examen inclina la elección de técnica (test → cuestionarios, desarrollo → preguntas de examen…).</p>
      <p><b>Días de repaso.</b> Antes de cada examen, solo esa asignatura: cada día pasan todos los temas, primero los flojos, hasta llenar tus horas. Si tienes exámenes de otros años, el primer día hay simulacro.</p>
      <p class="mut">Lo que tiene buena evidencia es practicar recordando en vez de releer y repartir los repasos en el tiempo (<a href="https://doi.org/10.1126/science.1152408" target="_blank" rel="noopener">Karpicke y Roediger 2008</a>; <a href="https://doi.org/10.1177/1529100612453266" target="_blank" rel="noopener">Dunlosky et al. 2013</a>). Las 3 + 3 vueltas vienen de <a href="https://doi.org/10.1037/a0023956" target="_blank" rel="noopener">Rawson y Dunlosky 2011</a> y los huecos, de <a href="https://doi.org/10.1111/j.1467-9280.2008.02209.x" target="_blank" rel="noopener">Cepeda et al. 2008</a>. No es un número universal: esos estudios usan conceptos y datos sueltos, no temas enteros. El ajuste por nota e importancia, el reparto exacto y la rotación de técnicas son una heurística mía. Y el plan depende de tu sinceridad al responder.</p></section>
    <h2 class="sh">Copia de seguridad</h2><section class="card list">
      <button class="row" data-act="export"><span class="tl"><b>Exportar mis datos</b><small>Un archivo .json que puedes guardar en Archivos</small></span>${chev}</button>
      <label class="row"><span class="tl"><b>Importar una copia</b><small>Sustituye los datos actuales</small></span><input type="file" accept=".json,application/json" data-file="import" hidden>${chev}</label>
      ${S.oldCopy() ? `<button class="row" data-act="export-old"><span class="tl"><b>Descargar la copia de la versión anterior</b><small>Por si echas algo en falta (cromos, notas…)</small></span>${chev}</button>` : ''}
      <button class="row" data-act="wipe"><span class="tl"><b class="bad">Borrar todo</b></span></button></section>
    <p class="ver">Academia ${VERSION} · tus datos solo están en este dispositivo</p>`;
}

/* ------------------------------------------------------------ eventos */
function sheetVal(k) { return $(`#sheetBody [data-sheet="${k}"]`); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (er) {} ta.remove(); return ok; }
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function onClick(e) {
  const tab = e.target.closest('.tabs button');
  if (tab) { closeSheet(); if (tab.dataset.tab === 'hoy' && ui.view === 'hoy') ui.hday = null; return go(tab.dataset.tab); }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  switch (a) {
    case 'back': return back();
    case 'close': return closeSheet();
    case 'reload': navigator.serviceWorker?.getRegistration().then(r => r?.waiting?.postMessage('skip')); setTimeout(() => location.reload(), 300); return;
    case 'group': return openGroup(el.dataset.day, el.dataset.key);
    case 'topic': if (!id) return; ui.sheet = { kind: 'topic', id }; return renderSheet();
    case 'subj': closeSheet(); return go('asignatura', { sid: id });
    case 'subj-new': ui.sheet = { kind: 'subj-new' }; renderSheet(); setTimeout(() => sheetVal('name')?.focus(), 350); return;
    case 'subj-create': {
      const name = sheetVal('name').value.trim(); if (!name) { sheetVal('name').focus(); return toast('Ponle un nombre'); }
      const s = S.addSubject(state, { name, exam: sheetVal('exam').value || null, exercises: sheetVal('exercises').checked, past: sheetVal('past').checked }, today);
      closeSheet(); go('asignatura', { sid: s.id }); commit('Asignatura creada: ahora añade los temas');
      setTimeout(() => { ui.sheet = { kind: 'topics-add', id: s.id }; renderSheet(); }, 450);
      return;
    }
    case 'subj-edit': ui.sheet = { kind: 'subj-edit', id: ui.sid, color: subj(ui.sid).color }; return renderSheet();
    case 's-color': ui.sheet.color = el.dataset.c; for (const b of document.querySelectorAll('.cdot')) b.classList.toggle('on', b === el); return;
    case 'subj-save': { const name = sheetVal('name').value.trim(); S.updateSubject(state, ui.sheet.id, { name: name || subj(ui.sheet.id).name, color: ui.sheet.color }, today); closeSheet(); return commit('Guardado'); }
    case 'subj-del': if (!confirm(`¿Eliminar «${subj(ui.sid).name}» con todos sus temas y repasos?`)) return; S.deleteSubject(state, ui.sid); ui.stack = []; ui.view = 'asignaturas'; return commit('Asignatura eliminada');
    case 's-step': {
      const s = subj(el.dataset.sid), [g, k] = el.dataset.f.split('.'), d = Number(el.dataset.v);
      const cur = g === 'fixed' && k === 'tema' ? E.temaDays(s) : k ? s[g][k] : s[g];
      const patch = k ? { [g]: { [k]: cur + d } } : { [g]: cur + d };
      S.updateSubject(state, s.id, patch, today); return commit();
    }
    case 's-tech': {
      const s = subj(el.dataset.sid), k = el.dataset.k;
      const techs = s.techs.includes(k) ? s.techs.filter(x => x !== k) : [...s.techs, k];
      if (!techs.length) return toast('Deja al menos una técnica');
      S.updateSubject(state, s.id, { techs: E.THEORY.filter(x => techs.includes(x)) }, today); return commit();
    }
    case 'topics-add': ui.sheet = { kind: 'topics-add', id: ui.sid }; return renderSheet();
    case 'topics-save': {
      let names = S.parseIndex(sheetVal('list').value);
      const n = Math.min(60, Math.round(Number(sheetVal('n').value) || 0));
      if (!names.length && n > 0) { const have = S.topicsOf(state, ui.sheet.id).length; names = Array.from({ length: n }, (_, i) => `Tema ${have + i + 1}`); }
      if (!names.length) return toast('Escribe al menos un tema');
      S.addTopics(state, ui.sheet.id, names); closeSheet();
      const ns = names.reduce((a, x) => a + (x.subs?.length || 0), 0);
      return commit(`${names.length} tema${names.length === 1 ? '' : 's'} añadido${names.length === 1 ? '' : 's'}${ns ? ` con ${ns} subapartados` : ''}`);
    }
    case 'fix-done': S.setFixed(state, id, el.dataset.k, today, el.dataset.sub || null); return commit(`${E.FIXED_INFO[el.dataset.k].name} hecha ✓`);
    case 'fix-undo': S.setFixed(state, id, el.dataset.k, null, el.dataset.sub || null); return commit('Deshecho');
    case 'part-done': { S.addPart(state, id, el.dataset.k, today, el.dataset.sub || null, 1 / Number(el.dataset.n || 1)); return commit('Bloque hecho ✓'); }
    case 'part-undo': S.undoPart(state, id, el.dataset.k, today, el.dataset.sub || null); return commit('Deshecho');
    case 'set-block': { const v = state.settings.block + Number(el.dataset.v); state.settings.block = v < 30 ? (Number(el.dataset.v) < 0 ? 0 : 30) : Math.min(180, v); return commit(); }
    case 'pr': {
      const x = ui.sheet, k = el.dataset.k;
      const ts = x.kind === 'topic' ? [S.topicOf(state, x.id)] : x.tids.map(v => S.topicOf(state, v));
      const sid = ts[0]?.sid || x.sid;
      copy(E.claudePrompt(subj(sid), ts.filter(Boolean), k)).then(ok => toast(ok ? 'Copiado: pégalo en Claude junto a tus apuntes' : 'No se pudo copiar'));
      return;
    }
    case 'idx-prompt': copy(E.indexPrompt(subj(ui.sheet.id))).then(ok => toast(ok ? 'Copiado: pégalo en Claude con tu temario' : 'No se pudo copiar')); return;
    case 't-ex': { const t = S.topicOf(state, id); S.setTopic(state, id, { ex: t.ex === false ? null : false }); return commit(); }
    case 't-imp': S.setTopic(state, id, { imp: Number(el.dataset.v) }); return commit();
    case 't-w': { const t = S.topicOf(state, id); S.setTopic(state, id, { w: t.w + Number(el.dataset.v) }); return commit(); }
    case 'sub-add': { const v = sheetVal('subname'); if (!v?.value.trim()) return toast('Escribe el nombre'); S.addSub(state, id, v.value); return commit('Subapartado añadido'); }
    case 'sub-del': if (!confirm('¿Quitar este subapartado?')) return; S.deleteSub(state, id, el.dataset.sub); return commit();
    case 'sub-fix': { const t = S.topicOf(state, id), x = t.subs.find(v => v.id === el.dataset.sub), k = el.dataset.k; S.setFixed(state, id, k, x.done[k] ? null : today, x.id); return commit(); }
    case 's-mode': { const s = subj(el.dataset.sid), k = el.dataset.k; S.updateSubject(state, s.id, { fixedMode: k, fixed: k === 'tema' ? { tema: E.temaDays(s) } : {} }, today); return commit(k === 'tema' ? 'Vueltas por tema' : 'Vueltas por asignatura'); }
    case 's-fmt': { const s = subj(el.dataset.sid), k = el.dataset.k; S.updateSubject(state, s.id, { format: { ...s.format, [k]: !s.format[k] } }, today); return commit(); }
    case 'rec-apply': {
      const s = subj(el.dataset.sid), r = E.recommend(state, s, today); if (!r) return;
      S.updateSubject(state, s.id, { fixed: { start: r.start, ...r.fixed }, reviewDays: r.reviewDays }, today);
      return commit('Plan aplicado: puedes retocarlo abajo');
    }
    case 'g-tech': {
      ui.sheet.tech = el.dataset.k;
      for (const tid of ui.sheet.tids) { const t = S.topicOf(state, tid); if (t && !t.log.some(O.isEntry(state, today, el.dataset.k))) S.setNext(state, tid, el.dataset.k); }
      return commit();
    }
    case 'prompt': {
      const s = subj(ui.sheet.sid), ts = ui.sheet.tids.map(x => S.topicOf(state, x)).filter(t => t && !t.log.some(O.isEntry(state, today, ui.sheet.tech)));
      copy(E.claudePrompt(s, ts, ui.sheet.tech)).then(ok => toast(ok ? 'Copiado: pégalo en Claude' : 'No se pudo copiar'));
      return;
    }
    case 'res': S.logSession(state, id, ui.sheet.tech, Number(el.dataset.r), today); return commit(resultMsg(id, Number(el.dataset.r)));
    case 'res-undo': { const t = S.topicOf(state, id); const i = t.log.findIndex(O.isEntry(state, today, ui.sheet.tech)); if (i >= 0) S.undoSession(state, id, i); return commit('Deshecho'); }
    case 'mock-done': { const g = String(sheetVal('grade')?.value || '').replace(',', '.'); S.addMock(state, ui.sheet.sid, today, g === '' ? null : Number(g)); closeSheet(); return commit('Simulacro hecho 💪'); }
    case 't-next': S.setNext(state, id, el.dataset.k || null); return commit();
    case 'log-del': { const t = S.topicOf(state, id); const i = t.log.findIndex(l => l.date === el.dataset.date && String(l.res) === el.dataset.r && (l.tech || '') === el.dataset.tech); if (i >= 0) S.undoSession(state, id, i); return commit('Borrado'); }
    case 't-up': case 't-down': S.moveTopic(state, id, a === 't-up' ? -1 : 1); return commit();
    case 't-del': if (!confirm('¿Eliminar este tema y su historial?')) return; S.deleteTopic(state, id); closeSheet(); return commit('Tema eliminado');
    case 'cal-m': ui.calMonth = el.dataset.m; render(); if (el.dataset.top) scrollTo({ top: 0, behavior: 'smooth' }); return;
    case 'cal-day': ui.calDay = el.dataset.d; render(); document.querySelector('.cal + .sh')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    case 'day-step': { const d = el.dataset.d; S.setDay(state, d, Math.max(0, E.capOf(state, E.toDay(d)) + Number(el.dataset.v))); return commit(); }
    case 'day-off': S.setDay(state, el.dataset.d, 0); return commit('Día libre: el plan se reajusta');
    case 'day-half': { const d = el.dataset.d, base = state.week[E.weekday(E.toDay(d))] || 420; S.setDay(state, d, Math.round(base / 60) * 30); return commit(); }
    case 'day-reset': S.setDay(state, el.dataset.d, null); return commit();
    case 'w-step': S.setWeek(state, Number(el.dataset.i), state.week[Number(el.dataset.i)] + Number(el.dataset.v)); return commit();
    case 'log-new': if (state.timer) { ui.sheet = { kind: 'timer' }; return renderSheet(); } return newLog(el.dataset.mode ? { mode: el.dataset.mode } : {});
    case 'extra-new': return newExtra(el.dataset.d || (ui.view === 'calendario' ? ui.calDay : ui.view === 'hoy' && ui.hday != null ? E.fromDay(ui.hday) : null));
    case 'extra-open': { const x = S.extraOf(state, id); if (!x) return; ui.sheet = { kind: 'extra', ...x, date: x.done || x.date >= today ? x.date : today }; return renderSheet(); }
    case 'x-min': syncExtra(); ui.sheet.min = Math.max(15, Math.min(960, ui.sheet.min + Number(el.dataset.v))); return renderSheet();
    case 'x-date': syncExtra(); ui.sheet.date = el.dataset.d; return renderSheet();
    case 'x-sid': syncExtra(); ui.sheet.sid = ui.sheet.sid === id ? null : id; return renderSheet();
    case 'extra-save': {
      syncExtra(); const x = ui.sheet;
      if (!x.title.trim()) { sheetVal('xtitle')?.focus(); return toast('Ponle un nombre'); }
      const before = studyLoad(x.date); S.saveExtra(state, x); plan = O.buildPlan(state, today); const after = studyLoad(x.date);
      closeSheet(); return commit(!x.done && after < before ? `Plan reajustado: ${rel(x.date)}, el estudio pasa de ${fmtMin(before)} a ${fmtMin(after)}` : 'Guardada: cabe sin mover nada');
    }
    case 'extra-done': S.setExtraDone(state, id, today); return commit('Tarea hecha ✓');
    case 'extra-undo': S.setExtraDone(state, ui.sheet.id, null); closeSheet(); return commit('Deshecho');
    case 'extra-del': if (!confirm('¿Eliminar esta tarea?')) return; S.deleteExtra(state, ui.sheet.id); closeSheet(); return commit('Tarea eliminada: el plan recupera ese tiempo');
    case 'own-open': ui.sheet = { kind: 'own', text: state.own?.text || '', check: null }; return renderSheet();
    case 'own-check': ui.sheet.text = sheetVal('own').value; ui.sheet.check = S.checkOwn(state, ui.sheet.text); return renderSheet();
    case 'own-use': {
      const v = sheetVal('own').value;
      if (v !== ui.sheet.text) { ui.sheet.text = v; ui.sheet.check = S.checkOwn(state, v); return renderSheet(); } // cambiaste algo: se comprueba otra vez
      if (!S.useOwn(state, v, today)) return toast('Revisa el texto');
      closeSheet(); return commit('Tu calendario ya manda 📌');
    }
    case 'own-drop': if (!confirm('¿Quitar tu calendario y volver al plan automático? Lo que has hecho se conserva.')) return; S.dropOwn(state); closeSheet(); return commit('Vuelves al plan automático');
    case 'lg-mode': ui.sheet.mode = el.dataset.k; return renderSheet();
    case 'lg-tmode': ui.sheet.tmode = el.dataset.k; return renderSheet();
    case 'lg-sid': if (ui.sheet.sid !== id) Object.assign(ui.sheet, { sid: id, tids: [], res: {}, tech: null, min: ui.sheet.fromTimer ? ui.sheet.min : null }); return renderSheet();
    case 'lg-what': Object.assign(ui.sheet, { what: el.dataset.k, res: {}, min: ui.sheet.fromTimer ? ui.sheet.min : null }); return renderSheet();
    case 'lg-tech': ui.sheet.tech = el.dataset.k; if (!ui.sheet.fromTimer) ui.sheet.min = null; return renderSheet();
    case 'lg-topic': { const x = ui.sheet; x.tids = x.tids.includes(id) ? x.tids.filter(v => v !== id) : [...x.tids, id]; if (!x.fromTimer) x.min = null; return renderSheet(); }
    case 'lg-res': ui.sheet.res[id] = Number(el.dataset.r); return renderSheet();
    case 'lg-min': ui.sheet.min = Math.max(5, Math.min(600, (ui.sheet.min ?? logEstimate(ui.sheet)) + Number(el.dataset.v))); return renderSheet();
    case 'lg-date': ui.sheet.date = el.dataset.d; return renderSheet();
    case 'lg-start': {
      const x = ui.sheet;
      if (x.what !== 'otra' && !x.tids.length && !confirm('No has elegido ningún tema. ¿Empezar igualmente?')) return;
      S.startTimer(state, { mode: x.tmode, sid: x.sid, ctx: { what: x.what, tech: x.tech, tids: x.tids, note: x.note } }, Date.now());
      ui.lastPhase = null; ui.sheet = { kind: 'timer' }; return commit(x.tmode === 'pomo' ? `Pomodoro de ${state.settings.pomo.work} min: ¡a por ello! 🍅` : 'Cronómetro en marcha');
    }
    case 'lg-save': {
      const x = ui.sheet;
      if (!x.sid) return toast('Elige la asignatura');
      if (x.what !== 'otra' && !x.tids.length) return toast('Elige al menos un tema');
      if (x.what === 'sesion' && x.tids.some(t => !x.res[t])) return toast('Dime cómo te fue en cada tema');
      const min = x.min ?? logEstimate(x);
      const label = x.what === 'otra' ? (x.note.trim() || 'Estudio') : x.what === 'sesion' ? E.TECHS[x.tech].name : E.FIXED_INFO[x.what].name;
      S.addTime(state, { date: x.date, min, sid: x.sid, what: label });
      if (x.what === 'sesion') for (const t of x.tids) S.logSession(state, t, x.tech, x.res[t], x.date);
      else if (x.what !== 'otra') for (const t of x.tids) S.setFixed(state, t, x.what, x.date);
      if (x.fromTimer) S.stopTimer(state);
      closeSheet(); return commit(`Apuntado: ${fmtMin(min)}. El plan se ha reajustado`);
    }
    case 'g-timer': {
      const x = ui.sheet;
      const tids = x.tids.filter(t => { const tp = S.topicOf(state, t); return tp && (x.type === 'sesion' ? !tp.log.some(O.isEntry(state, today, x.tech)) : !tp.done[x.type]); });
      const ctx = x.mock ? { what: 'otra', note: 'Simulacro de examen', tids: [] } : { what: x.type, tech: x.tech, tids };
      S.startTimer(state, { mode: 'crono', sid: x.sid, ctx }, Date.now());
      ui.sheet = { kind: 'timer' }; return commit('Cronómetro en marcha');
    }
    case 'timer-open': ui.sheet = { kind: 'timer' }; return renderSheet();
    case 't-pause': if (state.timer.running) S.pauseTimer(state, Date.now()); else S.resumeTimer(state, Date.now()); return commit();
    case 't-finish': {
      const tm = state.timer, now = Date.now(), c = tm.ctx || {};
      const min = Math.max(1, Math.round(S.studiedMs(tm, now, state.settings.pomo) / 60000));
      S.pauseTimer(state, now);
      ui.sheet = { kind: 'log', sid: tm.sid || state.subjects[0]?.id || null, what: c.what || 'otra', tech: c.tech || null, tids: (c.tids || []).filter(t => S.topicOf(state, t)), res: {}, mode: 'done', tmode: tm.mode, min, date: today, fromTimer: true, note: c.note || '' };
      return commit();
    }
    case 't-discard': if (!confirm('¿Descartar este tiempo sin guardarlo?')) return; S.stopTimer(state); closeSheet(); return commit('Descartado');
    case 'feel': { const v = Number(el.dataset.v); S.setFeel(state, ui.sheet.date, v); state.asked = today; closeSheet();
      return commit(v === -1 ? `Entendido: bajo tu ritmo al ${Math.round(state.settings.factor * 100)} % 💛` : v === 1 ? `¡Bien! Ritmo al ${Math.round(state.settings.factor * 100)} %` : 'Genial, seguimos así'); }
    case 'night': {
      const keep = el.dataset.k === '1'; state.night = { date: S.todayISO(), keep };
      today = S.studyDay(state).iso; ui.hday = null; closeSheet(); commit(keep ? '🦉 Seguimos con el día de ayer' : '☀️ ¡Buenos días! Día nuevo');
      if (!keep) setTimeout(maybeAskFeel, 450);
      return;
    }
    case 'set-night': state.settings.nightUntil = Math.max(0, Math.min(10, state.settings.nightUntil + Number(el.dataset.v))); dayCheck(); return commit();
    case 'feel-skip': state.asked = today; closeSheet(); return commit();
    case 'set-max': state.settings.maxSubjects = Math.max(0, Math.min(8, state.settings.maxSubjects + Number(el.dataset.v))); return commit();
    case 'set-pomo': { const k = el.dataset.k, lim = k === 'work' ? [5, 90] : [1, 30]; state.settings.pomo[k] = Math.max(lim[0], Math.min(lim[1], state.settings.pomo[k] + Number(el.dataset.v))); return commit(); }
    case 'factor-reset': state.settings.factor = 1; return commit('Ritmo al 100 %');
    case 'cal-mode': ui.calMode = el.dataset.k; return render();
    case 'heat-day': ui.calDay = el.dataset.d; render(); document.querySelector('.cal + .sh')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    case 'heat-y': ui.heatYear = Number(el.dataset.y); return render();
    case 'time-del': if (!confirm('¿Borrar este tiempo?')) return; S.deleteTime(state, id); return commit('Borrado');
    case 'h-day': { const d = Number(el.dataset.d); ui.hday = d === plan.T ? null : d; render(); return; }
    case 'album': closeSheet(); return go('cromos');
    case 'card': ui.sheet = { kind: 'cardinfo', id: el.dataset.k }; return renderSheet();
    case 'export': return download(`academia-${today}.json`, S.exportText(state));
    case 'export-old': return download(`academia-version-anterior.json`, S.oldCopy());
    case 'wipe': if (!confirm('¿Borrar todas tus asignaturas, temas y repasos? No se puede deshacer (exporta antes una copia si quieres).')) return; state = S.emptyState(); ui.stack = []; ui.view = 'hoy'; return commit('Todo borrado');
  }
}
function resultMsg(tid, r) {
  plan = O.buildPlan(state, today);
  const n = nextTaskOf(tid, 'sesion');
  const when = n ? rel(E.fromDay(n.day)) : null;
  const w = when ? `: próximo repaso ${when}` : '';
  return r === 3 ? `😎 Genial${w}` : r === 2 ? `Vale${w}` : `Sin problema${w}`;
}
async function onChange(e) {
  const el = e.target;
  if (el.dataset.sf) {
    const s = subj(el.dataset.sid), [g, k] = el.dataset.sf.split('.');
    const v = el.type === 'checkbox' ? el.checked : el.value || null;
    if (g === 'fixed' && k === 'start' && !v) return;
    S.updateSubject(state, s.id, k ? { [g]: { [k]: v } } : { [g]: v }, today);
    return commit(g === 'exam' ? 'Fecha del examen guardada' : null);
  }
  if (el.dataset.sheet === 'note' && ui.sheet) { ui.sheet.note = el.value; return; }
  if (el.dataset.tex) { S.setTopic(state, el.dataset.tex, { ex: el.checked ? null : false }); return commit(); }
  if (el.dataset.sheet === 'tname') { S.renameTopic(state, ui.sheet.id, el.value); render(); return S.save(state); }
  if (el.dataset.file === 'import' && el.files?.[0]) {
    try { const next = S.importText(await el.files[0].text()); if (!confirm('¿Sustituir tus datos actuales por los de la copia?')) return; state = next; commit('Copia importada'); }
    catch (er) { toast('Ese archivo no es una copia de Academia'); }
    el.value = '';
  }
}

/* ------------------------------------------------------------ toast y service worker */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false; t.classList.remove('out');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.classList.add('out'); setTimeout(() => { t.hidden = true; }, 300); }, 2600);
}
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const show = () => { if (reg.waiting && navigator.serviceWorker.controller) $('#update').hidden = false; };
    show();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') show(); }); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

init();

/* Academia — interfaz. El motor (planner.js) decide; aquí solo se muestra y se registra. */
import * as P from './planner.js';
import * as S from './store.js';
import * as C from './coach.js';
import * as G from './garden.js';
import * as Gr from './grades.js';
import * as R from './rewards.js';

const VERSION = '3.6.0';
let state = null;
let today = S.todayISO();
const ui = {
  view: 'hoy', stack: [], weekOffset: 0, monthOffset: 0, agenda: 'semana', hoyDate: null,
  heat: 'mes', heatOffset: 0, editor: null, onb: 0, examId: null, missed: null, alts: null,
  taskIndex: new Map(), proposalHours: new Map(), free: null, rate: null,
  prog: 'horas', exTab: 'examenes', notasId: null, rewardQueue: [], stats: 'mes', statsOffset: 0, calib: null, checkin: null
};

const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 1) => Number(Number(v).toFixed(d)).toLocaleString('es-ES');

/* ------------------------------------------------------------- formatos */
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MSHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DSHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const parts = iso => iso.split('-').map(Number);
const dlong = iso => { const [, m, d] = parts(iso); return `${DAYS[P.weekday(P.toDay(iso))]} ${d} de ${MONTHS[m - 1]}`; };
const dmed = iso => { const [, m, d] = parts(iso); return `${d} de ${MONTHS[m - 1]}`; };
const dshort = iso => { const [, m, d] = parts(iso); return `${d} ${MSHORT[m - 1]}`; };
const daysBetween = (a, b) => P.toDay(b) - P.toDay(a);
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
function fmtMin(m) {
  m = Math.round(m || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
const fmtH = (m, d = 1) => `${num((m || 0) / 60, d)} h`;
const STATUS = { viable: 'Viable', exigente: 'Exigente', inviable: 'Inviable' };
const TYPES = Object.entries(P.EXAM_TYPES).map(([k, v]) => [k, v.label]);
const unitWord = (u, n = 2) => (u === 'exercises' ? (n === 1 ? 'ejercicio' : 'ejercicios') : (n === 1 ? 'página' : 'páginas'));
const PH_SHORT = { 1: 'Comprensión', 2: 'Esquemas', 3: 'Memorizar', 5: 'Ejercicios', 4: 'Repasos teoría', 6: 'Repasar ejerc.' };
const UNDERSTAND = { 1: 'Nada', 2: 'Poco', 3: 'Regular', 4: 'Bien', 5: 'Perfecto' };
const EFFORT = { 1: 'Nada', 2: 'Poco', 3: 'Normal', 4: 'Bastante', 5: 'Muchísimo' };
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

/* -------------------------------------------------------------- iconos */
const ICON_PATHS = {
  1: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  2: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8"/><circle cx="4.5" cy="12" r=".8"/><circle cx="4.5" cy="18" r=".8"/>',
  3: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
  5: '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>',
  review: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/>',
  sim: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 3h5"/>',
  errors: '<path d="M7 7l10 10M17 7L7 17"/>',
  directed: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  free: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>'
};
const icon = (k, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[k] || ICON_PATHS.free}</svg>`;
const taskIconKey = t => (t.kind === 'phase' || (t.kind === 'free' && P.SEQ_PHASES.includes(t.phase)) ? t.phase : t.kind === 'review' || (t.kind === 'free' && (t.phase === 4 || t.phase === 6)) ? 'review' : t.kind);
const chev = dir => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ---------------------------------------------------------- arranque */
init();
async function init() {
  state = await S.load();
  today = S.todayISO();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if (!state.onboarded) ui.view = 'onb';
  dayChange(true);
  await S.save(state);
  render();
  document.addEventListener('click', onClick);
  document.addEventListener('touchstart', () => {}, { passive: true }); // activa :active en iOS (respuesta visual al toque)
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('pointermove', onChartPointer, { passive: true });
  document.addEventListener('pointerdown', onChartPointer, { passive: true });
  window.addEventListener('scroll', () => $('#top').classList.toggle('scrolled', scrollY > 8), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.todayISO() !== today) { dayChange(); commit(); } else tickTimer(); } });
  const net = () => { $('#net').hidden = navigator.onLine; };
  addEventListener('online', net); addEventListener('offline', net); net();
  setInterval(tickTimer, 1000);
  registerSW();
}

function dayChange() {
  const now = S.todayISO();
  const prevOpen = state.lastOpen;
  today = now;
  ui.hoyDate = null;
  if (prevOpen && prevOpen < today && state.plan?.tasks) {
    const done = new Set(state.log.map(l => l.taskId));
    const missed = state.plan.tasks.filter(t => t.date >= prevOpen && t.date < today && !done.has(t.id)).reduce((s, t) => s + t.minutes, 0);
    if (missed >= 15) ui.missed = { minutes: missed, since: prevOpen };
  }
  state.lastOpen = today;
  S.recompute(state, today);
  if (ui.missed) {
    const useful = state.plan.days.filter(d => d.capacity > 0).length || 1;
    ui.missed.perDay = ui.missed.minutes / useful;
    ui.missed.days = useful;
  }
}

async function commit(msg, opts = {}) {
  const diff = S.recompute(state, today);
  if (state.settings.autoSpeed) {
    const props = S.speedProposals(state, today);
    if (props.length) {
      for (const p of props) S.setSpeed(state, { ...p, value: p.proposed, source: 'learned' });
      S.recompute(state, today);
      msg = (msg ? msg + ' · ' : '') + `Velocidad actualizada con tus sesiones (${props.length})`;
    }
  }
  const won = R.checkRewards(state.rewards, rewardCtx());
  await S.save(state);
  render();
  if (won.length) { ui.rewardQueue.push(...won); if (ui.sheet?.kind !== 'reward') setTimeout(nextReward, 350); }
  if (msg) toast(msg, opts.undo);
  else if (diff && opts.explain) toast(describeDiff(diff), opts.undo);
  else if (diff && diff.changed) toast(`Plan recalculado: ${STATUS[diff.statusBefore]} → ${STATUS[diff.statusAfter]}`);
}

function describeDiff(d) {
  const st = d.changed ? `${STATUS[d.statusBefore]} → ${STATUS[d.statusAfter]}` : `sigue ${STATUS[d.statusAfter]}`;
  const dm = d.deltaMinutes;
  const ch = Math.abs(dm) < 15 ? 'sin cambios de horas' : `${dm > 0 ? '+' : '−'}${fmtMin(Math.abs(dm))} en la agenda`;
  return `Agenda recalculada: ${ch}; ${st}`;
}

/* ------------------------------------------------------------- render */
const TABS = ['hoy', 'agenda', 'progreso', 'examenes', 'ajustes'];
function setTop(title, { back = false, actions = '' } = {}) {
  $('#ttl').textContent = title;
  $('#back').hidden = !back;
  $('#topAct').innerHTML = actions;
  $('#top').classList.toggle('sub', back);
  document.body.classList.toggle('sub', back || ui.view === 'onb');
  const tabs = [...document.querySelectorAll('.tabs button')];
  for (const b of tabs) {
    if (b.dataset.tab === ui.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  const i = tabs.findIndex(b => b.dataset.tab === ui.view);
  if (i >= 0) $('#tabs').style.setProperty('--i', i);
}

function render() {
  ui.taskIndex = new Map();
  for (const t of state.plan?.tasks || []) ui.taskIndex.set(t.id, t);
  const v = ui.view;
  let html = '';
  if (v === 'onb') html = viewOnboarding();
  else if (v === 'hoy') html = viewHoy();
  else if (v === 'agenda') html = ui.agenda === 'mes' ? viewMes() : viewSemana();
  else if (v === 'progreso') html = viewProgreso();
  else if (v === 'examenes') html = ui.exTab === 'notas' ? viewNotasList() : viewExamenes();
  else if (v === 'notas') html = viewNotas();
  else if (v === 'examen') html = viewExamen();
  else if (v === 'editor') html = viewEditor();
  else if (v === 'ajustes') html = viewAjustes();
  main.innerHTML = html;
  const fab = v === 'hoy' && S.activeExams(state).length && !state.timer;
  $('#dock').classList.toggle('nofab', !fab);
  $('#fab').tabIndex = fab ? 0 : -1; $('#fab').setAttribute('aria-hidden', String(!fab));
  // la animación de entrada solo al cambiar de pantalla, no en cada toque
  if (ui.animate) { main.classList.remove('nav'); void main.offsetWidth; main.classList.add('nav'); ui.animate = false; }
  else main.classList.remove('nav');
  if (v === 'editor') renderPreview();
}

function go(view, extra = {}) {
  if (TABS.includes(view)) ui.stack = [];
  else ui.stack.push({ view: ui.view, examId: ui.examId });
  Object.assign(ui, extra, { view });
  ui.animate = true;
  render();
  scrollTo(0, 0);
}
function back() {
  const prev = ui.stack.pop();
  if (prev) Object.assign(ui, prev); else ui.view = 'hoy';
  ui.animate = true;
  render();
}

/* ---------------------------------------------------------------- piezas */
const intenseOf = e => (e.eveExclusive === false ? 0 : Math.max(0, Math.min(7, Math.round(Number(e.intenseDays ?? 1)))));
function pacingNote(plan) {
  if (plan.pacingFallback) return plan.status === 'inviable'
    ? `<p>Como no cabe todo, el plan adelanta todo lo posible en vez de repartir.</p>`
    : `<p>Repartiendo a ritmo constante no llegabas a todo (suele pasar con más asignaturas a la vez que el máximo por día). Este plan adelanta todo lo posible.</p>`;
  if (plan.paceBoost > 1) return `<p>Para llegar a tiempo, el reparto va un ${Math.round((plan.paceBoost - 1) * 100)} % más rápido que el ritmo justo.</p>`;
  return '';
}
function statusCard(plan, { compact = false } = {}) {
  if (!plan || !plan.estimates.length) return '';
  const st = plan.status;
  return `<div class="status st-${st}">
    <i class="dot"></i>
    <div><b>${STATUS[st]}</b><p>${esc(plan.feasibility.message)}</p>${plan.feasibility.binding && st !== 'viable' ? `<p>Corte que más aprieta: ${esc(plan.feasibility.binding.subject)} (${plan.feasibility.binding.kind === 'temario' ? 'fin del temario' : 'examen'} el ${dmed(plan.feasibility.binding.date)})</p>` : ''}${pacingNote(plan)}</div>
    ${st !== 'viable' && !compact ? `<button class="btn small sec act" data-act="alts">Alternativas</button>` : ''}
  </div>`;
}

function taskTags(t, done) {
  const tags = [];
  if (t.pinned) tags.push(`<span class="tag pin">${t.movedFrom ? 'movida' : 'fijada'}</span>`);
  if (t.late) tags.push('<span class="tag late">atrasada</span>');
  if (t.block) tags.push(`<span class="tag">bloque ${t.block}</span>`);
  if (done && t.status === 'partial') tags.push('<span class="tag">parcial</span>');
  if (done && t.status === 'skipped') tags.push('<span class="tag">saltada</span>');
  if (done && t.kind === 'free') tags.push('<span class="tag">libre</span>');
  return tags.join(' ');
}

/** Tarjeta compacta (semana, hojas de día). */
function taskRow(t, { done = false, showDate = false } = {}) {
  const sub = [t.subject, t.topic].filter(Boolean).map(esc).join(' · ');
  return `<button class="task${done ? ' done' : ''}" data-act="${done ? 'logitem' : 'task'}" data-id="${esc(t.id)}" style="--c:${esc(t.color)}">
    <span class="tico">${icon(taskIconKey(t), 18)}</span>
    <div class="tb">
      <div class="t1">${showDate ? `<b>${dshort(t.date)}</b> · ` : ''}${sub} ${taskTags(t, done)}</div>
      <div class="t2">${esc(t.activity)}</div>
      <div class="t3">${esc(t.objective)}</div>
    </div>
    <span class="dur">${fmtMin(done ? (t.minutes ?? t.plannedMinutes) : t.minutes)}</span>
  </button>`;
}

const tasksOn = date => (state.plan?.tasks || []).filter(t => t.date === date);
const subjOf = id => S.subjectOf(state, id) || { name: 'Asignatura', color: '#a09a8c' };

/* ------------------------------------------------------------------ HOY */
function parseHM(s) { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : 540; }

function weekStrip(sel) {
  const d0 = P.toDay(today) - P.weekday(P.toDay(today));
  const days = Array.from({ length: 14 }, (_, i) => P.fromDay(d0 + i));
  const exams = S.activeExams(state);
  return `<div class="strip" role="tablist" aria-label="Días">${days.map(d => {
    const n = tasksOn(d).length + (d <= today ? state.log.filter(l => l.date === d && l.status !== 'skipped').length : 0);
    const ex = exams.find(e => e.date === d);
    const free = state.availability.overrides[d]?.free;
    return `<button class="sday${d === sel ? ' sel' : ''}${d === today ? ' now' : ''}${d < today ? ' past' : ''}${free ? ' free' : ''}" data-act="hoy-day" data-date="${d}" aria-selected="${d === sel}">
      <small>${DSHORT[P.weekday(P.toDay(d))]}</small><b>${parts(d)[2]}</b><i class="${ex ? 'ex' : n ? 'has' : ''}" ${ex ? `style="--c:${esc(subjOf(ex.subjectId).color)}"` : ''}></i></button>`;
  }).join('')}</div>`;
}

function viewHoy() {
  const sel = ui.hoyDate && ui.hoyDate >= P.addDays(today, -6) ? ui.hoyDate : today;
  const isToday = sel === today;
  setTop(isToday ? 'Hoy' : cap1(dlong(sel)), { actions: state.exams.length ? `<button class="txt-btn" data-act="freeday" data-date="${sel}">${state.availability.overrides[sel]?.free ? 'Quitar libre' : 'Día libre'}</button>` : '' });
  const plan = state.plan;
  const list = tasksOn(sel);
  const logs = state.log.filter(l => l.date === sel);
  const free = state.availability.overrides[sel]?.free;
  const planned = list.reduce((s, t) => s + t.minutes, 0) + logs.reduce((s, l) => s + (l.plannedMinutes || 0), 0);
  const doneMin = logs.filter(l => l.status !== 'skipped').reduce((s, l) => s + (l.minutes || 0), 0);
  const [, m, d] = parts(sel);
  let h = `<div class="hero-date"><h1 class="lt">${cap1(DAYS[P.weekday(P.toDay(sel))])} <span>${d}</span></h1><p class="lsub">${cap1(MONTHS[m - 1])}${isToday ? ' · hoy' : sel < today ? ' · ya pasó' : ''}</p></div>${isToday ? phraseCard() : ''}`;
  h += weekStrip(sel);
  if (!S.activeExams(state).length) {
    return h + `<div class="card empty"><b>Empieza por un examen</b>Añade la fecha, los temas y sus páginas. Academia calcula las horas, te dice si el plan cabe y organiza cada día.<br><button class="btn" data-act="new-exam">Crear examen</button></div>` + archivedHint();
  }
  if (isToday) h += countdownCard();
  if (isToday) { h += checkinCard(); h += statusCard(plan); h += banners(); h += deepCard(); }
  const pct = planned ? Math.min(100, Math.round(doneMin / planned * 100)) : 0;
  h += `<div class="bubbles-row">
    <div class="bub"><small>Planificado</small><b>${fmtMin(planned)}</b></div>
    <div class="bub"><small>Hecho</small><b>${fmtMin(doneMin)}</b></div>
    <div class="bub ring-bub" aria-label="${pct} % hecho"><svg viewBox="0 0 44 44" width="56" height="56"><circle cx="22" cy="22" r="18" class="rbg"/><circle cx="22" cy="22" r="18" class="rfg" stroke-dasharray="113.1" stroke-dashoffset="${113.1 * (1 - pct / 100)}"/></svg><span>${pct}%</span></div>
  </div>`;
  if (isToday) h += gameStrip(list, logs);
  if (free) h += `<div class="banner warn"><p><b>Día libre.</b> ${esc(state.availability.overrides[sel].note || 'No hay tareas; lo pendiente se ha repartido en los demás días.')}</p><button class="btn small sec" data-act="freeday" data-date="${sel}">Quitar</button></div>`;
  h += dayTimeline(sel, list, logs);
  if (isToday) h += challengeCard(list);
  if (!list.length && !free) {
    const next = (plan?.tasks || []).find(t => t.date > sel);
    h += `<div class="card empty" style="margin-top:14px"><b>${logs.length ? '¡Hecho por hoy!' : 'Nada planificado'}</b>${next ? `Lo siguiente: ${esc(next.subject)} el ${dlong(next.date)}.` : 'No queda trabajo planificado.'}</div>`;
  }
  if (logs.length) h += `<p class="hint">Toca algo registrado para ver tu valoración o deshacerlo.</p>`;
  return h;
}

/** Frase del día, bajo la fecha. La primera vez que abres la app cada día aparece con una pequeña animación. */
function phraseCard() {
  let fresh = false;
  try { if (localStorage.getItem('academia-frase') !== today) { fresh = true; localStorage.setItem('academia-frase', today); } } catch (e) {}
  // si la pantalla se repinta justo al abrir (p. ej. al recalcular), la animación no se pierde
  if (fresh) ui.phraseAnimUntil = Date.now() + 1200; else if (Date.now() < (ui.phraseAnimUntil || 0)) fresh = true;
  return `<figure class="qcard${fresh ? ' fresh' : ''}"><span class="qmark" aria-hidden="true">“</span><blockquote>${esc(C.dailyPhrase(today))}</blockquote><figcaption>Frase del día</figcaption></figure>`;
}

/** Cuenta atrás: el examen más cercano en grande y los siguientes en burbujas. */
function countdownCard() {
  const next = S.activeExams(state).filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  if (!next.length) return '';
  const est = new Map((state.plan?.estimates || []).map(x => [x.examId, x]));
  const [e0, ...rest] = next;
  const s0 = subjOf(e0.subjectId), n0 = daysBetween(today, e0.date), es0 = est.get(e0.id);
  const msg = n0 === 0 ? `¡Hoy es tu examen de <b>${esc(s0.name)}</b>!` : n0 === 1 ? `Mañana es tu examen de <b>${esc(s0.name)}</b>` : `Te quedan <b>${n0} días</b> para tu examen de <b>${esc(s0.name)}</b>`;
  const sub = n0 === 0 ? (e0.time ? `A las ${esc(e0.time)}. Repasa lo justo, come algo y confía en lo que has trabajado.` : 'Repasa lo justo, come algo y confía en lo que has trabajado.')
    : `${cap1(dlong(e0.date))}${e0.time ? ' · ' + esc(e0.time) : ''}${es0 && es0.work > 0 ? ` · ${fmtH(es0.work, 0)} de estudio pendientes` : ''}${e0.reward ? `<br>🎁 Premio si sacas un ${num(e0.target, 1)}: ${esc(e0.reward)}` : ''}`;
  const big = n0 === 0 ? '<b>¡Hoy!</b>' : `<b>${n0}</b><small>${n0 === 1 ? 'día' : 'días'}</small>`;
  let h = `<div class="cdown" style="--c:${esc(s0.color)}">
    <button class="cd-main" data-act="open-exam" data-id="${e0.id}">
      <span class="cd-num${n0 === 0 ? ' today' : ''}">${big}</span>
      <span class="cd-txt"><span class="cd-msg">${msg}</span><span class="cd-sub">${sub}</span></span>
    </button>`;
  if (rest.length) h += `<div class="cd-rest">${rest.map(e => { const s = subjOf(e.subjectId), n = daysBetween(today, e.date); return `<button class="cd-pill" data-act="open-exam" data-id="${e.id}" style="--c:${esc(s.color)}"><b>${n === 1 ? 'mañana' : n + ' d'}</b><span>${esc(s.name)}</span></button>`; }).join('')}</div>`;
  return h + '</div>';
}

/** El día por asignaturas: cada bloque con su tiempo orientativo y lo que toca, sin horario ni minutos por tarea. */
function dayTimeline(date, list, logs, { compact = false } = {}) {
  if (!list.length && !logs.length) return '';
  const groups = new Map();
  const add = (t, done) => {
    const k = t.examId || t.subject || 'libre';
    if (!groups.has(k)) groups.set(k, { subject: t.subject || 'Sesión libre', color: t.color || '#a09a8c', items: [], planned: 0, done: 0, nDone: 0 });
    const g = groups.get(k);
    g.items.push({ t, done });
    if (done) { g.done += t.status === 'skipped' ? 0 : (t.minutes || 0); if (t.status !== 'skipped') g.nDone++; } else g.planned += t.minutes;
  };
  for (const t of list) add(t, false);
  for (const l of logs) add({ ...l, minutes: l.minutes }, true);
  const mb = state.settings.minBlock;
  const r5 = m => Math.max(5, Math.round(m / 5) * 5);
  const blocks = [...groups.values()].map(g => {
    const total = g.planned + g.done, allDone = !g.planned;
    const meta = allDone ? `hecho · ${fmtMin(g.done)}` : `≈ ${fmtMin(r5(total))}${g.nDone ? ` · ${g.nDone} de ${g.items.length} hecha${g.items.length > 1 ? 's' : ''}` : ''}`;
    return `<div class="dblock${allDone ? ' done' : ''}" style="--c:${esc(g.color)}">
      <div class="dbh"><i class="dbdot"></i><b>${esc(g.subject)}</b><span>${meta}</span></div>
      ${g.items.map(({ t, done }) => `<div class="ditem${done ? ' done' : ''}">
        <button class="tbody" data-act="${done ? 'logitem' : 'task'}" data-id="${esc(t.id)}">
          <span class="t2">${esc(t.activity)}${t.topic ? ` <span class="mut">· ${esc(t.topic)}</span>` : ''} ${taskTags(t, done)}</span>
          ${t.objective ? `<span class="t3">${esc(t.objective)}</span>` : ''}
          ${!done && !compact ? (() => { const sg = suggestion(t); return `<span class="tech">💡 ${esc(sg.name)}</span>`; })() : ''}
        </button>
        ${done ? `<span class="tchk on" aria-hidden="true">${icon('check', 18)}</span>` : date <= today ? `<button class="tchk" data-act="t-done" data-id="${esc(t.id)}" aria-label="Marcar hecha">${icon('check', 18)}</button>` : '<span class="tchk ghost"></span>'}
      </div>`).join('')}
    </div>`;
  }).join('');
  return `<div class="tline blocks">${blocks}</div>${list.length && !compact ? `<p class="hint">El tiempo es orientativo: sirve para que el plan cuadre, no para decirte a qué hora hacer cada cosa. Organiza el día como quieras. Ningún bloque baja de tu mínimo (${mb} min).</p>` : ''}`;
}


function banners() {
  let h = '';
  const t = state.timer;
  if (t) h += `<div class="banner"><p><b>${t.mode === 'pomodoro' ? 'Pomodoro' : 'Sesión'} en curso</b> · ${esc(timerTitle(t))} · <span data-clock>${clockText(t)}</span></p><button class="btn small" data-act="timer-open">Abrir</button></div>`;
  if (ui.missed) {
    const m = ui.missed;
    h += `<div class="banner warn"><p>Hay ${fmtMin(m.minutes)} sin hacer ${m.since === P.addDays(today, -1) ? 'de ayer' : `desde el ${dmed(m.since)}`}. Repartidas en los próximos ${m.days} días: +${fmtMin(Math.max(1, Math.round(m.perDay)))}/día.</p><button class="btn small sec" data-act="missed-ok">Vale</button></div>`;
  }
  for (const e of S.activeExams(state).filter(e => e.date < today)) {
    h += `<div class="banner"><p>¿Cómo fue <b>${esc(subjOf(e.subjectId).name)}</b>? Archívalo para repartir su tiempo entre los demás.</p><button class="btn small" data-act="open-exam" data-id="${e.id}">Contar</button></div>`;
  }
  h += calibBanner();
  const props = S.speedProposals(state, today);
  if (props.length && !state.settings.autoSpeed) {
    const p = props[0];
    const d = proposalDelta(p);
    h += `<div class="banner"><p>${proposalText(p)} ¿Actualizar?${Math.abs(d) >= 30 ? ` El plan ${d < 0 ? 'bajaría' : 'subiría'} ${fmtH(Math.abs(d), 0)}.` : ''}</p><div class="row-gap"><button class="btn small" data-act="speed-accept" data-i="0">Sí</button><button class="btn small sec" data-act="speed-dismiss" data-i="0">No</button></div></div>`;
  }
  return h;
}

function proposalText(p) {
  const subj = p.subjectId ? subjOf(p.subjectId).name : 'todas las asignaturas';
  const u = p.unit === 'exercises' ? 'ejerc./h' : 'pág/h';
  const verb = { 1: 'Lees', 2: 'Esquematizas', 3: 'Memorizas', 4: 'Repasas', 5: 'Resuelves', 6: 'Rehaces' }[p.phase];
  const dl = { facil: 'fáciles', media: 'de dificultad media', dificil: 'difíciles' }[p.difficulty];
  return `${verb} ${num(p.proposed, 1)} ${u} en temas que te resultan ${dl} (${esc(subj)}), no ${num(p.current, 1)}.`;
}
function proposalDelta(p) {
  const key = S.proposalKey(p);
  if (ui.proposalHours.has(key)) return ui.proposalHours.get(key);
  const inp = S.engineInput(state, today);
  const tot = i => i.exams.filter(e => e.status !== 'archived' && e.date > today).reduce((s, e) => s + P.estimateExam(i, e).total, 0);
  const a = tot(inp);
  const speeds = inp.speeds.filter(x => !(x.subjectId === p.subjectId && x.unit === p.unit && Number(x.phase) === p.phase && x.difficulty === p.difficulty));
  speeds.push({ subjectId: p.subjectId, unit: p.unit, phase: p.phase, difficulty: p.difficulty, value: p.proposed });
  const b = tot({ ...inp, speeds });
  ui.proposalHours.set(key, b - a);
  return b - a;
}

function archivedHint() {
  const arch = state.exams.filter(e => e.status === 'archived');
  return arch.length ? `<p class="hint">Tienes ${arch.length} examen${arch.length > 1 ? 'es' : ''} archivado${arch.length > 1 ? 's' : ''} en Exámenes.</p>` : '';
}

/* ------------------------------------------------- entrenadora (coach) */
const todayMood = () => C.moodOf(state.checkins[today]);

/** Contexto de un tema para elegir técnica: entendimiento, retención y dificultad. */
function topicCtx(topicId) {
  const t = topicId ? S.topicOf(state, topicId) : null;
  if (!t) return {};
  const e = S.examOf(state, t.examId);
  const u = S.topicUnderstanding(state, t.id);
  let R = null;
  try { const inp = S.engineInput(state, today); R = P.topicRetention(t, e, inp.events, inp.assessments, P.toDay(today))?.R ?? null; } catch (err) {}
  return { understanding: u?.avg ?? null, R, diff: t.difficulty || e?.difficulty || 'media', examType: e?.type, topic: t, exam: e };
}
const sugCache = new Map();
function suggestion(t) {
  const key = [t.id, t.kind, t.phase, todayMood(), state.log.length].join('|');
  if (!sugCache.has(key)) { const c = topicCtx(t.topicId); sugCache.set(key, C.suggestFor(t, { ...c, mood: todayMood() })); }
  return sugCache.get(key);
}

function checkinCard() {
  const c = state.checkins[today];
  const draft = ui.checkin || {};
  if (!c || ui.checkin) {
    const seg = (k, labels) => `<div class="seg rate" role="group">${[1, 2, 3, 4, 5].map(v => `<button type="button" data-act="ci" data-k="${k}" data-v="${v}" aria-pressed="${Number(draft[k]) === v}">${v}<small>${labels[v]}</small></button>`).join('')}</div>`;
    return `<div class="card checkin"><b class="ct">¿Cómo estás hoy?</b><p class="mut" style="font-size:14px;margin:2px 0 6px">La app adapta las técnicas y la carga del día a cómo te sientes.</p>
      <div class="field" style="margin-top:6px"><span>Ganas</span>${seg('energy', C.ENERGY)}</div>
      <div class="field"><span>Concentración</span>${seg('focus', C.FOCUS)}</div>
      ${c ? '<div class="row-gap" style="margin-top:10px"><button class="btn small sec" data-act="ci-cancel">Cancelar</button></div>' : ''}</div>`;
  }
  const mood = C.moodOf(c);
  const list = tasksOn(today);
  const hardest = list.slice().sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
  const firstTopic = list.find(t => t.topicId);
  const adv = C.dayAdvice(mood, { topic: firstTopic ? S.topicOf(state, firstTopic.topicId) : null, hard: hardest ? [hardest.subject, hardest.topic].filter(Boolean).join(' · ') : '' });
  const ov = state.availability.overrides[today];
  const label = { bajo: 'Día flojo', normal: 'Día normal', alto: 'Día con energía' }[mood];
  let h = `<div class="card mood mood-${mood}"><b class="ct">${label}</b><button class="lnk small" data-act="ci-edit">Ganas ${c.energy}/5 · concentración ${c.focus}/5 · cambiar</button>`;
  if (adv) h += `<p style="font-size:15px;margin-top:6px"><b>${esc(adv.title)}.</b> ${esc(adv.text)}</p>`;
  else h += `<p class="mut" style="font-size:15px;margin-top:6px">Sigue el plan tal cual. Cada tarea lleva su técnica sugerida 💡.</p>`;
  if (mood === 'bajo') {
    h += `<div class="row-gap wrap" style="margin-top:10px">${ov?.lighten ? `<button class="btn small sec" data-act="lighten-undo">Quitar «día suave» (${num(ov.hours, 1)} h)</button>` : list.length ? `<button class="btn small" data-act="lighten">Aligerar hoy (−40 %)</button>` : ''}
      ${firstTopic ? `<button class="btn small sec" data-act="copy-prompt" data-p="test15" data-topic="${esc(firstTopic.topicId)}">Copiar test de 15 para Claude</button>` : ''}</div>`;
  }
  return h + '</div>';
}

function deepCard() {
  const rows = [];
  for (const e of S.activeExams(state).filter(e => e.date > today)) for (const t of S.topicsOf(state, e.id)) {
    const u = S.topicUnderstanding(state, t.id);
    if (u) rows.push({ topic: t, exam: e, understanding: u, daysToExam: daysBetween(today, e.date) });
  }
  const c = C.deepDayCandidate(rows);
  if (!c || state.dismissed.includes(`deep|${c.topic.id}|${today}`)) return '';
  const s = subjOf(c.exam.subjectId);
  return `<div class="card deep" style="--c:${esc(s.color)}"><b class="ct">🔬 Día de comprensión profunda</b>
    <p style="font-size:15px;margin-top:4px">«${esc(c.topic.name)}» (${esc(s.name)}) lo valoraste con ${num(c.understanding.avg, 1)}/5 de entendimiento. Antes de seguir avanzando, dedica hoy un bloque <b>solo a entenderlo a fondo</b>: explícalo con tus palabras, busca el porqué de cada paso y pide a Claude una analogía. Memorizar algo que no entiendes se olvida antes.</p>
    <p class="mut" style="font-size:13px;margin-top:4px">${esc(C.TECHNIQUES.feynman.name)} · ${C.EV_LABEL[C.TECHNIQUES.feynman.ev].toLowerCase()} (${esc(C.TECHNIQUES.feynman.src)})</p>
    <div class="row-gap wrap" style="margin-top:10px"><button class="btn small" data-act="deep-go" data-topic="${c.topic.id}">${icon('play', 16)} 45 min de comprensión</button><button class="btn small sec" data-act="copy-prompt" data-p="deep" data-topic="${c.topic.id}">Copiar prompt para Claude</button><button class="btn small ghost" data-act="dismiss" data-k="deep|${c.topic.id}|${today}">Hoy no</button></div></div>`;
}

function challengeCard(list) {
  if (!S.activeExams(state).length) return '';
  const inp = S.engineInput(state, today);
  let due = null;
  for (const e of S.activeExams(state)) for (const t of S.topicsOf(state, e.id)) {
    const r = P.topicRetention(t, e, inp.events, inp.assessments, P.toDay(today));
    if (r && r.R < P.RETENTION.reviewAt && (!due || r.R < due.R)) due = { R: r.R, name: t.name };
  }
  // el reto se fija la primera vez que se muestra: no cambia durante el día
  let ch = state.challenges[today];
  if (!ch || typeof ch !== 'object') {
    ch = state.challenges[today] = { text: C.dailyChallenge(today, { tasks: list, examTypes: new Set(S.activeExams(state).map(e => e.type)), dueTopic: due?.name, mood: todayMood() }), done: ch === true };
    S.save(state);
  }
  const text = ch.text, done = !!ch.done;
  return `<div class="card challenge${done ? ' done' : ''}"><div class="smh"><b>⭐ Reto del día</b>${done ? '<span class="rchip good">¡Hecho!</span>' : ''}</div><p style="font-size:15px;margin-top:4px">${esc(text)}</p>
    ${done ? '' : '<div class="row-gap" style="margin-top:10px"><button class="btn small" data-act="challenge-done">Lo he hecho</button></div>'}</div>`;
}

/** Bloque «Cómo hacerlo» de la hoja de una tarea. */
function coachBlock(t) {
  const sg = suggestion(t);
  const mood = todayMood();
  return `<div class="coach"><small>Cómo hacerlo${mood ? ` · hoy: ${{ bajo: 'día flojo', normal: 'día normal', alto: 'con energía' }[mood]}` : ''}</small>
    <div class="smh"><b>💡 ${esc(sg.name)}</b><span class="evb ev-${sg.ev}">${C.EV_LABEL[sg.ev]}</span></div>
    <p>${esc(sg.text)}</p>
    <details><summary>Por qué funciona</summary><p>${esc(sg.how)}</p><p class="mut" style="font-size:12px">Fuente: ${esc(sg.src)}. Las reglas que eligen la técnica según el día son criterio de la app.</p></details>
    ${sg.prompt && t.topicId ? `<button class="btn small sec" data-act="copy-prompt" data-p="${sg.prompt}" data-topic="${esc(t.topicId)}">Copiar prompt: ${esc(C.PROMPT_LABEL[sg.prompt])}</button>` : ''}
  </div>`;
}

async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg || 'Copiado. Pégalo en Claude junto a tus apuntes'); }
  catch (e) {
    openSheet(`<h2>Copia este texto</h2><p class="sub">Mantén pulsado → Seleccionar todo → Copiar.</p><textarea class="inp" style="min-height:260px" readonly>${esc(text)}</textarea><div class="actions"><button class="btn wide" data-act="close">Listo</button></div>`);
  }
}
function promptFor(kind, topicId) {
  const t = S.topicOf(state, topicId); const e = t ? S.examOf(state, t.examId) : null;
  return C.PROMPTS[kind]({ topic: t?.name || 'el tema', subject: e ? subjOf(e.subjectId).name : '' });
}

/* -------------------------------------------- calcular cuánto tardo */
function calibBanner() {
  const subs = [...new Set(S.activeExams(state).filter(e => e.date > today).map(e => e.subjectId))];
  const s = subs.find(id => !S.speedKnowledge(state, id).known && !state.dismissed.includes('calib|' + id));
  if (!s) return '';
  return `<div class="banner"><p>¿No sabes cuánto tardas en <b>${esc(subjOf(s).name)}</b>? Ahora usa un ritmo estándar. Mídelo en 30 min de estudio normal y la agenda se ajusta a ti.</p><div class="row-gap"><button class="btn small" data-act="calib" data-id="${s}">Calcular</button><button class="btn small sec" data-act="dismiss" data-k="calib|${s}">Usar estándar</button></div></div>`;
}

function calibStartSheet(subjectId) {
  const exams = S.activeExams(state).filter(e => e.subjectId === subjectId && e.date > today).sort((a, b) => a.date.localeCompare(b.date));
  const c = ui.calib && ui.calib.subjectId === subjectId ? ui.calib : (ui.calib = { subjectId, examId: exams[0]?.id || '', topicId: '', phase: '1' });
  ui.sheet = { kind: 'calib-start' };
  const e = S.examOf(state, c.examId);
  const topics = e ? S.topicsOf(state, e.id) : [];
  const t = S.topicOf(state, c.topicId);
  const phases = t ? P.topicPhases(t, e).seq : [1, 2, 3, 5];
  openSheet(`<h2>Calcular cuánto tardo</h2><p class="sub">${esc(subjOf(subjectId).name)}</p>
    <ol class="steps-list">
      <li>Pongo un <b>cronómetro</b>. Estudia <b>al menos 30 min</b> con normalidad: ni más deprisa ni más despacio que siempre.</li>
      <li>Al pararlo te pregunto <b>cuántas páginas o ejercicios</b> avanzaste, de qué parte y qué tal te resultó.</li>
      <li>Con eso calculo tu ritmo en esta asignatura y <b>estimo el resto de fases</b> (esquemas, memorizar, repasos) con la misma proporción respecto al estándar.</li>
    </ol>
    <p class="hint" style="margin:8px 0">Se mide por tiempo y no por un número fijo de páginas porque un bloque fijo es comparable entre asignaturas, incluye el arranque y las pausas cortas que también tendrás en la agenda, y no te empuja a correr para «acabar las 5 páginas». Cuantas más mediciones hagas, más fiable: se promedian.</p>
    ${exams.length > 1 ? `<label class="field"><span>Examen</span><select class="inp" data-calib="examId">${exams.map(x => `<option value="${x.id}"${x.id === c.examId ? ' selected' : ''}>${dmed(x.date)}</option>`).join('')}</select></label>` : ''}
    ${e ? `<label class="field"><span>Tema que vas a estudiar (opcional: si lo eliges, también cuenta como avance)</span><select class="inp" data-calib="topicId"><option value="">Otro / no lo sé</option>${topics.map(x => `<option value="${x.id}"${x.id === c.topicId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    <label class="field"><span>Qué vas a hacer</span><select class="inp" data-calib="phase">${phases.map(f => `<option value="${f}"${String(f) === String(c.phase) ? ' selected' : ''}>${f === 1 ? 'Leer y entender (comprensión)' : P.PHASE_NAMES[f]}</option>`).join('')}</select></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="calib-go">${icon('play', 18)} Empezar a medir</button></div>`);
}

function calibFinishSheet(minutes) {
  const tm = state.timer; const f = tm?.free || {};
  const t = S.topicOf(state, f.topicId);
  const e = S.examOf(state, f.examId);
  const ph = Number(f.phase) || 1;
  const unit = ph >= 5 ? 'exercises' : t?.unit || 'pages';
  if (ui.sheet?.kind !== 'calib-finish') ui.rate = { perceived: t?.difficulty || e?.difficulty || 'media' };
  const prev = { min: $('#fMin')?.value, units: $('#fUnits')?.value };
  ui.sheet = { kind: 'calib-finish', minutes };
  const r = ui.rate || {};
  const seg = (k, opts) => `<div class="seg rate" role="group">${opts.map(([v, l]) => `<button type="button" data-act="rate" data-k="${k}" data-v="${v}" aria-pressed="${String(r[k]) === String(v)}">${l}</button>`).join('')}</div>`;
  openSheet(`<h2>¿Cuánto avanzaste?</h2><p class="sub">${esc(subjOf(f.calib?.subjectId).name)} · ${ph === 1 ? 'leer y entender' : P.PHASE_NAMES[ph].toLowerCase()}${t ? ' · ' + esc(t.name) : ''}</p>
    ${minutes < 20 ? `<div class="banner warn" style="margin-top:10px"><p>Han sido ${minutes} min. Con menos de 20 la medida es poco fiable (pesa mucho el arranque). Puedes volver y seguir un rato.</p></div>` : ''}
    <label class="field"><span>Minutos estudiando</span><input class="inp" id="fMin" type="number" inputmode="numeric" min="10" step="1" value="${prev.min ?? minutes}"></label>
    <label class="field"><span>${unit === 'exercises' ? 'Ejercicios hechos' : 'Páginas avanzadas'}</span><input class="inp" id="fUnits" type="number" inputmode="decimal" min="0" step="0.5" value="${prev.units ?? ''}" placeholder="Ej.: 4"></label>
    <div class="field"><span>¿Qué tal te resultó esa parte?</span>${seg('perceived', [['facil', 'Fácil'], ['media', 'Media'], ['dificil', 'Difícil']])}</div>
    <p class="hint" style="margin:6px 4px 0">La dificultad importa: si era una parte difícil, tu ritmo en las fáciles se estima más rápido, y al revés.</p>
    <div class="actions"><button class="btn sec" data-act="timer-back">Seguir midiendo</button><button class="btn" data-act="calib-save">Calcular</button><button class="btn ghost wide" data-act="timer-cancel">Descartar</button></div>`);
}

function examHoursFor(subjectId, inp) {
  return inp.exams.filter(e => e.subjectId === subjectId && e.status !== 'archived' && e.date > today).reduce((t, e) => t + P.estimateExam(inp, e).total, 0);
}

function calibResultSheet(res, before, after) {
  ui.sheet = { kind: 'calib-result' };
  const u = res.unit === 'exercises' ? 'ejerc./h' : 'pág/h';
  const ref = res.speed / res.ratio;
  const rows = (res.unit === 'pages' ? [1, 2, 3, 4] : [5, 6, 1, 2, 3, 4]).map(f => {
    const cells = P.DIFFS.map(d => { const x = state.speeds.find(z => z.subjectId === res.subjectId && z.unit === res.unit && Number(z.phase) === f && z.difficulty === d); return `<td class="n${x?.source === 'calibrated' ? ' calc' : ''}">${x ? num(x.value, 1) : '–'}</td>`; }).join('');
    return `<tr><td>${P.PHASE_NAMES[f]}</td>${cells}</tr>`;
  }).join('');
  const faster = res.ratioAll >= 1;
  openSheet(`<h2>Tu ritmo en ${esc(subjOf(res.subjectId).name)}</h2>
    <div class="bubbles-row" style="margin-top:12px"><div class="bub"><small>Medido</small><b>${num(res.speed, 1)} ${u}</b></div><div class="bub"><small>Estándar</small><b>${num(ref, 1)} ${u}</b></div></div>
    <p style="font-size:15px;margin-top:12px">Vas un <b>${Math.round(Math.abs(res.ratioAll - 1) * 100)} % más ${faster ? 'rápido' : 'despacio'}</b> que el estándar${state.calibrations.filter(c => c.subjectId === res.subjectId && c.unit === res.unit).length > 1 ? ' (media de tus mediciones)' : ''}. Lo aplico al resto de fases de esta asignatura:</p>
    <div class="card" style="padding:10px 12px;margin-top:10px"><table class="tbl"><thead><tr><th>${res.unit === 'exercises' ? 'Ejercicios/hora' : 'Páginas/hora'}</th>${P.DIFFS.map(d => `<th class="n">${P.DIFF_LABEL[d]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p class="hint" style="margin:8px 0 0">En negrita, lo medido; el resto es una estimación proporcional (acotada entre ⅓ y 3 veces el estándar). No toca lo que hayas puesto a mano.</p></div>
    ${state.calibrations.filter(c => c.subjectId === res.subjectId && c.unit === res.unit).length === 1 ? '<p class="hint">Una sola medición puede variar bastante (el día, la parte del temario…). Repítela otro día con otra parte: se promedian y la estimación gana fiabilidad.</p>' : ''}
    <dl class="kv" style="margin-top:12px"><dt>Horas pendientes antes</dt><dd>${fmtH(before, 1)}</dd><dt>Ahora</dt><dd><b>${fmtH(after, 1)}</b> (${after <= before ? '−' : '+'}${fmtH(Math.abs(after - before), 1)})</dd></dl>
    ${res.unit === 'pages' && state.topics.some(t => Number(t.exercises) > 0 && S.examOf(state, t.examId)?.subjectId === res.subjectId) ? '<p class="hint">Los ejercicios se miden aparte: cuando hagas ejercicios de esta asignatura, puedes repetir la medición eligiendo «Ejercicios prácticos».</p>' : ''}
    <div class="actions"><button class="btn sec" data-act="calib-undo" data-id="${res.id}">Deshacer</button><button class="btn" data-act="close">Perfecto</button></div>`);
}

/* -------------------------------------------------------------- AGENDA */
const agendaSeg = () => `<div class="seg big" role="group"><button data-act="agenda" data-v="semana" aria-pressed="${ui.agenda !== 'mes'}">Semana</button><button data-act="agenda" data-v="mes" aria-pressed="${ui.agenda === 'mes'}">Mes</button></div>`;

function weekStart(offset) { const d = P.toDay(today); return d - P.weekday(d) + offset * 7; }
function viewSemana() {
  const ws = weekStart(ui.weekOffset);
  const dates = Array.from({ length: 7 }, (_, i) => P.fromDay(ws + i));
  setTop('Agenda', { actions: `<button class="icon-btn" data-act="wk" data-d="-1" aria-label="Semana anterior">${chev(-1)}</button><button class="icon-btn" data-act="wk" data-d="1" aria-label="Semana siguiente">${chev(1)}</button>` });
  const inp = S.engineInput(state, today);
  const cols = dates.map(d => {
    const tasks = tasksOn(d);
    const logs = d <= today ? state.log.filter(l => l.date === d && l.status !== 'skipped') : [];
    const by = new Map();
    for (const t of tasks) by.set(t.color, (by.get(t.color) || 0) + t.minutes);
    for (const l of logs) by.set(l.color, (by.get(l.color) || 0) + (l.minutes || 0));
    const total = [...by.values()].reduce((s, m) => s + m, 0);
    return { d, by, total, cap: P.dayHours(inp, d) * 60, free: state.availability.overrides[d]?.free, exams: S.activeExams(state).filter(e => e.date === d) };
  });
  const scale = Math.max(60, ...cols.map(c => Math.max(c.total, c.cap)));
  const sum = cols.reduce((s, c) => s + c.total, 0);
  let h = `<h1 class="lt">Agenda</h1><p class="lsub">${dshort(dates[0])} – ${dshort(dates[6])}${ui.weekOffset === 0 ? ' · esta semana' : ''} · ${fmtMin(sum)} de estudio</p>${agendaSeg()}`;
  h += statusCard(state.plan, { compact: true });
  h += `<div class="card" style="margin-top:12px;padding:10px 6px"><div class="week">${cols.map((c, i) => `
    <button class="wcol${c.d === today ? ' today' : ''}${c.free ? ' free' : ''}" data-act="day" data-date="${c.d}" aria-label="${dlong(c.d)}: ${fmtMin(c.total)}">
      ${c.exams.map(e => `<span class="exm" style="--c:${subjOf(e.subjectId).color}">${esc(subjOf(e.subjectId).name.slice(0, 6))}</span>`).join('')}
      <div class="wstack">${[...c.by.entries()].map(([col, m]) => `<i style="height:${m / scale * 100}%;background:${esc(col)}"></i>`).join('')}${c.cap > 0 ? `<span class="capline" style="bottom:${c.cap / scale * 100}%"></span>` : ''}</div>
      <b>${c.total ? num(c.total / 60, 1) : '–'}</b><small>${DSHORT[i]} ${parts(c.d)[2]}</small>
    </button>`).join('')}</div>
    <div class="legend">${legend()}<span><i class="swatch" style="border:2px dashed var(--mut);background:none;height:0;width:14px"></i>disponible</span></div></div>`;
  h += `<h2 class="sh">Día a día</h2><div class="list">${cols.map(c => `<button class="row" data-act="day" data-date="${c.d}"><span class="rl"><span>${cap1(dlong(c.d))}</span><small>${c.free ? 'Día libre' : c.total ? [...new Set(tasksOn(c.d).map(t => t.subject))].join(', ') || 'Hecho' : 'Sin tareas'}</small></span><span class="rv">${c.total ? fmtMin(c.total) : ''}</span><span class="chev">${chev(1)}</span></button>`).join('')}</div>`;
  return h;
}
function legend() {
  return S.activeExams(state).map(e => subjOf(e.subjectId)).filter((s, i, a) => a.indexOf(s) === i).map(s => `<span><i class="swatch" style="background:${esc(s.color)}"></i>${esc(s.name)}</span>`).join('');
}

function viewMes() {
  const [y0, m0] = parts(today);
  const mi = (m0 - 1) + ui.monthOffset;
  const y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const f = P.toDay(first);
  const start = f - P.weekday(f);
  setTop('Agenda', { actions: `<button class="icon-btn" data-act="mo" data-d="-1" aria-label="Mes anterior">${chev(-1)}</button><button class="icon-btn" data-act="mo" data-d="1" aria-label="Mes siguiente">${chev(1)}</button>` });
  const exams = S.activeExams(state);
  const est = new Map((state.plan?.estimates || []).map(e => [e.examId, e]));
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const dd = start + i, d = P.fromDay(dd);
    const out = parts(d)[1] !== m + 1;
    if (i >= 35 && out) break;
    const tasks = tasksOn(d);
    const logs = d <= today ? state.log.filter(l => l.date === d && l.status !== 'skipped') : [];
    const cols = [...new Set([...tasks.map(t => t.color), ...logs.map(l => l.color)])];
    const mins = tasks.reduce((s, t) => s + t.minutes, 0) + logs.reduce((s, l) => s + (l.minutes || 0), 0);
    const ex = exams.find(e => e.date === d);
    const win = exams.find(e => { const es = est.get(e.id); return es && d >= es.windowStart && d < e.date; });
    const free = state.availability.overrides[d]?.free;
    const cls = ['mday', out && 'out', d < today && 'past', d === today && 'today', ex && 'exam', win && !ex && 'window', free && 'free'].filter(Boolean).join(' ');
    const sc = ex ? subjOf(ex.subjectId).color : win ? subjOf(win.subjectId).color + '33' : '';
    cells += `<button class="${cls}" data-act="day" data-date="${d}" style="${ex ? `--c:${sc}` : win ? `--wc:${sc}` : ''}" aria-label="${dlong(d)}${ex ? ', examen de ' + esc(subjOf(ex.subjectId).name) : ''}${free ? ', día libre' : ''}">
      <span class="dn">${parts(d)[2]}</span>
      ${ex ? `<span class="ex">${esc(subjOf(ex.subjectId).name.slice(0, 7))}</span>` : `<span class="dots">${cols.slice(0, 4).map(c => `<i style="--c:${esc(c)}"></i>`).join('')}</span>`}
      ${mins && !ex ? `<span class="mh">${num(mins / 60, 1)} h</span>` : ''}
    </button>`;
  }
  let h = `<h1 class="lt">${cap1(MONTHS[m])}</h1><p class="lsub">${y}${ui.monthOffset ? ` · <button class="txt-btn" style="min-height:0;padding:0" data-act="mo0">Volver a hoy</button>` : ''}</p>${agendaSeg()}`;
  h += `<div class="mhead">${DSHORT.map(d => `<span>${d}</span>`).join('')}</div><div class="month">${cells}</div>`;
  h += `<div class="legend">${legend()}</div><p class="hint">Borde de color: examen. Fondo tintado: ventana de repaso final. Tachado: día libre. Toca un día para ver sus tareas o marcarlo libre.</p>`;
  return h;
}

/* ------------------------------------------------------------ PROGRESO */
function heatLevel(min) {
  if (!min) return 0;
  const [a, b, c] = state.settings.heat;
  const h = min / 60;
  return h >= c ? 4 : h >= b ? 3 : h >= a ? 2 : 1;
}
function heatLegend() {
  const [a, b, c] = state.settings.heat;
  const lab = ['0', `< ${num(a, 1)} h`, `${num(a, 1)}–${num(b, 1)} h`, `${num(b, 1)}–${num(c, 1)} h`, `≥ ${num(c, 1)} h`];
  return `<div class="hlegend">${lab.map((l, i) => `<span><i class="hc l${i}"></i>${l}</span>`).join('')}</div>`;
}

function heatStats(mins, from, to) {
  let total = 0, days = 0, best = 0;
  for (const [d, m] of mins) if (d >= from && d <= to) { total += m; days++; best = Math.max(best, m); }
  return { total, days, best, avg: days ? total / days : 0 };
}
function streak(mins) {
  let n = 0, d = P.toDay(today);
  if (!mins.get(today)) d--; // hoy aún puede llegar
  while (mins.get(P.fromDay(d))) { n++; d--; }
  return n;
}

function heatMonth(mins, y, m) {
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const f = P.toDay(first);
  const start = f - P.weekday(f);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = P.fromDay(start + i);
    const out = parts(d)[1] !== m + 1;
    if (i >= 35 && out) break;
    const v = out ? 0 : mins.get(d) || 0;
    cells += out ? '<span class="hd out"></span>' : `<button class="hd l${heatLevel(v)}${d === today ? ' now' : ''}" data-act="day" data-date="${d}" data-tip="${esc(dmed(d))}: ${v ? fmtMin(v) : 'sin estudio'}"><span>${parts(d)[2]}</span>${v ? `<small>${num(v / 60, 1)}</small>` : ''}</button>`;
  }
  return `<div class="mhead">${DSHORT.map(d => `<span>${d}</span>`).join('')}</div><div class="hmonth">${cells}</div>`;
}

function heatYear(mins, y) {
  let h = '<div class="hyear">';
  for (let m = 0; m < 12; m++) {
    const f = P.toDay(`${y}-${String(m + 1).padStart(2, '0')}-01`);
    const start = f - P.weekday(f);
    let cells = '';
    let tot = 0;
    for (let i = 0; i < 42; i++) {
      const d = P.fromDay(start + i);
      const out = parts(d)[1] !== m + 1;
      if (i >= 35 && out) break;
      const v = out ? 0 : mins.get(d) || 0;
      tot += v;
      cells += out ? '<i class="out"></i>' : `<i class="hc l${heatLevel(v)}${d === today ? ' now' : ''}" data-tip="${esc(dmed(d))}: ${v ? fmtMin(v) : 'sin estudio'}"></i>`;
    }
    h += `<button class="ymon" data-act="heat-month" data-y="${y}" data-m="${m}"><b>${cap1(MSHORT[m])}</b><small>${tot ? fmtH(tot, 0) : ''}</small><span class="ygrid">${cells}</span></button>`;
  }
  return h + '</div>';
}

function heatLife(mins) {
  const dates = [...mins.keys()].sort();
  const y0 = dates.length ? parts(dates[0])[0] : parts(today)[0];
  const y1 = parts(today)[0];
  let h = '';
  for (let y = y1; y >= y0; y--) {
    const f = P.toDay(`${y}-01-01`);
    const start = f - P.weekday(f);
    const end = P.toDay(`${y}-12-31`);
    let cols = '';
    let tot = 0;
    for (let w = start; w <= end; w += 7) {
      let col = '';
      for (let k = 0; k < 7; k++) {
        const dd = w + k, d = P.fromDay(dd);
        if (dd < f || dd > end) { col += '<i class="out"></i>'; continue; }
        const v = mins.get(d) || 0; tot += v;
        col += `<i class="hc l${heatLevel(v)}${d === today ? ' now' : ''}" data-tip="${esc(dmed(d))} ${y}: ${v ? fmtMin(v) : 'sin estudio'}"></i>`;
      }
      cols += `<span>${col}</span>`;
    }
    h += `<div class="lyear"><div class="lyh"><b>${y}</b><small>${fmtH(tot, 0)}</small></div><div class="lgrid">${cols}</div></div>`;
  }
  return h;
}

const PROG_TABS = [['horas', 'Horas'], ['memoria', 'Memoria'], ['stats', 'Números'], ['jardin', 'Jardín'], ['cromos', 'Cromos']];
function viewProgreso() {
  setTop('Progreso');
  let h = `<h1 class="lt">Progreso</h1><p class="lsub">Tus horas, lo que recuerdas, tus números, tus plantas y tus cromos</p>
    <div class="seg big ptabs" role="group">${PROG_TABS.map(([k, l]) => `<button data-act="prog" data-v="${k}" aria-pressed="${ui.prog === k}">${l}</button>`).join('')}</div>`;
  if (ui.prog === 'memoria') return h + memorySection();
  if (ui.prog === 'stats') return h + statsSection();
  if (ui.prog === 'jardin') return h + gardenSection();
  if (ui.prog === 'cromos') return h + albumSection();
  return h + hoursSection();
}

function hoursSection() {
  const mins = S.minutesByDay(state);
  const [y0, m0] = parts(today);
  let h = '';
  // ---- horas de estudio
  const seg = `<div class="seg" role="group">${[['mes', 'Mes'], ['año', 'Año'], ['siempre', 'Siempre']].map(([k, l]) => `<button data-act="heat" data-v="${k}" aria-pressed="${ui.heat === k}">${l}</button>`).join('')}</div>`;
  let title = '', body = '', from = '0000', to = '9999';
  if (ui.heat === 'mes') {
    const mi = (m0 - 1) + ui.heatOffset;
    const y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
    title = `${cap1(MONTHS[m])} ${y}`;
    from = `${y}-${String(m + 1).padStart(2, '0')}-01`; to = `${y}-${String(m + 1).padStart(2, '0')}-31`;
    body = heatMonth(mins, y, m);
  } else if (ui.heat === 'año') {
    const y = y0 + ui.heatOffset;
    title = String(y); from = `${y}-01-01`; to = `${y}-12-31`;
    body = heatYear(mins, y);
  } else { title = 'Desde el principio'; body = heatLife(mins); }
  const st = heatStats(mins, from, to);
  const nav = ui.heat !== 'siempre' ? `<span class="row-gap"><button class="icon-btn" data-act="heat-nav" data-d="-1" aria-label="Anterior">${chev(-1)}</button><button class="icon-btn" data-act="heat-nav" data-d="1" aria-label="Siguiente">${chev(1)}</button></span>` : '';
  h += `<h2 class="sh">Horas de estudio</h2>${seg}
    <div class="card heat" style="margin-top:10px"><div class="hhead"><b>${title}</b>${nav}</div>
    <div class="stats"><span><b>${fmtH(st.total, st.total >= 600 ? 0 : 1)}</b>en total</span><span><b>${st.days}</b>días</span><span><b>${fmtH(st.avg, 1)}</b>media/día</span><span><b>${streak(mins)}</b>racha</span></div>
    ${body}${heatLegend()}<p class="tipline" aria-live="polite"></p></div>
    <p class="hint">Cuenta el tiempo registrado (tareas hechas y sesiones libres). La intensidad sube a partir de ${state.settings.heat.map(x => num(x, 1) + ' h').join(', ')}; los umbrales se cambian en Ajustes.</p>`;
  return h;
}

/* ------------------------------------------------------- estadísticas */
const ACT_NAMES = { p1: 'Comprensión', p2: 'Esquemas', p3: 'Memorizar', p5: 'Ejercicios', rev: 'Repasos', directed: 'Repaso dirigido', sim: 'Simulacros', errors: 'Errores', free: 'Sesión libre' };
function statsRange() {
  const T = P.toDay(today), o = ui.statsOffset;
  const [y0, m0] = parts(today);
  if (ui.stats === 'semana') {
    const a = T - P.weekday(T) + o * 7;
    return { from: P.fromDay(a), to: P.fromDay(a + 6), title: o === 0 ? 'Esta semana' : `${dshort(P.fromDay(a))} – ${dshort(P.fromDay(a + 6))}`, prev: { from: P.fromDay(a - 7), to: P.fromDay(a - 1) }, word: 'la semana anterior' };
  }
  if (ui.stats === 'mes') {
    const mi = m0 - 1 + o, y = y0 + Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
    const from = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const to = P.fromDay(P.toDay(m === 11 ? `${y + 1}-01-01` : `${y}-${String(m + 2).padStart(2, '0')}-01`) - 1);
    const pm = (m + 11) % 12, py = m === 0 ? y - 1 : y;
    return { from, to, title: `${cap1(MONTHS[m])} ${y}`, prev: { from: `${py}-${String(pm + 1).padStart(2, '0')}-01`, to: P.fromDay(P.toDay(from) - 1) }, word: 'el mes anterior' };
  }
  if (ui.stats === 'año') { const y = y0 + o; return { from: `${y}-01-01`, to: `${y}-12-31`, title: String(y), prev: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }, word: 'el año anterior' }; }
  return { from: '0000-01-01', to: '9999-12-31', title: 'Desde el principio', prev: null };
}

/** Barras horizontales con etiqueta directa (nombre a la izquierda, valor al final). */
function hbars(rows, { color = null, max = null } = {}) {
  max = max || Math.max(1, ...rows.map(r => r.v));
  return `<div class="hbars">${rows.map(r => `<div class="hb" data-tip="${esc(r.tip || `${r.label}: ${fmtMin(r.v)}`)}"><span class="hbl">${r.dot ? `<i class="swatch" style="background:${esc(r.dot)}"></i>` : ''}${esc(r.label)}</span><span class="hbt"><i style="width:${Math.max(1.5, r.v / max * 100)}%;background:${esc(r.dot || color || 'var(--h3)')}"></i></span><b class="hbv">${r.text ?? fmtH(r.v, 1)}</b></div>`).join('')}</div>`;
}

function statsSection() {
  const rg = statsRange();
  const st = S.statsFor(state, rg.from, rg.to);
  // si el periodo está en curso, se compara con el mismo tramo del anterior (p. ej. del 1 al 17)
  const running = rg.prev && rg.from <= today && rg.to >= today;
  if (running) rg.prev.to = P.fromDay(Math.min(P.toDay(rg.prev.to), P.toDay(rg.prev.from) + daysBetween(rg.from, today)));
  const prev = rg.prev ? S.statsFor(state, rg.prev.from, rg.prev.to) : null;
  const seg = `<div class="seg" role="group">${[['semana', 'Semana'], ['mes', 'Mes'], ['año', 'Año'], ['todo', 'Todo']].map(([k, l]) => `<button data-act="stats" data-v="${k}" aria-pressed="${ui.stats === k}">${l}</button>`).join('')}</div>`;
  const nav = ui.stats !== 'todo' ? `<span class="row-gap"><button class="icon-btn" data-act="stats-nav" data-d="-1" aria-label="Anterior">${chev(-1)}</button><button class="icon-btn" data-act="stats-nav" data-d="1" aria-label="Siguiente"${ui.statsOffset >= 0 ? ' disabled' : ''}>${chev(1)}</button></span>` : '';
  let h = `<div style="margin-top:12px">${seg}</div><div class="hhead" style="margin:12px 4px 0"><b style="font-size:20px">${rg.title}</b>${nav}</div>`;
  if (!st.sessions) return h + `<div class="card empty" style="margin-top:10px"><b>Sin registros en este periodo</b>Las estadísticas salen de las tareas que marcas como hechas y de tus sesiones libres.</div>`;
  const delta = prev && prev.total ? st.total - prev.total : null;
  h += `<div class="tiles">
    <div class="tile"><small>Horas</small><b>${fmtH(st.total, st.total >= 600 ? 0 : 1)}</b>${delta != null ? `<span class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${fmtH(Math.abs(delta), 1)} vs ${running ? 'el mismo tramo de ' : ''}${rg.word}</span>` : ''}</div>
    <div class="tile"><small>Días con estudio</small><b>${st.days}</b></div>
    <div class="tile"><small>Sesiones</small><b>${st.sessions}</b></div>
    <div class="tile"><small>Media por sesión</small><b>${fmtMin(st.avgSession)}</b></div>
  </div>`;
  h += `<div class="card"><b class="ct">Horas por asignatura</b>${hbars(st.bySubject.map(r => { const sj = r.subjectId ? subjOf(r.subjectId) : { name: 'Sin asignatura', color: '#a09a8c' }; return { label: sj.name, v: r.minutes, dot: sj.color, tip: `${sj.name}: ${fmtMin(r.minutes)} (${Math.round(r.minutes / st.total * 100)} %)${r.understanding ? ` · entendimiento medio ${num(r.understanding, 1)}/5` : ''}` }; }))}<p class="tipline" aria-live="polite"></p></div>`;
  h += `<div class="card"><b class="ct">En qué se fue el tiempo</b>${hbars(st.byAct.map(r => ({ label: ACT_NAMES[r.k] || r.k, v: r.minutes, tip: `${ACT_NAMES[r.k] || r.k}: ${fmtMin(r.minutes)} (${Math.round(r.minutes / st.total * 100)} %)` })))}<p class="tipline" aria-live="polite"></p></div>`;
  const wmax = Math.max(1, ...st.byWeekday);
  h += `<div class="card"><b class="ct">Por día de la semana</b><div class="cols">${st.byWeekday.map((m, i) => `<div class="col" data-tip="${cap1(DAYS[i])}: ${fmtMin(m)} en total"><b>${m ? num(m / 60, m >= 600 ? 0 : 1) : ''}</b><span><i style="height:${m ? Math.max(3, m / wmax * 100) : 0}%"></i></span><small>${DSHORT[i]}</small></div>`).join('')}</div><p class="tipline" aria-live="polite">Horas totales de cada día de la semana en el periodo.</p></div>`;
  const ss = st.status, planned = ss.done + ss.partial + ss.skipped;
  h += `<div class="card"><b class="ct">Cumplimiento de la agenda</b>${planned ? `<div class="tiles in">
      <div class="tile"><small>Hechas</small><b>${ss.done}</b></div><div class="tile"><small>En parte</small><b>${ss.partial}</b></div><div class="tile"><small>Saltadas</small><b>${ss.skipped}</b></div><div class="tile"><small>Sesiones libres</small><b>${ss.free}</b></div></div>
      <p class="mut" style="font-size:14px;margin-top:8px">${Math.round((ss.done + ss.partial * 0.5) / planned * 100)} % de las tareas de la agenda hechas (las parciales cuentan la mitad).</p>` : '<p class="mut" style="font-size:15px">Aún no hay tareas de la agenda registradas en este periodo.</p>'}</div>`;
  const und = st.bySubject.filter(r => r.understanding);
  if (und.length) h += `<div class="card"><b class="ct">Entendimiento medio (1–5)</b>${hbars(und.map(r => { const sj = subjOf(r.subjectId); return { label: sj.name, v: r.understanding, dot: sj.color, text: num(r.understanding, 1), tip: `${sj.name}: ${num(r.understanding, 1)} sobre 5 en tus valoraciones` }; }), { max: 5 })}<p class="tipline" aria-live="polite"></p></div>`;
  h += `<p class="hint">Todo sale de tu registro en este dispositivo. Toca una barra para ver el detalle.</p>`;
  return h;
}

/* ------------------------------------------------------------- jardín */
function plantData(e, es) {
  const done = state.log.filter(l => l.examId === e.id && l.status !== 'skipped').reduce((t, l) => t + (l.minutes || 0), 0);
  const left = e.status === 'archived' ? 0 : es ? es.work : 0;
  const frac = done + left > 0 ? done / (done + left) : 0;
  const last = S.lastStudy(state, e.id);
  const since = last ? daysBetween(last, today) : null;
  const sp = G.speciesOf(e.id);
  const stage = G.stageOf(frac);
  const thirst = e.status === 'archived' ? 'fresh' : G.thirstOf(since);
  const drops = new Set(state.log.filter(l => l.examId === e.id && l.status !== 'skipped' && l.minutes > 0 && l.date > P.addDays(today, -7)).map(l => l.date)).size;
  return { done, frac, since, sp, stage, thirst, drops, today: state.log.some(l => l.examId === e.id && l.date === today && l.status !== 'skipped' && l.minutes > 0) };
}
const THIRST_TEXT = { seed: 'Recién plantada: riégala con tu primera sesión', fresh: 'Bien regada', thirsty: 'Tiene sed', wilted: 'Mustia: lleva días sin estudio' };

function plantCard(e, es) {
  const d = plantData(e, es), s = subjOf(e.subjectId);
  return `<div class="card plantcard" style="--c:${esc(s.color)}">${G.plantSVG({ species: d.sp.k, stage: d.stage, state: d.thirst, pot: s.color, size: 84, label: `${d.sp.name}, ${G.STAGES[d.stage]}` })}
    <div><b>${d.sp.name} · ${G.STAGES[d.stage]}</b><p class="mut" style="font-size:14px">${Math.round(d.frac * 100)} % del trabajo hecho · ${THIRST_TEXT[d.thirst]}${d.since != null ? ` (última sesión ${d.since === 0 ? 'hoy' : d.since === 1 ? 'ayer' : `hace ${d.since} días`})` : ''}</p>
    <p class="drops" aria-label="${d.drops} días regada en la última semana">${'💧'.repeat(d.drops)}${'<i>·</i>'.repeat(7 - d.drops)}</p>
    ${e.status !== 'archived' ? `<button class="btn small" data-act="water" data-id="${e.id}">${d.today ? 'Regada hoy ✓' : '💧 Regar'}</button>` : ''}</div></div>`;
}

function gardenSection() {
  const est = new Map((state.plan?.estimates || []).map(x => [x.examId, x]));
  const act = S.activeExams(state).sort((a, b) => a.date.localeCompare(b.date));
  const arch = state.exams.filter(e => e.status === 'archived');
  let h = `<p class="mut" style="font-size:15px;margin:12px 4px 0">Cada examen es una planta. Crece con el trabajo que haces y se mustia si pasas 4 días sin estudiar esa asignatura. Se riega estudiando 💧.</p>`;
  if (!act.length && !arch.length) return h + `<div class="card empty" style="margin-top:12px"><b>Aún no hay plantas</b>Crea un examen y aparecerá su semilla.</div>`;
  h += `<div class="garden">${act.map(e => {
    const d = plantData(e, est.get(e.id)), s = subjOf(e.subjectId);
    return `<button class="pot ${d.thirst}" data-act="water" data-id="${e.id}" style="--c:${esc(s.color)}">${G.plantSVG({ species: d.sp.k, stage: d.stage, state: d.thirst, pot: s.color, size: 96, label: `${s.name}: ${d.sp.name}, ${G.STAGES[d.stage]}` })}
      <b>${esc(s.name)}</b><small>${G.STAGES[d.stage]} · ${Math.round(d.frac * 100)} %</small><small class="th">${d.today ? 'Regada hoy 💧' : d.thirst === 'wilted' ? 'Mustia 🥀' : d.thirst === 'thirsty' ? 'Tiene sed' : d.thirst === 'seed' ? 'Sin regar aún' : 'Bien'}</small></button>`;
  }).join('')}</div>`;
  if (arch.length) h += `<h2 class="sh">Invernadero <span>${arch.length}</span></h2><div class="garden small">${arch.map(e => {
    const d = plantData(e, null), s = subjOf(e.subjectId);
    return `<button class="pot" data-act="open-exam" data-id="${e.id}" style="--c:${esc(s.color)}">${G.plantSVG({ species: d.sp.k, stage: d.stage, state: 'fresh', pot: s.color, size: 72, label: `${s.name}: ${d.sp.name}` })}<b>${esc(s.name)}</b><small>${dmed(e.date)}${e.result?.grade != null ? ` · ${num(e.result.grade, 1)}` : ''}</small></button>`;
  }).join('')}</div>`;
  h += `<p class="hint">La etapa sale de la fracción de horas hechas sobre hechas + pendientes. Las gotas son los días con estudio de la última semana.</p>`;
  return h;
}

function waterPlant(examId) {
  const e = S.examOf(state, examId); if (!e) return;
  const s = subjOf(e.subjectId);
  const d = plantData(e, (state.plan?.estimates || []).find(x => x.examId === e.id));
  if (d.today) { toast(`${d.sp.name} de ${s.name} ya está regada hoy 💧 ¡Bien!`); return; }
  ui.free = { mode: 'pomodoro', examId: e.id, topicId: '', phase: '' };
  freeStartSheet();
  toast(`Para regar ${d.thirst === 'wilted' ? 'y revivir ' : ''}tu ${d.sp.name.toLowerCase()}, estudia un pomodoro de ${s.name}`);
}

/** Retención actual de cada tema estudiado, agrupada por asignatura. */
function retentionData() {
  const inp = S.engineInput(state, today);
  const T = P.toDay(today);
  const out = [];
  for (const e of state.exams.filter(e => e.status !== 'archived')) {
    const rows = S.topicsOf(state, e.id).map(t => ({ t, ret: P.topicRetention(t, e, inp.events, inp.assessments, T) }));
    out.push({ e, s: subjOf(e.subjectId), rows });
  }
  return out;
}
const pct = r => `${Math.round(r * 100)} %`;
const retClass = r => (r >= 0.8 ? 'good' : r >= P.RETENTION.reviewAt ? 'mid' : 'low');

function memorySection() {
  const data = retentionData();
  const studied = data.flatMap(g => g.rows.filter(r => r.ret).map(r => ({ ...r, e: g.e, s: g.s })));
  let h = `<h2 class="sh">Curva del olvido</h2>`;
  if (!studied.length) {
    return h + `<div class="card empty"><b>Aún no hay curvas</b>Aparecen cuando registras sesiones de un tema (tareas hechas o sesiones libres con tema). Al terminar cada una, valora cuánto lo entendiste: las curvas y los repasos se adaptan a eso.</div>`;
  }
  const due = studied.filter(r => r.ret.R < P.RETENTION.reviewAt).sort((a, b) => a.ret.R - b.ret.R);
  h += `<div class="card"><b class="ct">Para repasar ya</b>${due.length ? `<div class="rlist">${due.slice(0, 8).map(r => retRow(r)).join('')}</div>` : `<p class="mut" style="font-size:15px;margin-top:4px">Ningún tema por debajo del ${pct(P.RETENTION.reviewAt)} estimado. 👏</p>`}</div>`;
  for (const g of data) {
    const rows = g.rows.filter(r => r.ret);
    if (!rows.length) continue;
    const w = rows.reduce((s, r) => s + Math.max(1, Number(r.t.amount) || 0), 0);
    const avg = rows.reduce((s, r) => s + r.ret.R * Math.max(1, Number(r.t.amount) || 0), 0) / w;
    const never = g.rows.length - rows.length;
    h += `<div class="card subjmem" style="--c:${esc(g.s.color)}"><div class="smh"><b>${esc(g.s.name)}</b><span class="rchip ${retClass(avg)}">${pct(avg)}</span></div>
      <p class="mut" style="font-size:13px">Media ponderada por extensión · examen el ${dmed(g.e.date)}${never ? ` · ${never} tema${never > 1 ? 's' : ''} sin estudiar` : ''}</p>
      ${subjectChart(g)}
      <div class="rlist">${rows.slice().sort((a, b) => a.ret.R - b.ret.R).map(r => retRow({ ...r, e: g.e, s: g.s }, false)).join('')}</div></div>`;
  }
  h += `<p class="hint">Modelo aproximado con la curva de potencia de FSRS v4, R = 1 / (1 + t / 9S), donde S son los días hasta bajar al 90 %. La estabilidad crece con cada repaso espaciado y depende de la dificultad, la extensión, tu entendimiento y tus tests. No está validado con tus datos: úsalo para decidir qué repasar, no como un porcentaje exacto. Por debajo del ${pct(P.RETENTION.reviewAt)} conviene repasar.</p>`;
  return h;
}

function retRow(r, showSubject = true) {
  const R = r.ret.R;
  return `<button class="rrow" data-act="topic" data-id="${r.t.id}"><span class="rl"><span>${esc(r.t.name)}</span><small>${showSubject ? esc(r.s.name) + ' · ' : ''}hace ${r.ret.days} día${r.ret.days === 1 ? '' : 's'} · ${R < P.RETENTION.reviewAt ? 'toca repasar' : `repasar hacia el ${dmed(r.ret.nextDue)}`}</small></span>
    <span class="rbar"><i class="${retClass(R)}" style="width:${Math.round(R * 100)}%"></i></span><b class="rv">${pct(R)}</b></button>`;
}

/** Gráfico de línea: retención media de la asignatura en los últimos 30 días y proyección a 14. */
function subjectChart(g) {
  const T = P.toDay(today);
  const a = T - 30, b = Math.min(T + 14, Math.max(T + 3, P.toDay(g.e.date)));
  const series = [];
  for (let d = a; d <= b; d++) {
    let s = 0, w = 0;
    for (const r of g.rows) { if (!r.ret) continue; const v = P.retentionAt(r.ret, d); if (v == null) continue; const k = Math.max(1, Number(r.t.amount) || 0); s += v * k; w += k; }
    series.push(w ? s / w : null);
  }
  return lineChart(series, a, T, { color: g.s.color, exam: P.toDay(g.e.date), label: g.s.name });
}

function lineChart(series, a, T, { color, exam, label, marks = [] }) {
  const W = 320, H = 130, L = 30, R = 8, top = 8, bot = 22;
  const n = series.length;
  const x = i => L + (i / Math.max(1, n - 1)) * (W - L - R);
  const y = v => top + (1 - v) * (H - top - bot);
  const path = (from, to) => {
    let d = '', pen = false;
    for (let i = from; i <= to; i++) { const v = series[i]; if (v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }
    return d;
  };
  const ti = T - a;
  const ticks = [0, Math.round(ti / 2), ti, n - 1].filter((v, i, arr) => arr.indexOf(v) === i);
  const ex = exam != null && exam - a < n ? exam - a : null;
  const data = series.map((v, i) => (v == null ? '' : Math.round(v * 100))).join(',');
  return `<div class="chart" data-a="${a}" data-n="${n}" data-l="${L}" data-r="${R}" data-w="${W}" data-series="${data}" data-label="${esc(label)}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Retención de ${esc(label)}: ${data ? 'línea de 0 a 100 %' : ''}">
      ${[0, 0.5, 1].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 4}" y="${y(v) + 3.5}" class="axis" text-anchor="end">${v * 100}%</text>`).join('')}
      <line x1="${L}" x2="${W - R}" y1="${y(P.RETENTION.reviewAt)}" y2="${y(P.RETENTION.reviewAt)}" class="thr"/>
      <line x1="${x(ti)}" x2="${x(ti)}" y1="${top}" y2="${H - bot}" class="today"/>
      ${ex != null ? `<line x1="${x(ex)}" x2="${x(ex)}" y1="${top}" y2="${H - bot}" class="examl" style="stroke:${esc(color)}"/>` : ''}
      <path d="${path(0, ti)}" class="ln" style="stroke:${esc(color)}"/>
      <path d="${path(ti, n - 1)}" class="ln proj" style="stroke:${esc(color)}"/>
      ${marks.map(m => (m - a >= 0 && m - a < n && series[m - a] != null ? `<circle cx="${x(m - a)}" cy="${y(series[m - a])}" r="4" class="mk" style="fill:${esc(color)}"/>` : '')).join('')}
      ${ticks.map(i => `<text x="${x(i)}" y="${H - 6}" class="axis" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${i === ti ? 'hoy' : dshort(P.fromDay(a + i))}</text>`).join('')}
      <g class="cross" visibility="hidden"><line y1="${top}" y2="${H - bot}"/><circle r="4.5" style="fill:${esc(color)}"/></g>
    </svg><p class="tipline"> </p></div>`;
}

function onChartPointer(ev) {
  const tipEl = ev.target.closest?.('[data-tip]');
  if (tipEl) { const box = tipEl.closest('.card'); const tl = box?.querySelector('.tipline'); if (tl) tl.textContent = tipEl.dataset.tip; }
  const c = ev.target.closest?.('.chart');
  if (!c) return;
  const svg = c.querySelector('svg');
  const rect = svg.getBoundingClientRect();
  const W = Number(c.dataset.w), L = Number(c.dataset.l), R = Number(c.dataset.r), n = Number(c.dataset.n), a = Number(c.dataset.a);
  const px = (ev.clientX - rect.left) / rect.width * W;
  const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / (W - L - R) * (n - 1))));
  const vals = c.dataset.series.split(',');
  const v = vals[i];
  const g = c.querySelector('.cross');
  const tl = c.querySelector('.tipline');
  if (v === '' || v == null) { g.setAttribute('visibility', 'hidden'); tl.textContent = `${dmed(P.fromDay(a + i))}: sin datos`; return; }
  const x = L + i / Math.max(1, n - 1) * (W - L - R);
  const y = 8 + (1 - Number(v) / 100) * (130 - 8 - 22);
  g.setAttribute('visibility', 'visible');
  g.querySelector('line').setAttribute('x1', x); g.querySelector('line').setAttribute('x2', x);
  g.querySelector('circle').setAttribute('cx', x); g.querySelector('circle').setAttribute('cy', y);
  const d = a + i;
  tl.textContent = `${dmed(P.fromDay(d))}${d > P.toDay(today) ? ' (si no repasas)' : ''}: ${v} % estimado`;
}

/* ----------------------------------------------------------- EXÁMENES */
function viewExamenes() {
  setTop('Exámenes', { actions: `<button class="txt-btn" data-act="new-exam">+ Nuevo</button>` });
  const act = S.activeExams(state).sort((a, b) => a.date.localeCompare(b.date));
  const arch = state.exams.filter(e => e.status === 'archived').sort((a, b) => b.date.localeCompare(a.date));
  const est = new Map((state.plan?.estimates || []).map(e => [e.examId, e]));
  let h = `<h1 class="lt">Exámenes</h1><p class="lsub">${act.length ? `${act.length} pendiente${act.length > 1 ? 's' : ''}` : 'Ninguno pendiente'}</p>` + exTabs();
  if (!act.length) h += `<div class="card empty"><b>Sin exámenes</b>Crea el primero: asignatura, fecha y temas con sus páginas.<br><button class="btn" data-act="new-exam">Crear examen</button></div>`;
  else h += statusCard(state.plan) + '<div style="height:12px"></div>';
  for (const e of act) {
    const s = subjOf(e.subjectId), es = est.get(e.id);
    const done = state.log.filter(l => l.examId === e.id && l.status !== 'skipped').reduce((t, l) => t + (l.minutes || 0), 0);
    const left = es ? es.work : 0;
    const p = done + left > 0 ? Math.round(done / (done + left) * 100) : 0;
    const dl = daysBetween(today, e.date);
    h += `<button class="ecard" data-act="open-exam" data-id="${e.id}" style="--c:${esc(s.color)}">
      <span class="eblob"></span>
      <h3>${esc(s.name)}</h3>
      <p class="meta">${cap1(dlong(e.date))}${e.time ? ' · ' + esc(e.time) : ''} · ${dl > 1 ? `faltan ${dl} días` : dl === 1 ? 'mañana' : dl === 0 ? 'hoy' : 'ya pasó'}</p>
      <div class="nums"><span><b>${es ? fmtH(es.work, 0) : '–'}</b>pendientes</span><span><b>${es ? fmtH(es.margin, 0) : '–'}</b>margen</span><span><b>${p} %</b>hecho</span><span><b>${num(e.target, 1)}</b>objetivo</span></div>
      <div class="bar"><i style="width:${p}%;background:${esc(s.color)}"></i></div>
    </button>`;
  }
  if (arch.length) {
    h += `<h2 class="sh">Archivados</h2><div class="list">${arch.map(e => `<button class="row" data-act="open-exam" data-id="${e.id}"><i class="swatch" style="background:${esc(subjOf(e.subjectId).color)}"></i><span class="rl">${esc(subjOf(e.subjectId).name)}<small>${dmed(e.date)}${e.result?.grade != null ? ` · nota ${num(e.result.grade, 1)}` : ''}</small></span><span class="chev">${chev(1)}</span></button>`).join('')}</div>`;
  }
  return h;
}

/* --------------------------------------------------- ASIGNATURA / EXAMEN */
function hoursRows(es) {
  const rows = [];
  for (const f of [1, 2, 3, 5, 4, 6]) if (es.byPhase[f]) rows.push([P.PHASE_NAMES[f], es.byPhase[f]]);
  rows.push([`Repaso final (${es.simsLeft} simulacro${es.simsLeft === 1 ? '' : 's'})`, es.finalMin]);
  rows.push([`Margen ${Math.round(es.g.beta * 100)} %`, es.margin]);
  return rows;
}

function viewExamen() {
  const e = S.examOf(state, ui.examId);
  if (!e) { ui.view = 'examenes'; return viewExamenes(); }
  const s = subjOf(e.subjectId);
  const archived = e.status === 'archived';
  setTop(s.name, { back: true, actions: archived ? '' : `<button class="txt-btn" data-act="edit-exam" data-id="${e.id}">Editar</button>` });
  const es = (state.plan?.estimates || []).find(x => x.examId === e.id);
  const topics = S.topicsOf(state, e.id);
  let h = `<h1 class="lt"><i class="subjdot" style="background:${esc(s.color)}"></i>${esc(s.name)}</h1>
    <p class="lsub">${cap1(dlong(e.date))} · ${esc(P.EXAM_TYPES[e.type]?.label || e.type)}${e.type === 'mixto' ? ` (${Math.round((e.theoryShare ?? .5) * 100)} % teoría)` : ''} · objetivo ${num(e.target, 1)} · importancia ${e.importance}</p>`;
  if (!archived && e.date >= today) { const n = daysBetween(today, e.date); h += `<div class="cd-inline" style="--c:${esc(s.color)}"><b>${n === 0 ? '¡Hoy!' : n}</b><span>${n === 0 ? 'Es hoy: tú puedes.' : n === 1 ? 'día: el examen es mañana' : 'días para el examen'}</span></div>`; }
  h += `<button class="row nrow" data-act="open-notas" data-id="${e.subjectId}"><span class="rl">Notas de la asignatura<small>${(() => { const g = state.grades[e.subjectId]; if (!g) return 'Apunta tus notas y calcula la final'; const c = Gr.computeGrades(g); return c.finished ? `Nota final ${num(Gr.r2(c.final), 2)}` : c.provisional != null ? `Media de lo calificado ${num(Gr.r2(c.provisional), 2)}` : 'Sin notas todavía'; })()}</small></span><span class="chev">${chev(1)}</span></button>`;
  if (!archived && (e.startDate || e.finishDate)) h += `<p class="chips">${e.startDate ? `<span class="chip">Empiezo el ${dmed(e.startDate)}</span>` : ''}${e.finishDate ? `<span class="chip">Temario hasta el ${dmed(e.finishDate)}, luego solo repasos</span>` : ''}</p>`;
  if (!archived && e.date < today) {
    h += `<div class="card"><b>¿Cómo fue?</b>${e.reward ? `<p style="font-size:15px;margin-top:4px">🎁 Si llegas a tu ${num(e.target, 1)}: <b>${esc(e.reward)}</b></p>` : ''}<p class="mut" style="font-size:15px;margin-top:4px">Si quieres, apunta la nota. Al archivarlo, su tiempo se reparte entre los demás exámenes.</p>
      <div class="field"><span>Nota (opcional)</span><input class="inp" id="gradeIn" type="number" inputmode="decimal" min="0" max="10" step="0.1" placeholder="7,5"></div>
      <div class="actions"><button class="btn wide" data-act="archive" data-id="${e.id}">Archivar examen</button></div></div>`;
  }
  if (archived) {
    const sum = S.examSummary(state, e.id);
    h += `<div class="card"><dl class="kv">
      ${e.result?.grade != null ? `<dt>Nota</dt><dd><b>${num(e.result.grade, 1)}</b></dd>` : ''}
      <dt>Horas reales</dt><dd>${fmtH(sum.minutes, 1)}</dd>
      ${e.estimatedMinutes ? `<dt>Horas previstas al crearlo</dt><dd>${fmtH(e.estimatedMinutes, 1)}</dd>` : ''}
      ${[1, 2, 3, 5].filter(f => sum.byPhase[f]).map(f => `<dt>${P.PHASE_NAMES[f]}</dt><dd>${num(sum.byPhase[f].units / (sum.byPhase[f].minutes / 60), 1)} ${f === 5 || topics[0]?.unit === 'exercises' ? 'ejerc.' : 'pág'}/h</dd>`).join('')}
    </dl></div>
    <div class="actions"><button class="btn sec" data-act="unarchive" data-id="${e.id}">Reactivar</button><button class="btn danger" data-act="delete-exam" data-id="${e.id}">Eliminar</button></div>`;
    return h;
  }
  h += plantCard(e, es);
  if (es) {
    h += `<h2 class="sh">Horas pendientes <span>${fmtH(es.total, 1)}</span></h2><div class="card"><table class="tbl"><tbody>${hoursRows(es).map(([k, v]) => `<tr><td>${k}</td><td class="n">${fmtH(v, 1)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="n">${fmtH(es.total, 1)}</td></tr></tfoot></table>
      <p class="hint" style="margin:10px 0 0">Temario hasta el ${dmed(P.addDays(es.phaseDeadline, -1))}. Ventana de repaso final desde el ${dmed(es.windowStart)}. ${es.g.n} repaso${es.g.n > 1 ? 's' : ''} espaciado${es.g.n > 1 ? 's' : ''} por tema (± importancia), dominio mínimo ${Math.round(es.g.minMastery * 100)} %.</p></div>`;
    if (e.applied?.length) h += `<p class="hint">Alternativas aplicadas: ${e.applied.map(esc).join(' · ')}</p>`;
  }
  h += `<h2 class="sh">Calendario por tema</h2><div class="card">${timeline(e, topics)}</div>`;
  const progress = state.progress;
  const T = P.toDay(today);
  const inp = S.engineInput(state, today);
  h += `<h2 class="sh">Temas <span>${topics.length}</span></h2>`;
  if (!topics.length) h += `<div class="card empty">Sin temas. <br><button class="btn small" data-act="edit-exam" data-id="${e.id}">Añadir temas</button></div>`;
  else h += `<div class="list">${topics.map(t => {
    const pr = progress[t.id] || {};
    const tp = P.topicPhases(t, e);
    const k = Number(t.initialPhase) || 0;
    const bars = tp.seq.map((f, i) => {
      const A = f >= 5 ? tp.ex : Number(t.amount) || 0;
      const base = i + 1 <= k ? A : i + 1 === k + 1 ? Number(t.initialProgress) || 0 : 0;
      const p = Math.min(1, (base + (Number(pr.units?.[f]) || 0)) / Math.max(1, A));
      return `<i class="pb ph${f}" style="--p:${p * 100}%" title="${P.PHASE_NAMES[f]}"></i>`;
    });
    if (tp.rev4 || tp.rev6) bars.push(`<i class="pb phrev" style="--p:${(pr.reviewsDone || 0) > 0 || k > tp.seq.length ? 100 : 0}%" title="Repasos"></i>`);
    const est2 = es?.topics.find(x => x.id === t.id);
    const mast = est2?.mastery?.count ? ` · dominio ${Math.round(est2.mastery.mastery * 100)} %` : '';
    const ret = P.topicRetention(t, e, inp.events, inp.assessments, T);
    return `<button class="row" data-act="topic" data-id="${t.id}"><span class="rl">${esc(t.name)}<small>${topicSize(t)} · ${P.DIFF_LABEL[t.difficulty || e.difficulty]} · imp. ${t.importance || 'media'}${mast}${ret ? ` · recuerdas ~${pct(ret.R)}` : ''}</small>
      <span class="pbars">${bars.join('')}</span><small class="phl">${tp.all.map(f => PH_SHORT[f]).join(' · ')}${tp.auto ? ' (auto)' : ''}</small></span><span class="chev">${chev(1)}</span></button>`;
  }).join('')}</div>`;
  h += `<div class="actions"><button class="btn" data-act="calib" data-id="${e.subjectId}">⏱ Calcular cuánto tardo</button><button class="btn sec" data-act="subject-speeds" data-id="${e.subjectId}">Velocidades de la asignatura</button><button class="btn sec" data-act="archive-ask" data-id="${e.id}">Archivar</button><button class="btn danger wide" data-act="delete-exam" data-id="${e.id}">Eliminar examen</button></div>`;
  return h;
}
const topicSize = t => [Number(t.amount) ? `${num(t.amount, 0)} ${unitWord(t.unit, t.amount)}` : '', Number(t.exercises) ? `${num(t.exercises, 0)} ejerc. prácticos` : ''].filter(Boolean).join(' + ') || 'sin cantidad';

function timeline(e, topics) {
  const tasks = state.plan?.tasks || [];
  const map = P.topicTimeline(tasks, e.id);
  const start = P.toDay(today), end = P.toDay(e.date);
  const span = Math.max(1, end - start + 1);
  const pos = d => ((P.toDay(d) - start) / span) * 100;
  const w = (a, b) => ((P.toDay(b) - P.toDay(a) + 1) / span) * 100;
  const width = Math.max(100, span * 9);
  const ticks = [];
  const step = span > 60 ? 14 : span > 21 ? 7 : span > 10 ? 3 : 1;
  for (let d = start; d <= end; d += step) ticks.push(d);
  const es = (state.plan?.estimates || []).find(x => x.examId === e.id);
  const used = new Set();
  const rows = topics.map(t => {
    const r = map.get(t.id) || {};
    let segs = '';
    for (const f of P.SEQ_PHASES) if (r[f]) { used.add(f); segs += `<i class="ph${f}" style="left:${pos(r[f].from)}%;width:${w(r[f].from, r[f].to)}%" title="${P.PHASE_NAMES[f]}: ${dshort(r[f].from)}–${dshort(r[f].to)}"></i>`; }
    if (r.rev) { used.add('rev'); for (const d of r.rev.dates) segs += `<b class="phrev" style="left:${pos(d) + 50 / span}%" title="Repaso ${dshort(d)}"></b>`; }
    if (r.final) segs += `<i class="phf" style="left:${pos(r.final.from)}%;width:${w(r.final.from, r.final.to)}%;opacity:.55" title="Repaso final"></i>`;
    return `<div class="tl-row"><span class="tl-name">${esc(t.name)}</span><div class="tl-track">${segs}</div></div>`;
  }).join('');
  const win = es ? `<i style="position:absolute;top:0;bottom:0;left:${pos(es.windowStart)}%;right:0;background:var(--acc2);opacity:.8;border-radius:6px"></i>` : '';
  const leg = [...P.SEQ_PHASES.filter(f => used.has(f)).map(f => `<span><i class="swatch ph${f}"></i>${PH_SHORT[f]}</span>`), used.has('rev') ? '<span><i class="swatch phrev" style="border-radius:6px"></i>Repasos</span>' : '', '<span><i class="swatch phf"></i>Repaso final</span>'];
  return `<div class="tl"><div class="tl-in" style="width:${width + 118}px">
    <div class="tl-axis"><div></div><div>${ticks.map(d => `<span style="left:${((d - start) / span) * 100}%">${dshort(P.fromDay(d))}</span>`).join('')}</div></div>
    ${rows || '<p class="mut">Sin temas</p>'}
    <div class="tl-row"><span class="tl-name">Repaso final</span><div class="tl-track">${win}${tasks.filter(t => t.examId === e.id && t.kind === 'sim').map(t => `<b class="phf" style="left:${pos(t.date) + 50 / span}%" title="Simulacro ${dshort(t.date)}"></b>`).join('')}</div></div>
  </div></div>
  <div class="legend">${leg.join('')}</div>`;
}

/* --------------------------------------------------------------- EDITOR */
function lastPhasesFor(subjectId) {
  const prev = state.exams.filter(e => e.subjectId === subjectId).sort((a, b) => b.date.localeCompare(a.date))[0];
  return prev && Array.isArray(prev.phases) && prev.phases.length ? prev.phases.slice() : null;
}

function newDraft(e) {
  if (e) {
    return {
      exam: { ...e, phases: Array.isArray(e.phases) && e.phases.length ? e.phases.slice() : null },
      subjectName: subjOf(e.subjectId).name, color: subjOf(e.subjectId).color, subjectId: e.subjectId,
      topics: S.topicsOf(state, e.id).map(t => ({ ...t })), paste: '', isNew: false
    };
  }
  return {
    exam: { id: null, date: P.addDays(today, 28), time: '', type: 'desarrollo', theoryShare: 0.5, target: 7, importance: 'media', difficulty: 'media', finalReviewDays: 5, dailyCapHours: null, eveExclusive: true, intenseDays: 1, eveOtherMin: 90, startDate: '', finishDate: '', phases: null },
    subjectId: null, subjectName: '', color: S.nextColor(state), topics: [], paste: '', isNew: true
  };
}

function phaseChips(sel, attrs, { inherit = null } = {}) {
  return `<div class="pchips">${P.PHASE_ORDER.map(f => {
    const on = sel.includes(f);
    return `<button type="button" class="pchip pc${f >= 4 && f !== 5 ? 'rev' : f}${on ? ' on' : ''}${inherit ? ' inh' : ''}" data-act="phase-toggle" data-f="${f}" ${attrs} aria-pressed="${on}">${PH_SHORT[f]}</button>`;
  }).join('')}</div>`;
}

function viewEditor() {
  const d = ui.editor;
  const e = d.exam;
  setTop(d.isNew ? 'Nuevo examen' : 'Editar examen', { back: true, actions: `<button class="txt-btn" data-act="save-exam">Guardar</button>` });
  const subjOpts = state.subjects.map(s => `<option value="${s.id}"${s.id === d.subjectId ? ' selected' : ''}>${esc(s.name)}</option>`).join('');
  const seg = (f, opts, val) => `<div class="seg" role="group">${opts.map(([k, l]) => `<button type="button" data-act="seg" data-f="${f}" data-v="${k}" aria-pressed="${String(val) === String(k)}">${l}</button>`).join('')}</div>`;
  let h = `<h1 class="lt">${d.isNew ? 'Nuevo examen' : 'Editar examen'}</h1><p class="lsub">Todo se puede cambiar después; cada cambio recalcula la agenda.</p>
  <div class="card">
    <label class="field" style="margin-top:0"><span>Asignatura</span>
      ${state.subjects.length ? `<select class="inp" data-f="subjectId"><option value="">Nueva asignatura…</option>${subjOpts}</select>` : ''}
    </label>
    ${!d.subjectId ? `<label class="field"><span>Nombre</span><input class="inp" data-f="subjectName" value="${esc(d.subjectName)}" placeholder="Biotecnología Vegetal" autocomplete="off"></label>
    <div class="field"><span>Color</span><div class="colors">${S.SUBJECT_COLORS.map(c => `<button type="button" data-act="color" data-v="${c}" style="background:${c}" aria-pressed="${c === d.color}" aria-label="color"></button>`).join('')}</div></div>` : ''}
    <div class="two"><label class="field"><span>Fecha del examen</span><input class="inp" type="date" data-f="date" value="${esc(e.date)}" min="${P.addDays(today, 1)}"></label>
    <label class="field"><span>Hora (opcional)</span><input class="inp" type="time" data-f="time" value="${esc(e.time || '')}"></label></div>
    <label class="field"><span>Tipo</span><select class="inp" data-f="type">${TYPES.map(([k, l]) => `<option value="${k}"${k === e.type ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    ${e.type === 'mixto' ? `<label class="field"><span>Teoría: ${Math.round((e.theoryShare ?? .5) * 100)} %</span><input type="range" min="0" max="100" step="5" data-f="theoryPct" value="${Math.round((e.theoryShare ?? .5) * 100)}"></label>` : ''}
    <div class="field"><span>Nota objetivo</span><div class="stepper"><button type="button" data-act="step" data-f="target" data-d="-0.5">−</button><b>${num(e.target, 1)}</b><button type="button" data-act="step" data-f="target" data-d="0.5">+</button></div></div>
    <label class="field"><span>Tu premio si superas el objetivo (opcional)</span><input class="inp" data-f="reward" value="${esc(e.reward || '')}" placeholder="Ir al cine, una cena, ese libro…" autocomplete="off"></label>
    <div class="field"><span>Importancia del examen</span>${seg('importance', [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], e.importance)}</div>
    <div class="field"><span>Dificultad global</span>${seg('difficulty', [['facil', 'Fácil'], ['media', 'Media'], ['dificil', 'Difícil']], e.difficulty)}</div>
  </div>
  <h2 class="sh">Fechas de estudio</h2>
  <div class="card">
    <div class="two"><label class="field" style="margin-top:0"><span>Empiezo a estudiar</span><input class="inp" type="date" data-f="startDate" value="${esc(e.startDate || '')}" min="${today}" max="${P.addDays(e.date, -1)}"></label>
    <label class="field" style="margin-top:0"><span>Termino el temario</span><input class="inp" type="date" data-f="finishDate" value="${esc(e.finishDate || '')}" min="${e.startDate || today}" max="${P.addDays(e.date, -1)}"></label></div>
    <p class="hint" style="margin:8px 4px 0">Vacío = desde hoy. Después del día de fin solo hay repasos, simulacros y repaso final${e.finishDate ? ` (${daysBetween(e.finishDate, e.date) - 1} días)` : ''}.</p>
    ${e.finishDate ? '' : `<div class="field"><span>Días de repaso final</span><div class="stepper"><button type="button" data-act="step" data-f="finalReviewDays" data-d="-1">−</button><b>${e.finalReviewDays}</b><button type="button" data-act="step" data-f="finalReviewDays" data-d="1">+</button></div></div>`}
    <div class="field"><span>Días de repaso intenso antes del examen</span><div class="stepper"><button type="button" data-act="step" data-f="intenseDays" data-d="-1">−</button><b>${intenseOf(e)}</b><button type="button" data-act="step" data-f="intenseDays" data-d="1">+</button></div></div>
    <p class="hint" style="margin:6px 4px 0">${intenseOf(e) ? `${intenseOf(e) === 1 ? 'La víspera' : `Los ${intenseOf(e)} días antes del examen`} son casi solo para esta asignatura: las demás suman como máximo ${e.eveOtherMin ?? 90} min al día.` : 'Sin días exclusivos: la víspera se reparte como cualquier otro día.'}</p>
    <details style="margin-top:10px"><summary class="mut" style="font-size:15px">Más opciones</summary>
      <label class="field"><span>Tope diario de esta asignatura (horas, opcional)</span><input class="inp" type="number" inputmode="decimal" min="0" step="0.5" data-f="dailyCapHours" value="${e.dailyCapHours ?? ''}" placeholder="Sin tope"></label>
      <label class="field"><span>Minutos para otras asignaturas en los días intensos</span><input class="inp" type="number" inputmode="numeric" min="0" step="15" data-f="eveOtherMin" value="${e.eveOtherMin ?? 90}"></label>
    </details>
  </div>
  <h2 class="sh">Cómo estudias esta asignatura</h2>
  <div class="card">${Array.isArray(e.phases) && e.phases.length ? `
    <div class="smh"><b>Fases personalizadas</b><button class="lnk" data-act="phases-auto">Volver a automático</button></div>
    <p class="mut" style="font-size:15px;margin-top:4px">Fases que haces en cada tema. Cada tema puede cambiarlas abajo.</p>
    ${phaseChips(e.phases, 'data-scope="exam"')}
    <p class="hint" style="margin:8px 4px 0">Ejercicios prácticos y Repasar ejercicios cuentan los ejercicios de cada tema. Los repasos son espaciados: van después de terminar el tema.</p>
    ${flowField(e)}` : `
    <div class="smh"><b>Automático (recomendado)</b><span class="rchip good">auto</span></div>
    <p style="font-size:15px;margin-top:6px">Tú solo indicas las páginas y los ejercicios de cada tema. La app decide qué hacer con cada uno según el tipo de examen (${esc(P.EXAM_TYPES[e.type]?.label.toLowerCase() || '')}):</p>
    <ul class="autoph">
      <li><b>Solo teoría:</b> ${ordPh(P.autoPhases({ amount: 1 }, e)).map(f => PH_SHORT[f]).join(' → ')}</li>
      <li><b>Teoría + ejercicios:</b> ${ordPh(P.autoPhases({ amount: 1, exercises: 1 }, e)).map(f => PH_SHORT[f]).join(' → ')}</li>
      <li><b>Solo ejercicios (boletín):</b> ${ordPh(P.autoPhases({ exercises: 1 }, e)).map(f => PH_SHORT[f]).join(' → ')}</li>
    </ul>
    ${flowField(e)}
    <p class="hint" style="margin:8px 4px 0">Cada tarea del día te sugiere además una técnica con respaldo científico (recuerdo activo, mapas de memoria, flashcards, tests…).</p>
    <button class="btn small sec" style="margin-top:10px" data-act="phases-custom">Personalizar fases</button>`}
  </div>
  <h2 class="sh">Temas <span>${d.topics.length}</span></h2>
  <div class="card">
    <div class="claude-box"><b>✨ Que Claude haga la lista</b>
      <ol><li>Copia el prompt.</li><li>Ábrelo en Claude y adjunta tus apuntes y boletines (PDF o fotos).</li><li>Copia su respuesta y pulsa «Pegar respuesta».</li></ol>
      <div class="row-gap wrap"><button class="btn small" data-act="claude-list">Copiar prompt para Claude</button><button class="btn small sec" data-act="claude-paste">Pegar respuesta de Claude</button></div></div>
    <label class="field"><span>O pega tu lista (una línea por tema)</span><textarea class="inp" data-f="paste" placeholder="Tema 1. Fotosíntesis — 23 págs&#10;Tema 2. Respiración — 18 págs&#10;Boletín 1 — 12 ejercicios">${esc(d.paste)}</textarea></label>
    <div class="row-gap" style="margin-top:10px"><button class="btn small" data-act="parse">Convertir en temas</button><button class="btn small sec" data-act="add-topic">+ Tema</button></div>
    <div id="trows">${d.topics.map((t, i) => topicRow(t, i, e)).join('')}</div>
  </div>
  <h2 class="sh">Vista previa</h2><div id="preview"></div>
  <div class="actions"><button class="btn wide" data-act="save-exam">Guardar y generar agenda</button>${d.isNew ? '' : `<button class="btn danger wide" data-act="delete-exam" data-id="${e.id}">Eliminar examen</button>`}</div>`;
  return h;
}

const ordPh = l => P.PHASE_ORDER.filter(f => l.includes(f));
function flowField(e) {
  const v = e.flow === 'vueltas' ? 'vueltas' : 'temas';
  return `<div class="field"><span>Orden de estudio</span><div class="seg" role="group"><button type="button" data-act="seg" data-f="flow" data-v="temas" aria-pressed="${v === 'temas'}">Cada tema a su ritmo</button><button type="button" data-act="seg" data-f="flow" data-v="vueltas" aria-pressed="${v === 'vueltas'}">Por vueltas</button></div></div>
    <p class="hint" style="margin:6px 4px 0">${v === 'temas' ? 'Los temas no van a la par: un mismo día puedes leer un tema y hacer ejercicios de otro que ya leíste. Así practicas antes y alternas tipos de trabajo.' : 'Primero lees todos los temas, luego esquematizas todos, y así fase a fase (con un poco de la fase siguiente cada día).'}</p>`;
}

function initOptions(t, e) {
  const { seq } = P.topicPhases(t, e);
  const o = [['0', 'Sin empezar']];
  seq.forEach((f, i) => o.push([String(i + 1), `Hecho hasta ${PH_SHORT[f].toLowerCase()}`]));
  o.push([String(seq.length + 1), 'Todo, también repasado']);
  return o;
}

function topicRow(t, i, e) {
  const sel = (f, opts, v) => `<select class="inp" data-ti="${i}" data-tf="${f}">${opts.map(([k, l]) => `<option value="${k}"${String(v ?? '') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const own = Array.isArray(t.phases) && t.phases.length;
  const tp = P.topicPhases(t, e);
  const custom = Array.isArray(e.phases) && e.phases.length;
  const ph = own ? t.phases : custom ? e.phases : tp.all;
  const k = Math.min(Number(t.initialPhase) || 0, tp.seq.length + 1);
  return `<div class="trow">
    <input class="inp" data-ti="${i}" data-tf="name" value="${esc(t.name)}" placeholder="Nombre del tema" aria-label="Nombre">
    <div class="qty">
      <label><input class="inp" data-ti="${i}" data-tf="amount" type="number" inputmode="numeric" min="0" value="${t.amount || ''}" placeholder="0"><small>${t.unit === 'exercises' ? 'ejerc. (teoría)' : 'págs.'}</small></label>
      <label><input class="inp" data-ti="${i}" data-tf="exercises" type="number" inputmode="numeric" min="0" value="${t.exercises || ''}" placeholder="0"><small>ejercicios</small></label>
    </div>
    <div class="more">
      ${sel('difficulty', [['', `Dif.: ${P.DIFF_LABEL[e.difficulty]}`], ['facil', 'Fácil'], ['media', 'Media'], ['dificil', 'Difícil']], t.difficulty || '')}
      ${sel('importance', [['media', 'Imp. media'], ['baja', 'Imp. baja'], ['alta', 'Imp. alta']], t.importance || 'media')}
      ${sel('initialPhase', initOptions(t, e), String(k))}
    </div>
    ${k >= 1 && k <= tp.seq.length || k === 0 ? (k < tp.seq.length ? `<label class="prog"><small>De ${PH_SHORT[tp.seq[k]].toLowerCase()} llevas (${tp.seq[k] >= 5 || t.unit === 'exercises' ? 'ejerc.' : 'págs.'})</small><input class="inp" data-ti="${i}" data-tf="initialProgress" type="number" inputmode="numeric" min="0" value="${t.initialProgress || ''}" placeholder="0"></label>` : '') : ''}
    ${!own && !custom ? `<div class="tph"><small>Fases (auto): ${tp.all.map(f => PH_SHORT[f]).join(' → ') || '—'} · <button type="button" class="lnk" data-act="topic-custom" data-i="${i}">cambiar</button></small></div>` : `<div class="tph"><small>${own ? 'Fases propias de este tema' : 'Fases de la asignatura'}${own ? ` · <button type="button" class="lnk" data-act="phase-reset" data-i="${i}">${custom ? 'usar las de la asignatura' : 'volver a automático'}</button>` : ''}</small>
      ${phaseChips(ph, `data-scope="topic" data-i="${i}"`, { inherit: !own })}
      ${(ph.includes(5) || ph.includes(6)) && !(Number(t.exercises) > 0) ? '<small class="warnx">Indica cuántos ejercicios tiene para que cuenten las fases de ejercicios.</small>' : ''}</div>`}
    <button type="button" class="del" data-act="del-topic" data-i="${i}">Quitar</button>
  </div>`;
}

function draftState() {
  const d = ui.editor;
  const tmp = JSON.parse(JSON.stringify({ ...state, plan: null }));
  let subjectId = d.subjectId;
  if (!subjectId) { subjectId = '__draft'; tmp.subjects.push({ id: subjectId, name: d.subjectName || 'Nueva asignatura', color: d.color }); }
  const exam = cleanExam({ ...d.exam, id: d.exam.id || '__draftExam', subjectId });
  S.saveExam(tmp, exam, d.topics.filter(t => t.name || t.amount || t.exercises).map(cleanTopic));
  return { tmp, examId: exam.id };
}
function cleanExam(e) {
  const x = { ...e };
  if (!Array.isArray(x.phases) || !x.phases.length) x.phases = null;
  if (!x.startDate) delete x.startDate;
  if (!x.finishDate || x.finishDate >= x.date) delete x.finishDate;
  if (x.startDate && x.startDate >= x.date) delete x.startDate;
  return x;
}
const cleanTopic = t => ({ ...t, name: (t.name || '').trim() || 'Tema', amount: Number(t.amount) || 0, exercises: Number(t.exercises) || 0, difficulty: t.difficulty || null });

let previewTimer = null;
function renderPreview(delay = 0) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const el = $('#preview'); if (!el || !ui.editor) return;
    const d = ui.editor;
    if (!d.exam.date || d.exam.date <= today) { el.innerHTML = `<div class="card mut">Elige una fecha posterior a hoy.</div>`; return; }
    const { tmp, examId } = draftState();
    const plan = P.plan(S.engineInput(tmp, today));
    const es = plan.estimates.find(x => x.examId === examId);
    if (!es) { el.innerHTML = ''; return; }
    const tl = P.topicTimeline(plan.tasks, examId);
    const topics = S.topicsOf(tmp, examId);
    el.innerHTML = `${statusCard(plan)}
      <div class="card" style="margin-top:12px"><table class="tbl"><tbody>
      ${hoursRows(es).map(([k, v]) => `<tr><td>${k}</td><td class="n">${fmtH(v)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="n">${fmtH(es.total)}</td></tr></tfoot></table></div>
      ${topics.length ? `<div class="list" style="margin-top:12px">${topics.map(t => { const r = tl.get(t.id) || {}; const st = P.SEQ_PHASES.map(f => r[f]).filter(Boolean).map(x => x.from).sort()[0]; return `<div class="row"><span class="rl">${esc(t.name)}<small>${st ? `empieza el ${dmed(st)}` : 'sin fases pendientes'}</small></span></div>`; }).join('')}</div>` : ''}
      <p class="hint">Valores iniciales de velocidad: la app los calibra con tus sesiones. Nunca promete una nota; ajusta la preparación al nivel que pides.</p>`;
  }, delay);
}

function readNum(v) { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; }

/* -------------------------------------------------------------- AJUSTES */
function viewAjustes() {
  setTop('Ajustes');
  const w = state.availability.weekly;
  const st = state.settings;
  const ov = Object.entries(state.availability.overrides).filter(([d]) => d >= P.addDays(today, -7)).sort(([a], [b]) => a.localeCompare(b));
  const props = S.speedProposals(state, today);
  const stepRow = (label, k, d, val) => `<div class="wk"><span>${label}</span><div class="stepper"><button data-act="set-step" data-k="${k}" data-d="-${d}" aria-label="menos">−</button><b>${val}</b><button data-act="set-step" data-k="${k}" data-d="${d}" aria-label="más">+</button></div></div>`;
  let h = `<h1 class="lt">Ajustes</h1><p class="lsub">Horario, temporizador, velocidades y copia de seguridad</p>`;
  h += `<h2 class="sh">Horario tipo <span>${num(w.reduce((s, x) => s + x, 0), 1)} h/semana</span></h2><div class="list">${DAYS.map((d, i) => `
    <div class="wk"><span>${cap1(d)}</span><div class="stepper"><button data-act="wh" data-i="${i}" data-d="-0.5" aria-label="menos">−</button><b>${num(w[i], 1)} h</b><button data-act="wh" data-i="${i}" data-d="0.5" aria-label="más">+</button></div></div>`).join('')}
</div>
    <p class="hint">Es global y compartido por todos los exámenes. Son las horas que la app reparte; dentro del día, tú decides el orden y el momento.</p>`;
  h += `<h2 class="sh">Días especiales <button data-act="add-override">+ Añadir</button></h2>`;
  h += ov.length ? `<div class="list">${ov.map(([d, o]) => `<button class="row" data-act="day" data-date="${d}"><span class="rl">${cap1(dlong(d))}<small>${o.free ? 'Día libre' : `${num(o.hours, 1)} h`}${o.note ? ' · ' + esc(o.note) : ''}</small></span><span class="chev">${chev(1)}</span></button>`).join('')}</div>` : `<p class="hint">Festivos, viajes o días libres. También puedes marcarlos desde la agenda.</p>`;
  h += `<h2 class="sh">Pomodoro</h2><div class="list">
    ${stepRow('Concentración', 'pomo.work', 5, `${st.pomo.work} min`)}
    ${stepRow('Descanso', 'pomo.brk', 1, `${st.pomo.brk} min`)}
    ${stepRow('Descanso largo', 'pomo.long', 5, `${st.pomo.long} min`)}
    ${stepRow('Descanso largo cada', 'pomo.every', 1, `${st.pomo.every} pomodoros`)}</div>
    <p class="hint">Solo cuentan como estudio los bloques de concentración. Avisa con un sonido al cambiar de bloque mientras la app está abierta.</p>`;
  h += `<h2 class="sh">Calendario de horas</h2><div class="list">
    ${stepRow('Intensidad 2 desde', 'heat.0', 0.5, `${num(st.heat[0], 1)} h`)}
    ${stepRow('Intensidad 3 desde', 'heat.1', 0.5, `${num(st.heat[1], 1)} h`)}
    ${stepRow('Intensidad 4 desde', 'heat.2', 0.5, `${num(st.heat[2], 1)} h`)}</div>`;
  h += `<h2 class="sh">Velocidades <button data-act="speeds-reset">Restablecer</button></h2>`;
  h += speedTable(null, 'pages') + `<div style="height:10px"></div>` + speedTable(null, 'exercises');
  h += `<p class="hint">Páginas (o ejercicios) por hora en cada fase. En esquemas y memorización cuentan las páginas del material original que cubres. Son estimaciones de partida, no estadísticas: se calibran con tus sesiones, separadas por la dificultad que notas al acabar.</p>`;
  h += `<details class="card evid"><summary>¿De dónde salen estas cifras?</summary>
    <p>Lo único bien medido es la <b>velocidad de lectura</b>: un adulto lee no ficción en inglés a unas 238 palabras/min de media (Brysbaert, 2019), y mucho más despacio cuando el texto es difícil o la meta es estudiar.</p>
    <p>El estimador de carga de trabajo de Rice y Wake Forest (una síntesis, no un experimento) da para leer <i>resolviendo y cuestionando</i>: 130 / 90 / 65 palabras/min sin conceptos nuevos / con algunos / con muchos. En una página densa de libro (~750 palabras) eso son unas 10 / 7 / 5 páginas/h.</p>
    <p>Comprensión en Academia: fácil 8 (≈100 pal./min), media 5 (≈62, como «muchos conceptos nuevos»), difícil 3 (≈37). Difícil está por debajo de esa tabla a propósito: sus autores creen que subestima el tiempo real, y aquí Comprensión incluye volver atrás, buscar y anotar.</p>
    <p><b>Límites:</b> está medido en inglés, con lectores nativos y en sesiones cortas. Para esquemas y memorización no hay estudios que cronometren cuánto se tarda: esas cifras son criterio de la app. Y lo que más cambia las páginas/h es la <b>densidad</b>: unas diapositivas se leen muchísimo más rápido que un libro. Por eso lo fiable es <b>«Calcular cuánto tardo»</b> en cada asignatura.</p>
  </details>`;
  h += `<h2 class="sh">Velocidad aprendida</h2><div class="list"><div class="row"><span class="rl">Aplicar sola<small>Si no, te pregunta antes de cambiarla</small></span><label class="switch"><input type="checkbox" data-set="autoSpeed" ${st.autoSpeed ? 'checked' : ''}><i></i></label></div>
    ${props.map((p, i) => `<div class="row"><span class="rl" style="font-size:15px">${proposalText(p)}</span><div class="row-gap"><button class="btn small" data-act="speed-accept" data-i="${i}">Usar</button><button class="btn small sec" data-act="speed-dismiss" data-i="${i}">No</button></div></div>`).join('')}
    ${props.length ? '' : `<div class="row"><span class="rl mut" style="font-size:15px">Sin propuestas: hacen falta al menos 3 h registradas por fase y dificultad, y una diferencia de más del 15 %.</span></div>`}</div>`;
  const pace = st.pacing === 'ahead' ? 'ahead' : 'even';
  h += `<h2 class="sh">Ritmo</h2><div class="card"><div class="seg" role="group"><button type="button" data-act="set-pacing" data-v="even" aria-pressed="${pace === 'even'}">Repartido</button><button type="button" data-act="set-pacing" data-v="ahead" aria-pressed="${pace === 'ahead'}">Adelantar</button></div>
    <p class="hint" style="margin:8px 4px 0">${pace === 'even' ? 'Usa todo el periodo entre «Empiezo a estudiar» y «Termino el temario»: el temario se reparte a ritmo constante, así cada día necesitas menos horas. Tus horas del horario tipo son el máximo, no lo que se llena. Lo que se aprende hacia el final tiene menos repasos espaciados.' : 'Llena tus horas disponibles y acaba el temario cuanto antes. Más horas al día al principio, pero más repasos y más margen al final.'}</p></div>`;
  h += `<h2 class="sh">Reparto diario</h2><div class="list">
    ${stepRow('Máx. asignaturas por día', 'maxSubjectsPerDay', 1, st.maxSubjectsPerDay)}
    ${stepRow('Bloque mínimo', 'minBlock', 15, `${st.minBlock} min`)}
    ${stepRow('Máx. de una asignatura al día', 'maxShare', 0.1, `${Math.round(st.maxShare * 100)} %`)}
    ${stepRow('Margen de seguridad', 'margin', 0.05, `${Math.round((st.margin ?? 0.1) * 100)} %`)}
  </div><p class="hint">Ningún bloque de una asignatura en un día baja del bloque mínimo: si queda una miga (lo último de un tema), se junta con otro día de esa asignatura o se alarga para repasar. El tope por asignatura no se aplica en su ventana de repaso final ni si es la única con trabajo. El margen es tiempo extra sobre lo calculado para imprevistos (días malos, temas que cuestan más); 10 % por defecto.</p>`;
  h += `<h2 class="sh">Copia de seguridad</h2><div class="list">
    <button class="row" data-act="export"><span class="rl">Guardar copia en Archivos<small>Un archivo JSON con todos tus datos</small></span><span class="chev">${chev(1)}</span></button>
    <label class="row" style="cursor:pointer"><span class="rl">Restaurar copia<small>Sustituye los datos de este dispositivo</small></span><input type="file" accept="application/json,.json" data-act="import" hidden><span class="chev">${chev(1)}</span></label>
  </div><p class="hint">Los datos viven solo en este dispositivo (sin cuenta ni servidor). Si borras la app de la pantalla de inicio se borran: guarda una copia de vez en cuando.</p>`;
  h += `<h2 class="sh">Instalar en el iPhone</h2><div class="card" style="font-size:15px">Safari → Compartir → <b>Añadir a pantalla de inicio</b>. Instalada se abre a pantalla completa y funciona sin conexión. Los datos de Safari y los de la app instalada están separados: úsala siempre desde el icono.</div>`;
  h += `<div class="actions"><button class="btn danger wide" data-act="reset">Borrar todos los datos</button></div><p class="hint" style="text-align:center">Academia ${VERSION} · motor ${P.ENGINE_VERSION}${state.plan ? ` · huella ${state.plan.inputHash}` : ''}</p>`;
  return h;
}

function speedTable(subjectId, unit) {
  const inp = S.engineInput(state, today);
  const head = unit === 'pages' ? 'Páginas/hora' : 'Ejercicios/hora';
  const phases = unit === 'pages' ? [1, 2, 3, 4] : [5, 6, 1, 2, 3, 4];
  const lab = f => (unit === 'exercises' && f <= 4 ? `${P.PHASE_NAMES[f]} (temas por ejercicios)` : P.PHASE_NAMES[f]);
  return `<div class="card" style="padding:10px 12px"><table class="tbl"><thead><tr><th>${head}</th>${P.DIFFS.map(d => `<th class="n">${P.DIFF_LABEL[d]}</th>`).join('')}</tr></thead><tbody>
    ${phases.map(f => `<tr><td>${lab(f)}</td>${P.DIFFS.map(d => {
      const own = state.speeds.find(x => (x.subjectId || null) === subjectId && x.unit === unit && Number(x.phase) === f && x.difficulty === d);
      const ref = subjectId ? P.speedFor({ ...inp, speeds: state.speeds.filter(x => !x.subjectId) }, null, unit, f, d).value : P.DEFAULT_SPEEDS[unit][f][d];
      return `<td class="n"><input type="number" inputmode="decimal" step="0.5" min="0" data-speed="${subjectId || ''}|${unit}|${f}|${d}" value="${own ? own.value : ''}" placeholder="${num(ref, 1)}" aria-label="${P.PHASE_NAMES[f]} ${P.DIFF_LABEL[d]}"${own && own.source !== 'manual' ? ` class="${own.source}"` : ''}></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* --------------------------------------------------------- ONBOARDING */
function viewOnboarding() {
  setTop('Academia');
  const steps = `<div class="steps">${[0, 1, 2].map(i => `<i class="${i === ui.onb ? 'on' : ''}"></i>`).join('')}</div>`;
  if (ui.onb === 0) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
    return `<div class="onb"><div class="hero"><img src="icons/icon-192.png" alt=""><h1>Academia</h1><p>Tu planificador de exámenes</p></div>${steps}
      <ul class="points"><li>Calcula cuántas horas pide cada examen según tus páginas, tus fases de estudio, la dificultad y tu nota objetivo.</li><li>Te dice con números si el plan cabe y, si no, qué opciones tienes.</li><li>Organiza cada día, cronometra tus sesiones y adapta los repasos a lo que recuerdas.</li></ul>
      ${ios ? `<div class="banner warn"><p>Para usarla como app: Compartir → <b>Añadir a pantalla de inicio</b>, y ábrela desde el icono. Los datos de Safari y los de la app instalada están separados.</p></div>` : ''}
      <div class="actions"><button class="btn wide" data-act="onb-next">Empezar</button><label class="btn ghost wide" style="cursor:pointer">Restaurar una copia<input type="file" accept="application/json,.json" data-act="import" hidden></label></div></div>`;
  }
  if (ui.onb === 1) {
    const w = state.availability.weekly;
    return `<div class="onb">${steps}<h1 class="lt">Tu horario tipo</h1><p class="lsub">Horas de estudio que tienes cada día de la semana. Las excepciones (Navidad, viajes) se marcan luego en la agenda.</p>
      <div class="list">${DAYS.map((d, i) => `<div class="wk"><span>${cap1(d)}</span><div class="stepper"><button data-act="wh" data-i="${i}" data-d="-0.5">−</button><b>${num(w[i], 1)} h</b><button data-act="wh" data-i="${i}" data-d="0.5">+</button></div></div>`).join('')}</div>
      <div class="actions"><button class="btn sec" data-act="onb-prev">Atrás</button><button class="btn" data-act="onb-next">Siguiente</button></div></div>`;
  }
  return `<div class="onb">${steps}<h1 class="lt">Velocidades de estudio</h1><p class="lsub">Páginas de apuntes por hora en cada fase. Son valores de partida: cámbialos si no se parecen a tu ritmo. La app los ajusta con tus sesiones reales.</p>
    ${speedTable(null, 'pages')}
    <div class="card" style="margin-top:12px;font-size:15px"><b>¿No sabes cuánto tardas?</b> Déjalo así: son valores estándar. Después, en cada asignatura, <b>«Calcular cuánto tardo»</b> te cronometra 30 min de estudio normal y ajusta todas sus fases a tu ritmo real.</div>
    <p class="hint">Los ejercicios prácticos se cuentan aparte (15 / 25 / 40 min cada uno según dificultad); se ajustan en Ajustes.</p>
    <div class="actions"><button class="btn sec" data-act="onb-prev">Atrás</button><button class="btn" data-act="onb-done">Crear mi primer examen</button></div></div>`;
}

/* --------------------------------------------------------------- HOJAS */
let sheetKind = null, sheetTimer = null;
function openSheet(html) {
  const wrap = $('#sheet'), body = $('#sheetBody');
  clearTimeout(sheetTimer);
  const closing = wrap.classList.contains('closing');
  wrap.classList.remove('closing');
  // si la hoja ya está abierta y es la misma (p. ej. al valorar), se queda donde estabas
  const same = !wrap.hidden && !closing && sheetKind === (ui.sheet?.kind ?? null);
  const y = body.scrollTop;
  body.innerHTML = `<div class="grab"></div>` + html;
  wrap.hidden = false;
  body.scrollTop = same ? y : 0;
  sheetKind = ui.sheet?.kind ?? null;
}
function closeSheet() {
  const wasReward = ui.sheet?.kind === 'reward';
  ui.sheet = null; sheetKind = null;
  if (wasReward && ui.rewardQueue.length) setTimeout(nextReward, 320);
  const wrap = $('#sheet');
  if (wrap.hidden || wrap.classList.contains('closing')) return;
  wrap.classList.add('closing');
  sheetTimer = setTimeout(() => { wrap.hidden = true; wrap.classList.remove('closing'); $('#sheetBody').innerHTML = ''; }, 260);
}

function findTask(id) { return ui.taskIndex.get(id) || state.pinned.find(p => p.id === id) || (state.timer?.task?.id === id ? state.timer.task : null); }

function taskSheet(t) {
  ui.sheet = { kind: 'task', id: t.id };
  const isToday = t.date === today, isPast = t.date < today;
  const pinned = state.pinned.some(p => p.id === t.id);
  openSheet(`<p class="sub" style="font-weight:600"><i class="subjdot" style="background:${esc(t.color)}"></i>${esc([t.subject, t.topic].filter(Boolean).join(' · '))}</p>
    <h2>${esc(t.activity)}</h2>
    <p class="sub">${esc(t.objective)}</p>
    <dl class="kv" style="margin-top:14px">
      <dt>Día</dt><dd>${cap1(dlong(t.date))}</dd>
      <dt>Duración</dt><dd>${fmtMin(t.minutes)}${t.block ? ` · bloque ${t.block}` : ''}</dd>
      ${t.kind === 'phase' ? `<dt>${t.unit === 'exercises' ? 'Ejercicios' : 'Páginas'}</dt><dd>${num(t.units, 1)}</dd>` : ''}
      <dt>Prioridad</dt><dd>${P.priorityLabel(t.priority)} (P = ${num(t.priority, 2)})</dd>
    </dl>
    ${t.why ? `<div class="why"><small>Por qué ${isToday ? 'hoy' : 'ese día'}</small>${esc(t.why)}</div>` : ''}
    ${coachBlock(t)}
    ${t.how ? `<div class="why"><small>De dónde salen los minutos</small>${esc(t.how)}</div>` : ''}
    <div class="actions">
      ${!isPast && todayMood() === 'bajo' ? `<button class="btn wide" data-act="timer-start" data-mode="pomodoro" data-short="1" data-id="${esc(t.id)}">${icon('play', 18)} Pomodoro corto 15/5</button>` : ''}
      ${!isPast ? `<button class="btn" data-act="timer-start" data-mode="pomodoro" data-id="${esc(t.id)}">${icon('play', 18)} Pomodoro</button><button class="btn" data-act="timer-start" data-mode="stopwatch" data-id="${esc(t.id)}">${icon('free', 18)} Cronómetro</button>` : ''}
      <button class="btn sec" data-act="t-done" data-id="${esc(t.id)}">✓ Hecha</button>
      <button class="btn sec" data-act="t-partial" data-id="${esc(t.id)}">Parcial…</button>
      ${isToday ? `<button class="btn sec" data-act="t-skip" data-id="${esc(t.id)}">Saltar hoy</button>` : ''}
      <button class="btn sec" data-act="t-move" data-id="${esc(t.id)}">Mover…</button>
      <button class="btn sec" data-act="t-dur" data-id="${esc(t.id)}">Duración…</button>
      <button class="btn sec" data-act="${pinned ? 't-unpin' : 't-pin'}" data-id="${esc(t.id)}">${pinned ? 'Quitar fijación' : 'Fijar'}</button>
    </div>
    <p class="hint">Fijar: el reajuste no la toca. Saltar: lo que no hagas vuelve a repartirse en los días que quedan.</p>`);
}

/** Valoración al terminar: dificultad que notaste, entendimiento y esfuerzo. */
function ratingFields(topicId) {
  const topic = topicId ? S.topicOf(state, topicId) : null;
  const exam = topic ? S.examOf(state, topic.examId) : null;
  const cur = topic ? topic.difficulty || exam?.difficulty || 'media' : null;
  ui.rate = { perceived: ui.rate?.perceived || cur, understanding: ui.rate?.understanding || null, effort: ui.rate?.effort || null, cur, apply: ui.rate?.apply ?? true };
  const r = ui.rate;
  const seg = (k, opts) => `<div class="seg rate" role="group">${opts.map(([v, l]) => `<button type="button" data-act="rate" data-k="${k}" data-v="${v}" aria-pressed="${String(r[k]) === String(v)}">${l}</button>`).join('')}</div>`;
  return `<div class="rating">
    <div class="field"><span>¿Qué tal el tema?</span>${seg('perceived', [['facil', 'Fácil'], ['media', 'Medio'], ['dificil', 'Difícil']])}</div>
    ${topic && r.perceived && r.perceived !== cur ? `<label class="check"><input type="checkbox" id="rApply" ${r.apply ? 'checked' : ''}> Marcar «${esc(topic.name)}» como ${P.DIFF_LABEL[r.perceived]} (ahora: ${P.DIFF_LABEL[cur]}). Recalcula solo lo que queda de este tema.</label>` : ''}
    <div class="field"><span>¿Cuánto lo entendiste?</span>${seg('understanding', Object.entries(UNDERSTAND).map(([k, l]) => [k, `${k}<small>${l}</small>`]))}</div>
    <div class="field"><span>¿Cuánto te costó?</span>${seg('effort', Object.entries(EFFORT).map(([k, l]) => [k, `${k}<small>${l}</small>`]))}</div>
    <p class="hint" style="margin:6px 4px 0">La dificultad que notas separa tu velocidad: si fue fácil y rápida, solo abarata los temas fáciles. El entendimiento ajusta la curva del olvido y cuándo llega el primer repaso.</p>
  </div>`;
}
const ratingValues = () => ({ perceived: ui.rate?.perceived || null, understanding: ui.rate?.understanding ? Number(ui.rate.understanding) : null, effort: ui.rate?.effort ? Number(ui.rate.effort) : null, applyDifficulty: !!($('#rApply')?.checked) });

function finishSheet(t, status, minutes) {
  if (ui.sheet?.kind !== 'finish' || ui.sheet.id !== t.id) ui.rate = null;
  ui.sheet = { kind: 'finish', id: t.id, status, minutes };
  const askScore = t.kind === 'sim' || t.kind === 'review';
  const unitsField = t.kind === 'phase' ? (() => {
    const from = Math.round(t.unitFrom) + 1, to = Math.max(from, Math.round(t.unitTo));
    return `<label class="field"><span>${t.unit === 'exercises' ? 'Ejercicios hechos' : 'Páginas hechas'} (de ${num(t.units, 1)} previstas: ${from}–${to})</span><input class="inp" id="fUnits" type="number" inputmode="decimal" min="0" step="0.5" value="${status === 'partial' ? '' : num(t.units, 1).replace(',', '.')}" placeholder="${num(t.units / 2, 1)}"></label>`;
  })() : '';
  const keep = id => $(id)?.value;
  const prev = { min: keep('#fMin'), units: keep('#fUnits'), score: keep('#fScore') };
  openSheet(`<h2>${status === 'partial' ? 'Hecha en parte' : 'Registrar sesión'}</h2><p class="sub">${esc(t.activity)} · ${esc(t.objective)}</p>
    <label class="field"><span>Minutos dedicados</span><input class="inp" id="fMin" type="number" inputmode="numeric" min="0" step="5" value="${prev.min ?? Math.round(minutes ?? (status === 'partial' ? t.minutes / 2 : t.minutes))}"></label>
    ${unitsField}
    ${askScore ? `<label class="field"><span>${t.kind === 'sim' ? 'Nota del simulacro' : 'Aciertos en el test'} (%, opcional)</span><input class="inp" id="fScore" type="number" inputmode="numeric" min="0" max="100" step="1" placeholder="Ej.: 75" value="${prev.score ?? ''}"></label>` : ''}
    ${t.topicId ? ratingFields(t.topicId) : ''}
    ${status === 'partial' && t.kind !== 'phase' ? '<p class="hint">Lo que falte vuelve a repartirse.</p>' : ''}
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="f-save" data-id="${esc(t.id)}">Guardar</button></div>`);
  if (prev.units != null && $('#fUnits')) $('#fUnits').value = prev.units;
}

/* ---------------------------------------------------- sesión libre */
function freeTargets() {
  const exams = S.activeExams(state).filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  return exams;
}
function freeStartSheet() {
  const f = ui.free || (ui.free = { mode: 'pomodoro', examId: freeTargets()[0]?.id || '', topicId: '', phase: '' });
  ui.sheet = { kind: 'free-start' };
  openSheet(`<h2>Sesión libre</h2><p class="sub">Cronometra lo que estudies, esté o no en la agenda. Si eliges tema y fase, cuenta como avance y la agenda se recalcula.</p>
    <div class="field"><span>Modo</span><div class="seg"><button data-act="free-mode" data-v="pomodoro" aria-pressed="${f.mode === 'pomodoro'}">Pomodoro ${state.settings.pomo.work}/${state.settings.pomo.brk}</button><button data-act="free-mode" data-v="stopwatch" aria-pressed="${f.mode === 'stopwatch'}">Cronómetro</button></div></div>
    ${freeTargetFields(f)}
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="free-go">${icon('play', 18)} Empezar</button></div>`);
}
function freeTargetFields(f) {
  const exams = freeTargets();
  const e = S.examOf(state, f.examId);
  const topics = e ? S.topicsOf(state, e.id) : [];
  const t = S.topicOf(state, f.topicId);
  const tp = t ? P.topicPhases(t, e) : null;
  return `<label class="field"><span>Asignatura</span><select class="inp" data-free="examId"><option value="">Sin asignatura</option>${exams.map(x => `<option value="${x.id}"${x.id === f.examId ? ' selected' : ''}>${esc(subjOf(x.subjectId).name)} · ${dshort(x.date)}</option>`).join('')}</select></label>
    ${e ? `<label class="field"><span>Tema</span><select class="inp" data-free="topicId"><option value="">Varios / sin tema</option>${topics.map(x => `<option value="${x.id}"${x.id === f.topicId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    ${tp ? `<label class="field"><span>Qué vas a hacer</span><select class="inp" data-free="phase"><option value="">Sin especificar</option>${tp.all.map(p => `<option value="${p}"${String(p) === String(f.phase) ? ' selected' : ''}>${P.PHASE_NAMES[p]}</option>`).join('')}</select></label>` : ''}`;
}

function freeFinishSheet(minutes) {
  const tm = state.timer; const f = tm?.free || {};
  if (ui.sheet?.kind !== 'free-finish') ui.rate = null;
  const prev = { min: $('#fMin')?.value, units: $('#fUnits')?.value, note: $('#fNote')?.value };
  ui.sheet = { kind: 'free-finish', minutes };
  const t = S.topicOf(state, f.topicId);
  const ph = Number(f.phase) || null;
  const unitsLabel = ph && P.SEQ_PHASES.includes(ph) && t ? (ph >= 5 || t.unit === 'exercises' ? 'Ejercicios hechos' : 'Páginas hechas') : null;
  openSheet(`<h2>Registrar sesión libre</h2><p class="sub">${esc(timerTitle(tm))}</p>
    ${freeTargetFields(f)}
    <label class="field"><span>Minutos de estudio</span><input class="inp" id="fMin" type="number" inputmode="numeric" min="0" step="5" value="${prev.min ?? minutes}"></label>
    ${unitsLabel ? `<label class="field"><span>${unitsLabel}</span><input class="inp" id="fUnits" type="number" inputmode="decimal" min="0" step="0.5" value="${prev.units ?? ''}" placeholder="0"></label>` : ''}
    ${ph === 4 || ph === 6 ? '<p class="hint">Cuenta como un repaso hecho de este tema.</p>' : ''}
    <label class="field"><span>Nota (opcional)</span><input class="inp" id="fNote" value="${esc(prev.note ?? '')}" placeholder="Qué hiciste"></label>
    ${t ? ratingFields(t.id) : ''}
    <div class="actions"><button class="btn sec" data-act="timer-back">Volver</button><button class="btn" data-act="free-save">Guardar</button><button class="btn ghost wide" data-act="timer-cancel">Descartar sesión</button></div>`);
}

/* ------------------------------------------------------- temporizador */
function timerTitle(tm) {
  if (!tm) return '';
  if (tm.free?.calib) return `Midiendo tu ritmo · ${subjOf(tm.free.calib.subjectId).name}`;
  if (tm.task) return `${tm.task.activity} · ${[tm.task.subject, tm.task.topic].filter(Boolean).join(' · ')}`;
  const f = tm.free || {};
  const e = S.examOf(state, f.examId), t = S.topicOf(state, f.topicId);
  return [f.phase ? P.PHASE_NAMES[f.phase] : 'Sesión libre', e ? subjOf(e.subjectId).name : '', t?.name].filter(Boolean).join(' · ');
}
function timerColor(tm) {
  if (tm.task) return tm.task.color;
  const e = S.examOf(state, tm.free?.examId);
  return e ? subjOf(e.subjectId).color : '#e6a019';
}
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0');
}
function clockText(tm) { return tm.mode === 'pomodoro' ? clock(S.pomoInfo(tm).left) : clock(S.timerElapsed(tm)); }

function timerSheet() {
  const tm = state.timer; if (!tm) return;
  ui.sheet = { kind: 'timer' };
  const col = timerColor(tm);
  const pomo = tm.mode === 'pomodoro';
  const pi = pomo ? S.pomoInfo(tm) : null;
  openSheet(`<p class="sub" style="font-weight:600;text-align:center"><i class="subjdot" style="background:${esc(col)}"></i>${esc(timerTitle(tm))}</p>
    <div class="timer">
      ${tm.task ? `<p class="sub">${esc(tm.task.objective)}</p>` : ''}
      <p class="pphase" id="pPhase">${pomo ? pomoLabel(pi) : tm.free?.calib ? 'Estudia con normalidad · mínimo 30 min' : 'Cronómetro'}</p>
      <div class="ring"><svg viewBox="0 0 120 120" width="230" height="230"><circle cx="60" cy="60" r="52" fill="none" class="rbg" stroke-width="10"/><circle id="ringP" cx="60" cy="60" r="52" fill="none" stroke="${esc(col)}" stroke-width="10" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg><div class="clock" data-clock>${clockText(tm)}</div></div>
      <p class="sub" id="pStudy">${pomo ? `Estudio: ${fmtMin(Math.round(pi.study / 60000))}` : tm.task ? `Previsto: ${fmtMin(tm.task.minutes)}` : ''}</p>
    </div>
    <div class="actions">
      <button class="btn sec" data-act="${tm.running ? 'timer-pause' : 'timer-resume'}">${tm.running ? 'Pausa' : 'Seguir'}</button>
      <button class="btn" data-act="timer-finish">Terminar</button>
      ${pomo ? `<button class="btn sec wide" data-act="timer-skip" id="pSkip" ${pi.phase === 'break' ? '' : 'hidden'}>Saltar descanso</button>` : ''}
      <button class="btn ghost wide" data-act="timer-cancel">Descartar sesión</button>
    </div>`);
  tickTimer();
}
const pomoLabel = pi => (pi.phase === 'work' ? `Concentración · pomodoro ${pi.n}` : pi.long ? 'Descanso largo' : 'Descanso');

let lastPomo = null, audio = null;
function beep() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.connect(g); g.connect(audio.destination); o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.6);
    o.start(); o.stop(audio.currentTime + 0.65);
  } catch (e) {}
  navigator.vibrate?.([200, 100, 200]);
}
function tickTimer() {
  const tm = state?.timer; if (!tm) { lastPomo = null; return; }
  for (const c of document.querySelectorAll('[data-clock]')) c.textContent = clockText(tm);
  const r = document.getElementById('ringP');
  if (tm.mode === 'pomodoro') {
    const pi = S.pomoInfo(tm);
    const key = pi.phase + pi.n;
    if (lastPomo && lastPomo !== key && tm.running) { beep(); toast(pi.phase === 'work' ? '¡A estudiar! Empieza otro pomodoro' : pi.long ? 'Descanso largo' : 'Descanso'); }
    lastPomo = key;
    if (r) r.setAttribute('stroke-dashoffset', String(326.7 * (pi.left / pi.len)));
    const ph = document.getElementById('pPhase'); if (ph) ph.textContent = pomoLabel(pi);
    const sd = document.getElementById('pStudy'); if (sd) sd.textContent = `Estudio: ${fmtMin(Math.round(pi.study / 60000))}`;
    const sk = document.getElementById('pSkip'); if (sk) sk.hidden = pi.phase !== 'break';
  } else if (r) {
    const el = S.timerElapsed(tm);
    const goal = tm.task ? tm.task.minutes : tm.free?.calib ? 30 : 60;
    if (tm.free?.calib && !tm.free.calib.rang && el >= 30 * 60000 && tm.running) { tm.free.calib.rang = true; beep(); toast('30 min: ya puedes parar y medir (o seguir un poco más)'); S.save(state); }
    r.setAttribute('stroke-dashoffset', String(326.7 * (1 - Math.min(1, el / 60000 / Math.max(1, goal)))));
  }
}

function daySheet(date) {
  ui.sheet = { kind: 'day', date };
  const list = tasksOn(date);
  const logs = state.log.filter(l => l.date === date);
  const ov = state.availability.overrides[date];
  const hours = P.dayHours(S.engineInput(state, today), date);
  const exams = state.exams.filter(e => e.date === date);
  const past = date < today;
  const studied = logs.filter(l => l.status !== 'skipped').reduce((s, l) => s + (l.minutes || 0), 0);
  openSheet(`<h2>${cap1(dlong(date))}</h2>
    <p class="sub">${ov?.free ? 'Día libre' : `${num(hours, 1)} h disponibles${ov ? ' (excepción)' : ''}`}${ov?.note ? ' · ' + esc(ov.note) : ''}${exams.length ? ` · examen de ${exams.map(e => esc(subjOf(e.subjectId).name)).join(', ')}` : ''}${studied ? ` · estudiado ${fmtMin(studied)}` : ''}</p>
    <div style="margin-top:12px">${dayTimeline(date, list, logs, { compact: true })}</div>
    ${!list.length && !logs.length ? `<p class="mut" style="margin-top:12px">${ov?.free ? 'Sin tareas: es día libre.' : past ? 'Sin registro.' : 'Sin tareas planificadas.'}</p>` : ''}
    ${past ? '' : `<div class="actions">
      <button class="btn sec wide" data-act="hoy-open" data-date="${date}">Abrir este día en Hoy</button>
      <button class="btn ${ov?.free ? '' : 'sec'} wide" data-act="freeday" data-date="${date}">${ov?.free ? 'Quitar día libre' : '✕ Marcar día libre'}</button>
      <button class="btn sec wide" data-act="day-hours" data-date="${date}">Cambiar horas de este día</button>
      ${ov && !ov.free ? `<button class="btn ghost wide" data-act="day-clear" data-date="${date}">Volver al horario tipo</button>` : ''}
    </div>`}`);
}

function hoursSheet(date) {
  const cur = P.dayHours(S.engineInput(state, today), date);
  ui.sheet = { kind: 'hours', date, value: cur };
  openSheet(`<h2>Horas el ${dmed(date)}</h2><p class="sub">Solo para este día. El horario tipo no cambia.</p>
    <div class="field"><span>Horas de estudio</span><div class="stepper"><button data-act="hs" data-d="-0.5">−</button><b id="hsv">${num(cur, 1)} h</b><button data-act="hs" data-d="0.5">+</button></div></div>
    <label class="field"><span>Nota (opcional)</span><input class="inp" id="hsNote" placeholder="Viaje, festivo…" value="${esc(state.availability.overrides[date]?.note || '')}"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="hs-save">Guardar</button></div>`);
}

function moveSheet(t) {
  const e = S.examOf(state, t.examId);
  ui.sheet = { kind: 'move', id: t.id };
  openSheet(`<h2>Mover tarea</h2><p class="sub">${esc(t.activity)} · ${esc(t.objective)}</p>
    <label class="field"><span>Nuevo día</span><input class="inp" id="mvDate" type="date" min="${today}" max="${e ? P.addDays(e.date, -1) : ''}" value="${P.addDays(t.date, 1) < (e?.date || '9999') ? P.addDays(t.date, 1) : t.date}"></label>
    <p class="hint">Queda fijada en ese día y el resto del plan se reajusta alrededor.</p>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="mv-save" data-id="${esc(t.id)}">Mover</button></div>`);
}

function durSheet(t) {
  ui.sheet = { kind: 'dur', id: t.id, value: t.minutes };
  openSheet(`<h2>Duración</h2><p class="sub">${esc(t.activity)} · ${esc(t.objective)}</p>
    <div class="field"><span>Minutos</span><div class="stepper"><button data-act="ds" data-d="-15">−</button><b id="dsv">${fmtMin(t.minutes)}</b><button data-act="ds" data-d="15">+</button></div></div>
    <p class="hint">La tarea queda fijada con esa duración; lo que sobre o falte se reparte en los demás días.</p>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="ds-save" data-id="${esc(t.id)}">Guardar</button></div>`);
}

function topicSheet(id) {
  const t = S.topicOf(state, id); if (!t) return;
  const e = S.examOf(state, t.examId);
  const s = subjOf(e?.subjectId);
  const pr = state.progress[id] || {};
  const tests = state.assessments.filter(a => a.topicId === id).sort((a, b) => b.date.localeCompare(a.date));
  const m = P.masteryOf(state.assessments, id);
  const tp = P.topicPhases(t, e);
  const k = Number(t.initialPhase) || 0;
  const inp = S.engineInput(state, today);
  const T = P.toDay(today);
  const ret = P.topicRetention(t, e, inp.events, inp.assessments, T);
  const done = (f, i) => { const A = f >= 5 ? tp.ex : Number(t.amount) || 0; return Math.min(A, (i + 1 <= k ? A : i + 1 === k + 1 ? Number(t.initialProgress) || 0 : 0) + (Number(pr.units?.[f]) || 0)); };
  const sessions = state.log.filter(l => l.topicId === id && l.status !== 'skipped').slice(-12).reverse();
  ui.sheet = { kind: 'topic', id };
  let chart = '';
  if (ret) {
    const a = Math.min(P.toDay(ret.first), T - 7), b = Math.max(T + 14, Math.min(P.toDay(e.date), T + 30));
    const series = []; for (let d = a; d <= b; d++) series.push(P.retentionAt(ret, d));
    chart = `<div class="card" style="margin-top:14px"><div class="smh"><b>Lo que recuerdas</b><span class="rchip ${retClass(ret.R)}">${pct(ret.R)}</span></div>
      ${lineChart(series, a, T, { color: s.color, exam: P.toDay(e.date), label: t.name, marks: ret.segs.map(x => x.d) })}
      <p class="mut" style="font-size:13px">Estabilidad ≈ ${num(ret.S, 1)} días (hasta el 90 %) · última sesión hace ${ret.days} día${ret.days === 1 ? '' : 's'} · ${ret.R < P.RETENTION.reviewAt ? 'conviene repasarlo ya' : `bajaría del ${pct(P.RETENTION.reviewAt)} hacia el ${dmed(ret.nextDue)}`}${ret.understanding ? ` · entendimiento medio ${num(ret.understanding, 1)}/5` : ''}. Puntos: tus sesiones.</p></div>`;
  }
  openSheet(`<h2>${esc(t.name)}</h2><p class="sub"><i class="subjdot" style="background:${esc(s.color)}"></i>${esc(s.name)} · ${topicSize(t)} · ${P.DIFF_LABEL[t.difficulty || e?.difficulty || 'media']} · importancia ${t.importance || 'media'}</p>
    ${chart}
    <dl class="kv" style="margin-top:14px">${tp.seq.map((f, i) => `<dt>${P.PHASE_NAMES[f]}</dt><dd>${num(done(f, i), 1)} / ${f >= 5 ? tp.ex : t.amount}</dd>`).join('')}
      ${tp.rev4 || tp.rev6 ? `<dt>Repasos hechos</dt><dd>${(pr.reviewsDone || 0) + (k > tp.seq.length ? '+' : '')}</dd>` : ''}
      <dt>Dominio</dt><dd>${m.count ? `${Math.round(m.mastery * 100)} % (${m.count} valoracion${m.count > 1 ? 'es' : ''})` : 'sin datos'}</dd></dl>
    <label class="field"><span>Registrar un test de este tema (% de aciertos)</span><input class="inp" id="tsScore" type="number" inputmode="numeric" min="0" max="100" placeholder="Ej.: 70"></label>
    <div class="actions"><button class="btn wide" data-act="ts-save" data-id="${id}">Guardar test</button></div>
    ${sessions.length ? `<h3 class="sh" style="font-size:17px">Sesiones</h3><div class="list">${sessions.map(l => `<div class="row"><span class="rl">${dmed(l.date)} · ${esc(l.activity)}<small>${fmtMin(l.minutes)}${l.perceived ? ` · ${P.DIFF_LABEL[l.perceived]}` : ''}${l.understanding ? ` · entendido ${l.understanding}/5` : ''}${l.effort ? ` · costó ${l.effort}/5` : ''}</small></span>${l.score != null ? `<span class="rv">${Math.round(l.score * 100)} %</span>` : ''}</div>`).join('')}</div>` : ''}
    ${tests.length ? `<h3 class="sh" style="font-size:17px">Tests y valoraciones</h3><div class="list">${tests.slice(0, 8).map(a => `<div class="row"><span class="rl">${dmed(a.date)}<small>${a.kind}</small></span><span class="rv">${Math.round(a.score * 100)} %</span></div>`).join('')}</div>` : ''}
    <p class="hint">El dominio pesa más los tests recientes; tus autoevaluaciones cuentan la mitad. Por debajo del mínimo de tu nota objetivo, el tema recibe un repaso extra.</p>`);
}

function subjectSpeedsSheet(subjectId) {
  ui.sheet = { kind: 'speeds', subjectId };
  const tps = state.topics.filter(t => state.exams.some(e => e.id === t.examId && e.subjectId === subjectId));
  const ex = tps.some(t => t.unit === 'exercises' || Number(t.exercises) > 0);
  const k = S.speedKnowledge(state, subjectId);
  openSheet(`<h2>Velocidades de ${esc(subjOf(subjectId).name)}</h2><p class="sub">${k.calibrated ? `${k.calibrated} medición${k.calibrated > 1 ? 'es' : ''} de tu ritmo. ` : ''}En blanco se usan las generales (en gris). En naranja, las estimadas a partir de tus mediciones.</p>
    <div class="row-gap wrap" style="margin-top:12px"><button class="btn small" data-act="calib" data-id="${subjectId}">⏱ Calcular cuánto tardo</button>${k.own ? `<button class="btn small sec" data-act="speeds-std" data-id="${subjectId}">Usar valores estándar</button>` : ''}</div>
    <div style="margin-top:12px">${speedTable(subjectId, 'pages')}${ex ? '<div style="height:10px"></div>' + speedTable(subjectId, 'exercises') : ''}</div>
    <div class="actions"><button class="btn wide" data-act="close">Listo</button></div>`);
}

async function altsSheet() {
  ui.sheet = { kind: 'alts' };
  openSheet(`<h2>Alternativas</h2><p class="sub">Cada una se calcula volviendo a ejecutar el motor con el cambio. Solo se aplica si la eliges.</p><p class="loading">Calculando…</p>`);
  await new Promise(r => setTimeout(r, 30));
  const alts = P.alternatives(S.engineInput(state, today));
  ui.alts = alts;
  if (ui.sheet?.kind !== 'alts') return;
  openSheet(`<h2>Alternativas</h2><p class="sub">${esc(state.plan.feasibility.message)}</p>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">${alts.length ? alts.map((a, i) => `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${esc(a.label)}</b><span class="chip st-${a.result}">${STATUS[a.result]}</span></div><p class="mut" style="font-size:15px;margin-top:4px">${esc(a.detail)}</p><button class="btn small ${a.insufficient ? 'sec' : ''}" style="margin-top:10px" data-act="alt-apply" data-i="${i}">Aplicar</button></div>`).join('')
      : `<div class="card">Ninguna combinación razonable lo hace viable. Prioriza los exámenes por importancia: baja la nota objetivo o la profundidad de los menos importantes.</div>`}</div>
    <p class="hint">Las alternativas aplicadas quedan anotadas en el examen.</p>`);
}

/* -------------------------------------------------------------- acciones */
async function onClick(ev) {
  const tab = ev.target.closest('[data-tab]');
  if (tab) { closeSheet(); go(tab.dataset.tab); return; }
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, id = b.dataset.id;
  if (b.tagName === 'INPUT') return; // los file inputs se gestionan en change
  switch (act) {
    case 'close': closeSheet(); return;
    case 'back': back(); return;
    case 'reload': navigator.serviceWorker?.getRegistration().then(r => r?.waiting?.postMessage('skip')); setTimeout(() => location.reload(), 300); return;
    case 'new-exam': ui.editor = newDraft(); go('editor'); return;
    case 'edit-exam': ui.editor = newDraft(S.examOf(state, id)); go('editor'); return;
    case 'open-exam': closeSheet(); go('examen', { examId: id }); return;
    case 'task': { const t = findTask(id); if (t) taskSheet(t); return; }
    case 'logitem': return logSheet(id);
    case 'alts': return altsSheet();
    case 'missed-ok': ui.missed = null; render(); return;
    case 'hoy-day': ui.hoyDate = b.dataset.date; render(); return;
    case 'hoy-open': closeSheet(); go('hoy', { hoyDate: b.dataset.date }); return;
    case 'agenda': ui.agenda = b.dataset.v; render(); return;
    case 'wk': ui.weekOffset += Number(b.dataset.d); render(); return;
    case 'mo': ui.monthOffset += Number(b.dataset.d); render(); return;
    case 'mo0': ui.monthOffset = 0; render(); return;
    case 'heat': ui.heat = b.dataset.v; ui.heatOffset = 0; render(); return;
    case 'heat-nav': ui.heatOffset += Number(b.dataset.d); render(); return;
    case 'heat-month': { const [y0, m0] = parts(today); ui.heat = 'mes'; ui.heatOffset = (Number(b.dataset.y) - y0) * 12 + Number(b.dataset.m) - (m0 - 1); render(); return; }
    case 'day': return daySheet(b.dataset.date);
    case 'day-hours': return hoursSheet(b.dataset.date);
    case 'day-clear': S.clearOverride(state, b.dataset.date); closeSheet(); return commit('Vuelve al horario tipo', { explain: true });
    case 'hs': { const s = ui.sheet; s.value = Math.max(0, Math.min(16, s.value + Number(b.dataset.d))); $('#hsv').textContent = `${num(s.value, 1)} h`; return; }
    case 'hs-save': { const s = ui.sheet; S.setDayHours(state, s.date, s.value, $('#hsNote').value.trim()); closeSheet(); return commit(null, { explain: true }); }
    case 'freeday': return toggleFreeDay(b.dataset.date);
    case 'topic': return topicSheet(id);
    case 'ts-save': {
      const v = readNum($('#tsScore').value);
      if (!$('#tsScore').value) return;
      const t = S.topicOf(state, id);
      state.assessments.push({ id: S.uid('a'), topicId: id, examId: t.examId, kind: 'test', date: today, score: Math.max(0, Math.min(100, v)) / 100 });
      closeSheet(); return commit('Test registrado: el dominio y la curva del tema se han actualizado');
    }
    case 'subject-speeds': return subjectSpeedsSheet(id);
    // temporizador
    case 'fab': return freeStartSheet();
    case 'free-mode': ui.free.mode = b.dataset.v; return freeStartSheet();
    case 'free-go': {
      if (state.timer && !confirm('Ya hay una sesión en curso. ¿Descartarla y empezar otra?')) return;
      const f = ui.free;
      S.startTimer(state, null, { mode: f.mode, free: { examId: f.examId || null, topicId: f.topicId || null, phase: f.phase ? Number(f.phase) : null } });
      unlockAudio(); await S.save(state); render(); timerSheet(); return;
    }
    case 'timer-start': {
      const t = findTask(id); if (!t) return;
      if (state.timer && state.timer.task?.id !== t.id && !confirm('Ya hay una sesión en curso. ¿Descartarla y empezar esta?')) return;
      S.startTimer(state, t, { mode: b.dataset.mode || 'stopwatch', pomo: b.dataset.short ? { work: 15, brk: 5 } : null }); unlockAudio(); await S.save(state); render(); timerSheet(); return;
    }
    // entrenadora
    case 'ci': {
      ui.checkin = ui.checkin || {};
      ui.checkin[b.dataset.k] = Number(b.dataset.v);
      if (ui.checkin.energy && ui.checkin.focus) {
        S.setCheckin(state, today, ui.checkin); ui.checkin = null; sugCache.clear();
        await S.save(state); render();
        const m = todayMood();
        toast(m === 'bajo' ? 'Anotado. Hoy, versión suave: mira las sugerencias 💛' : m === 'alto' ? '¡A por ello! Empieza por lo difícil 🔥' : 'Anotado. Las técnicas de hoy se adaptan a ti');
      } else for (const x of document.querySelectorAll(`[data-act=ci][data-k=${b.dataset.k}]`)) x.setAttribute('aria-pressed', String(x === b));
      return;
    }
    case 'ci-edit': ui.checkin = {}; render(); return;
    case 'ci-cancel': ui.checkin = null; render(); return;
    case 'lighten': {
      const h = P.dayHours(S.engineInput(state, today), today);
      const nh = S.lightenDay(state, today, h, 'Día suave (check-in)');
      return commit(`Hoy ${num(nh, 1)} h en vez de ${num(h, 1)} h; el resto se reparte en los demás días`, { undo: null });
    }
    case 'lighten-undo': S.undoLighten(state, today); return commit('Vuelves a las horas normales de hoy', { explain: true });
    case 'copy-prompt': return copyText(promptFor(b.dataset.p, b.dataset.topic));
    case 'dismiss': state.dismissed.push(b.dataset.k); await S.save(state); render(); return;
    case 'challenge-done': state.challenges[today] = { ...(state.challenges[today] || {}), done: true }; await S.save(state); render(); toast('⭐ ¡Reto superado! Lo estás haciendo genial'); return;
    case 'deep-go': {
      const t = S.topicOf(state, b.dataset.topic); if (!t) return;
      if (state.timer && !confirm('Ya hay una sesión en curso. ¿Descartarla y empezar esta?')) return;
      state.dismissed.push(`deep|${t.id}|${today}`);
      S.startTimer(state, null, { mode: 'pomodoro', free: { examId: t.examId, topicId: t.id, phase: 1, deep: true } });
      unlockAudio(); await S.save(state); render(); timerSheet(); return;
    }
    case 'calib': closeSheet(); ui.calib = null; return calibStartSheet(id);
    case 'calib-go': {
      if (state.timer && !confirm('Ya hay una sesión en curso. ¿Descartarla y empezar a medir?')) return;
      const c = ui.calib;
      S.startTimer(state, null, { mode: 'stopwatch', free: { examId: c.examId || null, topicId: c.topicId || null, phase: Number(c.phase) || 1, calib: { subjectId: c.subjectId } } });
      unlockAudio(); await S.save(state); render(); timerSheet(); return;
    }
    case 'calib-save': {
      const tm = state.timer; if (!tm?.free?.calib) return;
      const f = tm.free;
      const minutes = readNum($('#fMin').value), units = readNum($('#fUnits').value);
      if (minutes < 10) { toast('Hacen falta al menos 10 minutos para medir algo'); return; }
      if (!(units > 0)) { toast('Indica cuántas páginas o ejercicios avanzaste'); return; }
      const perceived = ui.rate?.perceived || 'media';
      const t = S.topicOf(state, f.topicId);
      const inp0 = S.engineInput(state, today);
      const before = examHoursFor(f.calib.subjectId, inp0);
      const entry = S.logFreeSession(state, { examId: f.examId, topicId: f.topicId, phase: t ? f.phase : null, minutes, units: t ? units : null, perceived, note: 'Medición de ritmo' }, today);
      if (!t) { entry.activity = 'Medición de ritmo'; entry.phase = null; }
      const res = S.calibrate(state, { subjectId: f.calib.subjectId, phase: f.phase, unit: t?.unit || 'pages', difficulty: perceived, units, minutes, date: today, logId: entry.id });
      entry.calibrationId = res.id;
      ui.proposalHours.clear(); ui.rate = null;
      S.recompute(state, today);
      const after = examHoursFor(f.calib.subjectId, S.engineInput(state, today));
      await commit(null);
      return calibResultSheet(res, before, after);
    }
    case 'calib-undo': {
      const l = state.log[state.log.length - 1];
      if (l?.calibrationId === id) S.undoLast(state, l.id); else S.undoCalibration(state, id);
      closeSheet(); return commit('Medición deshecha', { explain: true });
    }
    case 'speeds-std': {
      if (!confirm(`¿Usar los valores estándar en ${subjOf(id).name}? Se borran sus velocidades propias y sus mediciones.`)) return;
      S.resetSubjectSpeeds(state, id); state.dismissed.push('calib|' + id); closeSheet();
      return commit('Velocidades estándar', { explain: true });
    }
    case 'water': return waterPlant(id);
    case 'prog': ui.prog = b.dataset.v; render(); return;
    case 'extab': ui.exTab = b.dataset.v; render(); return;
    case 'open-notas': closeSheet(); openNotas(id); return;
    case 'new-subject': return newSubjectSheet();
    case 'ns-save': { const n = $('#nsName').value.trim(); if (!n) { toast('Escribe el nombre'); return; } const sj = S.saveSubject(state, { name: n.slice(0, 60), color: S.nextColor(state) }); closeSheet(); await S.save(state); openNotas(sj.id); return; }
    case 'g-add-comp': { const g = gradesOf(ui.notasId); g.components.push({ id: S.uid('gc'), name: 'Nuevo apartado', weight: 0, min: null }); return saveNotas(true); }
    case 'g-del-comp': { const g = gradesOf(ui.notasId); const c = g.components.find(x => x.id === id); if (!c) return; if (g.items.some(i => i.compId === id) && !confirm(`¿Borrar «${c.name}» y sus notas?`)) return; g.components = g.components.filter(x => x.id !== id); g.items = g.items.filter(i => i.compId !== id); return saveNotas(true); }
    case 'g-add-item': { const g = gradesOf(ui.notasId); const n = g.items.filter(i => i.compId === id).length; g.items.push({ id: S.uid('gi'), compId: id, name: `Nota ${n + 1}`, grade: null, weight: 1 }); return saveNotas(true); }
    case 'g-del-item': { const g = gradesOf(ui.notasId); g.items = g.items.filter(i => i.id !== id); return saveNotas(true); }
    case 'g-target': { const g = gradesOf(ui.notasId); g.target = Math.max(5, Math.min(10, (Number(g.target) || 7) + Number(b.dataset.d))); return saveNotas(true); }
    case 'g-import': { const e = S.examOf(state, id); const g = gradesOf(ui.notasId); if (!e?.result || e.result.grade == null) return; const comp = g.components.find(c => /exam/i.test(c.name)) || [...g.components].sort((a, c) => c.weight - a.weight)[0]; if (!comp) { toast('Añade antes un apartado'); return; } g.items.push({ id: S.uid('gi'), compId: comp.id, name: `Examen del ${dmed(e.date)}`, grade: e.result.grade, weight: 1, examId: e.id }); return saveNotas(true, `Nota añadida a «${comp.name}»`); }
    case 'g-skip-import': { const g = gradesOf(ui.notasId); g.skipped = [...(g.skipped || []), id]; return saveNotas(true); }
    case 'open-pack': {
      const st = $('#sheet .packstage'); if (!st || st.classList.contains('open')) return;
      st.classList.add('open');
      const rd = matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => { burst(st.closest('.rw').dataset.big === '1' ? 70 : 30); $('#sheet .packsum').hidden = false; $('#rwNext').hidden = false; }, rd ? 0 : 1300);
      return;
    }
    case 'trade': {
      const c = R.trade(state.rewards, b.dataset.v, today); if (!c) return;
      await S.save(state); render();
      ui.sheet = { kind: 'card' };
      openSheet(`<h2 style="text-align:center">¡Cambio hecho!</h2><p class="sub" style="text-align:center">${R.TRADE[b.dataset.v]} repetidos por un cromo nuevo</p><div class="cardview">${cardHTML(c, { big: true })}</div><div class="actions"><button class="btn wide" data-act="close">Al álbum</button></div>`);
      burst(30); return;
    }
    case 'rw-next': closeSheet(); return;
    case 'card': return cardSheet(id);
    case 'prog-cromos': go('progreso', { prog: 'cromos' }); return;
    case 'stats': ui.stats = b.dataset.v; ui.statsOffset = 0; render(); return;
    case 'stats-nav': ui.statsOffset += Number(b.dataset.d); render(); return;
    case 'phases-auto': ui.editor.exam.phases = null; for (const t of ui.editor.topics) delete t.phases; rerenderEditor(); return;
    case 'phases-custom': ui.editor.exam.phases = P.autoPhases({ amount: 1, exercises: ui.editor.topics.some(t => Number(t.exercises) > 0) ? 1 : 0 }, ui.editor.exam); rerenderEditor(); return;
    case 'topic-custom': { const t = ui.editor.topics[Number(b.dataset.i)]; t.phases = P.topicPhases(t, ui.editor.exam).all.slice(); rerenderEditor(); return; }
    case 'claude-list': return copyText(C.PROMPTS.topicList({ subject: (ui.editor.subjectId ? subjOf(ui.editor.subjectId).name : ui.editor.subjectName) || '', type: P.EXAM_TYPES[ui.editor.exam.type]?.label.toLowerCase() }), 'Prompt copiado. Pégalo en Claude y adjunta tus apuntes y boletines');
    case 'claude-paste': {
      try {
        const txt = await navigator.clipboard.readText();
        if (!txt.trim()) { toast('El portapapeles está vacío: copia antes la respuesta de Claude'); return; }
        ui.editor.paste = txt; return parseIntoEditor();
      } catch (e) { toast('No puedo leer el portapapeles: pega la respuesta en el recuadro y pulsa «Convertir en temas»'); return; }
    }
    case 'timer-open': return timerSheet();
    case 'timer-back': S.resumeTimer(state); await S.save(state); return timerSheet();
    case 'timer-pause': S.pauseTimer(state); await S.save(state); timerSheet(); return;
    case 'timer-resume': S.resumeTimer(state); await S.save(state); timerSheet(); return;
    case 'timer-skip': S.skipBreak(state); await S.save(state); lastPomo = null; timerSheet(); return;
    case 'timer-cancel': if (!confirm('¿Descartar la sesión? No se registrará nada.')) return; S.cancelTimer(state); closeSheet(); return commit();
    case 'timer-finish': {
      const tm = state.timer; S.pauseTimer(state); await S.save(state);
      const mins = S.timerStudyMinutes(tm);
      if (tm.task) return finishSheet(tm.task, 'done', mins);
      if (tm.free?.calib) return calibFinishSheet(mins);
      return freeFinishSheet(mins);
    }
    case 'free-save': {
      const tm = state.timer; if (!tm) return;
      const f = tm.free || {};
      const minutes = readNum($('#fMin').value);
      if (minutes <= 0) { toast('Indica los minutos'); return; }
      const units = $('#fUnits') ? readNum($('#fUnits').value) : null;
      S.logFreeSession(state, { ...f, minutes, units, note: $('#fNote').value.trim(), ...ratingValues() }, today);
      closeSheet(); ui.free = null;
      return commit(`Sesión registrada: ${fmtMin(minutes)}${f.topicId ? ' · agenda recalculada' : ''}`, { undo: lastLogUndo() });
    }
    case 'rate': {
      ui.rate[b.dataset.k] = ui.rate[b.dataset.k] === b.dataset.v && b.dataset.k !== 'perceived' ? null : b.dataset.v;
      if ($('#rApply')) ui.rate.apply = $('#rApply').checked;
      const s = ui.sheet;
      if (s?.kind === 'finish') { const t = findTask(s.id) || state.timer?.task; if (t) finishSheet(t, s.status, s.minutes); }
      else if (s?.kind === 'free-finish') freeFinishSheet(s.minutes);
      else if (s?.kind === 'calib-finish') calibFinishSheet(s.minutes);
      return;
    }
    case 't-done': {
      const t = findTask(id); if (!t) return;
      ui.rate = null;
      return finishSheet(t, 'done');
    }
    case 't-partial': { const t = findTask(id); if (t) { ui.rate = null; finishSheet(t, 'partial'); } return; }
    case 'f-save': {
      const t = findTask(id) || state.timer?.task; if (!t) return;
      const s = ui.sheet;
      const minutes = readNum($('#fMin').value);
      const units = $('#fUnits') ? readNum($('#fUnits').value) : null;
      const scoreRaw = $('#fScore')?.value;
      const score = scoreRaw ? Math.max(0, Math.min(100, readNum(scoreRaw))) / 100 : null;
      let status = s.status;
      if (t.kind === 'phase' && units != null && units < t.units - 0.05) status = 'partial';
      S.finishTask(state, t, status, { minutes, units, score, ...ratingValues() }, today);
      closeSheet(); return commit(status === 'partial' ? 'Registrado en parte: lo que falta se reparte' : `Hecho: ${t.activity}`, { undo: lastLogUndo() });
    }
    case 't-skip': { const t = findTask(id); if (!t) return; S.finishTask(state, t, 'skipped', {}, today); closeSheet(); return commit(null, { explain: true, undo: lastLogUndo() }); }
    case 't-move': { const t = findTask(id); if (t) moveSheet(t); return; }
    case 'mv-save': { const t = findTask(id); const d = $('#mvDate').value; if (!t || !d || d < today) return; S.pinTask(state, t, d); closeSheet(); return commit(`Movida al ${dlong(d)} y fijada`, { explain: true }); }
    case 't-dur': { const t = findTask(id); if (t) durSheet(t); return; }
    case 'ds': { const s = ui.sheet; s.value = Math.max(15, Math.min(240, s.value + Number(b.dataset.d))); $('#dsv').textContent = fmtMin(s.value); return; }
    case 'ds-save': { const t = findTask(id); if (!t) return; S.pinTask(state, t, t.date, ui.sheet.value); closeSheet(); return commit(null, { explain: true }); }
    case 't-pin': { const t = findTask(id); if (!t) return; S.pinTask(state, t, t.date); closeSheet(); return commit('Fijada: el reajuste no la moverá'); }
    case 't-unpin': S.unpinTask(state, id); closeSheet(); return commit('Ya no está fijada', { explain: true });
    case 'speed-accept': { const p = S.speedProposals(state, today)[Number(b.dataset.i)]; if (!p) return; S.setSpeed(state, { ...p, value: p.proposed, source: 'learned' }); ui.proposalHours.clear(); return commit('Velocidad actualizada', { explain: true }); }
    case 'speed-dismiss': { const p = S.speedProposals(state, today)[Number(b.dataset.i)]; if (!p) return; state.dismissed.push(S.proposalKey(p)); await S.save(state); render(); return; }
    case 'speeds-reset': if (!confirm('¿Volver a las velocidades iniciales? Se borran las manuales y las aprendidas generales.')) return; state.speeds = state.speeds.filter(s => s.subjectId); return commit('Velocidades restablecidas', { explain: true });
    case 'wh': {
      const i = Number(b.dataset.i);
      state.availability.weekly[i] = Math.max(0, Math.min(16, state.availability.weekly[i] + Number(b.dataset.d)));
      if (ui.view === 'onb') { await S.save(state); render(); return; }
      return commit(null);
    }
    case 'set-step': return setStep(b.dataset.k, Number(b.dataset.d));
    case 'set-pacing': state.settings.pacing = b.dataset.v === 'ahead' ? 'ahead' : 'even'; return commit(null, { explain: true });
    case 'add-override': return daySheetPick();
    case 'pick-day': { const d = $('#pickDate').value; if (!d) return; daySheet(d); return; }
    case 'export': return doExport();
    case 'reset': if (!confirm('¿Borrar todos los datos de este dispositivo? No se puede deshacer.')) return; state = S.emptyState(); ui.view = 'onb'; ui.onb = 0; closeSheet(); await S.save(state); render(); return;
    case 'onb-next': ui.onb++; await S.save(state); render(); scrollTo(0, 0); return;
    case 'onb-prev': ui.onb = Math.max(0, ui.onb - 1); render(); return;
    case 'onb-done': state.onboarded = true; await S.save(state); ui.editor = newDraft(); ui.view = 'examenes'; go('editor'); return;
    // editor
    case 'seg': ui.editor.exam[b.dataset.f] = b.dataset.v; rerenderEditor(); return;
    case 'step': {
      const f = b.dataset.f, d = Number(b.dataset.d), e = ui.editor.exam;
      if (f === 'target') e.target = Math.max(0, Math.min(10, (Number(e.target) || 0) + d));
      if (f === 'intenseDays') { e.intenseDays = Math.max(0, Math.min(7, intenseOf(e) + d)); e.eveExclusive = e.intenseDays > 0; }
      if (f === 'finalReviewDays') e.finalReviewDays = Math.max(0, Math.min(14, (Number(e.finalReviewDays) || 0) + d));
      rerenderEditor(); return;
    }
    case 'color': ui.editor.color = b.dataset.v; rerenderEditor(); return;
    case 'phase-toggle': {
      const f = Number(b.dataset.f);
      const e = ui.editor.exam;
      let target;
      if (b.dataset.scope === 'exam') target = e.phases;
      else { const t = ui.editor.topics[Number(b.dataset.i)]; if (!Array.isArray(t.phases) || !t.phases.length) t.phases = (Array.isArray(e.phases) && e.phases.length ? e.phases : P.topicPhases(t, e).all).slice(); target = t.phases; }
      const i = target.indexOf(f);
      if (i >= 0) { if (target.length === 1) { toast('Deja al menos una fase'); return; } target.splice(i, 1); } else target.push(f);
      target.sort((a, c) => P.PHASE_ORDER.indexOf(a) - P.PHASE_ORDER.indexOf(c));
      rerenderEditor(); return;
    }
    case 'phase-reset': { const t = ui.editor.topics[Number(b.dataset.i)]; delete t.phases; rerenderEditor(); return; }
    case 'parse': return parseIntoEditor();
    case 'add-topic': ui.editor.topics.push({ name: `Tema ${ui.editor.topics.length + 1}`, amount: 0, exercises: 0, unit: 'pages', difficulty: '', importance: 'media', initialPhase: 0, initialProgress: 0 }); rerenderEditor(); return;
    case 'del-topic': ui.editor.topics.splice(Number(b.dataset.i), 1); rerenderEditor(); return;
    case 'save-exam': return saveEditor();
    case 'delete-exam': {
      if (!confirm('¿Eliminar este examen, sus temas y su progreso?')) return;
      S.deleteExam(state, id); ui.stack = []; ui.editor = null; ui.view = 'examenes'; closeSheet();
      return commit('Examen eliminado', { explain: true });
    }
    case 'archive-ask': { if (!confirm('¿Archivar el examen? Sus tareas desaparecen de la agenda.')) return; S.archiveExam(state, id, null); ui.view = 'examenes'; ui.stack = []; return commit('Examen archivado', { explain: true }); }
    case 'archive': {
      const g = $('#gradeIn')?.value; S.archiveExam(state, id, { grade: g ? readNum(g) : null });
      return commit('Examen archivado: su tiempo se reparte entre los demás', { explain: true });
    }
    case 'unarchive': { const e = S.examOf(state, id); e.status = 'active'; return commit('Examen reactivado', { explain: true }); }
    case 'alt-apply': return applyAlt(ui.alts?.[Number(b.dataset.i)]);
    case 'undo-log': return undoLast(id);
  }
}

function unlockAudio() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch (e) {} }

function setStep(k, d) {
  const st = state.settings;
  if (k.startsWith('pomo.')) {
    const f = k.slice(5);
    const lim = { work: [5, 90], brk: [1, 30], long: [5, 60], every: [2, 8] }[f];
    st.pomo[f] = Math.max(lim[0], Math.min(lim[1], st.pomo[f] + d));
    S.save(state); render(); return;
  }
  if (k.startsWith('heat.')) {
    const i = Number(k.slice(5));
    const h = st.heat.slice();
    h[i] = Math.max(0.5, Math.min(16, h[i] + d));
    for (let j = 1; j < 3; j++) if (h[j] <= h[j - 1]) { if (j > i) h[j] = h[j - 1] + 0.5; else h[j - 1] = Math.max(0.5, h[j] - 0.5); }
    st.heat = h; S.save(state); render(); return;
  }
  const lim = { maxSubjectsPerDay: [1, 6], minBlock: [15, 90], maxShare: [0.3, 1], margin: [0, 0.25] }[k];
  st[k] = Math.round(Math.max(lim[0], Math.min(lim[1], (st[k] ?? 0.1) + d)) * 100) / 100;
  return commit(null, { explain: true });
}

function lastLogUndo() { const l = state.log[state.log.length - 1]; return l ? { label: 'Deshacer', id: l.id } : null; }

async function onInput(ev) {
  const el = ev.target;
  if (el.dataset.g && ui.view === 'notas') return gradeInput(el);
  if (ui.view === 'editor' && ui.editor) {
    if (el.dataset.f) {
      const f = el.dataset.f, e = ui.editor.exam;
      if (f === 'subjectName') ui.editor.subjectName = el.value;
      else if (f === 'paste') { ui.editor.paste = el.value; return; }
      else if (f === 'date' || f === 'time') e[f] = el.value;
      else if (f === 'reward') { e.reward = el.value.slice(0, 80); return; }
      else if (f === 'theoryPct') { e.theoryShare = Number(el.value) / 100; el.closest('.field').querySelector('span').textContent = `Teoría: ${el.value} %`; }
      else if (f === 'dailyCapHours') e.dailyCapHours = el.value ? readNum(el.value) : null;
      else if (f === 'eveOtherMin') e.eveOtherMin = el.value === '' ? 90 : Math.max(0, readNum(el.value));
      else return;
      renderPreview(250);
      return;
    }
    if (el.dataset.ti != null && el.tagName === 'INPUT') {
      const t = ui.editor.topics[Number(el.dataset.ti)];
      const f = el.dataset.tf;
      if (f === 'name') t.name = el.value;
      else if (f === 'amount') t.amount = Math.max(0, readNum(el.value));
      else if (f === 'exercises') t.exercises = Math.max(0, readNum(el.value));
      else if (f === 'initialProgress') t.initialProgress = Math.max(0, readNum(el.value));
      renderPreview(300);
    }
  }
}

async function onChange(ev) {
  const el = ev.target;
  if (el.dataset.act === 'import' && el.files?.[0]) {
    try {
      const text = await el.files[0].text();
      const next = S.importJSON(text);
      if (state.exams.length && !confirm('¿Sustituir los datos de este dispositivo por los de la copia?')) return;
      state = next; state.onboarded = true; ui.view = 'hoy'; ui.stack = [];
      return commit('Copia restaurada');
    } catch (e) { toast('No se pudo leer la copia: ' + e.message); }
    return;
  }
  if (el.dataset.free) {
    const f = ui.sheet?.kind === 'free-finish' ? state.timer?.free : ui.free;
    if (!f) return;
    f[el.dataset.free] = el.value;
    if (el.dataset.free === 'examId') { f.topicId = ''; f.phase = ''; }
    if (el.dataset.free === 'topicId') f.phase = '';
    if (ui.sheet?.kind === 'free-finish') { await S.save(state); ui.rate = null; freeFinishSheet(ui.sheet.minutes); } else freeStartSheet();
    return;
  }
  if (el.dataset.calib && ui.calib) {
    ui.calib[el.dataset.calib] = el.value;
    if (el.dataset.calib === 'examId') ui.calib.topicId = '';
    if (el.dataset.calib !== 'phase') { const t = S.topicOf(state, ui.calib.topicId); const seq = t ? P.topicPhases(t, S.examOf(state, ui.calib.examId)).seq : [1, 2, 3, 5]; if (!seq.includes(Number(ui.calib.phase))) ui.calib.phase = String(seq[0] || 1); }
    return calibStartSheet(ui.calib.subjectId);
  }
  if (el.dataset.g && ui.view === 'notas') {
    clearTimeout(gradeSaveT);
    const won = R.checkRewards(state.rewards, rewardCtx());
    await S.save(state);
    if (won.length) { ui.rewardQueue.push(...won); nextReward(); }
    return;
  }
  if (el.id === 'rApply' && ui.rate) { ui.rate.apply = el.checked; return; }
  if (el.dataset.set) { state.settings[el.dataset.set] = el.checked; return commit(null); }
  if (el.dataset.setv) { state.settings[el.dataset.setv] = el.value || '09:00'; await S.save(state); return; }
  if (el.dataset.speed != null) {
    const [subj, unit, phase, diff] = el.dataset.speed.split('|');
    S.setSpeed(state, { subjectId: subj || null, unit, phase: Number(phase), difficulty: diff, value: el.value ? readNum(el.value) : 0, source: 'manual' });
    ui.proposalHours.clear();
    if (ui.view === 'onb') { await S.save(state); return; }
    const keep = ui.sheet?.kind === 'speeds';
    await commit(null, { explain: true });
    if (keep) subjectSpeedsSheet(ui.sheet?.subjectId || subj);
    return;
  }
  if (ui.view === 'editor' && ui.editor) {
    const e = ui.editor.exam;
    if (el.dataset.f === 'subjectId') {
      ui.editor.subjectId = el.value || null;
      if (el.value) {
        const s = S.subjectOf(state, el.value); ui.editor.subjectName = s.name; ui.editor.color = s.color;
        if (ui.editor.isNew) e.phases = lastPhasesFor(el.value);
      } else { ui.editor.subjectName = ''; ui.editor.color = S.nextColor(state); }
      rerenderEditor(); return;
    }
    if (el.dataset.f === 'type') { e.type = el.value; rerenderEditor(); return; }
    if (el.dataset.f === 'eveExclusive') { e.eveExclusive = el.checked; renderPreview(); return; }
    if (el.dataset.f === 'startDate' || el.dataset.f === 'finishDate' || el.dataset.f === 'date') { e[el.dataset.f] = el.value; rerenderEditor(); return; }
    if (el.dataset.ti != null && el.tagName === 'SELECT') {
      const t = ui.editor.topics[Number(el.dataset.ti)];
      const f = el.dataset.tf;
      t[f] = f === 'initialPhase' ? Number(el.value) : el.value;
      if (f === 'initialPhase') rerenderEditor(); else renderPreview();
    }
  }
}

function parseIntoEditor() {
  const rows = P.parseTopicList(ui.editor.paste);
  if (!rows.length) { toast('Pega una línea por tema, por ejemplo «Tema 1. Fotosíntesis — 23 págs»'); return; }
  const base = { unit: 'pages', importance: 'media', initialPhase: 0, initialProgress: 0 };
  ui.editor.topics.push(...rows.map(r => (r.unit === 'exercises'
    ? { ...base, name: r.name, amount: 0, exercises: r.amount, difficulty: '' }
    : { ...base, name: r.name, amount: r.amount, exercises: r.exercises || 0, difficulty: r.difficulty || '', importance: r.importance || 'media' })));
  ui.editor.paste = '';
  const unk = rows.filter(r => r.unknown).length;
  rerenderEditor();
  toast(`${rows.length} tema${rows.length > 1 ? 's' : ''} añadido${rows.length > 1 ? 's' : ''}${unk ? ` (${unk} sin número: complétalos)` : ''}. Revisa páginas, ejercicios y dificultad`);
}

function rerenderEditor() {
  const y = scrollY;
  render();
  scrollTo(0, y);
}

async function saveEditor() {
  const d = ui.editor, e = d.exam;
  const name = (d.subjectId ? S.subjectOf(state, d.subjectId)?.name : d.subjectName || '').trim();
  if (!name) { toast('Escribe el nombre de la asignatura'); return; }
  if (!e.date || e.date <= today) { toast('La fecha del examen tiene que ser posterior a hoy'); return; }
  if (e.startDate && e.finishDate && e.finishDate < e.startDate) { toast('El día de fin del temario es anterior al de inicio'); return; }
  const subj = d.subjectId ? S.subjectOf(state, d.subjectId) : S.saveSubject(state, { name, color: d.color });
  const topics = d.topics.filter(t => (t.name || '').trim() || t.amount || t.exercises).map(cleanTopic);
  const exam = cleanExam({ ...e, subjectId: subj.id, target: Number(e.target) || 5, finalReviewDays: Number(e.finalReviewDays) || 0 });
  if (!e.startDate) exam.startDate = null;
  if (!e.finishDate || e.finishDate >= e.date) exam.finishDate = null;
  delete exam.subjectName;
  if (d.isNew) delete exam.id;
  const saved = S.saveExam(state, exam, topics);
  if (d.isNew) {
    const est = P.estimateExam(S.engineInput(state, today), S.examOf(state, saved.id));
    S.examOf(state, saved.id).estimatedMinutes = est.total;
  }
  ui.editor = null;
  ui.stack = [];
  ui.view = 'examen'; ui.examId = saved.id;
  await commit(d.isNew ? 'Examen creado: la agenda ya está en Hoy' : null, { explain: !d.isNew });
  scrollTo(0, 0);
}

async function toggleFreeDay(date) {
  const ov = state.availability.overrides[date];
  if (ov?.free) { S.clearOverride(state, date); closeSheet(); return commit(`${cap1(dlong(date))} vuelve a ser de estudio`, { explain: true }); }
  const warn = [];
  for (const e of S.activeExams(state)) {
    const es = state.plan?.estimates.find(x => x.examId === e.id);
    if (date === P.addDays(e.date, -1)) warn.push(`es la víspera del examen de ${subjOf(e.subjectId).name}`);
    else if (es && date >= es.windowStart && date < e.date) warn.push(`cae en la ventana de repaso final de ${subjOf(e.subjectId).name}`);
  }
  if (warn.length && !confirm(`Ojo: ${warn.join(' y ')}. Ahí es donde más cuesta recolocar. ¿Marcarlo libre igualmente?`)) return;
  const note = prompt('Motivo (opcional): enferma, un plan, un viaje…', '');
  if (note === null) return;
  const pinnedThere = state.pinned.filter(p => p.date === date);
  if (pinnedThere.length) {
    const to = prompt(`Tienes ${pinnedThere.length} tarea${pinnedThere.length > 1 ? 's' : ''} fijada${pinnedThere.length > 1 ? 's' : ''} ese día. ¿A qué día la${pinnedThere.length > 1 ? 's' : ''} muevo? (AAAA-MM-DD; vacío para devolverlas a la bolsa)`, P.addDays(date, 1));
    if (to === null) return;
    for (const p of pinnedThere) { if (/^\d{4}-\d{2}-\d{2}$/.test(to) && to > date) { p.date = to; p.movedFrom = date; } else S.unpinTask(state, p.id); }
  }
  const lost = tasksOn(date).reduce((s, t) => s + t.minutes, 0);
  const lastExam = S.activeExams(state).map(e => e.date).sort().pop();
  S.setFreeDay(state, date, note.trim());
  closeSheet();
  S.recompute(state, today);
  const useful = state.plan.days.filter(d => d.date > date && d.capacity > 0).length || 1;
  const per = Math.round(lost / useful);
  await S.save(state); render();
  toast(`Día libre el ${dmed(date)}: ${per ? `+${fmtMin(per)}/día hasta el ${dmed(lastExam)}` : 'no cambia el reparto'}. El plan ${state.plan.status === 'viable' ? 'sigue Viable' : `queda ${STATUS[state.plan.status]}`}.`, { label: 'Deshacer', fn: async () => { S.clearOverride(state, date); await commit('Día libre deshecho', { explain: true }); } });
}

function daySheetPick() {
  ui.sheet = { kind: 'pick' };
  openSheet(`<h2>Añadir día especial</h2><label class="field"><span>Día</span><input class="inp" id="pickDate" type="date" min="${today}" value="${P.addDays(today, 1)}"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="pick-day">Siguiente</button></div>`);
}

function logSheet(id) {
  const l = state.log.find(x => x.id === id); if (!l) return;
  ui.sheet = { kind: 'log', id };
  openSheet(`<h2>${esc(l.activity)}</h2><p class="sub">${esc([l.subject, l.topic].filter(Boolean).join(' · '))} · ${esc(l.objective || '')}</p>
    <dl class="kv" style="margin-top:12px"><dt>Estado</dt><dd>${{ done: 'hecha', partial: 'parcial', skipped: 'saltada' }[l.status]}${l.kind === 'free' ? ' (sesión libre)' : ''}</dd><dt>Minutos</dt><dd>${l.minutes}</dd>${l.units != null ? `<dt>Unidades</dt><dd>${num(l.units, 1)}</dd>` : ''}${l.score != null ? `<dt>Resultado</dt><dd>${Math.round(l.score * 100)} %</dd>` : ''}
    ${l.perceived ? `<dt>Te resultó</dt><dd>${P.DIFF_LABEL[l.perceived]}${l.difficultyChanged ? ' (tema actualizado)' : ''}</dd>` : ''}${l.understanding ? `<dt>Entendimiento</dt><dd>${l.understanding}/5 · ${UNDERSTAND[l.understanding]}</dd>` : ''}${l.effort ? `<dt>Esfuerzo</dt><dd>${l.effort}/5 · ${EFFORT[l.effort]}</dd>` : ''}</dl>
    ${l === state.log[state.log.length - 1] ? `<div class="actions"><button class="btn danger wide" data-act="undo-log" data-id="${l.id}">Deshacer este registro</button></div>` : '<p class="hint">Solo se puede deshacer el último registro.</p>'}`);
}

async function undoLast(id) {
  if (!S.undoLast(state, id)) return;
  closeSheet();
  return commit('Registro deshecho');
}

async function applyAlt(a) {
  if (!a) return;
  const p = a.patch;
  const note = `${a.label}: ${a.detail} (${dmed(today)})`;
  if (p.addHours != null) {
    state.availability.weekly = state.availability.weekly.map(h => (h > 0 ? h + p.addHours : h));
    for (const o of Object.values(state.availability.overrides)) if (o.hours > 0) o.hours += p.addHours;
    for (const e of S.activeExams(state)) e.applied = [...(e.applied || []), note];
  } else if (p.addDays) {
    for (const d of p.addDays) state.availability.overrides[d] = { hours: p.hours, note: 'Día añadido (alternativa)' };
    for (const e of S.activeExams(state)) e.applied = [...(e.applied || []), note];
  } else if (p.examId) {
    const e = S.examOf(state, p.examId);
    if (p.finalReviewDays != null) { e.finalReviewDays = p.finalReviewDays; e.finishDate = null; }
    if (p.target != null) e.target = p.target;
    e.applied = [...(e.applied || []), note];
  } else if (p.minDepthLow) {
    for (const e of S.activeExams(state)) { e.minDepthLow = true; e.applied = [...(e.applied || []), note]; }
  }
  closeSheet();
  return commit(`Aplicado: ${a.label}`, { explain: true });
}

async function doExport() {
  const blob = new Blob([S.exportJSON(state)], { type: 'application/json' });
  const name = `academia-${today}.json`;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Copia de Academia' }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* --------------------------------------------------------------- avisos */
let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? ` <button class="toast-act" id="toastAct">${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) $('#toastAct').onclick = () => { el.hidden = true; if (action.fn) action.fn(); else if (action.id) undoLast(action.id); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 3500);
}

/* ------------------------------------------------------- service worker */
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const show = () => { if (reg.waiting && navigator.serviceWorker.controller) $('#update').hidden = false; };
    show();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') show(); }); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

/* ------------------------------------------------------------ BIOCROMOS */
function rewardCtx() {
  const exams = state.exams.filter(e => e.result && e.result.grade != null).map(e => ({ id: e.id, subject: subjOf(e.subjectId).name, target: e.target, grade: e.result.grade, reward: e.reward }));
  const subjects = Object.entries(state.grades || {}).map(([id, g]) => { const c = Gr.computeGrades(g); return { id, name: subjOf(id).name, reached: c.reachedTarget, grade: c.final, target: c.target, reward: g.reward }; });
  return { today, log: state.log, pendingToday: tasksOn(today).length, addDays: P.addDays, exams, subjects };
}

function cardHTML(c, { big = false } = {}) {
  return `<span class="bc r-${c.r}${big ? ' big' : ''}"><span class="bc-r"><i>#${String(c.no).padStart(3, '0')}</i>${R.RARITY[c.r]}</span><span class="bc-e" aria-hidden="true">${c.e}</span><b class="bc-n">${esc(c.name)}</b>${big ? `<span class="bc-c">${esc(R.COLLECTION[c.col])}</span><span class="bc-f">${esc(c.fact)}</span>` : ''}</span>`;
}

function gameStrip(list, logs) {
  const rw = state.rewards;
  const doneN = logs.filter(l => l.status !== 'skipped' && (l.minutes || 0) > 0).length;
  const skipped = logs.some(l => l.status === 'skipped');
  const total = doneN + list.length + logs.filter(l => l.status === 'skipped').length;
  const got = rw.days[today];
  const streak = R.streakOf(rw, got ? today : P.addDays(today, -1), P.addDays);
  const owned = Object.keys(rw.cards).length;
  if (got) {
    return `<button class="game done" data-act="prog-cromos"><span class="gpack" aria-hidden="true">${R.CARD[got[0]]?.e || '🎴'}</span><span class="gtx"><b>¡Día completado!</b><small>Sobre de hoy abierto · álbum ${owned}/${R.CARDS.length}</small></span>${streak > 1 ? `<span class="gstreak">🔥 ${streak}</span>` : ''}</button>`;
  }
  if (!total) return '';
  const dots = Array.from({ length: Math.min(total, 10) }, (_, i) => `<i class="${i < doneN ? 'on' : ''}"></i>`).join('');
  const msg = skipped ? 'Hoy has saltado una tarea: el sobre de hoy se queda cerrado. Mañana, otro.'
    : list.length === 1 ? 'Te queda <b>una tarea</b> para abrir el sobre de hoy' : `Completa las <b>${list.length} tareas</b> de hoy y abre un sobre de ${R.PACK_SIZE} Biocromos`;
  const st = streak ? `🔥 ${streak} día${streak > 1 ? 's' : ''} seguido${streak > 1 ? 's' : ''} · ${7 - streak % 7} más para un sobre especial` : '7 días completos seguidos = sobre especial con un raro seguro';
  return `<button class="game" data-act="prog-cromos"><span class="gpack" aria-hidden="true">🎴</span><span class="gtx"><span class="gmsg">${msg}</span><span class="gdots">${dots}</span><small>${st}</small></span></button>`;
}

function albumSection() {
  const rw = state.rewards;
  const owned = R.CARDS.filter(c => rw.cards[c.id]).length;
  const dups = R.dupCount(rw);
  const tradeBtn = r => `<button class="btn small${R.canTrade(rw, r) ? '' : ' sec'}" data-act="trade" data-v="${r}" ${R.canTrade(rw, r) ? '' : 'disabled'}>${R.TRADE[r]} → 1 ${r === 'comun' ? 'común' : r === 'rara' ? 'raro' : 'legendario'}</button>`;
  let h = `<div class="card albhead"><div class="albn"><b>${owned}</b><span>/ ${R.CARDS.length} Biocromos</span></div>
    <div class="bar"><i style="width:${owned / R.CARDS.length * 100}%"></i></div>
    <div class="albstats"><span><b>${R.CARDS.filter(c => c.r === 'rara' && rw.cards[c.id]).length}</b>/${R.CARDS.filter(c => c.r === 'rara').length} raros</span><span><b>${R.CARDS.filter(c => c.r === 'legendaria' && rw.cards[c.id]).length}</b>/${R.CARDS.filter(c => c.r === 'legendaria').length} legendarios</span><span><b>${dups}</b> repetidos</span></div>
    <details class="rulesd"><summary>Cómo se consiguen</summary><ul class="rules">
    <li><b>Completa todas las tareas del día</b> → un sobre de ${R.PACK_SIZE} cromos (el quinto puede ser raro o, con mucha suerte, legendario).</li>
    <li><b>7 días completos seguidos</b> → sobre especial con un raro seguro.</li>
    <li><b>Supera tu nota objetivo</b> en un examen o en la nota final → sobre dorado con un legendario nuevo y tu premio.</li>
    <li><b>Completa una colección</b> → sobre de regalo.</li>
    <li>Ojo: <b>salen muchos repetidos</b>, como en los álbumes de verdad. Cámbialos aquí abajo.</li></ul></details></div>
  <h2 class="sh">Cambiar repetidos</h2><div class="card trade"><p>Tienes <b>${dups}</b> repetido${dups === 1 ? '' : 's'}. Cámbialos por un cromo que <b>no</b> tengas.</p><div class="row-gap">${tradeBtn('comun')}${tradeBtn('rara')}${tradeBtn('legendaria')}</div></div>`;
  if (owned === R.CARDS.length) h += '<p class="albdone card">🏆 ¡Álbum completo! Eres oficialmente una máquina de la biotecnología.</p>';
  for (const [k, name] of R.COLLECTIONS) {
    const cs = R.CARDS.filter(c => c.col === k), have = cs.filter(c => rw.cards[c.id]).length;
    h += `<h2 class="sh">${esc(name)} <small class="mut">${rw.cols[k] ? '✓ ' : ''}${have}/${cs.length}</small></h2><div class="album">`;
    h += cs.map(c => rw.cards[c.id]
      ? `<button class="slot" data-act="card" data-id="${c.id}">${cardHTML(c)}${rw.cards[c.id].n > 1 ? `<i class="dupn">×${rw.cards[c.id].n}</i>` : ''}</button>`
      : `<span class="slot locked r-${c.r}" aria-label="Cromo ${c.no} sin conseguir"><span>${String(c.no).padStart(3, '0')}</span></span>`).join('');
    h += '</div>';
  }
  return h;
}

const WHY = { day: 'día completado', streak: 'racha de 7 días', exam: 'objetivo superado en un examen', subject: 'nota final por encima del objetivo', collection: 'colección completada', trade: 'cambio de repetidos' };
function cardSheet(id) {
  const c = R.CARD[id], got = state.rewards.cards[id]; if (!c || !got) return;
  ui.sheet = { kind: 'card' };
  openSheet(`<div class="cardview">${cardHTML(c, { big: true })}</div><p class="hint" style="text-align:center">Conseguido el ${dmed(got.date)} · ${WHY[got.why] || ''}${got.n > 1 ? ` · lo tienes ×${got.n}` : ''}</p><div class="actions"><button class="btn wide" data-act="close">Cerrar</button></div>`);
}

function nextReward() { const w = ui.rewardQueue.shift(); if (w) rewardSheet(w); }
function rewardSheet(w) {
  ui.sheet = { kind: 'reward' };
  const big = w.kind === 'exam' || w.kind === 'subject';
  const f2 = x => num(Gr.r2(x), 2);
  const title = w.kind === 'day' ? '¡Día completado!' : w.kind === 'streak' ? `¡${w.streak} días seguidos!` : w.kind === 'collection' ? '¡Colección completa!' : `¡Objetivo superado en ${esc(w.label)}!`;
  const sub = w.kind === 'day' ? `${w.streak > 1 ? `🔥 ${w.streak} días seguidos. ` : ''}Todas las tareas de hoy, hechas. Te has ganado un sobre.`
    : w.kind === 'streak' ? 'Una semana entera sin fallar un día: sobre especial con un raro seguro.'
    : w.kind === 'collection' ? `Has completado «${esc(w.label)}». Sobre de regalo.`
    : `${w.kind === 'exam' ? 'Has sacado' : 'Tu nota final es'} un ${f2(w.grade)} y tu objetivo era ${num(w.target, 1)}. Sobre dorado con un legendario.`;
  const nNew = w.cards.filter(x => !x.dup).length;
  openSheet(`<div class="rw" data-big="${big ? 1 : 0}"><h2>${title}</h2><p class="sub">${sub}</p>
    ${w.reward ? `<div class="prize">🎁 Te has ganado: <b>${esc(w.reward)}</b></div>` : ''}
    <div class="packstage">
      <button class="pack${big ? ' gold' : w.kind === 'streak' ? ' blue' : ''}" data-act="open-pack" aria-label="Abrir el sobre"><span class="tear"></span><span class="packart" aria-hidden="true">🧬</span><b>Biocromos</b><small>${R.PACK_SIZE} cromos · toca para abrir</small></span></button>
      <div class="fan">${w.cards.map((x, i) => `<div class="fcard" style="--i:${i}"><div class="fin">${cardHTML(x.card)}<span class="badge ${x.dup ? 'dup' : 'new'}">${x.dup ? `Repe ×${x.n}` : '¡Nuevo!'}</span></div></div>`).join('')}</div>
    </div>
    <p class="packsum" hidden>${nNew ? `<b>${nNew} nuevo${nNew > 1 ? 's' : ''}</b>` : '<b>Ninguno nuevo</b>'} · ${w.cards.length - nNew} repetido${w.cards.length - nNew === 1 ? '' : 's'}${nNew ? '' : '. Mala suerte… ¡cámbialos en el álbum!'}</p>
    <div class="actions"><button class="btn wide" id="rwNext" data-act="rw-next" hidden>${ui.rewardQueue.length ? 'Siguiente sobre' : 'Guardar en el álbum'}</button></div></div>`);
  if (big) setTimeout(() => burst(50), 250);
}

function burst(n) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['#ffcc00', '#ff8a3d', '#4cb963', '#26a98d', '#6f8cff', '#ff6fa1'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${50 + (Math.random() - .5) * 70}%;background:${cols[i % cols.length]};--dx:${(Math.random() - .5) * 220}px;--dy:${-(160 + Math.random() * 260)}px;--rot:${(Math.random() - .5) * 900}deg;animation-delay:${Math.random() * 120}ms`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2000);
}

/* ---------------------------------------------------------------- NOTAS */
function exTabs() {
  return `<div class="seg big" role="group"><button data-act="extab" data-v="examenes" aria-pressed="${ui.exTab !== 'notas'}">Exámenes</button><button data-act="extab" data-v="notas" aria-pressed="${ui.exTab === 'notas'}">Notas</button></div>`;
}

function gradesOf(sid) {
  if (!state.grades[sid]) {
    const ex = state.exams.filter(e => e.subjectId === sid).sort((a, b) => b.date.localeCompare(a.date))[0];
    state.grades[sid] = Gr.emptyGrades(Math.max(5, ex?.target ?? 7));
  }
  return state.grades[sid];
}
function openNotas(sid) { if (!S.subjectOf(state, sid)) return; ui.notasId = sid; go('notas'); }
async function saveNotas(full, msg) { if (full) return commit(msg || null); await S.save(state); }
const n2 = x => num(Gr.r2(x), 2);
const gfmt = x => (x == null ? '' : String(x).replace('.', ','));

function viewNotasList() {
  setTop('Exámenes', { actions: `<button class="txt-btn" data-act="new-subject">+ Asignatura</button>` });
  let h = `<h1 class="lt">Exámenes</h1><p class="lsub">Tus notas y la nota final de cada asignatura</p>` + exTabs();
  const subs = [...state.subjects].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (!subs.length) return h + `<div class="card empty"><b>Sin asignaturas</b>Añade una para apuntar sus notas y calcular la final con los porcentajes de la guía docente.<br><button class="btn" data-act="new-subject">Añadir asignatura</button></div>`;
  for (const s of subs) {
    const g = state.grades[s.id], c = g ? Gr.computeGrades(g) : null;
    const val = c?.finished ? c.final : c?.provisional;
    const lab = c?.finished ? 'Nota final' : c?.provisional != null ? `Media provisional · evaluado el ${num(c.gradedWeight, 0)} %` : 'Sin notas todavía';
    h += `<button class="ecard gcard" data-act="open-notas" data-id="${s.id}" style="--c:${esc(s.color)}"><span class="eblob"></span>
      <div class="gtop"><div><h3>${esc(s.name)}</h3><p class="meta">${lab}${g ? ` · objetivo ${num(g.target, 1)}` : ''}</p></div><b class="gbig${c?.finished ? ' fin' : ''}">${val == null ? '–' : n2(val)}</b></div>
      ${c ? `<div class="bar"><i style="width:${Math.min(100, c.gradedWeight)}%;background:${esc(s.color)}"></i></div>` : ''}
      ${c?.reachedTarget ? '<p class="gok">🏆 Objetivo superado</p>' : ''}</button>`;
  }
  return h;
}

function newSubjectSheet() {
  ui.sheet = { kind: 'new-subject' };
  openSheet(`<h2>Nueva asignatura</h2><p class="sub">Para apuntar sus notas aunque aún no tenga examen en la agenda.</p>
    <label class="field"><span>Nombre</span><input class="inp" id="nsName" placeholder="Biotecnología Vegetal" autocomplete="off"></label>
    <div class="actions"><button class="btn sec" data-act="close">Cancelar</button><button class="btn" data-act="ns-save">Crear</button></div>`);
}

function notasSummary(g) {
  const c = Gr.computeGrades(g);
  const big = c.finished ? n2(c.final) : c.provisional != null ? n2(c.provisional) : '–';
  const lab = c.finished ? 'Nota final' : c.provisional != null ? 'Media de lo calificado' : 'Aún sin notas';
  const L = [];
  if (c.gradedWeight > 0 && !c.finished) L.push(`Llevas asegurados <b>${n2(c.secured)}</b> puntos de 10: has evaluado el ${num(c.gradedWeight, 0)} % de la asignatura.`);
  if (!c.finished && c.pendingWeight > 0 && c.target != null) {
    if (c.needed <= 0) L.push(`🎉 Tu objetivo (${num(c.target, 1)}) ya está asegurado, pase lo que pase en lo que queda.`);
    else if (c.needed > 10) L.push(`Con lo que queda, el máximo posible es <b>${n2(c.maxPossible)}</b>: tu objetivo de ${num(c.target, 1)} ya no se alcanza. Puedes bajarlo arriba.`);
    else L.push(`Para llegar a tu <b>${num(c.target, 1)}</b> necesitas una media de <b>${n2(c.needed)}</b> en lo que te queda (${num(c.pendingWeight, 0)} % de la nota).`);
    if (c.passNeeded > 10) L.push('⚠️ Ni con un 10 en lo que queda llegarías al 5.');
    else if (c.passNeeded > 0 && c.target > 5) L.push(`Para aprobar (5): una media de ${n2(c.passNeeded)}.`);
  }
  for (const comp of c.components) if (comp.min != null && !comp.done) L.push(`En «${esc(comp.name)}» necesitas al menos un ${num(comp.min, 1)} para que haga media.`);
  for (const comp of c.belowMin) L.push(`⚠️ No llegas al mínimo de ${num(comp.min, 1)} en «${esc(comp.name)}» (tienes ${n2(comp.avg)}). Según tu guía docente, la asignatura podría quedar suspensa aunque la media dé más: compruébalo.`);
  if (c.finished) L.push(c.reachedTarget ? `🏆 ¡Objetivo superado! Tu objetivo era un ${num(c.target, 1)}.` : c.final >= 5 && !c.belowMin.length ? `Aprobada. Tu objetivo era un ${num(c.target, 1)}.` : '');
  if (Math.abs(c.weightSum - 100) > 0.01) L.push(`⚠️ Los apartados suman ${num(c.weightSum, 1)} %, no 100 %. Revisa los porcentajes de la guía docente.`);
  return `<div class="gsum card${c.reachedTarget ? ' win' : ''}"><div class="gsh"><small>${lab}</small><b>${big}</b></div>${c.gradedWeight > 0 ? `<div class="bar"><i style="width:${Math.min(100, c.gradedWeight)}%"></i></div>` : ''}${L.filter(Boolean).map(x => `<p>${x}</p>`).join('')}</div>`;
}

function viewNotas() {
  const sid = ui.notasId, s = S.subjectOf(state, sid);
  if (!s) { ui.view = 'examenes'; return viewExamenes(); }
  setTop(s.name, { back: true });
  const g = gradesOf(sid), c = Gr.computeGrades(g);
  let h = `<h1 class="lt"><i class="subjdot" style="background:${esc(s.color)}"></i>${esc(s.name)}</h1><p class="lsub">Notas y evaluación</p>`;
  h += `<div id="gsum">${notasSummary(g)}</div>`;
  for (const e of state.exams.filter(e => e.subjectId === sid && e.result?.grade != null && !g.items.some(i => i.examId === e.id) && !(g.skipped || []).includes(e.id))) {
    h += `<div class="banner"><p>Apuntaste un <b>${num(e.result.grade, 2)}</b> en el examen del ${dmed(e.date)}. ¿Lo añado a tus notas?</p><div class="row-gap"><button class="btn small" data-act="g-import" data-id="${e.id}">Añadir</button><button class="btn small sec" data-act="g-skip-import" data-id="${e.id}">No</button></div></div>`;
  }
  h += `<h2 class="sh">Objetivo</h2><div class="list">
    <div class="row"><span class="rl">Nota final objetivo</span><div class="stepper"><button data-act="g-target" data-d="-0.5">−</button><b>${num(g.target, 1)}</b><button data-act="g-target" data-d="0.5">+</button></div></div>
    <label class="row"><span class="rl">Premio<small>Si la nota final supera el objetivo</small></span><input class="ginp gprize" data-g="reward" value="${esc(g.reward || '')}" placeholder="Opcional" maxlength="80"></label></div>`;
  h += `<h2 class="sh">Evaluación</h2>`;
  for (const comp of c.components) {
    h += `<div class="gcomp card">
      <div class="gch"><input class="ginp gname" data-g="cname" data-id="${comp.id}" value="${esc(comp.name)}" aria-label="Nombre del apartado" maxlength="40">
        <label class="gpct"><input class="ginp num" data-g="cweight" data-id="${comp.id}" inputmode="decimal" value="${gfmt(comp.weight)}" aria-label="Porcentaje"><span>%</span></label>
        <button class="gx" data-act="g-del-comp" data-id="${comp.id}" aria-label="Borrar apartado">×</button></div>
      <label class="gmin"><span>Nota mínima para hacer media</span><input class="ginp num" data-g="cmin" data-id="${comp.id}" inputmode="decimal" value="${gfmt(comp.min)}" placeholder="—"></label>
      ${comp.items.length ? `<div class="gitems"><div class="gihead"><span>Prueba</span><span>Nota</span><span>Peso</span><span></span></div>${comp.items.map(i => `<div class="gitem">
        <input class="ginp" data-g="iname" data-id="${i.id}" value="${esc(i.name)}" aria-label="Nombre de la prueba" maxlength="40">
        <input class="ginp num gg" data-g="igrade" data-id="${i.id}" inputmode="decimal" value="${gfmt(i.grade)}" placeholder="–" aria-label="Nota">
        <input class="ginp num" data-g="iweight" data-id="${i.id}" inputmode="decimal" value="${gfmt(i.weight)}" aria-label="Peso dentro del apartado">
        <button class="gx" data-act="g-del-item" data-id="${i.id}" aria-label="Borrar nota">×</button></div>`).join('')}</div>` : ''}
      <div class="gfoot"><button class="txt-btn" data-act="g-add-item" data-id="${comp.id}">+ Añadir nota</button><span class="gavg" data-avg="${comp.id}">${comp.avg != null ? `Media: ${n2(comp.avg)}` : 'Sin nota aún'}</span></div>
    </div>`;
  }
  h += `<div class="actions"><button class="btn sec wide" data-act="g-add-comp">+ Añadir apartado</button></div>
    <p class="hint">Copia los apartados y porcentajes de la guía docente. Si una prueba aún no la has hecho, añádela <b>sin nota</b>: así la app sabe cuánto pesa lo que te queda. El <b>peso</b> reparte el apartado entre sus notas: dos parciales con peso 1 y 1 cuentan la mitad cada uno; con 1 y 2, el segundo cuenta el doble.</p>`;
  return h;
}

let gradeSaveT = null;
function gradeInput(el) {
  const g = gradesOf(ui.notasId), k = el.dataset.g, id = el.dataset.id, v = el.value;
  const nOrNull = x => { const t = String(x).trim(); if (t === '') return null; const n = readNum(t); return Math.max(0, n); };
  if (k === 'reward') g.reward = v.slice(0, 80);
  else if (k[0] === 'c') {
    const c = g.components.find(x => x.id === id); if (!c) return;
    if (k === 'cname') c.name = v.slice(0, 40);
    if (k === 'cweight') c.weight = Math.min(100, nOrNull(v) ?? 0);
    if (k === 'cmin') { const n = nOrNull(v); c.min = n == null ? null : Math.min(10, n); }
  } else {
    const i = g.items.find(x => x.id === id); if (!i) return;
    if (k === 'iname') i.name = v.slice(0, 40);
    if (k === 'igrade') { const n = nOrNull(v); i.grade = n == null ? null : Math.min(10, n); }
    if (k === 'iweight') { const n = nOrNull(v); i.weight = n == null ? 1 : n; }
  }
  // actualiza el resumen y las medias sin repintar (no se pierde el foco ni el teclado)
  const box = $('#gsum'); if (box) box.innerHTML = notasSummary(g);
  for (const comp of Gr.computeGrades(g).components) { const sp = document.querySelector(`[data-avg="${comp.id}"]`); if (sp) sp.textContent = comp.avg != null ? `Media: ${n2(comp.avg)}` : 'Sin nota aún'; }
  clearTimeout(gradeSaveT); gradeSaveT = setTimeout(() => S.save(state), 400);
}

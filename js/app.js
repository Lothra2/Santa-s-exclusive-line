import { load, S, update, save, KIDS, today, daysLeft, birthdayThisYear, christmas, calendarDays, starsOf, uid, parseDay, addDays, exportData, importData, resetAll, applySetup } from './store.js';
import { t, lang, elfName, ELF_INFO } from './i18n.js';
import * as A from './audio.js';
import { initSky, trigger as skyFx, confettiBurst } from './sky.js';
import { Workshop } from './workshop.js';
import { ElfActor, SantaActor } from './actors.js';
import { elf, phone, icon, bigIcon, gift, smallStar, ELF_IDS, pine, treeStar, sleigh, reindeer } from './sprites.js';
import { bdayLines, newsOfDay, daysBetween, chunkSentences, KID_NAME, SLEEP_LINES, BYE_LINES, BYE_ALBUM, BYE_PROMISES, KIND_LINES, BDAY_EXTRA, HUNT, HUNT_START, HUNT_INTRO, HUNT_CLOUDY, HUNT_WAIT } from './living.js';
import { toURL } from './pix.js';
import { dayContent, TAP_LINES } from './content.js';
import { elfReply, elfGreeting, santaMessage, hasKimi, testKimi, extractMemories, serverStatus, transcribe, serverReady, elfWelcome } from './brain.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
const kidNames = (k) => (k === 'both' ? (lang() === 'es' ? 'Sophie y Alana' : 'Sophie and Alana') : KIDS[k].name);
const kidLabel = (k) => (k === 'both' ? t('both') : KIDS[k].name);

load(); S().lang = 'es'; save();
A.setMuted(S().muted);
document.documentElement.lang = lang();

/* ================== utilidades de interfaz ================== */
function paintIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => { el.style.backgroundImage = `url(${toURL(icon(el.dataset.icon), 2)})`; });
  root.querySelectorAll('canvas[data-big]').forEach((cv) => {
    const src = bigIcon(cv.dataset.big); cv.width = src.width; cv.height = src.height;
    const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(src, 0, 0);
  });
}
function applyTexts() {
  $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  // logo con letras que saltan
  const lt = $('.logo-top');
  lt.innerHTML = t('title').split(' ').map((w, wi) => `<span style="animation-delay:${wi * 0.15}s">${esc(w)}</span>`).join(' ');
  $('#btn-lang').textContent = lang() === 'es' ? 'EN' : 'ES';
  $('#btn-sound .ico').dataset.icon = S().muted ? 'mute' : 'sound';
  paintIcons($('#topbar'));
  $('#chat-text').placeholder = t('chatPlaceholder');
  $('#naming-input').placeholder = t('namePlaceholder');
  $('#btn-who').textContent = `☎ ${kidLabel(S().kid)}`;
  document.documentElement.lang = lang();
}

// Transición con pixeles
const fx = $('#fx');
async function pixelWipe(mid) {
  const c = fx.getContext('2d');
  const s = 24; const W = Math.ceil(innerWidth / s), H = Math.ceil(innerHeight / s);
  fx.width = W; fx.height = H;
  const cells = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cells.push([x, y]);
  cells.sort(() => Math.random() - 0.5);
  const steps = 7; const per = Math.ceil(cells.length / steps);
  c.fillStyle = '#070a24';
  for (let i = 0; i < steps; i++) { cells.slice(i * per, (i + 1) * per).forEach(([x, y]) => c.fillRect(x, y, 1, 1)); await sleep(22); }
  await mid();
  for (let i = 0; i < steps; i++) { cells.slice(i * per, (i + 1) * per).forEach(([x, y]) => c.clearRect(x, y, 1, 1)); await sleep(22); }
  c.clearRect(0, 0, W, H);
}

let current = 'phone';
const leaveHooks = {};
async function go(name, opts = {}) {
  if (name === 'hub' && !opts.noBday) { const due = bdayDue(); if (due) { name = 'bday'; opts = { ...opts, kid: due }; } }
  if (name === 'hub' && !opts.noSleep && sleepDue()) name = 'sleep';
  if (name === 'hub' && !opts.noKind && kindDue()) name = 'kind';
  if (name === 'hub' && !opts.noBye && byeDue()) name = 'bye';
  if (name === 'hub' && !opts.noMail && mailDue()) name = 'mail';
  if (leaveHooks[current]) leaveHooks[current]();
  if (!$('#modal').classList.contains('hidden')) { modalLocked = false; closeModal(); }
  A.stopVoice();
  const doSwitch = async () => {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $(`#scr-${name}`).classList.add('active');
    $('#topbar').classList.toggle('hidden', name === 'phone' || name === 'gate');
    $('#btn-back').style.visibility = ['hub', 'who', 'naming', 'bday', 'sleep', 'kind', 'mail', 'bye'].includes(name) ? 'hidden' : 'visible';
    current = name;
  };
  if (opts.instant) await doSwitch(); else await pixelWipe(doSwitch);
  const enter = ENTER[name]; if (enter) enter(opts);
}

function toast(msg, ms = 2600) {
  const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), ms);
}

let modalClose = null;
function openModal(html, onClose) {
  $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden');
  modalClose = onClose; paintIcons($('#modal-box'));
  return $('#modal-box');
}
function closeModal() { $('#modal').classList.add('hidden'); A.stopVoice(); const f = modalClose; modalClose = null; f && f(); }
let modalLocked = false;
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !modalLocked) closeModal(); });

// Escribe el texto letra por letra con sonidito y lo lee en voz alta
async function sayIn(el, text, { who = 'narrator', actor = null, voice = true, spoken = null, speed = 26 } = {}) {
  let skip = false; const onSkip = () => (skip = true); el.addEventListener('click', onSkip, { once: true });
  // reservamos el espacio del texto completo antes de escribirlo, así la pantalla no salta línea a línea
  el.style.minHeight = '';
  el.textContent = text;
  const full = el.getBoundingClientRect().height;
  if (full) el.style.minHeight = Math.ceil(full) + 'px';
  el.textContent = '';
  const speakP = voice && S().voice ? A.speak(spoken || text, { who, lang: lang(), onStart: () => actor && (actor.talking = true) }) : null;
  if (actor && !speakP) actor.talking = true;
  const pitch = (A.VOICE[who] || A.VOICE.narrator).blip;
  for (let i = 0; i < text.length; i++) {
    if (skip) { el.textContent = text; break; }
    el.textContent = text.slice(0, i + 1);
    if (!speakP && i % 2 === 0 && /\S/.test(text[i])) A.sfx.blip(pitch);
    await sleep(/[.!?¡¿,]/.test(text[i]) ? Math.max(40, speed * 3) : speed);
  }
  if (speakP) await speakP; else await sleep(300);
  if (actor) actor.talking = false;
}

/* ================== Cuenta regresiva ================== */
function countdownParts() {
  const now = new Date(); const x = christmas(now);
  let ms = Math.max(0, x - now);
  const d = Math.floor(ms / 86400000); ms -= d * 86400000;
  const h = Math.floor(ms / 3600000); ms -= h * 3600000;
  const m = Math.floor(ms / 60000); ms -= m * 60000;
  const s = Math.floor(ms / 1000);
  return { d, h, m, s, days: daysLeft(now) };
}
function tickCountdown() {
  const p = countdownParts();
  const z = (n) => String(n).padStart(2, '0');
  const isXmas = new Date().getMonth() === 11 && new Date().getDate() === 25;
  if (current === 'hub') {
    $('#cd-days').innerHTML = isXmas ? `<b>${t('daysLeft', 0)}</b>` : t('daysLeft', p.days).replace(String(p.days), `<b>${p.days}</b>`);
    const [hh, mm, ss] = t('hms');
    $('#cd-clock').innerHTML = isXmas ? '🎄🎁🎄' : `<span>${z(p.h)}<small>${hh}</small></span><span>${z(p.m)}<small>${mm}</small></span><span>${z(p.s)}<small>${ss}</small></span>`;
  }
  $('#tb-count').textContent = isXmas ? '🎄 ' + t('daysLeft', 0) : `🎄 ${p.days} · ${z(p.h)}:${z(p.m)}:${z(p.s)}`;
}
setInterval(tickCountdown, 1000);

/* ================== 1. Teléfono ================== */
const phoneCv = $('#phone-cv');
let phoneLifted = 0, phoneT = 0, phoneBusy = false, phoneRAF = null;
function drawPhone(now) {
  const c = phoneCv.getContext('2d'); c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, phoneCv.width, phoneCv.height);
  phoneT = now / 1000;
  const img = phone(phoneLifted);
  const ringing = !phoneBusy && Math.floor(phoneT * 1.0) % 3 === 0;
  const wob = ringing ? (Math.floor(phoneT * 24) % 2 ? 3 : -3) : 0;
  const sc = 2;
  c.save(); c.translate(Math.round(phoneCv.width / 2 + wob), phoneCv.height - 2); c.scale(sc, sc);
  c.drawImage(img, -Math.round(img.width / 2), -img.height); c.restore();
  if (ringing) {
    // ondas de timbre a los lados del auricular
    c.fillStyle = '#ffd23f';
    for (let i = 0; i < 3; i++) { c.fillRect(2 + i * 5, 34 - i * 7, 3, 8); c.fillRect(phoneCv.width - 5 - i * 5, 34 - i * 7, 3, 8); }
  }
  phoneRAF = requestAnimationFrame(drawPhone);
}
async function callNorthPole() {
  if (phoneBusy) return; phoneBusy = true;
  A.unlock();
  A.sfx.pop();
  phoneLifted = 1;
  const disp = $('#phone-display'); disp.classList.remove('hidden'); disp.textContent = '';
  $('#phone-msg').textContent = t('dialing');
  await sleep(400);
  const number = '1225';
  for (let i = 0; i < number.length; i++) { A.sfx.key(+number[i]); disp.textContent = number.slice(0, i + 1).replace(/(\d{2})(\d+)/, '$1-$2'); await sleep(260); }
  disp.textContent = '12-25 ★';
  await sleep(300);
  $('#phone-msg').textContent = t('ringing');
  if (S().elvesAway && !sleepPending()) { await santaVoicemail(); return; } // contestador de los elfos
  for (let i = 0; i < 2; i++) { A.sfx.ring(); await sleep(1200); }
  $('#phone-msg').textContent = t('connecting');
  A.sfx.static(1.3); skyFx('aurora');
  await sleep(1400);
  A.sfx.connect(); skyFx('sparkle');
  $('#phone-msg').textContent = '✨ ' + t('connected') + ' ✨';
  await sleep(700);
  if (sleepFresh()) { $('#phone-msg').textContent = '😴 Zzz… Zzz…'; for (let i = 0; i < 3; i++) { A.sfx.whoosh(); await sleep(900); } }
  else await A.speak(t('phoneHello'), { who: 'stripe', lang: lang() });
  await sleep(200);
  cancelAnimationFrame(phoneRAF);
  go('who');
}
// Contestador mágico de los elfos cuando están de excursión en la casa
const AWAY_LINES = () => [
  ['stripe', `¡Hola, hola! Habla ${elfName('stripe')}… ¡pero no estamos en el Polo Norte!`],
  ['scarf', 'Brrr… es que estamos en tu casa. ¡Nos encantó jugar contigo y hacer travesuras!'],
  ['green', 'Jijiji… ¿ya descubriste dónde nos escondimos? Te estamos cuidando con mucho cariño.'],
  ['stripe', 'Cuando volvamos al taller, responderemos tu llamada. ¡Prometido de elfo!'],
  ['all', '¡Te queremos mucho!'],
];
async function santaVoicemail() {
  for (let i = 0; i < 4; i++) { A.sfx.ring(); await sleep(1250); }
  A.sfx.pop(); A.sfx.static(0.5); await sleep(450);
  $('#phone-msg').textContent = '📼 Contestador mágico de los elfos';
  const box = openModal(`<div class="away-box"><h2>📼 Contestador mágico de los elfos</h2><canvas id="away-cv" width="384" height="200"></canvas><p id="away-text"></p><button class="pix-btn red" id="away-hang">📞 Colgar</button></div>`);
  // los tres elfos en la puerta de una casita con nieve
  const cv = box.querySelector('#away-cv'); const W = 192, H = 100;
  const st = makeStage(cv, W, H);
  const elves = { scarf: new ElfActor('scarf', 58, 92), stripe: new ElfActor('stripe', 96, 93), green: new ElfActor('green', 134, 92) };
  const snow = Array.from({ length: 30 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 8 }));
  let alive = true, last = performance.now();
  const frame = (now) => {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
    const g = st.b;
    g.fillStyle = '#141a4e'; g.fillRect(0, 0, W, H);
    // casita con ventana iluminada (su casa)
    g.fillStyle = '#7a3b2e'; g.fillRect(8, 40, 34, 46); g.fillStyle = '#f4f8ff'; for (let j = 0; j < 8; j++) g.fillRect(4 + j, 32 + j, 42 - j * 2, 1);
    g.fillStyle = Math.sin(t * 2) > -0.5 ? '#ffd86b' : '#e8a640'; g.fillRect(16, 52, 10, 9); g.fillStyle = '#5a3420'; g.fillRect(20, 52, 2, 9); g.fillRect(16, 56, 10, 1);
    g.fillStyle = 'rgba(255,200,90,0.15)'; g.fillRect(12, 48, 18, 17);
    g.fillStyle = '#e9efff'; g.fillRect(0, 88, W, 12);
    g.fillStyle = '#fff'; snow.forEach((s) => { s.y += s.v * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    Object.values(elves).forEach((e) => { e.update(dt); e.draw(g); });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  Object.values(elves).forEach((e) => e.do('wave'));
  let hung = false;
  const hang = () => { if (hung) return; hung = true; alive = false; A.stopVoice(); modalLocked = false; modalClose = null; closeModal(); A.sfx.pop(); ENTER_PHONE(); };
  box.querySelector('#away-hang').onclick = hang;
  modalClose = () => { if (!hung) { hung = true; alive = false; A.stopVoice(); ENTER_PHONE(); } };
  const txt = box.querySelector('#away-text');
  for (const [who, line] of AWAY_LINES()) {
    if (hung) return;
    if (who === 'all') {
      A.sfx.jingle(); Object.values(elves).forEach((e) => { e.do('cheer'); e.heart(); e.talking = true; });
      await sayIn(txt, line, { who: 'green' });
      Object.values(elves).forEach((e) => (e.talking = false));
    } else {
      const e = elves[who]; e.do(who === 'green' ? 'spin' : 'hop');
      await sayIn(txt, line, { who, actor: e });
      await sleep(250);
    }
  }
  if (hung) return;
  await sleep(1800);
  hang();
}
// Copitos secretos (pantalla de la clave y del teléfono): mantener presionado ~1 segundo, o 3 toques rápidos,
// cambia "elfos en casa". A prueba de dedos en Android: sin deslizamiento ni menú, y tolera que el dedo se mueva.
(function awayDots() {
  const dots = [...document.querySelectorAll('.away-dot')];
  const paint = () => dots.forEach((d) => d.classList.toggle('on', !!S().elvesAway));
  paint();
  dots.forEach((dot) => {
    let timer = null, taps = [], startXY = null, fired = false;
    const toggle = () => {
      update((s) => (s.elvesAway = !s.elvesAway)); paint();
      dot.classList.add('flash'); setTimeout(() => dot.classList.remove('flash'), 400);
      try { navigator.vibrate && navigator.vibrate(S().elvesAway ? [30, 60, 30] : 40); } catch (x) {}
      taps = [];
    };
    const down = (x, y) => { fired = false; startXY = [x, y]; clearTimeout(timer); timer = setTimeout(() => { fired = true; toggle(); }, 900); };
    const move = (x, y) => { if (startXY && Math.hypot(x - startXY[0], y - startXY[1]) > 30) clearTimeout(timer); };
    const up = () => {
      clearTimeout(timer); startXY = null;
      if (fired) return;
      const now = Date.now(); taps = taps.filter((t) => now - t < 1300); taps.push(now);
      if (taps.length >= 3) toggle();
    };
    dot.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); const t = e.touches[0]; down(t.clientX, t.clientY); }, { passive: false });
    dot.addEventListener('touchmove', (e) => { e.preventDefault(); const t = e.touches[0]; move(t.clientX, t.clientY); }, { passive: false });
    dot.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); up(); }, { passive: false });
    dot.addEventListener('touchcancel', () => { clearTimeout(timer); startXY = null; });
    dot.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); down(e.clientX, e.clientY); });
    dot.addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
    dot.addEventListener('mouseup', (e) => { e.stopPropagation(); up(); });
    dot.addEventListener('mouseleave', () => clearTimeout(timer));
    dot.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    dot.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  window.paintAwayDot = paint;
})();
phoneCv.addEventListener('click', callNorthPole);
$('#phone-msg').addEventListener('click', callNorthPole);
function ENTER_PHONE() {
  phoneBusy = false; phoneLifted = 0;
  if (window.paintAwayDot) window.paintAwayDot();
  $('#phone-display').classList.add('hidden');
  $('#phone-msg').textContent = t('tapPhone');
  cancelAnimationFrame(phoneRAF); phoneRAF = requestAnimationFrame(drawPhone);
}

/* ================== 2. ¿Quién llama? ================== */
function ornament(col) {
  const c = document.createElement('canvas'); c.width = 20; c.height = 22;
  const g = c.getContext('2d');
  g.fillStyle = '#c99a1c'; g.fillRect(8, 0, 4, 3);
  g.fillStyle = '#2a1424'; g.beginPath(); g.arc(10, 12, 9, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); g.arc(10, 12, 8, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(5, 7, 3, 3); g.fillRect(6, 6, 1, 1);
  g.fillStyle = '#ffd23f'; g.fillRect(2, 11, 16, 2);
  return toURL(c, 3);
}
$$('.who-card').forEach((b) => {
  const k = b.dataset.kid; const col = k === 'sophie' ? '#c39af0' : k === 'alana' ? '#ffb0cf' : '#ffd23f';
  b.querySelector('.who-orn').style.backgroundImage = `url(${ornament(col)})`;
  b.addEventListener('click', async () => {
    A.sfx.jingle();
    update((s) => (s.kid = k));
    applyTexts();
    A.speak(lang() === 'es' ? `¡Hola, ${kidNames(k)}!` : `Hi, ${kidNames(k)}!`, { who: 'stripe', lang: lang() });
    await sleep(500);
    go(S().named ? 'hub' : 'naming');
  });
});

/* ================== 3. Bautizo ================== */
function makeStage(cv, w, h) {
  const dpr = Math.min(3, devicePixelRatio || 1);
  const r = cv.getBoundingClientRect();
  cv.width = Math.round((r.width || 360) * dpr); cv.height = Math.round(cv.width * h / w);
  const buf = document.createElement('canvas'); buf.width = w; buf.height = h;
  return { buf, b: buf.getContext('2d'), c: cv.getContext('2d') };
}
let namingRun = null;
const ENTER = {};
ENTER.naming = async () => {
  A.playSong('wish', { vol: 0.6 });
  const cv = $('#naming-cv');
  const W = 192, H = 96;
  const st = makeStage(cv, W, H);
  const actors = ELF_IDS.map((id, i) => { const a = new ElfActor(id, 48 + i * 48, 90); a.walkFrom = (i - 1) * 70 + (i === 1 ? -120 : 0); a.do('walkIn'); return a; });
  let last = performance.now(), alive = true;
  const snow = Array.from({ length: 30 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 8 }));
  const frame = (now) => {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const g = st.b;
    // fondo: cortina de escenario y piso nevado
    g.fillStyle = '#1a1f5a'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 8) { g.fillStyle = (x / 8) % 2 ? '#8a1f2a' : '#a8283a'; g.fillRect(x, 0, 8, 14); }
    g.fillStyle = '#ffd23f'; g.fillRect(0, 14, W, 2);
    g.fillStyle = '#e9efff'; g.fillRect(0, 84, W, 12); g.fillStyle = '#c4d0f0'; for (let x = 0; x < W; x += 6) g.fillRect(x, 86 + (x % 4), 3, 1);
    // focos
    actors.forEach((a) => { if (a.highlight) { g.fillStyle = 'rgba(255,240,170,0.18)'; g.beginPath(); g.moveTo(a.x - 6, 16); g.lineTo(a.x + 6, 16); g.lineTo(a.x + 26, 92); g.lineTo(a.x - 26, 92); g.fill(); } });
    g.fillStyle = '#fff'; snow.forEach((s) => { s.y += s.v * dt; if (s.y > H) { s.y = 16; s.x = Math.random() * W; } g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    actors.forEach((a) => { a.update(dt); a.draw(g); });
    // nombres
    g.font = '7px "Pixelify Sans"'; g.textAlign = 'center';
    actors.forEach((a) => { const n = S().elves[a.id]; if (n) { const w = g.measureText(n).width + 6; g.fillStyle = '#fff6e0'; g.fillRect(Math.round(a.x - w / 2), 88, Math.round(w), 8); g.fillStyle = '#2a1424'; g.fillText(n, a.x, 94.5); } });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.naming = () => { alive = false; };
  const txt = $('#naming-text');
  $('#naming-form').classList.add('hidden'); $('#naming-go').classList.add('hidden');
  await sleep(1300);
  actors.forEach((a) => a.do('hop'));
  await sayIn(txt, t('nameIntro'), { who: 'stripe', actor: actors[1] });
  for (const a of actors) {
    if (!alive) return;
    actors.forEach((o) => { o.highlight = o === a; o.dim = o !== a; });
    a.do('hop'); A.sfx.hop();
    await sayIn(txt, t('nameAsk'), { who: a.id, actor: a });
    const name = await askName(a);
    if (!alive) return;
    update((s) => (s.elves[a.id] = name));
    a.do('cheer'); a.heart(); A.sfx.fanfare(); skyFx('sparkle');
    await sayIn(txt, t('nameLove', name), { who: a.id, actor: a, spoken: t('nameLoveVoice') });
  }
  actors.forEach((o) => { o.highlight = false; o.dim = false; o.do('dance'); });
  update((s) => (s.named = true));
  A.sfx.jingle(); confettiBurst();
  await sayIn(txt, t('nameDone'), { who: 'green', actor: actors[2] });
  const goBtn = $('#naming-go'); goBtn.textContent = lang() === 'es' ? '¡Vamos al taller! 🎄' : "Let's go to the workshop! 🎄"; goBtn.classList.remove('hidden');
  goBtn.onclick = () => { A.sfx.tap(); go('hub'); };
};
function askName(actor) {
  return new Promise((resolve) => {
    const form = $('#naming-form'); form.classList.remove('hidden');
    const inp = $('#naming-input'); inp.value = '';
    const ideas = t('nameSuggest').filter((n) => !Object.values(S().elves).includes(n)).sort(() => Math.random() - 0.5).slice(0, 4);
    $('#naming-ideas').innerHTML = ideas.map((n) => `<button class="chip">${esc(n)}</button>`).join('');
    $$('#naming-ideas .chip').forEach((b) => b.onclick = () => { A.sfx.tap(); inp.value = b.textContent; });
    const done = () => {
      const v = inp.value.trim().replace(/^./, (c) => c.toUpperCase());
      if (!v) { inp.focus(); A.sfx.locked(); return; }
      form.classList.add('hidden'); inp.blur(); resolve(v.slice(0, 16));
    };
    $('#naming-ok').onclick = done;
    inp.onkeydown = (e) => { if (e.key === 'Enter') done(); };
    $('#naming-mic').onclick = () => listen($('#naming-mic'), (text) => { inp.value = text.replace(/[.!?]/g, '').split(' ').slice(0, 2).join(' '); });
  });
}

/* ================== Reconocimiento de voz ================== */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
// Escucha una frase. onText(texto) si dijeron algo, onEnd(seEscuchoAlgo, error) al terminar.
// Con el Worker: graba la voz y la transcribe Fish (funciona igual en Safari y en la app de inicio).
// Sin Worker: usa el dictado del navegador.
let recorder = null;
function listen(btn, onText, onEnd) {
  if (serverReady() && navigator.mediaDevices && window.MediaRecorder) return listenRecorded(btn, onText, onEnd);
  return listenDictation(btn, onText, onEnd);
}
function micLevel(v) {
  const el = $('#call-status');
  if (!el || el.classList.contains('hidden')) return;
  const bars = Math.round(Math.min(1, v * 6) * 8);
  el.dataset.level = '▮'.repeat(bars) + '▯'.repeat(8 - bars);
}
async function listenRecorded(btn, onText, onEnd) {
  if (recorder) { recorder.stopNow(); return; }
  A.stopVoice(); A.duck(true);
  try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    A.duck(false); try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (x) {}
    toast('🎙️ Hay que darle permiso al micrófono'); onEnd && onEnd(false, 'not-allowed'); return;
  }
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  const mime = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = []; mr.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
  // medidor de voz para saber cuándo empezó y terminó de hablar
  const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
  const srcNode = ac.createMediaStreamSource(stream); const an = ac.createAnalyser(); an.fftSize = 1024; srcNode.connect(an);
  const data = new Uint8Array(an.fftSize);
  let spoke = false, lastVoice = 0, finished = false; const t0 = performance.now();
  btn.classList.add('on'); A.sfx.pop();
  const cleanup = () => { clearInterval(meter); try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} try { ac.close(); } catch (e) {} btn.classList.remove('on'); recorder = null; A.duck(false); try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} };
  const meter = setInterval(() => {
    an.getByteTimeDomainData(data);
    let sum = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / data.length); const now = performance.now();
    micLevel(rms);
    if (rms > 0.035) { if (!spoke && now - t0 > 250) spoke = true; lastVoice = now; }
    if (spoke && now - lastVoice > 1300) stop();          // terminó de hablar
    if (!spoke && now - t0 > 7000) stop();                // no dijo nada
    if (now - t0 > 15000) stop();                         // máximo 15 segundos
  }, 80);
  function stop() { if (finished) return; finished = true; try { mr.stop(); } catch (e) { cleanup(); onEnd && onEnd(false, 'rec'); } }
  mr.onstop = async () => {
    cleanup();
    if (!spoke || !chunks.length) { onEnd && onEnd(false, null); return; }
    const blob = new Blob(chunks, { type: (mr.mimeType || mime || 'audio/webm').split(';')[0] });
    setCallStatus(true, '✨ Escuchando tu voz mágica…');
    try {
      const text = await transcribe(blob);
      if (text) { onText(text); onEnd && onEnd(true, null); } else onEnd && onEnd(false, null);
    } catch (e) { toast('📡 La señal se cortó un poquito. ¡Intenta otra vez!'); onEnd && onEnd(false, 'asr'); }
  };
  recorder = { stopNow: stop };
  mr.start(250);
}
function listenDictation(btn, onText, onEnd) {
  if (!SR) { toast('Este dispositivo no tiene micrófono mágico. ¡Escribe o usa los botones!'); onEnd && onEnd(false, 'no-sr'); return; }
  if (rec) { rec.stop(); return; }
  A.stopVoice(); A.duck(true);
  try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
  rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false; rec.maxAlternatives = 1;
  btn.classList.add('on'); A.sfx.pop();
  let heard = false, err = null;
  rec.onresult = (e) => { const text = e.results[0][0].transcript; if (text) { heard = true; onText(text); } };
  rec.onerror = (e) => { err = e.error; if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Hay que darle permiso al micrófono en Safari 🎙️'); };
  rec.onend = () => {
    btn.classList.remove('on'); rec = null; A.duck(false);
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    onEnd && onEnd(heard, err);
  };
  try { rec.start(); } catch (e) { btn.classList.remove('on'); rec = null; onEnd && onEnd(false, 'start'); }
}

/* ================== 4. Taller ================== */
let workshop = null;
ENTER.hub = async () => {
  paintHuntBtn();
  applyTexts(); tickCountdown();
  paintIcons($('#scr-hub'));
  if (!A.currentSong() || A.currentSong() === 'silent') A.playSong(Math.random() < 0.5 ? 'jingle' : 'deck', { vol: 0.7 });
  if (!workshop) { workshop = new Workshop($('#workshop-cv'), { onTap: hubTap }); workshop.onMove = moveTags; }
  workshop.start();
  paintLiving();
  requestAnimationFrame(() => { workshop.resize(); placeTags(); });
  leaveHooks.hub = () => workshop.stop();
  // insignia del calendario
  const tday = S().days[today()];
  $('#cal-badge').classList.toggle('hidden', !!(tday && tday.opened));
  await sleep(700);
  if (current !== 'hub') return;
  // cuántos días pasaron desde la última visita de esta niña (una vez por sesión)
  const key = S().kid; ENTER.hub.welcomed = ENTER.hub.welcomed || {};
  const needWelcome = !ENTER.hub.welcomed[key];
  const lastV = (S().lastVisit || {})[key];
  const away = lastV ? Math.max(0, daysBetween(lastV, today())) : null;
  if (needWelcome) { ENTER.hub.welcomed[key] = true; update((s) => { s.lastVisit = { ...(s.lastVisit || {}), [key]: today() }; }); }
  if (!(await showReports())) {
    if (needWelcome) await hubWelcome(away);
    if (current === 'hub' && !(tday && tday.opened) && !ENTER.hub.told) { ENTER.hub.told = true; await hubSay('green', '¡Hay un regalo nuevo en el calendario mágico!'); }
  }
};
// El nombre del elfo del medio va sobre su cabeza, así los nombres largos nunca chocan
const tagTop = (id, p) => (id === 'stripe' ? p.y - 58 / 128 : p.y);
function moveTags() {
  $$('#elf-tags .elf-tag').forEach((el) => { const p = workshop.elfScreenPos(el.dataset.id); el.style.left = (p.x * 100) + '%'; el.style.top = (tagTop(el.dataset.id, p) * 100) + '%'; });
}
function placeTags() {
  const box = $('#elf-tags');
  box.innerHTML = ELF_IDS.map((id) => { const p = workshop.elfScreenPos(id); return `<div class="elf-tag ${id === 'stripe' ? 'up' : ''}" data-id="${id}" style="left:${p.x * 100}%;top:${tagTop(id, p) * 100}%">${esc(elfName(id))}</div>`; }).join('');
}
async function hubSay(id, text, keep = false) {
  if (!workshop) return;
  const a = workshop.elves[id];
  const bub = $('#hub-bubble'); clearTimeout(hubSay.t); bub.classList.remove('hidden'); bub.innerHTML = `<b>${esc(elfName(id))}:</b> ${esc(text)}`;
  a.talking = true;
  await A.speak(text, { who: id, lang: lang() });
  a.talking = false;
  if (!keep) hubSay.t = setTimeout(() => bub.classList.add('hidden'), 1200);
}
function hubTap(what) {
  A.unlock();
  if (ELF_IDS.includes(what)) {
    const a = workshop.elves[what];
    const fav = { scarf: ['shiver', 'wave', 'dance', 'clap'], stripe: ['flip', 'dance', 'spin', 'hop'], green: ['cheer', 'clap', 'spin', 'wave'] }[what];
    const act = fav[Math.floor(Math.random() * fav.length)];
    a.do(act); a.heart(); a.sparkle();
    act === 'flip' || act === 'hop' ? A.sfx.hop() : act === 'shiver' ? A.sfx.whoosh() : A.sfx.jingle();
    if (act === 'shiver') workshop.burst(a.x, a.y - 50, '#9ad8ff');
    const line = TAP_LINES[lang()][Math.floor(Math.random() * TAP_LINES[lang()].length)].replace('{days}', daysLeft()).replace('{kid}', kidLabel(S().kid));
    const shiverLine = lang() === 'es' ? '¡Brrr! ¡Qué friiito! ¿Me prestas tu bufanda?' : 'Brrr! So chilly! Can I borrow your scarf?';
    hubSay(what, act === 'shiver' ? shiverLine : line);
  } else if (what === 'list') { A.sfx.sparkle(); go('stars'); }
  else if (what === 'fire') { A.sfx.whoosh(); }
  else if (what === 'tree') { A.sfx.sparkle(); skyFx('stars'); }
  else if (what === 'window') { A.sfx.jingle(); skyFx('sleigh'); }
}
$$('.menu-btn').forEach((b) => b.addEventListener('click', () => { A.unlock(); A.sfx.tap(); go(b.dataset.go); }));
$('#btn-who').addEventListener('click', () => { A.sfx.tap(); go('who'); });

// Reporte de estrellas nuevas que dieron los papás
// Las estrellas que dan los papás quedan guardadas en secreto y salen como sorpresa
// la PRÓXIMA vez que se abre la app (no en la misma visita en que se dieron).
let sessionStart = Date.now();
async function showReports() {
  const kid = S().kid;
  const pending = S().stars
    .filter((s) => s.ts < sessionStart && s.ts > (S().seen[kid] || 0) && (kid === 'both' || s.kid === kid || s.kid === 'both') && !(s.readBy || []).includes(kid))
    .sort((x, y) => x.ts - y.ts);
  if (!pending.length || current !== 'hub') return false;
  A.sfx.fanfare(); skyFx('stars');
  const who = kidLabel(kid);
  const name = (s) => (s.kid === 'both' ? 'Las dos' : KIDS[s.kid].name);
  const items = pending.map((s) => `<li><b>⭐ ${esc(name(s))}:</b> ${esc(cap(s.reason))}${s.reward ? `<span class="rw">🎁 Premio: ${esc(s.reward)}</span>` : ''}</li>`).join('');
  const title = pending.length === 1 ? t('newReport') : `¡${pending.length} estrellas nuevas en la Lista de los Buenos!`;
  const box = openModal(`<div class="report"><h2>${esc(title)}</h2><canvas class="gift-big rep-star" id="rep-star"></canvas>
    <p id="rep-text" class="rep-text"></p>${pending.length > 1 ? `<ul class="rep-list">${items}</ul>` : ''}
    <div class="rep-actions"><button class="pix-btn green" id="rep-ok">⭐ ¡Entendido!</button></div></div>`);
  const cv = box.querySelector('#rep-star'); const src = bigIcon('star'); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
  cv.style.animation = 'bob 1s ease-in-out infinite';
  const one = pending[0];
  const line = pending.length === 1
    ? `¡${name(one)} ganó una estrella! ${cap(one.reason)}.${one.reward ? ` Premio: ${one.reward}.` : ''}`
    : `¡${who}, los elfos les trajeron ${pending.length} estrellas nuevas! Miren la lista.`;
  if (workshop) workshop.elves.green.do('cheer');
  sayIn(box.querySelector('#rep-text'), line, { who: 'green', actor: workshop && workshop.elves.green });
  const read = await new Promise((r) => {
    box.querySelector('#rep-ok').onclick = () => { A.sfx.sparkle(); modalClose = null; closeModal(); r(true); };
    modalClose = () => r(false); // tocar afuera cierra, pero queda pendiente para la próxima vez
  });
  if (!read) return true;
  const readers = kid === 'both' ? ['both', 'sophie', 'alana'] : [kid];
  const ids = new Set(pending.map((s) => s.id));
  update((st) => st.stars.forEach((it) => { if (ids.has(it.id)) it.readBy = [...new Set([...(it.readBy || []), ...readers])]; }));
  if (workshop) { workshop.elves.green.do('cheer'); workshop.elves.green.heart(); }
  return true;
}

/* ================== 5. Chat ================== */
let chatElf = 'scarf', chatActor = null, chatBusy = false, chatAlive = false;
const greeted = new Set();
ENTER.chat = async () => {
  if (A.currentSong() !== 'deck') A.playSong('deck', { vol: 0.35 });
  applyChatMode();
  if (!S().voiceServer.url) toast('🔌 Papás: este dispositivo no está conectado a Kimi. Candado → Ajustes → Conexión.', 6000);
  renderTabs();
  $('#chat-quick').innerHTML = t('quick').map((q) => `<button class="chip">${esc(q)}</button>`).join('');
  $$('#chat-quick .chip').forEach((b) => (b.onclick = () => { A.sfx.tap(); sendChat(b.textContent.replace(/^[^\p{L}¡¿]+/u, '')); }));
  startChatStage();
  renderLog();
  greetIfNeeded();
};
function renderTabs() {
  $('#chat-tabs').innerHTML = ELF_IDS.map((id) => `<button class="chat-tab ${id === chatElf ? 'on' : ''}" data-id="${id}"><canvas></canvas><span>${esc(elfName(id))}</span></button>`).join('');
  $$('#chat-tabs .chat-tab').forEach((b) => {
    const cv = b.querySelector('canvas'); const src = elf(b.dataset.id, {}); cv.width = src.width; cv.height = 30; cv.getContext('2d').drawImage(src, 0, 0);
    b.onclick = () => { A.sfx.tap(); A.stopVoice(); chatTurn++; chatBusy = false; typing(false); chatElf = b.dataset.id; renderTabs(); chatActor = makeChatActor(); renderLog(); greetIfNeeded(); };
  });
}
function makeChatActor() { const a = new ElfActor(chatElf, 96, 62); a.do('hop'); a.noShadow = false; return a; }
function startChatStage() {
  const cv = $('#chat-cv'); const W = 192, H = 64;
  const st = makeStage(cv, W, H);
  chatActor = makeChatActor();
  chatAlive = true; let last = performance.now();
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H; const g0 = bg.getContext('2d');
  for (let x = 0; x < W; x += 12) { g0.fillStyle = (x / 12) % 2 ? '#6e3f26' : '#7c4a2d'; g0.fillRect(x, 0, 12, H); g0.fillStyle = '#4e2a18'; g0.fillRect(x, 0, 1, H); }
  g0.fillStyle = '#a0663a'; g0.fillRect(0, 56, W, 8); g0.fillStyle = '#7a4a2a'; g0.fillRect(0, 56, W, 1);
  // ventanita y árbol
  g0.fillStyle = '#3b1f12'; g0.fillRect(14, 10, 30, 26); g0.fillStyle = '#1a1f5a'; g0.fillRect(16, 12, 26, 22); g0.fillStyle = '#fff6d6'; g0.fillRect(34, 15, 4, 4);
  const ctree = pine(40, { deco: true, snow: false, seed: 21 });
  const ctx0 = 166 - Math.round(ctree.cv.width / 2), cty0 = 57 - ctree.cv.height;
  g0.drawImage(ctree.cv, ctx0, cty0); g0.drawImage(treeStar(1), ctx0 + ctree.top.x - 6, cty0 + ctree.top.y - 8);
  const chatLights = ctree.lights.map((l, i) => ({ x: ctx0 + l.x, y: cty0 + l.y, c: ['#ff4a4a', '#ffd23f', '#5ad8ff', '#7dff7a'][i % 4], ph: i }));
  const frame = (now) => {
    if (!chatAlive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const g = st.b; g.drawImage(bg, 0, 0);
    const tt = now / 1000;
    for (const l of chatLights) { if (Math.sin(tt * 3 - l.y * 0.3 + l.ph) > -0.2) { g.fillStyle = l.c; g.fillRect(l.x, l.y, 2, 2); } }
    g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(17 + ((i * 7 + Math.floor(tt * 8)) % 24), 13 + ((i * 11 + Math.floor(tt * 10)) % 20), 1, 1);
    chatActor.update(dt); chatActor.draw(g);
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.chat = () => { chatAlive = false; stopCall(); rememberChat(); };
}
// Recuerdos que salen de lo que contaron las niñas
function newKidMsgs() {
  const kid = S().kid; const since = (S().memCursor || {})[kid] || 0;
  return (S().chats[kid] || []).filter((m) => m.from === 'kid' && (m.ts || 0) > since);
}
const pendingKidMsgs = () => newKidMsgs().length;
let remembering = false;
async function rememberChat() {
  if (remembering || !hasKimi()) return;
  const kid = S().kid; const msgs = newKidMsgs();
  if (msgs.length < 2) return;
  remembering = true;
  const until = Math.max(...msgs.map((m) => m.ts || 0));
  try {
    const facts = await extractMemories(kid, msgs.map((m) => m.text));
    update((s) => {
      s.memCursor = s.memCursor || {}; s.memCursor[kid] = until;
      for (const f of facts) s.memories.push({ id: uid(), date: today(), kid, text: f });
      if (s.memories.length > 80) s.memories.splice(0, s.memories.length - 80);
    });
  } finally { remembering = false; }
}
function chatHistory() { return (S().chats[S().kid] || []).filter((m) => m.elf === chatElf); }
function renderLog() {
  const log = $('#chat-log');
  log.innerHTML = chatHistory().slice(-30).map((m) => m.from === 'kid'
    ? `<div class="msg kid ${S().kid}">${esc(m.text)}</div>`
    : `<div class="msg elf"><b>${esc(elfName(m.elf))}</b>${esc(m.text)}</div>`).join('');
  log.scrollTop = log.scrollHeight;
}
function pushMsg(m) {
  update((s) => { const arr = s.chats[s.kid] || (s.chats[s.kid] = []); arr.push({ ...m, ts: Date.now() }); if (arr.length > 120) arr.splice(0, arr.length - 120); });
}
async function elfSays(text) {
  const log = $('#chat-log');
  const el = document.createElement('div'); el.className = 'msg elf'; el.innerHTML = `<b>${esc(elfName(chatElf))}</b><span></span>`;
  log.appendChild(el); log.scrollTop = log.scrollHeight;
  pushMsg({ from: 'elf', elf: chatElf, text });
  const span = el.querySelector('span');
  const obs = new MutationObserver(() => (log.scrollTop = log.scrollHeight)); obs.observe(span, { childList: true, characterData: true, subtree: true });
  const voice = chatMode() === 'voice';
  await sayIn(span, text, { who: chatElf, actor: chatActor, voice, speed: voice ? 26 : 12 });
  obs.disconnect();
}
const chatMode = () => S().chatMode || 'voice';
function applyChatMode() {
  const m = chatMode();
  const scr = $('#scr-chat'); scr.classList.toggle('mode-voice', m === 'voice'); scr.classList.toggle('mode-text', m === 'text');
  $$('.chat-mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
}
$$('.chat-mode button').forEach((b) => b.addEventListener('click', () => {
  if (chatMode() === b.dataset.mode) return;
  A.sfx.tap(); A.stopVoice();
  update((s) => (s.chatMode = b.dataset.mode));
  applyChatMode();
  if (b.dataset.mode === 'text') { stopCall(); setTimeout(() => $('#chat-text').focus(), 100); }
  else toast('🎙️ Toca el micrófono y habla con tu elfo');
}));
let waitTimer = null;
const WAIT = {
  think: ['📡 Enviando tu mensaje al Polo Norte…', '❄️ La señal mágica cruza el océano…', '☀️ ¡Uf! Con el calor de Vietnam los copos de nieve viajan más despacito…', '🧝 {elf} está pensando su respuesta…', '🦌 Rudolph ilumina el camino de la señal…'],
  connect: ['📞 Conectando con {elf} en el taller…', '❄️ La señal mágica cruza el océano…', '☀️ ¡Uf! Con el calor de Vietnam los copos de nieve viajan más despacito…', '🧝 {elf} se está acomodando el gorro…'],
  voice: ['🎙️ {elf} está calentando su voz…', '🔔 Afinando los cascabeles para hablarte…', '✨ La respuesta ya viene en camino…'],
};
function typing(on, stage = 'think') {
  const log = $('#chat-log');
  clearInterval(waitTimer);
  const old = log.querySelector('.typing'); if (old) old.remove();
  if (!on) return;
  const el = document.createElement('div'); el.className = 'msg elf typing';
  el.innerHTML = `<b>${esc(elfName(chatElf))}</b><span class="signal"><i></i><i></i><i></i><i></i></span><span class="wait-line"></span>`;
  log.appendChild(el); log.scrollTop = log.scrollHeight;
  const lines = WAIT[stage]; let i = 0;
  const show = () => { el.querySelector('.wait-line').textContent = lines[i++ % lines.length].replace('{elf}', elfName(chatElf)); log.scrollTop = log.scrollHeight; };
  show(); waitTimer = setInterval(show, 2600);
}
// chatBusy = el elfo está pensando (esperando a Kimi). Mientras habla se le puede interrumpir.
let chatTurn = 0;
async function greetIfNeeded() {
  const key = `${S().kid}|${chatElf}`;
  if (greeted.has(key)) return;
  greeted.add(key); chatBusy = true; typing(true, 'connect');
  const turn = ++chatTurn;
  const [text] = await Promise.all([elfGreeting(chatElf, S().kid, lang()), sleep(chatMode() === 'voice' ? 700 : 200)]);
  if (chatMode() === 'voice' && turn === chatTurn) { typing(true, 'voice'); await A.prepareVoice(chatElf, lang(), text, 9000); }
  if (turn !== chatTurn) return; // ya escribieron algo nuevo
  typing(false); chatBusy = false;
  if (current === 'chat') await elfSays(text);
  if (turn === chatTurn && callMode && chatMode() === 'voice' && current === 'chat') setTimeout(callListen, 250);
}
async function sendChat(text) {
  text = (text || '').trim(); if (!text) return;
  if (chatBusy) { toast('⏳ El elfo está pensando… ¡un segundito!'); return; }
  chatBusy = true; A.stopVoice();
  const turn = ++chatTurn;
  $('#chat-text').value = '';
  pushMsg({ from: 'kid', elf: chatElf, text });
  const log = $('#chat-log');
  const el = document.createElement('div'); el.className = `msg kid ${S().kid}`; el.textContent = text; log.appendChild(el); log.scrollTop = log.scrollHeight;
  A.sfx.pop();
  typing(true); chatActor.do('look');
  let res;
  try {
    [res] = await Promise.all([elfReply(chatElf, S().kid, chatHistory(), lang()), sleep(chatMode() === 'voice' ? 600 : 150)]);
    if (res.text && chatMode() === 'voice' && turn === chatTurn) { typing(true, 'voice'); await A.prepareVoice(chatElf, lang(), res.text, 9000); }
  } catch (e) { res = { text: t('lineBusy') }; }
  typing(false); chatBusy = false;
  if (turn !== chatTurn) return;
  if (res.wish) {
    update((s) => s.wishes.push({ id: uid(), date: today(), kid: s.kid, text: res.wish }));
    A.sfx.sparkle(); chatActor.do('cheer'); chatActor.heart();
    toast(lang() === 'es' ? '⭐ ¡Deseo anotado para Santa!' : '⭐ Wish written down for Santa!');
  } else if (/(porté bien|fui buena|good today|was good)/i.test(text)) { chatActor.do('cheer'); chatActor.heart(); }
  else chatActor.do(Math.random() < 0.5 ? 'hop' : 'wave');
  if (current === 'chat') await elfSays(res.text || t('lineBusy'));
  if (pendingKidMsgs() >= 6) rememberChat();
  if (turn === chatTurn && callMode && chatMode() === 'voice' && current === 'chat') setTimeout(callListen, 250);
}
$('#chat-send').addEventListener('click', () => sendChat($('#chat-text').value));
$('#chat-text').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat($('#chat-text').value); });
// Modo llamada: tocan el micrófono una vez y conversan seguido, como por teléfono
let callMode = false, callQuiet = 0;
function setCallStatus(on, msg) {
  const el = $('#call-status');
  el.classList.toggle('hidden', !on); if (msg) { el.textContent = msg; delete el.dataset.level; }
}
function callListen() {
  if (!callMode || chatBusy || current !== 'chat') return;
  setCallStatus(true, '🎙️ ¡Te escucho! Habla ahora…');
  listen($('#chat-mic'), (txt) => { callQuiet = 0; setCallStatus(true, '✨ ' + txt); sendChat(txt); }, (heard, err) => {
    if (!callMode) return;
    if (heard) return; // sendChat se encarga de volver a escuchar
    if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'no-sr' || err === 'start') { stopCall(); return; }
    if (err === 'asr') { setTimeout(callListen, 600); return; }
    callQuiet++;
    if (callQuiet >= 2) { stopCall('📞 Toca el micrófono para seguir hablando'); return; }
    setTimeout(callListen, 300);
  });
}
function stopCall(msg) {
  callMode = false; callQuiet = 0; if (rec) rec.stop(); if (recorder) recorder.stopNow();
  $('#chat-mic').classList.remove('call');
  if (msg) { setCallStatus(true, msg); setTimeout(() => { if (!callMode) setCallStatus(false); }, 4000); } else setCallStatus(false);
}
$('#chat-mic').addEventListener('click', () => {
  A.unlock();
  if (callMode) { stopCall('📞 Llamada en pausa. Toca el micrófono para seguir.'); return; }
  callMode = true; callQuiet = 0; $('#chat-mic').classList.add('call');
  if (chatBusy) { setCallStatus(true, '⏳ El elfo está pensando… ¡un segundito!'); return; }
  callListen();
});

/* ================== 6. Calendario ================== */
ENTER.cal = () => {
  if (A.currentSong() !== 'wish') A.playSong('wish', { vol: 0.5 });
  const days = calendarDays();
  const td = today();
  $('#cal-grid').innerHTML = days.map((d, i) => {
    const dt = parseDay(d);
    const info = S().days[d] || {};
    const cls = d > td ? 'future' : d === td ? 'today' : '';
    const c = dayContent(d, i, lang());
    const tag = c.kid === 'sophie' || c.kid === 'alana' ? '🎂' : d.endsWith('12-24') ? '🛷' : d.endsWith('12-25') ? '🎄' : info.hint ? '🔍' : '';
    return `<button class="cal-cell ${cls} ${info.opened ? 'opened' : ''} ${c.type === 'special' ? 'special' : ''}" data-d="${d}" data-i="${i}">
      <span class="tag">${tag}</span><canvas></canvas><span class="d">${dt.getDate()}</span><span class="wd">${t('dayNames')[dt.getDay()]} · ${t('months')[dt.getMonth()]}</span></button>`;
  }).join('');
  $$('.cal-cell').forEach((b) => {
    const d = b.dataset.d, i = +b.dataset.i;
    const info = S().days[d] || {};
    const cv = b.querySelector('canvas');
    const src = info.opened ? openedGift(i) : gift(i, 'all', d > td);
    cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
    b.onclick = () => openDay(d, i, b);
  });
  const todayCell = $('.cal-cell.today'); if (todayCell) todayCell.scrollIntoView({ block: 'center' });
};
function openedGift(i) {
  const c = document.createElement('canvas'); c.width = 26; c.height = 28;
  const g = c.getContext('2d'); g.drawImage(gift(i, 'box'), 0, 0);
  const st = smallStar('#ffd23f'); g.drawImage(st, 8, 3);
  return c;
}
async function openDay(d, i, cell) {
  A.unlock();
  const td = today();
  if (d > td) {
    A.sfx.locked(); cell.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 240, iterations: 2, easing: 'steps(2)' });
    const n = Math.round((parseDay(d) - parseDay(td)) / 86400000);
    A.speak(t('calLocked', n), { who: 'stripe', lang: lang() }); toast(t('calLocked', n));
    return;
  }
  const info = S().days[d] || {};
  const c = dayContent(d, i, lang());
  const dt = parseDay(d);
  const title = c.type === 'special' ? t('types').special : t('types')[c.type];
  const dateStr = `${dt.getDate()} ${t('months')[dt.getMonth()]}`;
  const thatDay = [...S().diary.filter((x) => x.date === d).map((x) => `📖 ${esc(x.text)}`), ...S().stars.filter((x) => x.date === d).map((x) => `⭐ ${esc(x.kid === 'both' ? t('both') : KIDS[x.kid].name)}: ${esc(x.reason)}`)];
  const html = `<h2>${dateStr} · ${esc(title)}</h2><canvas class="gift-big" id="gift-cv" width="78" height="84"></canvas>
    <div id="day-body" class="${info.opened ? '' : 'hidden'}">
      <p id="day-text"></p>
      ${info.msg ? `<p class="from-parents">💌 ${esc(info.msg)}</p>` : ''}
      ${info.hint ? `<div class="hint">🔍 ${t('calHint')}: ${esc(info.hint)}</div>` : ''}
      ${thatDay.length ? `<div class="that-day"><b>${t('calThatDay')}</b><br>${thatDay.join('<br>')}</div>` : ''}
      ${c.kid ? '<button class="pix-btn gold" id="day-bday">🎂 Ver la fiesta otra vez</button>' : ''}
      <button class="pix-btn green" id="day-ok">${t('calClose')}</button>
    </div>`;
  const box = openModal(html, () => { A.stopSong(); A.playSong('wish', { vol: 0.5 }); ENTER.cal(); });
  const gcv = box.querySelector('#gift-cv'); const g = gcv.getContext('2d'); g.imageSmoothingEnabled = false;
  const drawGift = (lidY, rot = 0) => { g.clearRect(0, 0, 78, 84); g.save(); g.translate(39, 84); g.rotate(rot); g.translate(-39, -84); g.drawImage(gift(i, 'box'), 0, 0, 26, 28, 0, 0, 78, 84); g.restore(); g.drawImage(gift(i, 'lid'), 0, 0, 26, 28, 0, lidY, 78, 84); };
  if (!info.opened) {
    drawGift(0);
    $('#day-body') && box.querySelector('#day-body').classList.add('hidden');
    const p = document.createElement('div'); p.className = 'blink-text'; p.style.color = '#a11f2a'; p.style.textShadow = 'none'; p.textContent = t('calOpen'); box.insertBefore(p, box.querySelector('#day-body'));
    await new Promise((r) => (gcv.onclick = r, p.onclick = r));
    p.remove();
    for (let k = 0; k < 3; k++) { A.sfx.pop(); for (const r of [-0.12, 0.12, 0]) { drawGift(0, r); await sleep(70); } await sleep(120); }
    A.sfx.unwrap();
    for (let y = 0; y > -90; y -= 10) { drawGift(y); await sleep(25); }
    confettiBurst(); skyFx(c.anim || 'sparkle');
    update((s) => { s.days[d] = { ...(s.days[d] || {}), opened: true, openedAt: Date.now() }; });
    // mostrar el contenido
    const st = smallStar('#ffd23f'); g.clearRect(0, 0, 78, 84); g.drawImage(gift(i, 'box'), 0, 0, 26, 28, 0, 0, 78, 84); g.drawImage(st, 22, 4, 36, 36);
  } else {
    g.drawImage(gift(i, 'box'), 0, 0, 26, 28, 0, 0, 78, 84); g.drawImage(smallStar('#ffd23f'), 22, 4, 36, 36); skyFx(c.anim || 'sparkle');
  }
  box.querySelector('#day-body').classList.remove('hidden');
  box.querySelector('#day-ok').onclick = () => { A.sfx.tap(); closeModal(); };
  const bdBtn = box.querySelector('#day-bday'); if (bdBtn) bdBtn.onclick = () => { A.sfx.tap(); modalClose = null; closeModal(); go('bday', { kid: c.kid, replay: true }); };
  if (c.song) A.playSong(c.song, { loop: false, vol: 0.8 });
  const reader = c.kid || c.type === 'joke' ? 'stripe' : c.type === 'mission' ? 'green' : 'scarf';
  let text = c.text; if (info.hint) text += lang() === 'es' ? ` Pista secreta: ${info.hint}` : ` Secret clue: ${info.hint}`;
  const el = box.querySelector('#day-text'); el.textContent = '';
  await sayIn(el, c.text, { who: reader, voice: true });
  if (info.hint) A.speak((lang() === 'es' ? 'Pista secreta: ' : 'Secret clue: ') + info.hint, { who: reader, lang: lang() });
}

/* ================== 7. Santa ================== */
let santaAlive = false, santaActor = null, santaText = '';
ENTER.santa = async () => {
  A.playSong('silent', { vol: 0.5 });
  $('#santa-letter').classList.add('hidden'); $('#santa-actions').classList.add('hidden');
  const cv = $('#santa-cv'); const W = 192, H = 120;
  const st = makeStage(cv, W, H);
  santaActor = new SantaActor(96, 120);
  const bg = santaRoom(W, H);
  let last = performance.now(), staticT = 1.6; santaAlive = true;
  const embers = [];
  A.sfx.static(1.6);
  const frame = (now) => {
    if (!santaAlive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const g = st.b; const tt = now / 1000;
    g.drawImage(bg, 0, 0);
    // fuego de la chimenea
    for (let i = 0; i < 12; i++) { const x = 158 + ((i * 5) % 14), h = 4 + Math.abs(Math.sin(tt * 9 + i)) * 9; for (let j = 0; j < h; j++) { g.fillStyle = j < h * 0.4 ? '#ffd23f' : j < h * 0.75 ? '#ff8a2a' : '#e03a3a'; g.fillRect(x, 104 - j, 2, 1); } }
    // nieve por la ventana
    g.fillStyle = '#fff'; for (let i = 0; i < 10; i++) g.fillRect(14 + ((i * 7 + Math.floor(tt * 6)) % 30), 18 + ((i * 13 + Math.floor(tt * 12)) % 30), 1, 1);
    // velita
    g.fillStyle = Math.sin(tt * 12) > 0 ? '#ffd23f' : '#ff8a2a'; g.fillRect(44, 86, 2, 3);
    santaActor.update(dt); santaActor.draw(g);
    // escritorio delante
    g.fillStyle = '#6e3f26'; g.fillRect(28, 108, 136, 12); g.fillStyle = '#8a5432'; g.fillRect(28, 108, 136, 2); g.fillStyle = '#4e2a18'; g.fillRect(28, 118, 136, 2);
    g.fillStyle = '#fff0c8'; g.fillRect(36, 103, 14, 6); g.fillRect(38, 101, 14, 6); g.fillStyle = '#e03a3a'; g.fillRect(48, 102, 2, 2);
    g.fillStyle = '#fdf9f0'; g.fillRect(140, 100, 2, 9); g.fillStyle = '#9a5cd8'; g.fillRect(138, 96, 4, 5);
    // estática de "transmisión"
    if (staticT > 0) {
      staticT -= dt;
      for (let i = 0; i < 1400 * Math.min(1, staticT); i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * W | 0, Math.random() * H | 0, 2, 1); }
      g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
    }
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.santa = () => { santaAlive = false; A.stopSong(); };
  const msgP = santaMessage(S().kid, lang());
  await sleep(1700);
  if (!santaAlive) return;
  santaActor.do('laugh'); A.sfx.hoho(); skyFx('sparkle');
  await A.speak(lang() === 'es' ? '¡Jo, jo, jo!' : 'Ho, ho, ho!', { who: 'santa', lang: lang(), onStart: () => (santaActor.talking = true) });
  santaActor.talking = false;
  santaActor.do('wave');
  santaText = await msgP;
  if (!santaAlive) return;
  await santaBusy(A.prepareVoice('santa', lang(), santaText, 20000));
  if (!santaAlive) return;
  santaActor.arms = 'letter';
  await readSanta();
};
// Santa se mantiene animado mientras prepara su voz
async function santaBusy(promise) {
  let done = false; promise.finally(() => (done = true));
  const acts = ['wave', 'laugh', 'wink', 'wave'];
  for (let i = 0; !done && santaAlive; i++) {
    santaActor.do(acts[i % acts.length]); if (acts[i % acts.length] === 'laugh') A.sfx.jingle();
    await Promise.race([promise, sleep(1900)]);
  }
  return promise;
}
async function readSanta() {
  $('#santa-letter').classList.remove('hidden'); $('#santa-actions').classList.add('hidden');
  const el = $('#santa-text');
  await sayIn(el, santaText, { who: 'santa', actor: santaActor });
  if (!santaAlive) return;
  santaActor.arms = 'belly'; santaActor.do('wave'); santaActor.twinkleT = 1;
  $('#santa-actions').classList.remove('hidden');
}
$('#santa-again').addEventListener('click', () => { A.sfx.tap(); santaActor.arms = 'letter'; readSanta(); });
$('#santa-new').addEventListener('click', async () => {
  A.sfx.tap(); $('#santa-actions').classList.add('hidden'); $('#santa-text').textContent = '…';
  santaActor.do('laugh'); A.sfx.hoho();
  santaText = await santaMessage(S().kid, lang());
  await santaBusy(A.prepareVoice('santa', lang(), santaText, 20000));
  santaActor.arms = 'letter'; readSanta();
});
function santaRoom(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  // papel tapiz rojo con rayas
  for (let x = 0; x < W; x += 8) { g.fillStyle = (x / 8) % 2 ? '#7a1f2a' : '#8a2832'; g.fillRect(x, 0, 8, H); }
  for (let y = 6; y < 100; y += 14) for (let x = 4 + ((y / 14) % 2) * 8; x < W; x += 16) { g.fillStyle = '#c9a03a'; g.fillRect(x, y, 1, 3); g.fillRect(x - 1, y + 1, 3, 1); }
  g.fillStyle = '#4e2a18'; g.fillRect(0, 96, W, 24); g.fillStyle = '#5a3420'; g.fillRect(0, 96, W, 2);
  // ventana
  g.fillStyle = '#3b1f12'; g.fillRect(10, 14, 38, 40); g.fillStyle = '#1a1f5a'; g.fillRect(12, 16, 34, 36);
  g.fillStyle = '#5ad8a0'; g.globalAlpha = 0.35; g.fillRect(12, 22, 34, 4); g.globalAlpha = 1;
  g.fillStyle = '#3b1f12'; g.fillRect(28, 16, 2, 36); g.fillRect(12, 33, 34, 2); g.fillStyle = '#f4f8ff'; g.fillRect(12, 50, 34, 2);
  // cuadro del reno
  g.fillStyle = '#c99a1c'; g.fillRect(140, 12, 30, 24); g.fillStyle = '#9ad8ff'; g.fillRect(142, 14, 26, 20);
  g.fillStyle = '#c97a3c'; g.fillRect(150, 22, 10, 6); g.fillRect(158, 18, 4, 5); g.fillStyle = '#e03a3a'; g.fillRect(162, 20, 2, 2); g.fillStyle = '#8a4c22'; g.fillRect(157, 15, 1, 3); g.fillRect(160, 15, 1, 3);
  g.fillStyle = '#fff'; g.fillRect(142, 31, 26, 3);
  // chimenea pequeña
  g.fillStyle = '#8a8496'; g.fillRect(150, 70, 36, 38); g.fillStyle = '#1d1218'; g.fillRect(156, 82, 24, 24); g.fillStyle = '#6e3f26'; g.fillRect(146, 66, 44, 5);
  // estante con libros y vela
  g.fillStyle = '#5a3420'; g.fillRect(28, 90, 30, 3);
  ['#e03a3a', '#43b047', '#4a8ad8', '#ffd23f'].forEach((col, i) => { g.fillStyle = col; g.fillRect(30 + i * 4, 80 + (i % 2) * 2, 3, 10 - (i % 2) * 2); });
  g.fillStyle = '#fdf9f0'; g.fillRect(44, 89, 2, 1); g.fillRect(44, 84, 2, 6);
  // guirnalda
  for (let x = 0; x < W; x++) { const y = 4 + Math.round(Math.abs(Math.sin(x * 0.07)) * 4); g.fillStyle = x % 3 ? '#26802f' : '#43b047'; g.fillRect(x, y, 1, 2); }
  return c;
}

/* ================== 8. Estrellas ================== */
function jarCanvas(n, col) {
  const c = document.createElement('canvas'); c.width = 60; c.height = 70; const g = c.getContext('2d');
  g.fillStyle = '#2a1424'; g.fillRect(14, 2, 32, 8); g.fillStyle = col; g.fillRect(15, 3, 30, 6);
  g.fillStyle = 'rgba(200,230,255,.35)'; g.fillRect(8, 10, 44, 56); g.fillStyle = '#2a1424';
  g.fillRect(7, 10, 1, 57); g.fillRect(52, 10, 1, 57); g.fillRect(7, 66, 46, 1); g.fillRect(8, 10, 6, 1); g.fillRect(46, 10, 6, 1);
  const st = smallStar('#ffd23f');
  for (let i = 0; i < Math.min(n, 30); i++) { const row = Math.floor(i / 5), colI = i % 5; g.drawImage(st, 10 + colI * 8 + (row % 2) * 3, 57 - row * 7); }
  g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(11, 14, 2, 20);
  return c;
}
let starsFilter = 'all';
ENTER.stars = () => {
  if (A.currentSong() !== 'jingle') A.playSong('jingle', { vol: 0.4 });
  $('#jars').innerHTML = ['sophie', 'alana'].map((k) => {
    const n = starsOf(k).length;
    return `<div class="jar"><div class="who" style="color:${KIDS[k].color}">${KIDS[k].name}</div><canvas data-jar="${k}"></canvas><div class="count">★ ${n}</div><div class="meter-label">${t('goodMeter')}</div><div class="meter"><i style="width:${Math.min(100, 20 + n * 8)}%"></i></div></div>`;
  }).join('');
  $$('[data-jar]').forEach((cv) => { const src = jarCanvas(starsOf(cv.dataset.jar).length, KIDS[cv.dataset.jar].color); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); });
  renderStarsList();
  const n = S().stars.length;
  setTimeout(() => {
    if (current !== 'stars') return;
    skyFx('stars');
    A.speak(n ? `¡En la Lista de los Buenos hay ${n} ${n === 1 ? 'estrella' : 'estrellas'}!` : t('starsNone'), { who: 'green', lang: lang() });
  }, 500);
};
function renderStarsList() {
  const tabs = [['all', 'Todas'], ['sophie', 'Sophie'], ['alana', 'Alana'], ['both', 'Las dos']];
  const list = S().stars.filter((s) => starsFilter === 'all' || s.kid === starsFilter || (starsFilter !== 'both' && s.kid === 'both')).slice().reverse();
  const starURL = toURL(smallStar('#ffd23f'), 3);
  $('#stars-list').innerHTML = `<div class="seg stars-tabs">${tabs.map(([k, l]) => `<button data-sf="${k}" class="${starsFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>` +
    (list.length ? list.map((s) => `<div class="star-item"><img src="${starURL}" width="22" style="image-rendering:pixelated"><div>${esc(cap(s.reason))}<small>${esc(s.kid === 'both' ? 'Las dos' : KIDS[s.kid].name)} · ${esc(s.date)}</small>${s.reward ? `<span class="rw">🎁 ${t('reward')}: ${esc(s.reward)}</span>` : ''}</div></div>`).join('') : `<div class="empty">${t('starsNone')}</div>`);
  $$('#stars-list [data-sf]').forEach((b) => (b.onclick = () => { A.sfx.tap(); starsFilter = b.dataset.sf; renderStarsList(); }));
}

/* ================== 9. Papás ================== */
let pinBuf = '', parentsTab = 'today', parentWho = 'sophie';
ENTER.parents = () => { A.stopSong(); pinBuf = ''; renderPin(); };
function renderPin(msg = '') {
  const creating = !S().pin;
  $('#parents-root').innerHTML = `<div class="pin-title">🔒 ${creating ? t('pinSet') : t('pinEnter')}</div>
    <div class="pin-dots">${[0, 1, 2, 3].map((i) => `<i class="${i < pinBuf.length ? 'on' : ''}"></i>`).join('')}</div>
    ${msg ? `<div class="pin-title err">${msg}</div>` : ''}
    <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '←', 0, '✓'].map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>`;
  $$('.pinpad button').forEach((b) => b.onclick = () => {
    const k = b.dataset.k; A.sfx.key(+k || 0);
    if (k === '←') pinBuf = pinBuf.slice(0, -1);
    else if (k === '✓') { if (pinBuf.length < 4) return; }
    else if (pinBuf.length < 4) pinBuf += k;
    if (pinBuf.length === 4) {
      if (!S().pin) { update((s) => (s.pin = pinBuf)); renderPanel(); return; }
      if (pinBuf === S().pin) { renderPanel(); return; }
      pinBuf = ''; A.sfx.locked(); renderPin(t('pinBad')); return;
    }
    renderPin();
  });
}
const P = {
  es: { today: 'Hoy', cal: 'Calendario', wishes: 'Deseos y recuerdos', settings: 'Ajustes', who: '¿De quién?', diary: '¿Qué pasó hoy?', diaryHelp: 'Escríbanlo en tercera persona. Los elfos lo van a mencionar como si lo hubieran visto con su magia. Ej: "ayudó a Alana a recoger los juguetes".', saveDiary: 'Guardar en el diario', star: 'Dar una estrella ⭐', reason: '¿Por qué se la ganó?', reasonPh: 'ayudó a recoger la mesa', reward: 'Premio (opcional)', rewardPh: 'helado el sábado', recent: 'Últimos registros', day: 'Día', hint: 'Pista de algo escondido (opcional)', hintPh: 'Busca debajo del cojín azul', msg: 'Mensaje especial para ese día (opcional)', msgPh: 'Hoy vamos a decorar galletas', saveDay: 'Guardar el día', noWishes: 'Todavía no hay deseos.', wishHelp: 'Lo que Santa ya sabe que quieren. Los elfos lo mencionan con ilusión pero nunca lo prometen. Lo que pidan en el chat aparece aquí solo.', wishPh: 'una bicicleta', addWish: 'Agregar deseo 🎁', memTitle: 'Recuerdos de las conversaciones', memHelp: 'Cosas que las niñas les contaron a los elfos. Santa y los elfos las recuerdan después. Pueden borrar lo que quieran.', memNone: 'Todavía no hay recuerdos. Se crean solos cuando conversan con Kimi conectado.', profile: 'Lo que Santa sabe de la familia', profileHelp: 'Escriban aquí todo lo que quieran que Santa y los elfos sepan. Se guarda solo en este dispositivo, nunca en internet ni en el código.', vsTitle: 'Puente de Cloudflare (voces de Fish y Kimi)', vsHelp: 'Dirección del Worker de Cloudflare y su clave. Con esto el chat y las cartas de Santa usan Kimi y suenan con las voces de Fish en todos los dispositivos. Viene incluido en el link privado.', vsToken: 'Clave del servidor', kimi: 'Kimi (conversaciones inteligentes)', kimiHelp: 'Si Kimi ya está en el Worker de Cloudflare, no hace falta pegar nada aquí. Solo úsenlo si no hay Worker: la key se guarda en este dispositivo. Sin Kimi, los elfos usan respuestas mágicas ya escritas.', test: 'Probar y guardar', model: 'Modelo', elves: 'Nombres de los elfos', rebapt: 'Repetir el bautizo', launch: 'Primer día del calendario', voice: 'Voz de los elfos y Santa', on: 'Sí', off: 'No', backup: 'Pasar datos a otro dispositivo', exp: 'Descargar respaldo', imp: 'Cargar respaldo', backupHelp: 'Cada dispositivo guarda sus propios datos. Descarga el respaldo aquí y cárgalo en el otro iPad o teléfono para que tengan lo mismo. La key de Kimi no viaja en el respaldo.', changePin: 'Cambiar PIN', reset: 'Borrar todo y empezar de nuevo', resetQ: '¿Seguro? Se borran diario, estrellas, nombres y calendario.', saved: '¡Guardado!', close: 'Cerrar panel', testing: 'Probando…', okKimi: (m) => `¡Conectado! Modelo: ${m}`, badKimi: (e) => `No funcionó (${e}). Revisa la key.`, del: 'Borrar' },
  en: { today: 'Today', cal: 'Calendar', wishes: 'Wishes & memories', settings: 'Settings', who: 'Who?', diary: 'What happened today?', diaryHelp: 'Write it in third person. The elves will mention it as if they saw it with their magic. E.g. "helped Alana tidy up the toys".', saveDiary: 'Save to diary', star: 'Give a star ⭐', reason: 'Why did she earn it?', reasonPh: 'helped clear the table', reward: 'Reward (optional)', rewardPh: 'ice cream on Saturday', recent: 'Recent entries', day: 'Day', hint: 'Clue for something hidden (optional)', hintPh: 'Look under the blue pillow', msg: 'Special message for that day (optional)', msgPh: "Today we're decorating cookies", saveDay: 'Save day', noWishes: 'No wishes yet.', wishHelp: 'What Santa already knows they want. The elves mention it with excitement but never promise it. Wishes from the chat show up here automatically.', wishPh: 'a bicycle', addWish: 'Add wish 🎁', memTitle: 'Memories from the chats', memHelp: 'Things the girls told the elves. Santa and the elves remember them later. You can delete anything.', memNone: 'No memories yet. They are created when they chat with Kimi connected.', profile: 'What Santa knows about the family', profileHelp: 'Write everything you want Santa and the elves to know. It is stored only on this device, never online or in the code.', vsTitle: 'Cloudflare bridge (Fish voices and Kimi)', vsHelp: 'Cloudflare Worker address and its key. With it, the chat and Santa letters use Kimi and the Fish voices on every device. It comes inside the private link.', vsToken: 'Server key', kimi: 'Kimi (smart conversations)', kimiHelp: 'If Kimi is already in the Cloudflare Worker, you do not need to paste anything here. Only use this without a Worker: the key is stored on this device. Without Kimi, the elves use pre-written magic replies.', test: 'Test and save', model: 'Model', elves: 'Elf names', rebapt: 'Redo the naming ceremony', launch: 'First calendar day', voice: 'Elf and Santa voices', on: 'On', off: 'Off', backup: 'Move data to another device', exp: 'Download backup', imp: 'Load backup', backupHelp: 'Each device keeps its own data. Download a backup here and load it on the other iPad or phone. The Kimi key is not included.', changePin: 'Change PIN', reset: 'Erase everything and start over', resetQ: 'Are you sure? Diary, stars, names and calendar will be erased.', saved: 'Saved!', close: 'Close panel', testing: 'Testing…', okKimi: (m) => `Connected! Model: ${m}`, badKimi: (e) => `Did not work (${e}). Check the key.`, del: 'Delete' },
};
const p = (k, ...a) => { const v = P[lang()][k]; return typeof v === 'function' ? v(...a) : v; };
function whoSeg(sel) {
  return `<div class="seg" data-seg>${['sophie', 'alana', 'both'].map((k) => `<button data-who="${k}" class="${sel === k ? 'on' : ''}">${kidLabel(k)}</button>`).join('')}</div>`;
}
const starPending = (st) => ['sophie', 'alana'].some((k) => (st.kid === k || st.kid === 'both') && st.ts > (S().seen[k] || 0) && !(st.readBy || []).includes(k));
function renderPanel() {
  const s = S();
  const tabs = `<div class="tabs">${['today', 'cal', 'wishes', 'settings'].map((k) => `<button data-tab="${k}" class="${parentsTab === k ? 'on' : ''}">${p(k)}</button>`).join('')}</div>`;
  let body = '';
  if (parentsTab === 'today') {
    const recent = [...s.diary.map((d) => ({ ...d, kind: 'd' })), ...s.stars.map((x) => ({ ...x, kind: 's' }))].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12);
    body = `<h3>🏠 Elfos en casa</h3>
      <p class="help">Cuando está activado, si llaman al Polo Norte contesta el contestador mágico: los tres elfos dicen que están en la casa jugando y haciendo travesuras, y que responderán cuando vuelvan al taller. También se cambia dejando presionado 1 segundo el puntito casi invisible abajo a la izquierda del teléfono rojo.</p>
      <div class="seg"><button data-away="1" class="${s.elvesAway ? 'on' : ''}">🏠 En casa (no contestan)</button><button data-away="0" class="${!s.elvesAway ? 'on' : ''}">🎅 En el Polo Norte</button></div>
      <h3>😴 El gran sueño</h3>
      <p class="help">Para la noche en que los elfos de la casa no se movieron. La próxima vez que una de las niñas llame, encuentra a los tres elfos dormidos en el taller. Santa le explica que trabajaron tanto que cayeron en un sueño profundo, y ella los despierta con la campana mágica. Cada una lo ve una sola vez y dura activo hasta 2 días.</p>
      <div class="seg"><button data-sleep="1" class="${sleepPending() ? 'on' : ''}">😴 Activado</button><button data-sleep="0" class="${!sleepPending() ? 'on' : ''}">☀️ Apagado</button></div>
      <h3>👋 Despedida de los elfos</h3>
      <p class="help">El 23 y el 24 de diciembre, al entrar, los elfos se despiden: álbum de recuerdos, tres promesas y el Corazón de los Elfos. Verla desde aquí no gasta la sorpresa.</p>
      <button id="bye-preview" class="pix-btn">👋 Ver la despedida</button>
      <h3>✉️ Correo Mágico del 24</h3>
      <p class="help">El 24 de diciembre, al entrar, las cartas viajan al Polo Norte y Santa las lee. Aquí lo puedes ver antes para revisarlo: verlo ahora no gasta la sorpresa.</p>
      <button id="mail-preview" class="pix-btn">✉️ Ver el Correo Mágico</button>
      <label>${p('who')}</label>${whoSeg(parentWho)}
      <h3>📖 ${p('diary')}</h3><p class="help">${p('diaryHelp')}</p>
      <textarea id="pd-text" class="pix-input"></textarea><button id="pd-save" class="pix-btn green">${p('saveDiary')}</button>
      <h3>${p('star')}</h3>
      <label>${p('reason')}</label><input id="ps-reason" class="pix-input" placeholder="${p('reasonPh')}">
      <label>${p('reward')}</label><input id="ps-reward" class="pix-input" placeholder="${p('rewardPh')}">
      <button id="ps-save" class="pix-btn gold">${p('star')}</button>
      <h3>${p('recent')}</h3>
      ${recent.map((r) => `<div class="list-item"><div>${r.kind === 's' ? '⭐' : '📖'} ${esc(r.kind === 's' ? r.reason : r.text)}${r.reward ? ` · 🎁 ${esc(r.reward)}` : ''}<br><small>${kidLabel(r.kid)} · ${r.date}${r.kind === 's' && starPending(r) ? ' · ⏳ sorpresa pendiente' : ''}</small></div><button class="x" data-del="${r.kind}:${r.id}">✕</button></div>`).join('')}`;
  } else if (parentsTab === 'cal') {
    const days = calendarDays();
    const sel = parentsTab.day || today();
    const withInfo = Object.entries(s.days).filter(([, v]) => v.hint || v.msg).sort();
    body = `<label>${p('day')}</label><select id="pc-day" class="pix-input">${days.map((d) => `<option value="${d}" ${d === sel ? 'selected' : ''}>${d}${s.days[d]?.opened ? ' ✓' : ''}</option>`).join('')}</select>
      <label>${p('hint')}</label><input id="pc-hint" class="pix-input" placeholder="${p('hintPh')}">
      <label>${p('msg')}</label><input id="pc-msg" class="pix-input" placeholder="${p('msgPh')}">
      <button id="pc-save" class="pix-btn green">${p('saveDay')}</button>
      ${withInfo.map(([d, v]) => `<div class="list-item"><div><b>${d}</b>${v.hint ? `<br>🔍 ${esc(v.hint)}` : ''}${v.msg ? `<br>💌 ${esc(v.msg)}` : ''}</div><button class="x" data-dayx="${d}">✕</button></div>`).join('')}`;
  } else if (parentsTab === 'wishes') {
    body = `<p class="help">${p('wishHelp')}</p><label>${p('who')}</label>${whoSeg(parentWho)}
      <input id="pw-text" class="pix-input" placeholder="${p('wishPh')}"><button id="pw-save" class="pix-btn gold">${p('addWish')}</button>
      ${s.wishes.length ? s.wishes.slice().reverse().map((w) => `<div class="list-item"><div>🎁 <b>${esc(w.text)}</b><br><small>${kidLabel(w.kid)} · ${w.date}${w.from === 'parents' ? ' · 👨‍👩‍👧' : ' · 💬'}</small></div><button class="x" data-del="w:${w.id}">✕</button></div>`).join('') : `<p class="help">${p('noWishes')}</p>`}
      <h3>🧠 ${p('memTitle')}</h3><p class="help">${p('memHelp')}</p>
      ${s.memories.length ? s.memories.slice().reverse().map((m) => `<div class="list-item"><div>${esc(m.text)}<br><small>${kidLabel(m.kid)} · ${m.date}</small></div><button class="x" data-del="m:${m.id}">✕</button></div>`).join('') : `<p class="help">${p('memNone')}</p>`}`;
  } else {
    body = `<h3>🔄 Versión de la app</h3>
      <p class="help">Instalada: <b>${APP_VERSION.replace(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/, '$3/$2/$1 $4:$5')}</b>. La app se actualiza sola al volver a ella.</p>
      <button id="up-check" class="pix-btn gray">🔄 Buscar actualización</button><div id="up-res" class="help"></div>
      <h3>🔌 Conexión de este dispositivo</h3>
      <div id="conn-state" class="help">Revisando…</div>
      <p class="help">Si dice "No conectado", pega aquí el link privado de configuración (el que empieza con https://lothra2.github.io/...#setup=) y toca Conectar.</p>
      <textarea id="conn-link" class="pix-input" placeholder="Pega aquí el link privado"></textarea>
      <button id="conn-go" class="pix-btn green">Conectar este dispositivo</button>
      <h3>🤖 ${p('kimi')}</h3><p class="help">${p('kimiHelp')}</p>
      <input id="pk-key" class="pix-input" type="password" placeholder="sk-..." value="${esc(s.kimi.key)}">
      <label>${p('model')}</label><input id="pk-model" class="pix-input" value="${esc(s.kimi.model)}" placeholder="auto">
      <button id="pk-test" class="pix-btn green">${p('test')}</button><div id="pk-res" class="help">${s.kimi.key ? `${s.kimi.base}` : ''}</div>
      <h3>🧝 ${p('elves')}</h3>
      ${ELF_IDS.map((id) => `<input class="pix-input" data-elfname="${id}" value="${esc(s.elves[id])}" placeholder="${esc(ELF_INFO[id][lang()].fallback)}">`).join('')}
      <div class="row"><button id="pe-save" class="pix-btn green">${p('saveDay').split(' ')[0]}</button><button id="pe-rebapt" class="pix-btn gray">${p('rebapt')}</button></div>
      <h3>👨‍👩‍👧 ${p('profile')}</h3><p class="help">${p('profileHelp')}</p>
      <textarea id="pf-text" class="pix-input" style="height:190px">${esc(s.profile || '')}</textarea>
      <button id="pf-save" class="pix-btn green">${p('saveDay').split(' ')[0]}</button>
      <h3>🎙️ ${p('vsTitle')}</h3><p class="help">${p('vsHelp')}</p>
      <input id="vs-url" class="pix-input" placeholder="https://polonorte-voces....workers.dev" value="${esc(s.voiceServer.url || '')}">
      <input id="vs-token" class="pix-input" type="password" placeholder="${p('vsToken')}" value="${esc(s.voiceServer.token || '')}">
      <button id="vs-test" class="pix-btn green">${p('test')}</button><div id="vs-res" class="help"></div>
      <h3>📅 ${p('launch')}</h3><input id="pl-date" type="date" class="pix-input" value="${s.launch}">
      <h3>📦 ${p('backup')}</h3><p class="help">${p('backupHelp')}</p>
      <div class="row"><button id="pb-exp" class="pix-btn green">${p('exp')}</button><label class="pix-btn gold" style="display:grid;place-items:center">${p('imp')}<input id="pb-imp" type="file" accept=".json,application/json" hidden></label></div>
      <button id="pp-pin" class="pix-btn gray">${p('changePin')}</button>
      <button id="pr-reset" class="pix-btn">${p('reset')}</button>`;
  }
  $('#parents-root').innerHTML = `<div class="panel"><h2>🔒 ${t('parents')}</h2>${tabs}${body}<button id="pp-close" class="pix-btn gray">${p('close')}</button></div>`;
  bindPanel();
}
function bindPanel() {
  const r = $('#parents-root');
  r.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { parentsTab = b.dataset.tab; renderPanel(); });
  r.querySelectorAll('[data-who]').forEach((b) => b.onclick = () => { parentWho = b.dataset.who; renderPanel(); });
  const bp = r.querySelector('#bye-preview'); if (bp) bp.onclick = () => { A.unlock(); A.sfx.tap(); go('bye', { replay: true }); };
  const mp = r.querySelector('#mail-preview'); if (mp) mp.onclick = () => { A.unlock(); A.sfx.tap(); go('mail', { replay: true }); };
  r.querySelectorAll('[data-sleep]').forEach((b) => b.onclick = () => { const on = b.dataset.sleep === '1'; update((s) => { s.sleepArm = on ? today() : 'off'; s.sleepSeen = {}; }); toast(on ? '😴 Listo: en la próxima llamada los elfos estarán dormidos' : '☀️ El gran sueño quedó apagado'); renderPanel(); });
  r.querySelectorAll('[data-away]').forEach((b) => b.onclick = () => { update((s) => (s.elvesAway = b.dataset.away === '1')); if (window.paintAwayDot) window.paintAwayDot(); toast(S().elvesAway ? '🏠 Elfos en casa: contesta su contestador mágico' : '🎅 Elfos de vuelta en el Polo Norte'); renderPanel(); });
  r.querySelector('#pp-close').onclick = () => go(homeScreen());
  const on = (id, fn) => { const el = r.querySelector(id); if (el) el.onclick = fn; };
  on('#pd-save', () => { const v = $('#pd-text').value.trim(); if (!v) return; update((s) => s.diary.push({ id: uid(), date: today(), kid: parentWho, text: v })); toast(p('saved')); renderPanel(); });
  on('#ps-save', () => {
    const v = $('#ps-reason').value.trim(); if (!v) return;
    update((s) => s.stars.push({ id: uid(), date: today(), kid: parentWho, reason: v, reward: $('#ps-reward').value.trim(), ts: Date.now() }));
    A.unlock(); A.sfx.fanfare(); toast('⭐ ¡Guardada en secreto! Saldrá como sorpresa la próxima vez que abran la app.', 5000); renderPanel();
  });
  r.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => {
    const [k, id] = b.dataset.del.split(':');
    update((s) => { const key = k === 's' ? 'stars' : k === 'w' ? 'wishes' : k === 'm' ? 'memories' : 'diary'; s[key] = s[key].filter((x) => x.id !== id); });
    renderPanel();
  });
  const daySel = r.querySelector('#pc-day');
  if (daySel) {
    const fill = () => { const v = S().days[daySel.value] || {}; $('#pc-hint').value = v.hint || ''; $('#pc-msg').value = v.msg || ''; };
    daySel.onchange = fill; fill();
    on('#pc-save', () => { const d = daySel.value; update((s) => { s.days[d] = { ...(s.days[d] || {}), hint: $('#pc-hint').value.trim(), msg: $('#pc-msg').value.trim() }; }); toast(p('saved')); renderPanel(); });
    r.querySelectorAll('[data-dayx]').forEach((b) => b.onclick = () => { update((s) => { const v = s.days[b.dataset.dayx]; if (v) { delete v.hint; delete v.msg; } }); renderPanel(); });
  }
  on('#pk-test', async () => {
    const key = $('#pk-key').value.trim(); const res = $('#pk-res');
    if (!key) { update((s) => (s.kimi.key = '')); res.textContent = ''; return; }
    res.textContent = p('testing'); res.className = 'help';
    const out = await testKimi(key);
    if (out.ok) {
      const model = $('#pk-model').value.trim() || out.model;
      update((s) => { s.kimi = { key, base: out.base, model }; });
      res.textContent = p('okKimi', model); res.className = 'ok';
      $('#pk-model').value = model;
    } else { res.textContent = p('badKimi', out.error); res.className = 'err'; }
  });
  on('#pe-save', () => { update((s) => r.querySelectorAll('[data-elfname]').forEach((i) => (s.elves[i.dataset.elfname] = i.value.trim()))); toast(p('saved')); });
  on('#pe-rebapt', () => { update((s) => { s.elves = { scarf: '', stripe: '', green: '' }; s.named = false; }); toast(p('saved')); go('phone'); });
  if (r.querySelector('#conn-state')) checkConnection(r.querySelector('#conn-state'));
  on('#up-check', async () => {
    const res = r.querySelector('#up-res'); res.textContent = 'Buscando…'; res.className = 'help';
    try {
      const { ver } = await latestVersion();
      if (!ver || ver === APP_VERSION) { res.textContent = '✅ Ya tienes la última versión.'; res.className = 'ok'; return; }
      res.textContent = '⬇️ Hay una versión nueva. Recargando…'; res.className = 'ok';
      setTimeout(() => reloadTo(ver), 700);
    } catch (e) { res.textContent = '❌ Sin internet. Intenta de nuevo.'; res.className = 'err'; }
  });
  on('#conn-go', async () => {
    const ok = (() => { try { return applySetupText($('#conn-link').value); } catch (e) { return false; } })();
    if (!ok) { toast('❌ Ese no parece el link privado'); return; }
    A.unlock(); toast('🎅 ¡Conectado!'); renderPanel();
  });
  on('#pf-save', () => { update((s) => (s.profile = $('#pf-text').value.trim())); toast(p('saved')); });
  on('#pw-save', () => { const v = $('#pw-text').value.trim(); if (!v) return; update((s) => s.wishes.push({ id: uid(), date: today(), kid: parentWho, text: v, from: 'parents' })); toast(p('saved')); renderPanel(); });
  on('#vs-test', async () => {
    const url = $('#vs-url').value.trim(), token = $('#vs-token').value.trim(), res = $('#vs-res');
    update((s) => (s.voiceServer = { url, token })); A.setVoiceServer(S().voiceServer);
    if (!url) { res.textContent = ''; return; }
    A.unlock(); res.textContent = p('testing'); res.className = 'help';
    const ok = await A.prepareVoice('santa', lang(), lang() === 'es' ? `¡Jo, jo, jo! Prueba de voz número ${Math.floor(Math.random() * 1000)}.` : `Ho, ho, ho! Voice test number ${Math.floor(Math.random() * 1000)}.`, 20000);
    const st = await serverStatus();
    const kimiTxt = st && st.kimi && st.kimi.model ? ` · Kimi ✓ (${st.kimi.model})` : st && st.kimi && st.kimi.error ? ` · Kimi ❌ ${st.kimi.error}` : ' · Kimi: no configurado en Cloudflare';
    if (ok) { res.textContent = '✓ Voces' + kimiTxt; res.className = 'ok'; A.speak(lang() === 'es' ? '¡Jo, jo, jo! ¡Ya tengo mi voz para hablar con ustedes!' : 'Ho, ho, ho! I have my voice to talk with you!', { who: 'santa', lang: lang() }); }
    else { res.textContent = '❌'; res.className = 'err'; }
  });
  const ld = r.querySelector('#pl-date'); if (ld) ld.onchange = () => { if (ld.value && ld.value <= today()) { update((s) => (s.launch = ld.value)); toast(p('saved')); } };
  on('#pb-exp', () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `polo-norte-${today()}.json`; a.click();
  });
  const imp = r.querySelector('#pb-imp'); if (imp) imp.onchange = async () => { try { importData(await imp.files[0].text()); toast(p('saved')); applyTexts(); renderPanel(); } catch (e) { toast('❌'); } };
  on('#pp-pin', () => { update((s) => (s.pin = null)); pinBuf = ''; renderPin(); });
  on('#pr-reset', () => { if (confirm(p('resetQ'))) { resetAll(); applyTexts(); renderPanel(); } });
}
async function checkConnection(el) {
  if (!S().voiceServer.url) { el.innerHTML = '<b class="err">❌ No conectado.</b> Los elfos usan respuestas de respaldo y Santa no puede hablar con voz nueva.'; return; }
  const st = await serverStatus();
  if (!st || st.error) { el.innerHTML = `<b class="err">❌ No se pudo hablar con el Worker</b> (${esc(st && st.error || 'sin respuesta')}). Revisen el internet o el link privado.`; return; }
  const kimi = st.kimi && !st.kimi.error;
  el.innerHTML = `<b class="${kimi && st.fish ? 'ok' : 'err'}">${kimi && st.fish ? '✅ Conectado' : '⚠️ Conectado a medias'}</b> · Kimi ${kimi ? '✅' : '❌'} · Voces de Fish ${st.fish ? '✅' : '❌'} · Oído mágico ${st.asr ? '✅' : '❌ (actualicen el Worker a la versión 6)'}`;
}
$('#btn-parents').addEventListener('click', () => { A.sfx.tap(); go('parents'); });
$('#btn-parents-phone').addEventListener('click', (e) => { e.stopPropagation(); cancelAnimationFrame(phoneRAF); go('parents'); });
const homeScreen = () => (S().named ? 'hub' : 'phone');

/* ================== barra superior ================== */
$('#btn-back').addEventListener('click', () => { A.sfx.tap(); go(current === 'parents' ? homeScreen() : 'hub'); });
$('#btn-lang').addEventListener('click', () => {
  A.unlock(); A.sfx.tap(); A.stopVoice();
  update((s) => (s.lang = s.lang === 'es' ? 'en' : 'es'));
  applyTexts(); greeted.clear();
  if (current !== 'phone') { const e = ENTER[current]; if (current === 'hub') { placeTags(); tickCountdown(); } else if (e && current !== 'naming' && current !== 'santa') e(); }
});
$('#btn-sound').addEventListener('click', () => {
  A.unlock();
  update((s) => (s.muted = !s.muted)); A.setMuted(S().muted); applyTexts();
  if (!S().muted) A.sfx.jingle();
});

/* ================== Taller vivo: camino del trineo, objeto del día y saludo ================== */
function sleighProgress() {
  const x = today(christmas());
  const startA = addDays(x, -30);
  const start = S().launch < startA ? S().launch : startA;
  const tot = Math.max(1, daysBetween(start, x));
  return Math.max(0, Math.min(1, daysBetween(start, today()) / tot));
}
function paintLiving() {
  if (!workshop) return;
  const td = today(), news = newsOfDay(td), p = sleighProgress(), bd = bdayDay();
  workshop.prop = news.prop; workshop.progress = p; workshop.party = bd ? bd.name : null;
  const days = daysLeft();
  $('#trail-txt').textContent = days === 0 ? '🎅 ¡Santa ya pasó por tu casa!' : `🛷 El trineo va por el ${Math.round(p * 100)}% del camino`;
  workshop.onFrame = drawTrail;
}
let trailCtx = null;
function drawTrail(t) {
  const cv = $('#trail-cv'); if (!cv || !workshop) return;
  const g = trailCtx || (trailCtx = cv.getContext('2d')); g.imageSmoothingEnabled = false;
  const W = 192, H = 24, p = workshop.progress;
  g.fillStyle = '#0f1440'; g.fillRect(0, 0, W, H); g.fillStyle = '#1a2160'; g.fillRect(0, 7, W, 6);
  for (let i = 0; i < 16; i++) { g.fillStyle = Math.sin(t * 2 + i) > 0 ? '#ffffff' : '#6f78b8'; g.fillRect((i * 37) % W, (i * 11) % 12, 1, 1); }
  g.fillStyle = '#e9efff'; g.fillRect(0, 20, W, 4); g.fillStyle = '#c4d0f0'; for (let x = 0; x < W; x += 6) g.fillRect(x, 21 + (x % 4 ? 1 : 0), 3, 1);
  // Polo Norte (izquierda): montaña con bastón
  for (let y = 8; y < 20; y++) { const hw = y - 8; g.fillStyle = hw < 3 ? '#ffffff' : '#7f93d6'; g.fillRect(14 - hw, y, hw * 2 + 1, 1); }
  for (let j = 0; j < 8; j++) { g.fillStyle = (j >> 1) % 2 ? '#fff' : '#e03a3a'; g.fillRect(27, 12 + j, 2, 1); } g.fillStyle = '#ffd23f'; g.fillRect(26, 10, 4, 2);
  // tu casa (derecha)
  g.fillStyle = '#7a3b2e'; g.fillRect(170, 13, 16, 8); g.fillStyle = '#f4f8ff'; for (let j = 0; j < 4; j++) g.fillRect(168 + j, 9 + j, 20 - j * 2, 1);
  g.fillStyle = '#4a2a22'; g.fillRect(182, 6, 3, 4); g.fillStyle = Math.sin(t * 2) > -0.5 ? '#ffd86b' : '#e8a640'; g.fillRect(174, 15, 4, 4); g.fillRect(181, 15, 3, 4);
  // camino
  const px = 34 + p * (160 - 34);
  for (let x = 34; x <= 160; x += 4) { g.fillStyle = x <= px ? '#ffd23f' : '#3a4390'; g.fillRect(x, 17, 2, 1); }
  for (let k = 0; k < 6; k++) { const sx = px - 22 - k * 5; if (sx > 32 && Math.sin(t * 6 + k) > -0.3) { g.fillStyle = k % 2 ? '#fff6b0' : '#ffd23f'; g.fillRect(Math.round(sx), 12 + ((k * 3) % 5), 1, 1); } }
  const bob = Math.round(Math.sin(t * 3) * 1);
  g.drawImage(sleigh(), 0, 0, 34, 22, Math.round(px - 20), 4 + bob, 17, 11);
  for (let i = 0; i < 2; i++) g.drawImage(reindeer((Math.floor(t * 5) + i) % 2, i === 1), 0, 0, 24, 18, Math.round(px - 3 + i * 11), 6 + bob, 12, 9);
}
// Las noticias usan los nombres que las niñas les pusieron a los elfos en este dispositivo
const fillNames = (txt) => txt.replace(/\{(scarf|stripe|green)\}/g, (_, id) => elfName(id));
async function hubWelcome(away) {
  if (!workshop || current !== 'hub') return;
  const kid = S().kid, td = today(), news = { ...newsOfDay(td) }, elfId = news.elf, days = daysLeft();
  news.es = fillNames(news.es);
  const K = kidNames(kid), plural = kid === 'both', fem = plural ? 'as' : 'a';
  const nav = days === 0 ? '¡Hoy es Navidad!' : days === 1 ? '¡Mañana es Navidad!' : `Faltan ${days} días para Navidad.`;
  const tpl = away === null ? `¡Hola, ${K}! ¡Bienvenid${fem} al taller de Santa! ${news.es} ${nav}`
    : away >= 2 ? `¡${K}! ¡Hace ${away} días que no hablamos! ${plural ? 'Las' : 'Te'} extrañamos muchísimo. ${news.es} ${nav}`
    : away === 1 ? `¡${K}, qué alegría ${plural ? 'verlas' : 'verte'} otra vez! ${news.es} ${nav}`
    : `¡${K}, volvieron! Aquí seguimos trabajando. ${news.es}`.replace('volvieron', plural ? 'volvieron' : 'volviste');
  const a = workshop.elves[elfId]; a.do('wave');
  const bub = $('#hub-bubble'); clearTimeout(hubSay.t); bub.classList.remove('hidden'); bub.innerHTML = `<b>${esc(elfName(elfId))}:</b> …`;
  let text = tpl;
  if (hasKimi()) { try { text = await Promise.race([elfWelcome(elfId, kid, { away, newsText: news.es, days }), sleep(6000).then(() => tpl)]) || tpl; } catch (e) { text = tpl; } }
  const parts = chunkSentences(text, 12);
  let ready = A.prepareVoice(elfId, 'es', parts[0], 8000);
  for (let i = 0; i < parts.length; i++) {
    await ready;
    if (current !== 'hub') { bub.classList.add('hidden'); return; }
    if (i + 1 < parts.length) ready = A.prepareVoice(elfId, 'es', parts[i + 1], 8000);
    await hubSay(elfId, parts[i], i < parts.length - 1);
  }
}

/* ================== Fiesta de cumpleaños ================== */
function bdayDay(now = new Date()) {
  const td = today(now), y = now.getFullYear();
  for (const k of ['sophie', 'alana']) { const dd = daysBetween(birthdayThisYear(k, y).date, td); if (dd >= 0 && dd <= 2) return { kid: k, name: KID_NAME[k], diff: dd }; }
  return null;
}
function bdayDue(kid = S().kid, now = new Date()) {
  const kids = kid === 'both' ? ['sophie', 'alana'] : [kid];
  const td = today(now), y = now.getFullYear();
  for (const k of kids) {
    const dd = daysBetween(birthdayThisYear(k, y).date, td);
    if (dd >= 0 && dd <= 2 && !(S().bdaySeen || {})[`${k}${y}`]) return k;
  }
  return null;
}
let bdayRun = 0, bdayMic = null;
function stopBlowMic() { if (bdayMic) { bdayMic(); bdayMic = null; } }
// Soplar con el micrófono: solo si el permiso ya fue concedido antes (no pide nada nuevo). Tocar siempre funciona.
async function startBlowMic(onBlow) {
  try {
    if (!navigator.permissions || !navigator.mediaDevices) return;
    const perm = await navigator.permissions.query({ name: 'microphone' });
    if (perm.state !== 'granted') return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
    const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
    const data = new Uint8Array(an.fftSize); let loudSince = 0, lastBlow = 0;
    const iv = setInterval(() => {
      an.getByteTimeDomainData(data); let sum = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / data.length), now = performance.now();
      if (A.isSpeaking()) { loudSince = 0; return; }
      if (rms > 0.2) { if (!loudSince) loudSince = now; if (now - loudSince > 280 && now - lastBlow > 650) { lastBlow = now; onBlow(); } } else loudSince = 0;
    }, 60);
    bdayMic = () => { clearInterval(iv); try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} try { ac.close(); } catch (e) {} };
  } catch (e) {}
}
ENTER.bday = async (opts = {}) => {
  const run = ++bdayRun; const alive = () => run === bdayRun && current === 'bday';
  const kid = opts.kid || bdayDue() || (S().kid === 'both' ? 'sophie' : S().kid);
  const name = KID_NAME[kid], y = new Date().getFullYear(), b = birthdayThisYear(kid, y);
  const late = daysBetween(b.date, today()) > 0;
  const L = bdayLines(name, b.turns, late);
  const T = $('#bday-text'), blowBtn = $('#bday-blow'), letter = $('#bday-letter'), doneBtn = $('#bday-done'), skipBtn = $('#bday-skip');
  $('#bday-title').textContent = late ? `🎂 ¡Feliz cumple atrasado, ${name}!` : `🎂 ¡Feliz cumple, ${name}!`;
  [blowBtn, letter, doneBtn, skipBtn].forEach((e) => e.classList.add('hidden'));
  $('#bday-dialog').classList.remove('hidden'); T.textContent = ''; T.style.minHeight = ''; $('#bday-letter-text').textContent = '';
  // ---- escena ----
  const cv = $('#bday-cv'); const W = 224, H = 120; const st = makeStage(cv, W, H);
  const elves = { scarf: new ElfActor('scarf', 34, 117), stripe: new ElfActor('stripe', 112, 80), green: new ElfActor('green', 190, 117) };
  const n = b.turns; const lit = Array(n).fill(true);
  const xs = Array.from({ length: n }, (_, i) => (n === 1 ? 111 : Math.round(100 + i * (22 / (n - 1)))));
  let smoke = [], confetti = [], party = false, tt = 0, last = performance.now(), blowing = false;
  const X = BDAY_EXTRA[kid + n];
  const letterP = X ? Promise.resolve(X.letter) : santaMessage(kid, 'es').catch(() => '');
  const colsP = ['#e03a3a', '#ffd23f', '#4a8ad8', '#43b047', '#f06aa0', '#9a5cd8'];
  const frame = (now) => {
    if (!alive()) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tt += dt; const g = st.b;
    for (let x = 0; x < W; x += 14) { g.fillStyle = (x / 14) % 2 ? '#43238a' : '#3a1d6e'; g.fillRect(x, 0, 14, 100); }
    for (let i = 0; i < 18; i++) { const sx = 6 + (i * 47) % (W - 12), sy = 44 + (i * 13) % 44; g.fillStyle = Math.sin(tt * 2 + i) > 0 ? '#ffd23f' : '#c99a1c'; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3); }
    g.fillStyle = '#a0663a'; g.fillRect(0, 100, W, 20); g.fillStyle = '#7a4a2a'; g.fillRect(0, 100, W, 1); for (let x = 0; x < W; x += 28) g.fillRect(x, 100, 1, 20);
    // guirnalda de banderines
    const sag = (x) => 7 + Math.round(Math.abs(Math.sin(x * 0.03)) * 4);
    g.fillStyle = '#fff6e0'; for (let x = 0; x < W; x++) g.fillRect(x, sag(x), 1, 1);
    for (let i = 0; i < 21; i++) { const x = 4 + i * 10.6, yy = sag(x) + 1; g.fillStyle = colsP[i % 6]; g.fillRect(Math.round(x), yy, 6, 1); g.fillRect(Math.round(x) + 1, yy + 1, 4, 1); g.fillRect(Math.round(x) + 2, yy + 2, 2, 1); g.fillRect(Math.round(x) + 2, yy + 3, 1, 1); }
    // letrero
    g.textAlign = 'center'; g.font = '9px "Press Start 2P", monospace'; g.fillStyle = '#2a1424'; g.fillText('FELIZ CUMPLE', W / 2 + 1, 27); g.fillStyle = '#ffd23f'; g.fillText('FELIZ CUMPLE', W / 2, 26);
    // globos
    [[8, 50, '#e03a3a'], [22, 40, '#ffd23f'], [206, 48, '#4a8ad8'], [192, 38, '#f06aa0'], [52, 56, '#43b047'], [168, 54, '#9a5cd8']].forEach(([x, y0, c], i) => {
      const by = y0 + Math.round(Math.sin(tt * 1.4 + i) * 3);
      g.fillStyle = '#d8d0e0'; g.fillRect(x + 3, by + 8, 1, 100 - by - 8); g.fillStyle = c; g.fillRect(x, by + 1, 7, 7); g.fillRect(x + 1, by, 5, 9); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x + 1, by + 1, 1, 3);
    });
    elves.stripe.update(dt); elves.stripe.draw(g);
    // mesa y torta
    g.fillStyle = '#e03a3a'; g.fillRect(60, 98, 104, 22); g.fillStyle = '#fff'; g.fillRect(60, 98, 104, 2); for (let x = 62; x < 164; x += 8) g.fillRect(x, 100, 4, 2);
    g.fillStyle = '#8a5432'; g.fillRect(56, 96, 112, 3);
    g.fillStyle = '#f06aa0'; g.fillRect(78, 88, 68, 10); g.fillStyle = '#fff'; g.fillRect(78, 88, 68, 2); for (let x = 80; x < 146; x += 6) g.fillRect(x, 90, 2, 2 + (x % 12 ? 1 : 0));
    g.fillStyle = '#fff6e0'; g.fillRect(88, 78, 48, 10); g.fillStyle = '#f9a8c7'; g.fillRect(88, 82, 48, 2); g.fillStyle = '#fff'; g.fillRect(88, 78, 48, 2);
    g.fillStyle = '#f06aa0'; g.fillRect(98, 70, 28, 8); g.fillStyle = '#fff'; g.fillRect(98, 70, 28, 2);
    for (let i = 0; i < n; i++) {
      g.fillStyle = ['#4a8ad8', '#ffd23f', '#e03a3a'][i % 3]; g.fillRect(xs[i], 64, 2, 6);
      if (lit[i]) { const fl = Math.floor(tt * 9 + i) % 2; g.fillStyle = '#ff8a2a'; g.fillRect(xs[i], 60 + fl, 2, 4 - fl); g.fillStyle = '#ffe27a'; g.fillRect(xs[i], 61 + fl, 1, 2); }
    }
    if (lit.some(Boolean)) { g.fillStyle = 'rgba(255,200,90,.10)'; g.fillRect(90, 52, 44, 26); }
    smoke = smoke.filter((s) => (s.life -= dt) > 0); smoke.forEach((s) => { s.y -= 10 * dt; g.fillStyle = `rgba(220,220,235,${Math.min(0.7, s.life / 1.6)})`; g.fillRect(Math.round(s.x + Math.sin(s.life * 8)), Math.round(s.y), 1, 2); });
    elves.scarf.update(dt); elves.scarf.draw(g); elves.green.update(dt); elves.green.draw(g);
    // confeti
    if (party && Math.random() < 0.8) for (let i = 0; i < 2; i++) confetti.push({ x: Math.random() * W, y: -2, vx: (Math.random() - 0.5) * 12, vy: 18 + Math.random() * 20, c: colsP[Math.floor(Math.random() * 6)], life: 6 });
    confetti = confetti.filter((c) => (c.life -= dt) > 0 && c.y < H); confetti.forEach((c) => { c.x += c.vx * dt; c.y += c.vy * dt; g.fillStyle = c.c; g.fillRect(Math.round(c.x), Math.round(c.y), 2, 1); });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.bday = () => { bdayRun++; stopBlowMic(); A.stopSong(0.3); };
  // ---- guion ----
  const say = async ([who, text]) => {
    if (!alive()) return;
    const isCoro = who === 'coro', actor = elves[who];
    if (isCoro) Object.values(elves).forEach((e) => { e.do(text.startsWith('Cumpleaños') ? 'dance' : 'cheer'); e.talking = true; });
    else if (actor) actor.do('hop');
    await sayIn(T, text, { who, actor });
    if (isCoro) Object.values(elves).forEach((e) => (e.talking = false));
  };
  const finish = () => { A.sfx.tap(); go('hub', { noBday: true }); };
  const markSeen = () => update((s) => { s.bdaySeen = s.bdaySeen || {}; s.bdaySeen[`${kid}${y}`] = Date.now(); });
  A.playSong('birthday', { vol: 0.4 }); skyFx('birthday'); A.sfx.sparkle();
  await sleep(900);
  for (const k of ['sorpresa', 'quien', 'edad', 'cantar', 'cancion', 'deseo']) { if (!alive()) return; await say(L[k]); }
  if (!alive()) return;
  // ---- velitas ----
  skipBtn.classList.remove('hidden'); skipBtn.onclick = () => { markSeen(); finish(); };
  A.stopSong(0.6);
  let allOutResolve; const allOut = new Promise((r) => (allOutResolve = r));
  const per = Math.max(1, Math.ceil(n / 3));
  const blowSome = (k) => {
    if (!blowing) return;
    const idx = lit.map((v, i) => (v ? i : -1)).filter((i) => i >= 0).slice(0, k);
    if (!idx.length) return;
    A.sfx.whoosh(); idx.forEach((i) => { lit[i] = false; smoke.push({ x: xs[i], y: 60, life: 1.6 }); });
    Object.values(elves).forEach((e) => e.do('hop'));
    if (!lit.some(Boolean)) allOutResolve();
  };
  blowing = true; blowBtn.classList.remove('hidden'); blowBtn.onclick = () => blowSome(per); cv.onclick = () => blowSome(per);
  startBlowMic(() => blowSome(per));
  for (let i = 0; i < 6 && alive(); i++) {
    const done = await Promise.race([allOut.then(() => true), sleep(14000).then(() => false)]);
    if (done) break;
    if (alive() && lit.some(Boolean)) await say(L.animo);
  }
  await allOut;
  if (!alive()) return;
  // ---- celebración ----
  blowing = false; stopBlowMic(); blowBtn.classList.add('hidden'); skipBtn.classList.add('hidden'); markSeen();
  party = true; confettiBurst(); skyFx('birthday'); A.sfx.fanfare(); A.sfx.jingle();
  A.playSong('birthday', { loop: false, vol: 0.5 });
  await say(L.logro); await say(L.feliz); if (X && X.corazones) await say(X.corazones); await say(L.santa);
  if (!alive()) return;
  const text = (await letterP) || '';
  if (text) await A.prepareVoice('santa', 'es', text, 20000);
  if (!alive()) return;
  $('#bday-dialog').classList.add('hidden'); letter.classList.remove('hidden');
  doneBtn.classList.remove('hidden'); doneBtn.onclick = finish; // se puede ir al taller en cualquier momento
  const lt = $('#bday-letter-text'); const obs = new MutationObserver(() => { letter.scrollTop = letter.scrollHeight; }); obs.observe(lt, { childList: true, characterData: true, subtree: true });
  await sayIn(lt, text || '¡Feliz cumpleaños! Santa y los elfos te quieren muchísimo.', { who: 'santa', speed: 22 });
  obs.disconnect();
  if (X && X.medal && alive()) {
    const m = document.createElement('div'); m.className = 'medal'; m.textContent = X.medal; letter.appendChild(m);
    letter.scrollTop = letter.scrollHeight; A.sfx.fanfare(); skyFx('stars'); confettiBurst();
    giveStar(kid, X.star);
  }
};


/* ================== la despedida de los elfos ================== */
const BYE_FROM = '2026-12-23', BYE_TO = '2026-12-24';
const BYE_STAR = '💚 Corazón de los Elfos: prometieron portarse bien, compartir muchísimo y escuchar a papá y mamá';
function byeDue(kid = S().kid) {
  const d = today(); if (d < BYE_FROM || d > BYE_TO || !kid) return false;
  const seen = S().byeSeen || {};
  return kid === 'both' ? !(seen.sophie && seen.alana) : !seen[kid];
}
let byeRun = 0;
ENTER.bye = async (opts = {}) => {
  const run = ++byeRun; const alive = () => run === byeRun && current === 'bye';
  const kid = S().kid || 'both';
  const view = $('#bye-view'), T = $('#bye-text'), doneBtn = $('#bye-done'), skipBtn = $('#bye-skip');
  view.innerHTML = ''; T.textContent = ''; T.style.minHeight = ''; doneBtn.classList.add('hidden');
  const markSeen = () => { if (opts.replay) return; update((s) => { s.byeSeen = s.byeSeen || {}; (kid === 'both' ? ['sophie', 'alana'] : [kid]).forEach((k) => (s.byeSeen[k] = Date.now())); }); giveStar('both', BYE_STAR); };
  const finish = () => { A.sfx.tap(); markSeen(); go('hub', { noBday: true, noSleep: true, noKind: true, noBye: true }); };
  skipBtn.classList.remove('hidden'); skipBtn.onclick = finish;
  // ---- escena: la casa de noche ----
  const cv = $('#bye-cv'); const W = 192, H = 120; const st = makeStage(cv, W, H);
  const elves = { scarf: new ElfActor('scarf', 60, 112), stripe: new ElfActor('stripe', 96, 112), green: new ElfActor('green', 132, 112) };
  let tt = 0, last = performance.now(), flying = false, glow = 0, sparks = [];
  const frame = (now) => {
    if (!alive()) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tt += dt; const g = st.b;
    g.fillStyle = '#3a2a4a'; g.fillRect(0, 0, W, H); g.fillStyle = '#2e2040'; for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 1, 96);
    g.fillStyle = '#5e3820'; g.fillRect(14, 16, 40, 34); g.fillStyle = '#141a4a'; g.fillRect(17, 19, 34, 28); g.fillStyle = '#fff6c8'; g.fillRect(38, 23, 7, 7); g.fillStyle = '#141a4a'; g.fillRect(41, 23, 4, 4);
    for (let i = 0; i < 6; i++) { g.fillStyle = '#fff'; g.fillRect(19 + (i * 13) % 30, 19 + ((i * 9 + tt * 8) % 27), 1, 1); }
    g.fillStyle = '#5e3820'; g.fillRect(33, 19, 2, 28); g.fillRect(17, 32, 34, 2);
    // arbolito con luces
    g.fillStyle = '#1f6a34'; for (let i = 0; i < 4; i++) g.fillRect(166 - i * 4, 52 + i * 10, 8 + i * 8, 10); g.fillStyle = '#5e3820'; g.fillRect(168, 92, 4, 6);
    for (let i = 0; i < 9; i++) { g.fillStyle = ['#ffd23f', '#e03a3a', '#4a8ad8', '#f06aa0'][i % 4]; if (Math.floor(tt * 3 + i) % 3) g.fillRect(158 + (i * 7) % 24, 58 + (i * 11) % 34, 2, 2); }
    g.fillStyle = '#ffd23f'; g.fillRect(168, 46, 4, 4);
    g.fillStyle = '#8a5432'; g.fillRect(0, 96, W, 24); g.fillStyle = '#6a3f22'; g.fillRect(0, 96, W, 2);
    if (glow > 0) { g.fillStyle = `rgba(255,226,122,${0.12 + Math.sin(tt * 4) * 0.05})`; g.fillRect(0, 0, W, H); }
    Object.values(elves).forEach((e, i) => {
      if (flying) { e.y -= (34 + i * 9) * dt; e.x += Math.sin(tt * 3 + i) * 10 * dt; if (Math.random() < 0.5) sparks.push({ x: e.x + (Math.random() - 0.5) * 14, y: e.y - 10, life: 1 }); }
      e.update(dt); if (e.y > -60) e.draw(g);
    });
    sparks = sparks.filter((s) => (s.life -= dt) > 0); sparks.forEach((s) => { s.y += 6 * dt; g.fillStyle = s.life > 0.5 ? '#fff6b0' : '#ffd23f'; g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.bye = () => { byeRun++; A.stopSong(0.3); };
  const say = async ([who, text]) => {
    if (!alive()) return;
    const actor = elves[who] || null;
    if (actor) actor.do('hop');
    if (who === 'coro') Object.values(elves).forEach((e) => { e.talking = true; });
    await sayIn(T, text, { who, actor });
    if (who === 'coro') Object.values(elves).forEach((e) => { e.talking = false; });
  };
  // ---- guion ----
  A.playSong('silent', { vol: 0.3 }); A.sfx.sparkle();
  await sleep(800);
  Object.values(elves).forEach((e) => e.do('wave'));
  await say(BYE_LINES.intro); if (!alive()) return;
  await say(BYE_LINES.album); if (!alive()) return;
  // álbum de recuerdos
  view.innerHTML = '<div class="bye-album"></div>'; const alb = view.firstChild;
  const rots = ['-5deg', '3deg', '-2deg', '4deg', '-4deg', '2deg'];
  const names = ['scarf', 'stripe', 'green'].map((id) => elfName(id)).join(' · ');
  A.playSong('jingle', { vol: 0.25 });
  for (let i = 0; i < BYE_ALBUM.length; i++) {
    if (!alive()) return;
    const a = BYE_ALBUM[i];
    alb.querySelectorAll('.pola').forEach((p) => p.classList.remove('now'));
    alb.insertAdjacentHTML('beforeend', `<div class="pola now" style="--r:${rots[i]};--bg:${a.bg}"><div class="ph">${a.pic}</div><div class="cap">${a.cap}${i === 0 ? `<small>${names}</small>` : ''}</div></div>`);
    A.sfx.pop(); A.sfx.blip(1.4);
    await say(a.line);
  }
  if (!alive()) return;
  alb.querySelectorAll('.pola').forEach((p) => p.classList.remove('now'));
  A.playSong('silent', { vol: 0.3 });
  // las tres promesas
  await say(BYE_LINES.promesas); if (!alive()) return;
  view.innerHTML = `<div class="bye-vows">${BYE_PROMISES.map((p, i) => `<button class="vow" data-i="${i}"><span class="h">❤️</span>${p.txt}</button>`).join('')}</div>`;
  const vows = $$('#bye-view .vow'); const left = new Set([0, 1, 2]);
  while (left.size && alive()) {
    const i = await new Promise((res) => {
      vows.forEach((b) => { b.onclick = () => left.has(+b.dataset.i) && res(+b.dataset.i); });
      setTimeout(() => res([...left][0]), 25000);
    });
    if (!alive() || !left.has(i)) continue;
    left.delete(i); vows.forEach((b) => (b.onclick = null));
    vows[i].classList.add('on'); A.sfx.sparkle(); skyFx('hearts'); try { navigator.vibrate && navigator.vibrate(30); } catch (x) {}
    const who = BYE_PROMISES[i].line[0]; if (elves[who]) elves[who].heart();
    await say(BYE_PROMISES[i].line);
  }
  if (!alive()) return;
  // el regalo
  markSeen();
  view.innerHTML = '<div class="bye-gift">💚<div>Corazón de los Elfos</div></div>';
  glow = 1; confettiBurst(); A.sfx.fanfare(); A.sfx.jingle(); skyFx('stars');
  Object.values(elves).forEach((e) => { e.do('dance'); e.heart(); });
  await say(BYE_LINES.regalo); if (!alive()) return;
  await say(BYE_LINES.extrano); if (!alive()) return;
  // se van volando al Polo Norte
  A.playSong('jingle', { vol: 0.4 }); A.sfx.whoosh(); A.sfx.jingle(); skyFx('sparkle'); skyFx('aurora');
  Object.values(elves).forEach((e) => { e.do('wave'); e.sparkle(); });
  await sleep(600); flying = true;
  skipBtn.classList.add('hidden'); doneBtn.classList.remove('hidden'); doneBtn.onclick = finish;
  await say(BYE_LINES.coro);
  if (alive()) { skyFx('fireworks'); confettiBurst(); }
};

/* ================== el Correo Mágico del 24 ==================
   Las cartas y el guion van cifrados (cartas/correo.bin): solo se abren con la clave del puente de voces. */
const MAIL_FROM = '2026-12-24', MAIL_TO = '2026-12-26';
let mailCache = null;
async function openMail() {
  if (mailCache) return mailCache;
  const tok = (S().voiceServer || {}).token;
  if (!tok || !(window.crypto && crypto.subtle)) return null;
  try {
    const r = await fetch('cartas/correo.bin?v=' + (document.querySelector('meta[name="app-version"]')?.content || '')); if (!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(tok), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: buf.slice(0, 16), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(16, 28) }, key, buf.slice(28));
    return (mailCache = JSON.parse(new TextDecoder().decode(pt)));
  } catch (e) { return null; }
}
function mailDue() { const d = today(); return d >= MAIL_FROM && d <= MAIL_TO && !S().mailSeen && !!(S().voiceServer || {}).token; }
let mailRun = 0;
ENTER.mail = async (opts = {}) => {
  const run = ++mailRun; const alive = () => run === mailRun && current === 'mail';
  const scr = $('#scr-mail'), view = $('#mail-view'), T = $('#mail-text'), doneBtn = $('#mail-done'), skipBtn = $('#mail-skip');
  scr.classList.remove('reading'); view.innerHTML = ''; T.textContent = ''; T.style.minHeight = ''; doneBtn.classList.add('hidden'); skipBtn.classList.add('hidden');
  const back = () => go('hub', { noBday: true, noSleep: true, noKind: true, noMail: true });
  const finish = () => { A.sfx.tap(); if (today() >= MAIL_FROM) update((s) => (s.mailSeen = Date.now())); back(); };
  T.textContent = '✨ Abriendo el correo mágico…';
  const M = await openMail();
  if (!alive()) return;
  if (!M && !opts.replay) { back(); return; }
  if (!M) { T.textContent = 'El correo mágico no se pudo abrir en este aparato. Pídele a papá que abra el link privado aquí.'; skipBtn.classList.remove('hidden'); skipBtn.onclick = () => { A.sfx.tap(); back(); }; return; }
  T.textContent = '';
  const L = M.L, order = M.order;
  // ---- escena ----
  const cv = $('#mail-cv'); const W = 192, H = 120; const st = makeStage(cv, W, H);
  const room = santaRoom(W, H); const santa = new SantaActor(96, 120);
  const elves = { scarf: new ElfActor('scarf', 60, 112), stripe: new ElfActor('stripe', 96, 112), green: new ElfActor('green', 132, 112) };
  let mode = 'home', tt = 0, last = performance.now(), p = 0, trail = [], aur = 0;
  const path = (q) => { const a = [26, 98], c = [30, 20], b = [158, 30]; const u = 1 - q; return [u * u * a[0] + 2 * u * q * c[0] + q * q * b[0], u * u * a[1] + 2 * u * q * c[1] + q * q * b[1]]; };
  const drawFly = (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#070726'); gr.addColorStop(0.6, '#1c1a52'); gr.addColorStop(1, '#2e2a6a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 50; i++) { const x = (i * 71) % W, y = (i * 29) % 100; if (Math.sin(tt * 2 + i) > -0.4) { g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x, y, 1, 1); } }
    if (aur > 0) for (let b = 0; b < 3; b++) { g.fillStyle = ['rgba(90,255,170,', 'rgba(120,200,255,', 'rgba(200,120,255,'][b] + (0.16 * aur) + ')'; for (let x = 0; x < W; x += 2) { const y = 8 + b * 7 + Math.sin(x * 0.05 + tt * 1.5 + b) * 5; g.fillRect(x, y, 2, 10); } }
    // nubes
    for (let i = 0; i < 4; i++) { const x = ((i * 61 - tt * (8 + i * 3)) % (W + 40) + W + 40) % (W + 40) - 20, y = 40 + i * 14; g.fillStyle = 'rgba(200,200,240,.18)'; g.fillRect(x, y, 26, 4); g.fillRect(x + 4, y - 2, 16, 2); }
    // casa, abajo a la izquierda
    g.fillStyle = '#0c0a24'; g.fillRect(0, 104, 64, 16); g.fillRect(10, 94, 22, 10); g.fillRect(36, 98, 16, 6);
    g.fillStyle = '#5a2a2a'; g.fillRect(8, 92, 26, 3); g.fillStyle = '#ffd98a'; g.fillRect(14, 97, 4, 4); g.fillRect(24, 97, 4, 4); g.fillRect(40, 100, 3, 3);
    // Polo Norte, arriba a la derecha
    g.fillStyle = '#eef4ff'; g.beginPath(); g.ellipse(166, 44, 34, 9, 0, 0, 7); g.fill();
    g.fillStyle = '#8a3a2a'; g.fillRect(150, 28, 22, 12); g.fillStyle = '#e03a3a'; g.fillRect(148, 25, 26, 4); g.fillStyle = '#ffd98a'; g.fillRect(155, 32, 4, 4); g.fillRect(164, 32, 4, 4);
    for (let y = 18; y < 42; y++) { g.fillStyle = Math.floor(y / 3) % 2 ? '#e03a3a' : '#fff'; g.fillRect(180, y, 2, 1); } g.fillStyle = '#ffd23f'; g.fillRect(179, 16, 4, 3);
    // trineo con las cartas
    const [x, y] = path(p); const bob = Math.round(Math.sin(tt * 6));
    if (p > 0 && p < 1 && Math.random() < 0.7) trail.push({ x: x - 8, y: y + 4, life: 1.2 });
    trail = trail.filter((s) => (s.life -= 1 / 60) > 0); trail.forEach((s) => { g.fillStyle = s.life > 0.6 ? '#fff6b0' : '#ffd23f'; g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    g.drawImage(sleigh(), 0, 0, 34, 22, Math.round(x - 12), Math.round(y - 4 + bob), 17, 11);
    for (let i = 0; i < 2; i++) g.drawImage(reindeer((Math.floor(tt * 5) + i) % 2, i === 1), 0, 0, 24, 18, Math.round(x + 4 + i * 11), Math.round(y - 4 + bob - i * 2), 12, 9);
  };
  const frame = (now) => {
    if (!alive()) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tt += dt; const g = st.b;
    if (mode === 'home') {
      g.fillStyle = '#3a2a4a'; g.fillRect(0, 0, W, H); g.fillStyle = '#2e2040'; for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 1, 96);
      g.fillStyle = '#5e3820'; g.fillRect(14, 16, 40, 34); g.fillStyle = '#141a4a'; g.fillRect(17, 19, 34, 28); g.fillStyle = '#fff6c8'; g.fillRect(38, 23, 7, 7); g.fillStyle = '#141a4a'; g.fillRect(41, 23, 4, 4);
      for (let i = 0; i < 6; i++) { g.fillStyle = '#fff'; g.fillRect(19 + (i * 13) % 30, 19 + ((i * 9 + tt * 8) % 27), 1, 1); }
      g.fillStyle = '#5e3820'; g.fillRect(33, 19, 2, 28); g.fillRect(17, 32, 34, 2);
      g.fillStyle = '#8a5432'; g.fillRect(0, 96, W, 24); g.fillStyle = '#6a3f22'; g.fillRect(0, 96, W, 2);
      g.fillStyle = '#c0182a'; g.fillRect(150, 20, 30, 3); for (let i = 0; i < 5; i++) { g.fillStyle = ['#ffd23f', '#43b047', '#4a8ad8', '#f06aa0', '#ff8a2a'][i]; if (Math.floor(tt * 2 + i) % 2) g.fillRect(152 + i * 6, 24, 2, 2); }
      Object.values(elves).forEach((e) => { e.update(dt); e.draw(g); });
    } else if (mode === 'fly' || mode === 'leave') { drawFly(g); }
    else { g.drawImage(room, 0, 0); santa.update(dt); santa.draw(g); }
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.mail = () => { mailRun++; A.stopSong(0.3); scr.classList.remove('reading'); };
  skipBtn.classList.remove('hidden'); skipBtn.onclick = finish;
  const say = async (key) => {
    if (!alive()) return;
    const [who, text] = L[key];
    const actor = who === 'santa' ? santa : elves[who] || null;
    if (who === 'santa' && mode === 'santa') santa.do(/Jo, jo/.test(text) ? 'laugh' : 'wave');
    if (who === 'coro') Object.values(elves).forEach((e) => e.do('cheer'));
    await sayIn(T, text, { who, actor: mode === 'santa' || elves[who] ? actor : null });
  };
  const rot = ['-5deg', '4deg', '3deg', '-4deg'];
  const grid = () => { view.innerHTML = `<div class="mv-grid">${order.map((k, i) => `<div class="mv-card" data-k="${k}" style="--r:${rot[i]};--d:${i * 0.15}s"><img src="${M.letters[k]}" alt=""><div class="envl"></div></div>`).join('')}</div>`; };
  const big = (k) => { view.innerHTML = `<div class="mv-big"><img src="${M.letters[k]}" alt=""></div>`; return view.firstChild; };
  const lupa = (k) => new Promise((res) => {
    const b = big(k); b.insertAdjacentHTML('beforeend', `<div class="ink"><span>${M.reveal[k]}</span></div><div class="lupa">🔍</div><div class="lupa-hint">👆 Pasa la lupa por la carta</div>`);
    const ink = b.querySelector('.ink'), lp = b.querySelector('.lupa'), hint = b.querySelector('.lupa-hint');
    let moves = 0, done = false, auto = null, touched = false;
    const at = (x, y) => { lp.style.left = x + 'px'; lp.style.top = y + 'px'; ink.style.setProperty('--x', x + 'px'); ink.style.setProperty('--y', y + 'px'); if (++moves % 12 === 0) A.sfx.blip(1.5); if (moves > 70) reveal(); };
    const reveal = () => { if (done) return; done = true; clearInterval(auto); ink.classList.add('full'); lp.style.opacity = 0; hint.remove(); A.sfx.sparkle(); A.sfx.jingle(); skyFx('sparkle'); setTimeout(res, 900); };
    b.addEventListener('pointermove', (e) => { touched = true; const r = b.getBoundingClientRect(); at(e.clientX - r.left, e.clientY - r.top); });
    b.addEventListener('pointerdown', (e) => { touched = true; const r = b.getBoundingClientRect(); at(e.clientX - r.left, e.clientY - r.top); });
    setTimeout(() => { if (done || touched || !alive()) return; let t0 = 0; auto = setInterval(() => { if (!alive()) return clearInterval(auto); t0 += 0.05; const r = b.getBoundingClientRect(); at(r.width * (0.5 + Math.sin(t0 * 2.2) * 0.32), r.height * (0.5 + Math.sin(t0 * 1.3) * 0.3)); }, 40); }, 7000);
    setTimeout(reveal, 20000);
  });
  // ---- guion ----
  A.playSong('silent', { vol: 0.3 });
  grid(); A.sfx.unwrap();
  await sleep(900); await say('hoy'); if (!alive()) return;
  $$('#mail-view .mv-card').forEach((c, i) => setTimeout(() => { if (!alive()) return; c.classList.add('env'); A.sfx.pop(); }, i * 350));
  await sleep(400); await say('sobres'); if (!alive()) return;
  elves.green.do('hop'); await say('vuelo'); if (!alive()) return;
  // vuelo
  mode = 'fly'; A.sfx.jingle(); A.sfx.whoosh(); A.playSong('jingle', { vol: 0.35 });
  view.innerHTML = '<div class="mv-track"><b>📮 CORREO POLAR</b><div>En tránsito · 4 cartas</div><div class="km" id="mv-km">9.400 km</div><div class="bar"><i id="mv-bar"></i></div></div>';
  const dur = 9000, t0 = performance.now();
  await new Promise((res) => { const step = () => { if (!alive()) return res(); p = Math.min(1, (performance.now() - t0) / dur); const km = Math.round((1 - p) * 9400); const kmEl = $('#mv-km'); if (kmEl) kmEl.textContent = km.toLocaleString('es') + ' km'; const bar = $('#mv-bar'); if (bar) bar.style.width = (p * 100) + '%'; if (p < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  if (!alive()) return;
  aur = 1; skyFx('aurora'); A.sfx.sparkle(); $('#mv-km').textContent = '¡Llegaron! ✨';
  await sleep(1800); if (!alive()) return;
  // oficina de Santa: sello RECIBIDA
  mode = 'santa'; A.playSong('silent', { vol: 0.3 }); grid();
  $$('#mail-view .mv-card').forEach((c) => c.classList.add('env'));
  await sleep(900);
  for (const c of $$('#mail-view .mv-card')) { if (!alive()) return; c.insertAdjacentHTML('beforeend', '<div class="stamp">RECIBIDA ✓</div>'); A.sfx.pop(); A.sfx.hop(); try { navigator.vibrate && navigator.vibrate(30); } catch (x) {} await sleep(550); }
  await say('llegaron'); if (!alive()) return;
  // Santa lee cada carta
  scr.classList.add('reading');
  for (const k of order) { if (!alive()) return; big(k); A.sfx.unwrap(); await sleep(700); await say(k); await sleep(300); }
  if (!alive()) return;
  view.innerHTML = '<div class="mv-bag">🎅🎁✨</div>';
  await say('bolsa'); if (!alive()) return;
  // Lupa del Corazón
  big(order[0]); await say('lupa'); if (!alive()) return;
  await lupa('lista'); if (!alive()) return; await say('revSophie'); if (!alive()) return;
  await lupa('unicornio'); if (!alive()) return; await say('revAlana'); if (!alive()) return;
  view.innerHTML = `<div class="mv-wishes">💛<div>${M.reveal.lista}</div><div>${M.reveal.unicornio}</div>💛</div>`;
  await say('cierre'); if (!alive()) return;
  // despedida
  if (today() >= MAIL_FROM) update((s) => (s.mailSeen = Date.now()));
  scr.classList.remove('reading'); mode = 'leave'; p = 1; aur = 1; view.innerHTML = '';
  A.playSong('jingle', { vol: 0.4 }); skyFx('fireworks'); confettiBurst(); A.sfx.hoho && A.sfx.hoho();
  const t1 = performance.now(); const fly = () => { if (!alive()) return; p = Math.max(0, 1 - (performance.now() - t1) / 10000); if (p > 0) requestAnimationFrame(fly); }; requestAnimationFrame(fly);
  await say('adios'); if (!alive()) return;
  skipBtn.classList.add('hidden'); doneBtn.classList.remove('hidden'); doneBtn.onclick = finish;
  A.sfx.fanfare(); await say('coro');
};

/* ================== estrellas especiales que da Santa ================== */
function giveStar(kid, reason) {
  if (S().stars.some((s) => s.reason === reason)) return;
  update((s) => s.stars.push({ id: uid(), date: today(), kid, reason, reward: '', ts: Date.now(), readBy: ['sophie', 'alana', 'both'] }));
}

/* ================== el Libro de la Bondad de Sophie ================== */
const KIND_FROM = '2026-12-20', KIND_TO = '2026-12-26';
const KIND_STAR = '🌟 Estrella del Corazón Grande: regaló sus juguetes a unos niños en la calle y los llenó de felicidad';
function kindDue(kid = S().kid) {
  const d = today();
  return d >= KIND_FROM && d <= KIND_TO && (kid === 'sophie' || kid === 'both') && !S().kindSeen;
}
let kindRun = 0;
ENTER.kind = async () => {
  const run = ++kindRun; const alive = () => run === kindRun && current === 'kind';
  const T = $('#kind-text'), page = $('#kind-page'), pt = $('#kind-page-text'), starEl = $('#kind-star'), doneBtn = $('#kind-done'), skipBtn = $('#kind-skip');
  [page, starEl, doneBtn].forEach((e) => e.classList.add('hidden')); $('#kind-dialog').classList.remove('hidden');
  T.textContent = ''; T.style.minHeight = ''; pt.textContent = ''; pt.style.minHeight = '';
  const cv = $('#kind-cv'); const W = 192, H = 120; const st = makeStage(cv, W, H);
  const bg = santaRoom(W, H); const santa = new SantaActor(58, 120);
  const elves = [new ElfActor('scarf', 128, 122), new ElfActor('stripe', 152, 122), new ElfActor('green', 176, 122)];
  let tt = 0, last = performance.now(), flip = 0, open = 0, glow = 0, showElves = false, starY = -20, starOn = false, sparks = [];
  const frame = (now) => {
    if (!alive()) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tt += dt; const g = st.b;
    g.drawImage(bg, 0, 0);
    santa.update(dt); santa.draw(g);
    // atril con el libro dorado
    const bx = 132, by = 66;
    g.fillStyle = '#5e3820'; g.fillRect(bx + 14, by + 14, 6, 36); g.fillRect(bx + 4, by + 48, 26, 4);
    g.fillStyle = '#7a4a2a'; g.fillRect(bx - 6, by + 10, 46, 6);
    open += ((flip > 0 || glow > 0) ? 1 : 0.4) * dt; const o = Math.min(1, open * 1.5);
    g.fillStyle = '#a8741a'; g.fillRect(bx - 8, by + 4, 50, 8); g.fillStyle = '#ffd23f'; g.fillRect(bx - 8, by + 4, 50, 2);
    g.fillStyle = '#fff6e0'; g.fillRect(bx - 6, by - 2 + Math.round((1 - o) * 6), 22, 8); g.fillRect(bx + 18, by - 2 + Math.round((1 - o) * 6), 22, 8);
    g.fillStyle = '#c9b48a'; for (let i = 0; i < 3; i++) { g.fillRect(bx - 3, by + 1 + i * 2, 16, 1); g.fillRect(bx + 21, by + 1 + i * 2, 16, 1); }
    if (flip > 0) { flip -= dt; const p = 1 - Math.max(0, flip % 0.35) / 0.35; const fx = Math.round(bx + 18 - p * 22); g.fillStyle = '#fffdf6'; g.fillRect(Math.min(fx, bx + 17), by - 6 + Math.round(Math.sin(p * Math.PI) * -6), Math.abs(bx + 18 - fx) + 2, 9); }
    if (glow > 0) {
      g.fillStyle = `rgba(255,226,122,${0.18 + Math.sin(tt * 4) * 0.08})`; g.beginPath(); g.ellipse(bx + 17, by + 2, 34 + Math.sin(tt * 3) * 3, 20, 0, 0, 7); g.fill();
      if (Math.random() < 0.4) sparks.push({ x: bx + 17 + (Math.random() - 0.5) * 40, y: by + 2, life: 1 });
    }
    sparks = sparks.filter((s) => (s.life -= dt) > 0); sparks.forEach((s) => { s.y -= 16 * dt; g.fillStyle = s.life > 0.5 ? '#fff6b0' : '#ffd23f'; g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    // la estrella que baja del cielo
    if (starOn) {
      starY = Math.min(40, starY + 40 * dt); const sx = 96, sy = Math.round(starY), s = 1 + Math.sin(tt * 6) * 0.15;
      g.fillStyle = 'rgba(255,230,120,.25)'; g.beginPath(); g.arc(sx, sy, 14 * s, 0, 7); g.fill();
      g.fillStyle = '#ffd23f'; g.fillRect(sx - 2, sy - 8, 4, 16); g.fillRect(sx - 8, sy - 2, 16, 4); g.fillRect(sx - 4, sy - 4, 8, 8);
      g.fillStyle = '#fff6b0'; g.fillRect(sx - 1, sy - 6, 2, 6); g.fillStyle = '#e8a010'; g.fillRect(sx - 1, sy + 2, 2, 5);
    }
    if (showElves) elves.forEach((e) => { e.update(dt); e.draw(g); });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.kind = () => { kindRun++; A.stopSong(0.3); };
  const markSeen = () => update((s) => (s.kindSeen = Date.now()));
  const finish = () => { A.sfx.tap(); markSeen(); giveStar('sophie', KIND_STAR); go('hub', { noBday: true, noSleep: true, noKind: true }); };
  skipBtn.onclick = finish; skipBtn.classList.remove('hidden');
  const say = async ([who, text], el = T) => { if (!alive()) return; santa.talking = who === 'santa'; if (who === 'santa') santa.do('wave'); await sayIn(el, text, { who, actor: who === 'santa' ? santa : null }); santa.talking = false; };
  A.playSong('silent', { vol: 0.3 }); A.sfx.sparkle(); skyFx('sparkle');
  await sleep(900);
  await say(KIND_LINES.intro);
  if (!alive()) return;
  flip = 1.4; for (let i = 0; i < 4; i++) setTimeout(() => alive() && A.sfx.whoosh(), i * 350);
  await sleep(1500);
  if (!alive()) return;
  glow = 1; A.sfx.sparkle();
  $('#kind-dialog').classList.add('hidden'); page.classList.remove('hidden');
  await say(KIND_LINES.page, pt);
  if (!alive()) return;
  await sleep(500);
  page.classList.add('hidden'); $('#kind-dialog').classList.remove('hidden');
  await say(KIND_LINES.meaning);
  if (!alive()) return;
  starOn = true; A.sfx.jingle(); skyFx('stars');
  await sleep(1300);
  if (!alive()) return;
  markSeen(); giveStar('sophie', KIND_STAR);
  confettiBurst(); A.sfx.fanfare(); santa.do('laugh');
  A.playSong('jingle', { vol: 0.4 });
  await say(KIND_LINES.star);
  if (!alive()) return;
  showElves = true; elves.forEach((e) => { e.do('hop'); e.heart(); });
  skipBtn.classList.add('hidden'); doneBtn.classList.remove('hidden'); doneBtn.onclick = finish;
  elves.forEach((e) => (e.talking = true)); await sayIn(T, KIND_LINES.coro[1], { who: 'coro' }); elves.forEach((e) => { e.talking = false; e.do('cheer'); });
  page.classList.remove('hidden'); starEl.classList.remove('hidden'); $('#kind-dialog').classList.add('hidden');
  pt.textContent = KIND_LINES.page[1];
};

/* ================== Cacería de Unicornios ================== */
const HUNT_END = '2026-12-31';
// cielo real mirando al este, unas 9 pm del 22 de diciembre en el sur de Vietnam
const SKY = { betel: [73, 24, 2.6, '#ffb07a'], bella: [83, 8, 1.8], alnitak: [103, 21, 1.9], alnilam: [102, 18, 1.9], mintaka: [100, 16, 1.8], saiph: [126, 32, 1.6], rigel: [128, 14, 2.4, '#cfe0ff'], meissa: [68, 12, 1.2], sirius: [136, 67, 3, '#e6f0ff'], procyon: [54, 83, 2.2, '#fff6d8'], gammon: [109, 43, 1], betamon: [109, 51, 1.1], deltamon: [79, 70, 1], alphamon: [100, 91, 1] };
const UNI = { horn: [62, 30], fore: [70, 38], nose: [64, 46], jaw: [70, 49], mane: [78, 40], neck: [76, 52], chest: [80, 60], back: [88, 50], belly: [94, 62], rump: [102, 54], tail: [110, 50], fleg: [78, 70], bleg: [100, 71] };
const UNI_PARTS = [[['horn', 'fore'], ['fore', 'nose'], ['nose', 'jaw'], ['fore', 'mane']], [['mane', 'back'], ['jaw', 'neck'], ['neck', 'chest']], [['back', 'rump'], ['rump', 'tail'], ['chest', 'belly'], ['belly', 'rump']], [['chest', 'fleg'], ['belly', 'bleg']]];
function huntState() { const h = S().hunt || {}; return { found: h.found || [], intro: !!h.intro }; }
function huntNext() {
  const { found } = huntState(); const i = found.length;
  if (i >= HUNT.length) return { i, done: true };
  return { i, done: false, open: today() >= addDays(HUNT_START, i) };
}
function paintHuntBtn() {
  const b = $('#hunt-btn'); if (!b) return;
  const d = today(); const on = d >= HUNT_START && d <= HUNT_END; b.classList.toggle('hidden', !on); if (!on) return;
  const n = huntNext(); $('#hunt-btn-txt').textContent = n.done ? 'Cazadora ✓' : n.open ? `¡Pista ${n.i + 1}!` : `Pista ${n.i + 1} mañana`;
  b.classList.toggle('new', !n.done && n.open);
}
$('#hunt-btn').addEventListener('click', (e) => { e.stopPropagation(); A.unlock(); A.sfx.tap(); go('hunt'); });
let huntRun = 0;
ENTER.hunt = async () => {
  const run = ++huntRun; const alive = () => run === huntRun && current === 'hunt';
  const T = $('#hunt-text'), foundBtn = $('#hunt-found'), cloudyBtn = $('#hunt-cloudy'), dadBtn = $('#hunt-dad'), dadTxt = $('#hunt-dad-text'), cert = $('#hunt-cert');
  [foundBtn, cloudyBtn, dadBtn, dadTxt, cert].forEach((e) => e.classList.add('hidden')); $('#hunt-dialog').classList.remove('hidden');
  T.textContent = ''; T.style.minHeight = '';
  let n = huntNext(); let lit = huntState().found.length; let flash = 0, tt = 0, last = performance.now(), party = false, confetti = [];
  const target = () => (n.done ? null : HUNT[n.i].target);
  const elfWho = () => (n.done ? 'stripe' : HUNT[n.i].clue[0]);
  const elfA = new ElfActor(elfWho(), 170, 120);
  const cv = $('#hunt-cv'); const W = 192, H = 120; const st = makeStage(cv, W, H);
  const cols = ['#f0a8ff', '#ffd23f', '#9ad8ff', '#fff'];
  const frame = (now) => {
    if (!alive()) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tt += dt; const g = st.b;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0a0a2e'); gr.addColorStop(0.7, '#1c1a52'); gr.addColorStop(1, '#3a2a6a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) { const x = (i * 71) % W, y = (i * 37) % 96; if (Math.sin(tt * 1.5 + i * 2.3) > -0.3) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, 1, 1); } }
    const tg = target();
    // ayudas de la pista de hoy
    const pulse = 0.5 + Math.sin(tt * 4) * 0.5;
    g.strokeStyle = `rgba(240,168,255,${0.35 + pulse * 0.4})`; g.lineWidth = 1;
    const line = (a, b) => { g.beginPath(); g.moveTo(SKY[a][0] + 0.5, SKY[a][1] + 0.5); g.lineTo(SKY[b][0] + 0.5, SKY[b][1] + 0.5); g.stroke(); };
    if (tg === 'belt') { g.beginPath(); g.ellipse(101.5, 18.5, 9 + pulse * 2, 6 + pulse, -0.5, 0, 7); g.stroke(); }
    if (tg === 'sirius') { g.setLineDash([2, 2]); g.beginPath(); g.moveTo(103, 22); g.lineTo(134, 63); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(136.5, 67.5, 6 + pulse * 2, 0, 7); g.stroke(); }
    if (tg === 'triangle') { line('betel', 'sirius'); line('sirius', 'procyon'); line('procyon', 'betel'); }
    if (tg === 'tree') { g.beginPath(); g.arc(58.5, 49.5, 7 + pulse * 2, 0, 7); g.stroke(); }
    // árbol de navidad de estrellitas (NGC 2264)
    [[58, 44], [57, 47], [59, 47], [56, 50], [58, 50], [60, 50], [58, 53]].forEach(([x, y], i) => { g.fillStyle = Math.sin(tt * 3 + i) > 0 ? 'rgba(200,220,255,.9)' : 'rgba(200,220,255,.45)'; g.fillRect(x, y, 1, 1); });
    // figura de Orión, tenue, para que se reconozca la forma
    g.strokeStyle = 'rgba(160,180,255,.22)'; [['meissa', 'betel'], ['meissa', 'bella'], ['betel', 'alnitak'], ['bella', 'mintaka'], ['mintaka', 'alnilam'], ['alnilam', 'alnitak'], ['alnitak', 'saiph'], ['mintaka', 'rigel']].forEach(([a, b]) => line(a, b));
    // estrellas reales
    Object.values(SKY).forEach(([x, y, m, c], i) => {
      const tw = 0.8 + Math.sin(tt * 3 + i * 1.7) * 0.2, r = m * tw;
      g.fillStyle = c || '#fff';
      if (m >= 1.5) { g.globalAlpha = 0.25; g.beginPath(); g.arc(x + 0.5, y + 0.5, r * 1.8, 0, 7); g.fill(); g.globalAlpha = 1; }
      g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); if (m >= 1.5) g.fillRect(x - 1, y - 1, 3, 3);
      if (r >= 2.2) { g.fillRect(x - 3, y, 7, 1); g.fillRect(x, y - 3, 1, 7); }
    });
    // el unicornio de estrellas: se encienden las partes encontradas
    const glowA = flash > 0 ? 1 : 0.85; flash = Math.max(0, flash - dt);
    for (let p = 0; p < lit; p++) {
      g.strokeStyle = p === lit - 1 && flash > 0 ? `rgba(255,255,255,${0.6 + Math.sin(tt * 20) * 0.4})` : `rgba(255,214,255,${glowA * 0.75})`;
      UNI_PARTS[p].forEach(([a, b]) => { g.beginPath(); g.moveTo(UNI[a][0] + 0.5, UNI[a][1] + 0.5); g.lineTo(UNI[b][0] + 0.5, UNI[b][1] + 0.5); g.stroke(); });
      UNI_PARTS[p].flat().forEach((k) => { g.fillStyle = '#ffe6fb'; g.fillRect(UNI[k][0] - 1, UNI[k][1], 3, 1); g.fillRect(UNI[k][0], UNI[k][1] - 1, 1, 3); });
    }
    if (lit >= HUNT.length) { g.fillStyle = `rgba(240,168,255,${0.12 + Math.sin(tt * 2) * 0.06})`; g.beginPath(); g.ellipse(86, 52, 34, 26, 0, 0, 7); g.fill(); }
    // ciudad dormida
    g.fillStyle = '#0c0a24'; [[0, 100, 22, 20], [20, 92, 14, 28], [34, 104, 26, 16], [60, 96, 12, 24], [72, 106, 40, 14], [112, 98, 16, 22], [128, 103, 64, 17]].forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
    g.fillStyle = '#ffd98a'; [[4, 104], [10, 110], [24, 96], [28, 104], [40, 108], [64, 100], [64, 108], [116, 102], [122, 110], [140, 108]].forEach(([x, y], i) => { if ((i + Math.floor(tt / 3)) % 5) g.fillRect(x, y, 2, 2); });
    g.fillStyle = '#0c0a24'; g.fillRect(150, 86, 2, 20); [[-8, -2], [8, -2], [-6, 2], [6, 2]].forEach(([dx, dy]) => { g.fillRect(151 + Math.min(0, dx), 86 + dy, Math.abs(dx), 1); g.fillRect(151 + dx - Math.sign(dx), 87 + dy, 1, 2); });
    elfA.update(dt); elfA.draw(g);
    if (party && Math.random() < 0.8) for (let i = 0; i < 2; i++) confetti.push({ x: Math.random() * W, y: -2, vx: (Math.random() - 0.5) * 12, vy: 18 + Math.random() * 20, c: cols[Math.floor(Math.random() * 4)], life: 6 });
    confetti = confetti.filter((c) => (c.life -= dt) > 0 && c.y < H); confetti.forEach((c) => { c.x += c.vx * dt; c.y += c.vy * dt; g.fillStyle = c.c; g.fillRect(Math.round(c.x), Math.round(c.y), 2, 1); });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.hunt = () => { huntRun++; A.stopSong(0.3); };
  const say = async ([who, text]) => {
    if (!alive()) return;
    const coro = who === 'coro'; elfA.do(coro ? 'cheer' : 'wave');
    await sayIn(T, text, { who, actor: coro ? null : elfA });
  };
  const kidName = () => (S().kid === 'alana' ? 'Alana' : S().kid === 'sophie' ? 'Sophie' : 'Sophie y Alana');
  const showCert = () => {
    const by = (S().hunt || {}).by || kidName();
    cert.innerHTML = `<b>🏆 CERTIFICADO OFICIAL<br>CAZADORA DE UNICORNIOS</b>Se certifica que<div class="nm">${by}</div>${by.includes(' y ') ? 'encontraron' : 'encontró'} al unicornio escondido en el cielo de Navidad.<small>Firmado: Santa y los elfos del Polo Norte ✨</small>`;
    cert.classList.remove('hidden');
  };
  const setSub = () => { $('#hunt-sub').textContent = n.done ? '✨ ¡Unicornio completo! ✨' : `Noche ${n.i + 1} de ${HUNT.length}: ${HUNT[n.i].title}`; };
  setSub();
  A.playSong('silent', { vol: 0.3 });
  await sleep(700);
  if (!alive()) return;
  if (n.done) { showCert(); $('#hunt-dialog').classList.add('hidden'); return; }
  if (!n.open) { await say(HUNT_WAIT); return; }
  if (!huntState().intro) { await say(HUNT_INTRO); update((s) => { s.hunt = s.hunt || { found: [] }; s.hunt.intro = true; }); if (!alive()) return; }
  const m = HUNT[n.i];
  dadTxt.textContent = '👨 ' + m.dad;
  dadBtn.onclick = () => { A.sfx.tap(); dadTxt.classList.toggle('hidden'); };
  const complete = async (cloudy) => {
    if (!alive()) return;
    foundBtn.classList.add('hidden'); cloudyBtn.classList.add('hidden'); dadBtn.classList.add('hidden'); dadTxt.classList.add('hidden');
    A.stopVoice();
    update((s) => { s.hunt = s.hunt || { found: [] }; s.hunt.found = [...(s.hunt.found || []), today()]; if (s.hunt.found.length >= HUNT.length) s.hunt.by = kidName(); });
    paintHuntBtn();
    if (cloudy) await say(HUNT_CLOUDY);
    if (!alive()) return;
    lit++; flash = 1.6; A.sfx.sparkle(); A.sfx.jingle(); skyFx('stars');
    const last = lit >= HUNT.length;
    if (last) { party = true; confettiBurst(); skyFx('fireworks'); A.sfx.fanfare(); A.playSong('jingle', { vol: 0.4 }); }
    await say(m.found);
    if (!alive()) return;
    n = huntNext(); setSub();
    if (last) { showCert(); $('#hunt-dialog').classList.add('hidden'); }
    else await say(HUNT_WAIT);
  };
  foundBtn.onclick = () => { A.sfx.tap(); complete(false); };
  cloudyBtn.onclick = () => { A.sfx.tap(); complete(true); };
  [foundBtn, cloudyBtn, dadBtn].forEach((e) => e.classList.remove('hidden'));
  await say(m.clue);
};

/* ================== el gran sueño de los elfos ==================
   Para cuando los elfos de la casa no se movieron: aparecen dormidos en el taller y la niña los despierta. */
const SLEEP_BUILTIN = '2026-12-18';
function sleepId() { const a = S().sleepArm; return a === 'off' ? null : (a || SLEEP_BUILTIN); }
function sleepActive() { const id = sleepId(); if (!id) return null; const dd = daysBetween(id, today()); return dd >= 0 && dd <= 2 ? id : null; }
function sleepSeenBy(k) { const id = sleepActive(); return !!(S().sleepSeen || {})[`${k}|${id}`]; }
function sleepPending() { return !!sleepActive() && !(sleepSeenBy('sophie') && sleepSeenBy('alana')); }
function sleepFresh() { return !!sleepActive() && !sleepSeenBy('sophie') && !sleepSeenBy('alana'); }
function sleepDue(kid = S().kid) {
  if (!sleepActive() || !kid) return false;
  return kid === 'both' ? sleepPending() : !sleepSeenBy(kid);
}
let sleepRun = 0;
ENTER.sleep = async (opts = {}) => {
  const run = ++sleepRun; const alive = () => run === sleepRun && current === 'sleep';
  const kid = S().kid || 'both', id = sleepActive() || today();
  const T = $('#sleep-text'), bellBtn = $('#sleep-bell'), doneBtn = $('#sleep-done'), skipBtn = $('#sleep-skip'), fill = $('#sleep-fill'), pct = $('#sleep-pct'), bar = fill.parentElement;
  [bellBtn, doneBtn, skipBtn].forEach((e) => e.classList.add('hidden'));
  T.textContent = ''; T.style.minHeight = ''; fill.style.width = '0%'; pct.textContent = '0%'; bar.classList.remove('full');
  $('#sleep-title').textContent = '😴 Shhh… los elfos duermen';
  // ---- escena ----
  const cv = $('#sleep-cv'); const W = 192, H = 120; const st = makeStage(cv, W, H);
  const order = ['stripe', 'scarf', 'green'];
  const elves = { scarf: new ElfActor('scarf', 38, 114), stripe: new ElfActor('stripe', 96, 114), green: new ElfActor('green', 154, 114) };
  elves.scarf.tilt = -0.2; elves.stripe.tilt = 0.14; elves.green.tilt = 0.22;
  Object.values(elves).forEach((e) => (e.asleep = true));
  let tt = 0, last = performance.now(), light = 0, lightTo = 0, bellT = 9, confetti = [], party = false, snoreT = 1.2;
  const bulbs = ['#e03a3a', '#ffd23f', '#43b047', '#4a8ad8', '#f06aa0'];
  const frame = (now) => {
    if (!alive()) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tt += dt; bellT += dt; const g = st.b;
    light += (lightTo - light) * Math.min(1, dt * 2.5);
    // pared de troncos y piso
    for (let y = 0; y < 100; y += 10) { g.fillStyle = (y / 10) % 2 ? '#7a4a2a' : '#8a5432'; g.fillRect(0, y, W, 10); g.fillStyle = '#5e3820'; g.fillRect(0, y + 9, W, 1); }
    g.fillStyle = '#a0663a'; g.fillRect(0, 100, W, 20); g.fillStyle = '#6a3f22'; g.fillRect(0, 100, W, 1); for (let x = 0; x < W; x += 24) g.fillRect(x, 100, 1, 20);
    // alfombra
    g.fillStyle = '#b02a3a'; g.fillRect(14, 106, 164, 12); g.fillStyle = '#ffd23f'; g.fillRect(14, 107, 164, 1); g.fillRect(14, 116, 164, 1);
    // ventana con luna y nieve
    g.fillStyle = '#5e3820'; g.fillRect(18, 22, 46, 40); g.fillStyle = '#141a4a'; g.fillRect(21, 25, 40, 34);
    g.fillStyle = '#fff6c8'; g.fillRect(46, 29, 8, 8); g.fillRect(45, 31, 10, 4); g.fillRect(48, 28, 4, 10); g.fillStyle = '#141a4a'; g.fillRect(50, 29, 4, 5);
    for (let i = 0; i < 9; i++) { const sx = 22 + (i * 17) % 38, sy = 25 + ((i * 11 + tt * (7 + i % 3)) % 33); g.fillStyle = '#fff'; g.fillRect(Math.round(sx + Math.sin(tt + i) * 1.5), Math.round(sy), 1, 1); }
    g.fillStyle = '#5e3820'; g.fillRect(40, 25, 2, 34); g.fillRect(21, 41, 40, 2); g.fillStyle = '#fff'; g.fillRect(17, 61, 48, 3);
    // chimenea con brasas (se enciende al despertar)
    g.fillStyle = '#8a8496'; g.fillRect(124, 44, 52, 56); g.fillStyle = '#6a6478'; for (let y = 46; y < 100; y += 8) for (let x = 124 + ((y / 8) % 2 ? 0 : 6); x < 176; x += 12) g.fillRect(x, y, 1, 7);
    g.fillStyle = '#a0663a'; g.fillRect(120, 40, 60, 5); g.fillStyle = '#1a1020'; g.fillRect(134, 66, 32, 34);
    g.fillStyle = '#5e3820'; g.fillRect(138, 94, 24, 4);
    const fh = Math.round(3 + light * 14 + Math.sin(tt * 9) * (1 + light * 2));
    g.fillStyle = '#e0551a'; g.fillRect(142, 94 - fh, 16, fh); g.fillStyle = '#ffb02a'; g.fillRect(145, 94 - Math.round(fh * 0.7), 10, Math.round(fh * 0.7)); g.fillStyle = '#ffe27a'; g.fillRect(148, 94 - Math.round(fh * 0.4), 4, Math.round(fh * 0.4));
    // medias en la repisa
    [[128, '#e03a3a'], [146, '#43b047'], [164, '#4a8ad8']].forEach(([x, c]) => { g.fillStyle = '#fff'; g.fillRect(x, 45, 6, 2); g.fillStyle = c; g.fillRect(x + 1, 47, 4, 7); g.fillRect(x + 1, 52, 7, 3); });
    // guirnalda de luces
    const sag = (x) => 6 + Math.round(Math.sin(x / W * Math.PI) * 6);
    g.fillStyle = '#2f6a36'; for (let x = 0; x < W; x++) g.fillRect(x, sag(x), 1, 2);
    for (let i = 0; i < 13; i++) { const x = 6 + i * 15, on = light > 0.25 && (light > 0.9 ? Math.floor(tt * 3 + i) % 3 !== 0 : i % 3 < Math.round(light * 3)); g.fillStyle = on ? bulbs[i % 5] : '#4a3a4a'; g.fillRect(x, sag(x) + 2, 3, 3); if (on) { g.fillStyle = 'rgba(255,240,180,.25)'; g.fillRect(x - 1, sag(x) + 1, 5, 5); } }
    // campana mágica
    const sw = bellT < 1.2 ? Math.sin(bellT * 22) * (1.2 - bellT) * 5 : 0, bx = Math.round(96 + sw);
    g.fillStyle = '#c99a1c'; g.fillRect(96, 12, 1, 6); g.fillStyle = '#ffd23f'; g.fillRect(bx - 3, 18, 7, 2); g.fillRect(bx - 4, 20, 9, 5); g.fillRect(bx - 6, 25, 13, 2); g.fillStyle = '#fff3a8'; g.fillRect(bx - 3, 20, 2, 4); g.fillStyle = '#c99a1c'; g.fillRect(Math.round(bx - sw * 0.6), 27, 2, 2);
    if (bellT < 0.9) { g.fillStyle = '#fff6b0'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + tt, r = 10 + bellT * 14; g.fillRect(Math.round(96 + Math.cos(a) * r), Math.round(22 + Math.sin(a) * r * 0.7), 1, 1); } }
    // elfos
    order.forEach((k) => { elves[k].update(dt); elves[k].draw(g); });
    // la noche: se aclara con cada elfo que despierta
    const dark = 0.62 * (1 - light);
    if (dark > 0.01) { g.fillStyle = `rgba(12,10,48,${dark})`; g.fillRect(0, 0, W, H); g.fillStyle = `rgba(190,205,255,${dark * 0.16})`; g.beginPath(); g.moveTo(22, 60); g.lineTo(62, 60); g.lineTo(104, H); g.lineTo(30, H); g.fill(); }
    // Z z z
    g.textAlign = 'center';
    order.forEach((k, i) => {
      const e = elves[k]; if (!e.asleep) return;
      for (let j = 0; j < 3; j++) { const ph = ((tt * 0.45 + j * 0.33 + i * 0.2) % 1); const zx = e.x + 10 + ph * 12 + Math.sin(ph * 6 + i) * 2, zy = e.y - 50 - ph * 22; g.font = `${5 + Math.round(ph * 4)}px "Press Start 2P", monospace`; g.fillStyle = `rgba(200,225,255,${1 - ph})`; g.fillText(j % 2 ? 'z' : 'Z', Math.round(zx), Math.round(zy)); }
    });
    // confeti
    if (party && Math.random() < 0.8) for (let i = 0; i < 2; i++) confetti.push({ x: Math.random() * W, y: -2, vx: (Math.random() - 0.5) * 12, vy: 18 + Math.random() * 20, c: bulbs[Math.floor(Math.random() * 5)], life: 6 });
    confetti = confetti.filter((c) => (c.life -= dt) > 0 && c.y < H); confetti.forEach((c) => { c.x += c.vx * dt; c.y += c.vy * dt; g.fillStyle = c.c; g.fillRect(Math.round(c.x), Math.round(c.y), 2, 1); });
    // ronquidos suaves mientras nadie habla
    snoreT -= dt; if (snoreT <= 0) { snoreT = 2.6; if (order.some((k) => elves[k].asleep) && !A.isSpeaking()) A.sfx.whoosh(); }
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  leaveHooks.sleep = () => { sleepRun++; A.stopSong(0.3); };
  // ---- guion ----
  const markSeen = () => update((s) => { s.sleepSeen = s.sleepSeen || {}; (kid === 'both' ? ['sophie', 'alana'] : [kid]).forEach((k) => (s.sleepSeen[`${k}|${id}`] = Date.now())); });
  const finish = () => { A.sfx.tap(); markSeen(); go('hub', { noBday: true, noSleep: true }); };
  const say = async ([who, text]) => {
    if (!alive()) return;
    const isCoro = who === 'coro', actor = elves[who];
    if (isCoro) Object.values(elves).forEach((e) => { e.do('cheer'); e.talking = true; });
    await sayIn(T, text, { who, actor });
    if (isCoro) Object.values(elves).forEach((e) => (e.talking = false));
  };
  const setEnergy = (v) => { fill.style.width = v + '%'; pct.textContent = v + '%'; bar.classList.toggle('full', v >= 100); };
  A.playSong('silent', { vol: 0.28 });
  skipBtn.onclick = finish;
  await sleep(1000);
  if (!alive()) return;
  await say(SLEEP_LINES.santa);
  if (!alive()) return;
  bellBtn.classList.remove('hidden'); skipBtn.classList.remove('hidden'); bellBtn.disabled = false;
  const steps = ['bostezo', 'cansados', 'perdon'];
  for (let i = 0; i < 3; i++) {
    bellBtn.textContent = i === 0 ? '🔔 ¡Tocar la campana!' : '🔔 ¡Otra vez! Falta' + (i === 1 ? 'n 2' : ' 1');
    bellBtn.disabled = false;
    await new Promise((res) => { bellBtn.onclick = res; });
    if (!alive()) return;
    bellBtn.onclick = null; bellBtn.disabled = true;
    bellT = 0; A.sfx.jingle(); A.sfx.sparkle(); try { navigator.vibrate && navigator.vibrate(40); } catch (x) {}
    await sleep(450);
    if (!alive()) return;
    const e = elves[order[i]]; e.asleep = false; e.do('hop'); e.sparkle(); A.sfx.hop(); skyFx('sparkle');
    lightTo = (i + 1) * 0.22; setEnergy([33, 66, 100][i]);
    await sleep(500);
    await say(SLEEP_LINES[steps[i]]);
    if (!alive()) return;
  }
  // ---- ¡energía recargada! ----
  markSeen();
  bellBtn.classList.add('hidden'); skipBtn.classList.add('hidden');
  $('#sleep-title').textContent = '⚡ ¡Energía recargada!';
  lightTo = 1; party = true; confettiBurst(); skyFx('fireworks'); A.sfx.fanfare(); A.sfx.jingle();
  A.playSong('jingle', { vol: 0.4 });
  Object.values(elves).forEach((e) => e.do('dance'));
  await sleep(700);
  doneBtn.classList.remove('hidden'); doneBtn.onclick = finish;
  await say(SLEEP_LINES.energia);
  if (!alive()) return;
  Object.values(elves).forEach((e) => { e.do('flip'); e.heart(); });
};

/* ================== versión nueva: recargar sola ==================
   Android deja la app guardada en memoria por días, así que revisamos al volver a ella y cada 20 minutos.
   Esperamos a que la versión nueva tenga 11 minutos publicada: GitHub guarda cada archivo hasta 10 minutos,
   y así al recargar llegan todas las piezas nuevas juntas. */
const APP_VERSION = document.querySelector('meta[name="app-version"]')?.content || '';
const SAFE_TO_RELOAD = ['gate', 'phone', 'who', 'hub', 'stars'];
async function latestVersion() {
  const r = await fetch('index.html?check=' + Date.now(), { cache: 'no-store' });
  const html = await r.text();
  const m = html.match(/name="app-version" content="(\d+)"/);
  const lm = Date.parse(r.headers.get('last-modified') || '') || 0;
  return { ver: m ? m[1] : '', age: lm ? Date.now() - lm : Infinity };
}
function reloadTo(ver) {
  sessionStorage.setItem('reloadedFor', ver);
  location.replace(location.pathname + '?v=' + ver);
}
async function checkUpdate({ force = false } = {}) {
  try {
    const { ver, age } = await latestVersion();
    if (!ver || ver === APP_VERSION) return 'al día';
    if (!force && age < 11 * 60 * 1000) return 'esperando';
    if (!force && sessionStorage.getItem('reloadedFor') === ver) return 'ya intentada';
    if (!force && !SAFE_TO_RELOAD.includes(current)) return 'ocupada';
    if (!force && !$('#modal').classList.contains('hidden')) return 'ocupada';
    reloadTo(ver);
    return 'recargando';
  } catch (e) { return 'sin internet'; }
}
setTimeout(checkUpdate, 1500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkUpdate, 400); });
setInterval(() => { if (!document.hidden) checkUpdate(); }, 20 * 60 * 1000);

/* ================== inicio ================== */
applyTexts();
paintIcons();
initSky($('#sky'));
A.loadRecorded();
// Link privado de papás: #setup=<base64> trae el perfil, los deseos y el servidor de voces
function decodeSetup(code) {
  const json = decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/'))));
  return JSON.parse(json);
}
// Aplica el link privado. El #setup se deja en la dirección para que, si se agrega a la pantalla de inicio
// desde esa página, la app instalada también quede conectada. Solo se aplica una vez por link.
function readSetup() {
  const m = location.hash.match(/setup=([A-Za-z0-9_-]+)/);
  if (!m) return;
  const sig = m[1].length + ':' + m[1].slice(-24);
  if (S().setupSig === sig && S().voiceServer.url) return;
  try {
    if (applySetup(decodeSetup(m[1]))) {
      update((s) => (s.setupSig = sig));
      A.setVoiceServer(S().voiceServer);
      setTimeout(() => toast('🎅 ¡Santa ya conoce a la familia! Kimi y las voces están conectados.', 4500), 600);
    }
  } catch (e) { console.warn('setup', e); }
}
// Pegar el link privado desde el panel de papás (para la app instalada en la pantalla de inicio)
function applySetupText(txt) {
  const m = String(txt).match(/setup=([A-Za-z0-9_-]+)/) || String(txt).trim().match(/^([A-Za-z0-9_-]{40,})$/);
  if (!m) return false;
  const ok = applySetup(decodeSetup(m[1]));
  if (ok) { A.setVoiceServer(S().voiceServer); update((s) => (s.setupSig = m[1].length + ':' + m[1].slice(-24))); }
  return ok;
}
readSetup();
addEventListener('hashchange', readSetup);
A.setVoiceServer(S().voiceServer);
// Cualquier toque reactiva el sonido (iPad lo pausa al volver de otra app)
document.addEventListener('pointerdown', () => A.unlock(), { capture: true, passive: true });
tickCountdown();
// Al volver a la app después de un rato, se vuelve a "llamar"
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); A.stopVoice(); A.stopSong(0.1); }
  else if (hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000 && current !== 'parents') { sessionStart = Date.now(); go('gate', { instant: true }); }
  else { A.unlock(); A.resumeMusic(); }
});
ENTER.phone = ENTER_PHONE;

/* ================== 0. Clave mágica ==================
   La clave es 1521: el 15 de diciembre (cumpleaños de Sophie) y el 21 (cumpleaños de Alana). */
const GATE_CODE = '1521';
const GATE = {
  intro: '¡Jo, jo, jo! Hola, Sophie y Alana. La Línea Directa al Polo Norte está cerrada con un candado mágico. La clave tiene cuatro números, y es muy especial, porque abre los dos días más felices de su diciembre. ¿Cuáles serán?',
  hints: [
    'Primera pista: en diciembre hay dos días con torta, velitas y la canción de feliz cumpleaños.',
    'Segunda pista: la clave son los días de sus cumpleaños. Primero el de Sophie, que es la hermana mayor, y después el de Alana.',
    'Última pista: Sophie cumple el quince y Alana cumple el veintiuno. ¡Pónganlos juntitos, uno detrás del otro!',
  ],
  wrong: ['¡Uy, casi! Esa no es la clave mágica. ¡Inténtenlo otra vez!', '¡Jo, jo! El candado sigue cerrado. Piensen en sus cumpleaños.'],
  right: '¡Jo, jo, jo! ¡Lo lograron! Esa es la clave mágica de sus cumpleaños. ¡Bienvenidas a la Línea Directa al Polo Norte!',
};
let gateBuf = '', gateHint = 0, gateWrong = 0, gateBusy = false, gateAlive = false, gateSanta = null, gateOpen = 0, gateStarted = false, gateShake = 0;
function gateScene() {
  const cv = $('#gate-cv'); const W = 192, H = 104;
  const st = makeStage(cv, W, H);
  gateSanta = new SantaActor(66, 106);
  gateAlive = true; let last = performance.now(); const snow = Array.from({ length: 34 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 9 }));
  const sparks = [];
  const frame = (now) => {
    if (!gateAlive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
    const g = st.b;
    g.fillStyle = '#141a4e'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(90,240,170,0.18)'; for (let x = 0; x < W; x++) g.fillRect(x, Math.round(14 + Math.sin(x * 0.06 + t * 0.5) * 5), 1, 6);
    g.fillStyle = '#fff6d6'; g.beginPath(); g.arc(24, 18, 7, 0, 7); g.fill();
    g.fillStyle = '#e9efff'; g.fillRect(0, 94, W, 10); g.fillStyle = '#c4d0f0'; for (let x = 0; x < W; x += 7) g.fillRect(x, 96 + (x % 3), 3, 1);
    gateSanta.update(dt); gateSanta.draw(g, 1);
    // candado gigante
    const ox = 150 + (gateShake > 0 ? (Math.floor(t * 40) % 2 ? 2 : -2) : 0), oy = 50 + Math.round(Math.sin(t * 2) * 1.5);
    gateShake = Math.max(0, gateShake - dt);
    const lift = Math.round(gateOpen * 14);
    g.fillStyle = '#8a8496'; g.fillRect(ox - 13, oy - 22 - lift, 5, 24); g.fillRect(ox - 13, oy - 26 - lift, 26, 5);
    g.fillStyle = '#c9c4d6'; g.fillRect(ox - 12, oy - 25 - lift, 24, 2); g.fillRect(ox - 12, oy - 22 - lift, 2, 22);
    if (gateOpen < 0.5) { g.fillStyle = '#8a8496'; g.fillRect(ox + 8, oy - 22 - lift, 5, 24); g.fillStyle = '#c9c4d6'; g.fillRect(ox + 9, oy - 22 - lift, 2, 22); }
    else { g.fillStyle = '#8a8496'; g.fillRect(ox + 8, oy - 22 - lift, 5, 12); }
    g.fillStyle = '#2a1424'; g.fillRect(ox - 21, oy - 1, 42, 36);
    g.fillStyle = '#ffd23f'; g.fillRect(ox - 20, oy, 40, 34); g.fillStyle = '#fff3a0'; g.fillRect(ox - 20, oy, 40, 3); g.fillRect(ox - 20, oy, 3, 34); g.fillStyle = '#c99a1c'; g.fillRect(ox - 20, oy + 30, 40, 4); g.fillRect(ox + 16, oy, 4, 34);
    // copito en el candado y cerradura
    g.fillStyle = '#e03a3a'; g.fillRect(ox - 3, oy + 8, 6, 6); g.fillRect(ox - 1, oy + 13, 2, 9);
    g.fillStyle = '#fff'; [[-12, 8], [12, 8], [-12, 24], [12, 24]].forEach(([dx, dy]) => { g.fillRect(ox + dx - 1, oy + dy, 3, 1); g.fillRect(ox + dx, oy + dy - 1, 1, 3); });
    // estrellitas
    if (gateOpen > 0 && Math.random() < 0.6) sparks.push({ x: ox + (Math.random() - 0.5) * 50, y: oy + (Math.random() - 0.5) * 50, life: 0.8 });
    if (Math.floor(t * 2) % 3 === 0) { g.fillStyle = '#fff6b0'; g.fillRect(ox + 12, oy + 4, 1, 3); g.fillRect(ox + 11, oy + 5, 3, 1); }
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.life -= dt; s.y -= 12 * dt; if (s.life <= 0) { sparks.splice(i, 1); continue; } g.fillStyle = Math.random() < 0.5 ? '#ffd23f' : '#fff'; g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); g.fillRect(Math.round(s.x) - 1, Math.round(s.y), 3, 1); }
    g.fillStyle = '#fff'; snow.forEach((s) => { s.y += s.v * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    st.c.imageSmoothingEnabled = false; st.c.drawImage(st.buf, 0, 0, cv.width, cv.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function gateSlots() { $$('#gate-slots i').forEach((el, i) => { el.textContent = gateBuf[i] || ''; el.classList.toggle('on', i < gateBuf.length); }); }
async function santaSays(text) { return sayIn($('#gate-text'), text, { who: 'santa', actor: gateSanta }); }
ENTER.gate = () => {
  gateBuf = ''; gateOpen = 0; gateHint = 0; gateWrong = 0; gateStarted = false;
  $('#gate-slots').classList.remove('good', 'bad'); gateSlots();
  $('#gate-pad').classList.add('hidden'); $('#gate-start').classList.remove('hidden');
  $('#gate-text').textContent = 'El Polo Norte está cerrado con un candado mágico…';
  gateScene();
  leaveHooks.gate = () => { gateAlive = false; };
};
async function gateBegin() {
  if (gateStarted) return; gateStarted = true;
  A.unlock(); A.sfx.jingle(); A.playSong('silent', { vol: 0.35 });
  $('#gate-start').classList.add('hidden'); $('#gate-pad').classList.remove('hidden');
  gateSanta.do('laugh'); A.sfx.hoho();
  await santaSays(GATE.intro);
  gateSanta.do('wave');
}
$('#gate-start').addEventListener('click', gateBegin);
$('#gate-cv').addEventListener('click', () => { if (!gateStarted) gateBegin(); else { gateSanta.do('laugh'); A.sfx.hoho(); } });
$$('#gate-pad button').forEach((b) => b.addEventListener('click', async () => {
  if (gateBusy) return;
  A.unlock(); if (!gateStarted) gateBegin();
  const k = b.dataset.k;
  if (k === 'hint') {
    A.sfx.sparkle(); gateSanta.do('wink');
    const h = GATE.hints[Math.min(gateHint, GATE.hints.length - 1)]; gateHint++;
    await santaSays(h); return;
  }
  if (k === 'del') { gateBuf = gateBuf.slice(0, -1); A.sfx.pop(); gateSlots(); return; }
  if (gateBuf.length >= 4) return;
  gateBuf += k; A.sfx.key(+k); gateSlots();
  if (gateBuf.length < 4) return;
  gateBusy = true;
  await sleep(350);
  if (gateBuf === GATE_CODE) {
    sessionStart = Date.now(); // entrar con la clave cuenta como abrir la app: salen las estrellas pendientes
    ENTER.hub.welcomed = {}; ENTER.hub.told = false; // y los elfos las reciben de nuevo
    $('#gate-slots').classList.add('good'); A.stopVoice();
    A.sfx.unwrap(); for (let i = 0; i <= 10; i++) { gateOpen = i / 10; await sleep(40); }
    A.sfx.fanfare(); confettiBurst(); skyFx('fireworks'); gateSanta.do('laugh');
    await santaSays(GATE.right);
    await sleep(500);
    gateBusy = false; gateAlive = false;
    go('phone');
  } else {
    gateWrong++; gateShake = 0.6;
    $('#gate-slots').classList.remove('bad'); void $('#gate-slots').offsetWidth; $('#gate-slots').classList.add('bad');
    A.sfx.locked();
    await sleep(300);
    gateBuf = ''; gateSlots();
    gateBusy = false;
    // después de 2 intentos, Santa regala la siguiente pista solito
    const line = gateWrong >= 2 && gateHint < GATE.hints.length ? GATE.hints[gateHint++] : GATE.wrong[(gateWrong - 1) % GATE.wrong.length];
    await santaSays(line);
  }
}));
// Para pruebas: ?go=hub
const q = new URLSearchParams(location.search);
if (q.get('go')) { A.unlock(); go(q.get('go'), { instant: true, kid: q.get('kid') || undefined, replay: !!q.get('replay') }); }
else ENTER.gate();

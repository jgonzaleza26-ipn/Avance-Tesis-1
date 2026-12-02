// Presentación: navegación, enlaces internos, temporizador, láser y visor 3D.
const deck = document.getElementById('deck');
const slides = [...deck.querySelectorAll(':scope > .slide')];
const N = slides.length;
const counter = document.getElementById('counter');
const backBtn = document.getElementById('back');
let current = 0;

/* ---------- Escalado del lienzo 1920×1080 ---------- */
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  deck.style.setProperty('--scale', s);
}
addEventListener('resize', fit); fit();

/* ---------- Pie de página y logo en cada diapositiva ---------- */
slides.forEach((el, i) => {
  if (!el.classList.contains('title-slide')) {
    const f = document.createElement('footer');
    f.innerHTML = `<span>Juan Pablo González Mendoza</span><span>Avance de tesis I &nbsp;|&nbsp; ${i + 1}&#8201;/&#8201;${N}</span>`;
    el.appendChild(f);
  }
  if (!el.classList.contains('title-slide') && !el.classList.contains('dark')) {
    const logo = document.createElement('img');
    logo.className = 'slide-logo'; logo.src = 'assets/logos/2_CIC.png'; logo.alt = 'CIC-IPN';
    el.appendChild(logo);
  }
});

/* ---------- Ecuaciones (KaTeX) ---------- */
addEventListener('DOMContentLoaded', () => {
  if (window.renderMathInElement) {
    renderMathInElement(deck, { delimiters: [{ left: '$', right: '$', display: false }], throwOnError: false });
  }
});

/* ---------- Navegación ---------- */
function go(i, { push = true } = {}) {
  i = Math.max(0, Math.min(N - 1, i));
  if (i === current && slides[i].classList.contains('active')) return;
  slides[current].classList.remove('active');
  stopViewer(current);
  current = i;
  slides[i].classList.add('active');
  counter.textContent = `${i + 1} / ${N}`;
  if (slides[i].dataset.pcd) startViewer(i);
  if (push) history.replaceState(null, '', `#${i + 1}`);
  document.querySelectorAll('#overview button').forEach((b, k) => b.classList.toggle('current', k === i));
}
const next = () => go(current + 1);
const prev = () => go(current - 1);

// Enlaces internos (índice, anexos, citas) con pila de regreso
const backStack = [];
function follow(target) {
  const el = document.getElementById(target);
  if (!el) return;
  const sl = el.closest('.slide');
  const idx = slides.indexOf(sl);
  if (idx < 0) return;
  if (idx !== current) backStack.push(current);
  go(idx);
  if (el.tagName === 'LI') { el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2500); }
  updateBack();
}
function goBack() {
  if (!backStack.length) return;
  go(backStack.pop()); updateBack();
}
function updateBack() {
  backBtn.hidden = !backStack.length;
  if (backStack.length) backBtn.querySelector('span').textContent = backStack[backStack.length - 1] + 1;
}
backBtn.addEventListener('click', (e) => { e.stopPropagation(); goBack(); });
deck.addEventListener('click', (e) => {
  const a = e.target.closest('[data-goto]');
  if (a) { e.stopPropagation(); follow(a.dataset.goto); return; }
  if (laser.on) return;
  if (e.target.closest('.viewer, input, select, button, a')) return;
  // Clic: mitad derecha avanza, mitad izquierda retrocede
  (e.clientX > innerWidth / 2 ? next : prev)();
});

// Deslizamiento táctil
let tx = null, ty = null;
deck.addEventListener('touchstart', (e) => { if (e.target.closest('.viewer')) return; tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
deck.addEventListener('touchend', (e) => {
  if (tx === null) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next : prev)();
  tx = null;
}, { passive: true });

/* ---------- Vista general ---------- */
const overview = document.getElementById('overview');
slides.forEach((el, i) => {
  const b = document.createElement('button');
  b.innerHTML = `<span class="n">${i + 1}</span><span>${el.dataset.title || ''}</span>`;
  b.addEventListener('click', () => { overview.hidden = true; go(i); });
  overview.appendChild(b);
});
const toggleOverview = (v = overview.hidden) => { overview.hidden = !v; };

/* ---------- Pantalla completa ---------- */
const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

/* ---------- Temporizador configurable ---------- */
const timerEl = document.getElementById('timer');
const timerText = document.getElementById('timer-text');
const setupEl = document.getElementById('timer-setup');
const T = { total: 15 * 60, left: 15 * 60, running: false, last: 0, sound: false, warned: false, ended: false };
try { Object.assign(T, JSON.parse(sessionStorage.getItem('timer') || '{}'), { running: false }); } catch {}
const fmt = (s) => { const a = Math.abs(Math.round(s)); return `${s < 0 ? '−' : ''}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`; };
const save = () => { try { sessionStorage.setItem('timer', JSON.stringify({ total: T.total, left: T.left, sound: T.sound })); } catch {} };
function renderTimer() {
  timerText.textContent = fmt(T.left);
  timerEl.classList.toggle('paused', !T.running);
  timerEl.classList.toggle('warn', T.left <= 300 && T.left > 0);
  timerEl.classList.toggle('over', T.left <= 0);
  timerEl.querySelector('[data-act=toggle]').textContent = T.running ? '⏸' : '▶';
}
function tick() {
  if (!T.running) return;
  const now = performance.now();
  T.left -= (now - T.last) / 1000; T.last = now;
  if (T.left <= 0 && !T.ended) { T.ended = true; if (T.sound) beep(); }
  renderTimer(); save();
  requestAnimationFrame(tick);
}
function startTimer() { if (T.running) return; T.running = true; T.last = performance.now(); timerEl.hidden = false; requestAnimationFrame(tick); renderTimer(); }
function pauseTimer() { T.running = false; renderTimer(); save(); }
function toggleTimer() { T.running ? pauseTimer() : startTimer(); }
function resetTimer() { T.left = T.total; T.ended = false; renderTimer(); save(); }
function openSetup() {
  pauseTimer();
  document.getElementById('timer-min').value = Math.round(T.total / 60);
  document.getElementById('timer-sound').checked = T.sound;
  setupEl.hidden = false; document.getElementById('timer-min').focus();
}
setupEl.addEventListener('submit', (e) => {
  e.preventDefault();
  const m = Math.max(1, Math.min(180, +document.getElementById('timer-min').value || 15));
  T.total = m * 60; T.sound = document.getElementById('timer-sound').checked;
  setupEl.hidden = true; resetTimer(); timerEl.hidden = false; startTimer();
});
document.getElementById('timer-cancel').addEventListener('click', () => { setupEl.hidden = true; });
setupEl.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') setupEl.hidden = true; });
timerEl.addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (act === 'toggle') toggleTimer(); else if (act === 'reset') resetTimer(); else if (act === 'setup') openSetup();
});
function beep() {
  try {
    const ctx = new AudioContext(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 660; g.gain.value = .08; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .6);
  } catch {}
}
renderTimer();

/* ---------- Puntero láser con estela ---------- */
const canvas = document.getElementById('laser');
const ctx2 = canvas.getContext('2d');
const laser = { on: false, x: -100, y: -100, trail: [] };
function sizeCanvas() { canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; }
addEventListener('resize', sizeCanvas); sizeCanvas();
function toggleLaser(v = !laser.on) {
  laser.on = v; document.body.classList.toggle('laser-on', v);
  document.querySelector('#toolbar [data-act=laser]').classList.toggle('on', v);
  if (v) requestAnimationFrame(drawLaser); else ctx2.clearRect(0, 0, canvas.width, canvas.height);
}
addEventListener('pointermove', (e) => {
  laser.x = e.clientX; laser.y = e.clientY;
  if (laser.on) laser.trail.push({ x: e.clientX, y: e.clientY, t: performance.now() });
  document.body.classList.add('show-ui'); clearTimeout(window.__ui);
  window.__ui = setTimeout(() => document.body.classList.remove('show-ui'), 2000);
});
function drawLaser() {
  if (!laser.on) return;
  const d = devicePixelRatio, now = performance.now();
  ctx2.setTransform(d, 0, 0, d, 0, 0);
  ctx2.clearRect(0, 0, innerWidth, innerHeight);
  laser.trail = laser.trail.filter((p) => now - p.t < 260);
  laser.trail.forEach((p) => {
    const a = 1 - (now - p.t) / 260;
    ctx2.beginPath(); ctx2.fillStyle = `rgba(255,40,40,${0.35 * a})`;
    ctx2.arc(p.x, p.y, 3 + 5 * a, 0, Math.PI * 2); ctx2.fill();
  });
  const g = ctx2.createRadialGradient(laser.x, laser.y, 0, laser.x, laser.y, 26);
  g.addColorStop(0, 'rgba(255,60,60,.55)'); g.addColorStop(1, 'rgba(255,0,0,0)');
  ctx2.fillStyle = g; ctx2.beginPath(); ctx2.arc(laser.x, laser.y, 26, 0, Math.PI * 2); ctx2.fill();
  ctx2.beginPath(); ctx2.fillStyle = '#ff2020'; ctx2.strokeStyle = 'rgba(255,255,255,.9)'; ctx2.lineWidth = 1.5;
  ctx2.arc(laser.x, laser.y, 7, 0, Math.PI * 2); ctx2.fill(); ctx2.stroke();
  requestAnimationFrame(drawLaser);
}

/* ---------- Barra de herramientas ---------- */
document.getElementById('toolbar').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  ({ prev, next, laser: () => toggleLaser(), timer: () => (timerEl.hidden ? openSetup() : (timerEl.hidden = true)),
     overview: () => toggleOverview(), full: toggleFull, help: () => (help.hidden = !help.hidden) })[act]?.();
});

/* ---------- Teclado ---------- */
const help = document.getElementById('help');
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'PageUp'].includes(k)) { e.preventDefault(); prev(); }
  else if (k === 'Home') go(0);
  else if (k === 'End') go(N - 1);
  else if (k === 'Backspace' || k === 'b' || k === 'B') { e.preventDefault(); goBack(); }
  else if (k === 'f' || k === 'F') toggleFull();
  else if (k === 'l' || k === 'L') toggleLaser();
  else if (k === 't' || k === 'T') openSetup();
  else if (k === 'p' || k === 'P') toggleTimer();
  else if (k === 'r' || k === 'R') resetTimer();
  else if (k === 'h' || k === 'H') timerEl.hidden = !timerEl.hidden;
  else if (k === 'o' || k === 'O') toggleOverview();
  else if (k === '?') help.hidden = !help.hidden;
  else if (k === 'Escape') { help.hidden = true; overview.hidden = true; setupEl.hidden = true; if (laser.on) toggleLaser(false); }
  else if (k === 'g' || k === 'G') { const n = parseInt(prompt(`Ir a la diapositiva (1–${N}):`), 10); if (n) go(n - 1); }
});

/* ---------- Visor 3D (carga diferida de three.js y del .pcd) ---------- */
const viewers = new Map();
async function startViewer(i) {
  const el = slides[i];
  if (!viewers.has(i)) {
    const { PCDViewer } = await import('./pcd-viewer.js');
    const box = el.querySelector('.viewer');
    const v = new PCDViewer(box, el.querySelector('.stats'), el.querySelector('.loading'));
    el.querySelector('.size').addEventListener('input', (e) => v.setPointSize(+e.target.value));
    el.querySelector('.mode').addEventListener('change', (e) => v.setColorMode(e.target.value));
    el.querySelector('.reset').addEventListener('click', () => v.resetView());
    el.querySelectorAll('.hud input, .hud select').forEach((c) => c.addEventListener('keydown', (e) => e.stopPropagation()));
    v.loadURL(el.dataset.pcd);
    viewers.set(i, v);
  }
  if (current === i) viewers.get(i).start();
}
function stopViewer(i) { viewers.get(i)?.stop(); }

/* ---------- Inicio ---------- */
slides[0].classList.add('active');
go((parseInt(location.hash.slice(1), 10) || 1) - 1, { push: false });
addEventListener('hashchange', () => go((parseInt(location.hash.slice(1), 10) || 1) - 1, { push: false }));

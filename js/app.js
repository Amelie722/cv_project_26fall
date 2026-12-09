// 앱 골격: 시작 화면(활동 허브)과 활동 화면(5단계 공통 흐름)
import { cam, startCamera, tick, aspect } from './core/vision.js';
import { FEATURES, USED_LANDMARKS, SKELETON, extract } from './core/features.js';
import { makePlot } from './core/plot.js';
import { log, downloadCSV, clearLog, logCount, getGroup, setGroup } from './core/log.js';
import { settings, saveSettings } from './core/settings.js';
import { sleep, esc } from './core/util.js';
import knn from './activities/a1-knn.js';

// 계획서 5.1절 활동 목록. ready = 구현됨
const ACTIVITIES = [
  { id: 'a0', title: 'A0 규칙이냐 데이터냐', algo: '임계값 규칙 vs kNN', elems: 'E1', ready: false },
  { id: 'a1', title: 'A1 내가 kNN', algo: 'kNN 분류', elems: 'E2 E3 E4 E6', ready: true, mod: knn },
  { id: 'a2', title: 'A2 내 손이 중심', algo: 'k-평균 군집', elems: 'E1 E4', ready: false },
  { id: 'a3', title: 'A3 내 팔이 회귀선', algo: '선형 회귀', elems: 'E1 E5', ready: false },
  { id: 'a4', title: 'A4 내 팔이 경계선', algo: '퍼셉트론', elems: 'E2 E4 E5 E6', ready: false },
  { id: 'a5', title: 'A5 고장 난 AI 찾기', algo: 'A1 데이터로 편향 실험', elems: 'E7', ready: false },
];
export const PHASES = ['① 개념 먼저', '② 몸으로 데이터 모으기', '③ 내가 알고리즘', '④ 기계와 비교', '⑤ 정리'];

const app = document.getElementById('app');
const video = document.getElementById('video');
const $ = id => document.getElementById(id);
let camStatus = '카메라 꺼짐 · 마우스로도 할 수 있음';

// ---------------- 시작 화면 ----------------
function renderHub() {
  stopLoop();
  app.innerHTML = `
  <header class="top"><h1>몸으로 배우는 기계학습</h1><span class="hint">웹캠 앞에서 몸을 움직여 ML 알고리즘의 판단 과정을 다룬다</span></header>
  <main class="hub">
    <section class="card start">
      <h2>시작하기</h2>
      <div class="row"><label>모둠 이름 <input id="group" value="${esc(getGroup())}" placeholder="예: 2반 3모둠"></label></div>
      <div class="row"><button class="primary" id="camBtn">${cam.on ? '카메라 켜짐' : '카메라 켜기'}</button><span class="hint" id="camStatus">${camStatus}</span></div>
      <p class="hint">영상은 이 컴퓨터의 브라우저 안에서만 처리하고 저장하거나 보내지 않는다. 기록에는 자세에서 계산한 숫자만 남는다.</p>
    </section>
    <section>
      <h2 class="sec">활동 (권장 순서 A0 → A5)</h2>
      <div class="grid">${ACTIVITIES.map(a => `
        <a class="act ${a.ready ? '' : 'off'}" ${a.ready ? `href="#/${a.id}"` : ''}>
          <b>${a.title}</b><span>${a.algo} · ${a.elems}</span>${a.ready ? '' : '<em>준비 중</em>'}
        </a>`).join('')}</div>
    </section>
    <details class="card teacher"><summary>교사 설정과 기록</summary>
      <label class="row"><input type="checkbox" id="lock" ${settings.lockCompare ? 'checked' : ''}> ③에서 '확정'을 눌러야 ④ 기계와 비교가 열림</label>
      <div class="row"><button id="dl">활동 기록 CSV 내려받기</button><button id="clr">기록 지우기</button><span class="hint">기록 ${logCount()}줄</span></div>
    </details>
  </main>`;
  $('group').onchange = e => { setGroup(e.target.value.trim()); log('공통', '모둠 이름', e.target.value.trim()); };
  $('camBtn').onclick = turnOnCamera;
  $('lock').onchange = e => { settings.lockCompare = e.target.checked; saveSettings(); };
  $('dl').onclick = downloadCSV;
  $('clr').onclick = () => { if (confirm('기록을 모두 지울까요?')) { clearLog(); renderHub(); } };
}

async function turnOnCamera() {
  if (cam.on) return;
  const set = s => { camStatus = s; const el = $('camStatus'); if (el) el.textContent = s; };
  try { await startCamera(video, set); log('공통', '카메라', 'on'); const b = $('camBtn'); if (b) b.textContent = '카메라 켜짐'; }
  catch (e) { set('카메라를 켜지 못함(' + e.message + ') · 마우스로 진행'); }
}

// ---------------- 활동 화면 ----------------
let A = null, phase = 0, raf = 0, plot = null;
let veil = +(localStorage.getItem('mtl.veil') ?? 0.55);   // 영상 위 흰 막의 불투명도
let prevPinch = false, mouse = null;

function renderActivity(def) {
  A = def.mod; phase = 0;
  app.innerHTML = `
  <header class="top">
    <a href="#/" class="back">← 활동 목록</a><h1>${def.title}</h1>
    <button id="camBtn">${cam.on ? '카메라 켜짐' : '카메라 켜기'}</button>
    <label class="hint">영상 흐리게 <input type="range" id="veilS" min="0" max="0.95" step="0.05" value="${veil}"></label>
    <span class="hint" id="camStatus">${camStatus}</span>
  </header>
  <nav class="phases" id="phases"></nav>
  <main class="stage">
    <section class="left">
      <div class="card feat" id="feat"></div>
    </section>
    <section class="center">
      <canvas id="plot" width="720" height="540"></canvas>
      <p class="hint" id="inputHint"></p>
    </section>
    <section class="right card" id="panel"></section>
  </main>`;
  $('camBtn').onclick = turnOnCamera;
  plot = makePlot($('plot'));
  $('veilS').oninput = e => { veil = +e.target.value; localStorage.setItem('mtl.veil', veil); };
  const pc = $('plot');
  pc.addEventListener('mousemove', e => { mouse = toPlot(pc, e); });
  pc.addEventListener('mouseleave', () => { mouse = null; });
  pc.addEventListener('click', e => { if (!cam.hand) A.onTap?.(toPlot(pc, e), phase, { shift: e.shiftKey, mouse: true }); });
  A.init?.(shell);
  log(A.name, '활동 시작', '');
  setPhase(0);
  startLoop();
}

function toPlot(canvas, e) {
  const r = canvas.getBoundingClientRect();
  const p = plot.inv((e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height);
  return [p.x, p.y];
}

function setPhase(i) {
  const why = A.canEnter?.(i);
  if (why) { flash(why); return; }
  phase = i;
  cam.wantHands = !!A.wantsPointer?.(i);
  log(A.name, '단계', PHASES[i]);
  render();
}

function render() {
  $('phases').innerHTML = PHASES.map((p, i) => {
    const locked = !!A.canEnter?.(i);
    return `<button data-i="${i}" class="${i === phase ? 'on' : ''} ${locked ? 'locked' : ''}">${p}${locked ? ' 🔒' : ''}</button>`;
  }).join('');
  document.querySelectorAll('#phases button').forEach(b => b.onclick = () => setPhase(+b.dataset.i));
  $('panel').innerHTML = A.panel(phase);
  A.bind?.(phase);
  $('inputHint').textContent = A.hint?.(phase) || '';
}

function flash(msg) {
  const el = $('inputHint'); if (!el) return;
  el.textContent = msg; el.classList.add('warn'); setTimeout(() => el.classList.remove('warn'), 1500);
}

// 활동이 쓰는 공통 기능
const shell = {
  get phase() { return phase; },
  setPhase, render, flash,
  raw: () => (cam.pose ? extract(cam.pose, aspect()) : null),
  // 손 포인터: 영상 위 손가락 자리 = 그래프 위 포인터 자리
  pointer: () => { if (!cam.hand) return mouse; const [x, y] = toCanvas(cam.hand.x, cam.hand.y); const p = plot.inv(x, y); return [p.x, p.y]; },
  cameraOn: () => cam.on,
  countdown: null,
  async count(n = 3) {
    for (let t = n; t > 0; t--) { shell.countdown = String(t); await sleep(1000); }
    shell.countdown = null;
  },
};

function startLoop() {
  const frame = () => {
    tick();
    drawFeat();
    plot.clear();
    drawVideoBg();
    A.draw(plot, phase);
    // 포인터(손 또는 마우스)
    const p = shell.pointer();
    if (p && A.wantsPointer?.(phase)) {
      plot.dot(p, cam.hand?.pinch ? '#000' : '#888', cam.hand?.pinch ? 9 : 13, true, 2);
      if (cam.hand) {
        if (cam.hand.pinch && !prevPinch) A.onTap?.(p, phase, { shift: false, mouse: false });
        prevPinch = cam.hand.pinch;
      }
    }
    if (shell.countdown) plot.banner(shell.countdown);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}
function stopLoop() { cancelAnimationFrame(raf); raf = 0; }

// 웹캠 영상을 그래프 뒤에 겹쳐 그린다(거울 반전, 화면을 꽉 채움). 특징 계산에 쓰는 랜드마크만 강조(DP3)
function videoRect() {
  const { W, H } = plot, vw = cam.video.videoWidth || 640, vh = cam.video.videoHeight || 480;
  const s = Math.max(W / vw, H / vh);
  return { w: vw * s, h: vh * s, x: (W - vw * s) / 2, y: (H - vh * s) / 2 };
}
// 영상 정규화 좌표(거울 반전 후) → 캔버스 px
function toCanvas(mx, my) { const r = videoRect(); return [r.x + mx * r.w, r.y + my * r.h]; }

function drawVideoBg() {
  if (!cam.on) return;
  const c = plot.ctx, r = videoRect();
  c.save(); c.translate(plot.W, 0); c.scale(-1, 1);
  c.drawImage(cam.video, plot.W - r.x - r.w, r.y, r.w, r.h);
  c.restore();
  c.fillStyle = `rgba(255,255,255,${veil})`; c.fillRect(0, 0, plot.W, plot.H);
  const lm = cam.pose; if (!lm) return;
  const P = i => toCanvas(1 - lm[i].x, lm[i].y);
  c.strokeStyle = 'rgba(60,60,60,.55)'; c.lineWidth = 3;
  SKELETON.forEach(([a, b]) => { c.beginPath(); c.moveTo(...P(a)); c.lineTo(...P(b)); c.stroke(); });
  USED_LANDMARKS.forEach(i => { const [x, y] = P(i); c.fillStyle = 'rgba(255,200,40,.9)'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); c.fillStyle = '#000'; c.font = '10px sans-serif'; c.fillText(i, x - 5, y + 3); });
}

// 특징 수치 패널(DP2)
let featTimer = 0;
function drawFeat() {
  const now = performance.now(); if (now - featTimer < 150) return; featTimer = now;
  const el = $('feat'); if (!el) return;
  const raw = shell.raw();
  const [fx, fy] = A.axes?.() || ['spread', 'height'];
  el.innerHTML = `<h3>지금 내 몸의 특징 값</h3>` + Object.entries(FEATURES).map(([k, f]) => `
    <div class="fv ${k === fx || k === fy ? 'use' : ''}"><b>${f.name}${k === fx ? ' (x)' : k === fy ? ' (y)' : ''}</b>
    <span class="num">${raw ? raw[k] : '–'}</span><small>${f.formula}</small></div>`).join('') +
    `<p class="hint">노란 점(11·12 어깨, 13 팔꿈치, 15·16 손목)만 계산에 쓴다.${raw ? ` 어깨너비 ${raw.shoulder}` : cam.on ? ' 상반신이 다 보이게 서기.' : ''}</p>`;
}

// ---------------- 라우팅 ----------------
function route() {
  const id = location.hash.replace('#/', '');
  const def = ACTIVITIES.find(a => a.id === id && a.ready);
  if (def) renderActivity(def); else renderHub();
}
addEventListener('hashchange', route);
route();


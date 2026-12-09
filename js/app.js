// 앱 골격: 시작 화면(활동 허브)과 활동 화면(5단계 공통 흐름)
import { cam, startCamera, useModels, tick, aspect } from './core/vision.js';
import { SKELETON, HAND_LINKS } from './core/features.js';
import { makePlot, theme } from './core/plot.js';
import { log, downloadCSV, clearLog, logCount, getGroup, setGroup } from './core/log.js';
import { settings, saveSettings } from './core/settings.js';
import { sleep, esc } from './core/util.js';
import { tagDP } from './core/dp.js';
import rule from './activities/a0-rule.js';
import knn from './activities/a1-knn.js';
import kmeans from './activities/a2-kmeans.js';
import linreg from './activities/a3-linreg.js';
import perceptron from './activities/a4-logistic.js';
import bias from './activities/a5-bias.js';

// 계획서 5.1절 활동 목록. ready = 구현됨
const ACTIVITIES = [
  { id: 'a0', icon: '✌️', title: 'A0 가위바위보 판정기', algo: '✋ 손 · 규칙 vs 데이터', elems: 'E1', ready: true, mod: rule },
  { id: 'a1', icon: '😮', title: 'A1 이모지 추천 AI', algo: '🙂 얼굴 · kNN 분류', elems: 'E2 E3 E4 E6', ready: true, mod: knn },
  { id: 'a2', icon: '📸', title: 'A2 단체사진 포즈 찾기', algo: '🧍 몸 · k-평균 군집', elems: 'E1 E4', ready: true, mod: kmeans },
  { id: 'a3', icon: '🐢', title: 'A3 거북목 코치', algo: '🧍 몸 · 선형 회귀', elems: 'E1 E5', ready: true, mod: linreg },
  { id: 'a4', icon: '😴', title: 'A4 졸음 경고 AI', algo: '🙂 얼굴 · 로지스틱 회귀', elems: 'E2 E4 E5 E6', ready: true, mod: perceptron },
  { id: 'a5', icon: '🔧', title: 'A5 고장 난 AI 찾기', algo: '🙂 A1 데이터 · 편향', elems: 'E7', ready: true, mod: bias },
];
const STAGE_COL = ['#36e2b4', '#ffb547', '#4f8cff', '#7bd389', '#ff6b81', '#b18cff'];
export const PHASES = ['① 개념', '② 데이터', '③ 내가 AI', '④ 비교', '⑤ 정리'];

const app = document.getElementById('app');
const video = document.getElementById('video');
const $ = id => document.getElementById(id);
let camStatus = '꺼짐 · 🖱 마우스 가능';

// ---------------- 시작 화면 ----------------
function renderHub() {
  stopLoop();
  app.innerHTML = `
  <nav class="gnav"><b class="logo"><i></i>몸으로 배우는 ML</b><a href="#acts">스테이지</a><a href="#teacher">교사</a><span class="sp"></span><button class="pill" id="camBtn">${cam.on ? '카메라 켜짐' : '카메라 켜기'}</button></nav>
  <div class="ribbon">🔒 영상은 이 컴퓨터 안에서만 처리합니다. 저장·전송 없음.</div>
  <main class="hub">
    <div class="kicker">6 stages · camera × body</div>
    <h1 class="hero">몸으로 배우는<br>기계학습</h1>
    <p class="lead">내가 먼저 AI가 되어 보고, 기계와 비교한다.</p>
    <div class="strip" id="acts">${ACTIVITIES.map((a, i) => `
      <a class="act ${a.ready ? '' : 'off'}" ${a.ready ? `href="#/${a.id}"` : ''} title="${a.algo} · ${a.elems}" style="--c:${STAGE_COL[i]}">
        <span class="ico">${a.icon}</span><span class="stage-no">STAGE ${i}</span><b>${a.title.replace(/^A\d /, '')}</b><small>${a.algo}</small>${a.ready ? '<em>▶ 시작</em>' : '<em class="soon">준비 중</em>'}
      </a>`).join('')}</div>
    <section class="tile">
      <h2>시작하기</h2>
      <div class="row"><input id="group" class="field" value="${esc(getGroup())}" placeholder="모둠 이름 (예: 2반 3모둠)"><span class="hint" id="camStatus">${camStatus}</span></div>
    </section>
    <details class="tile teacher" id="teacher"><summary>교사 설정과 기록</summary>
      <label class="row"><input type="checkbox" id="lock" ${settings.lockCompare ? 'checked' : ''}> ③ 확정 전 ④ 잠금</label>
      <label class="row"><input type="checkbox" id="showDP" ${settings.showDP ? 'checked' : ''}> 설계 원리(DP) 표시</label>
      <label class="row"><input type="checkbox" id="light" ${settings.light ? 'checked' : ''}> 밝은 화면(프로젝터용)</label>
      <div class="row"><button id="dl">기록 CSV 내려받기</button><button id="clr">기록 지우기</button><span class="hint">기록 ${logCount()}줄</span></div>
    </details>
  </main>`;
  $('group').onchange = e => { setGroup(e.target.value.trim()); log('공통', '모둠 이름', e.target.value.trim()); };
  $('camBtn').onclick = turnOnCamera;
  $('lock').onchange = e => { settings.lockCompare = e.target.checked; saveSettings(); };
  $('showDP').onchange = e => { settings.showDP = e.target.checked; saveSettings(); };
  $('light').onchange = e => { settings.light = e.target.checked; saveSettings(); applyTheme(); };
  $('dl').onclick = downloadCSV;
  $('clr').onclick = () => { if (confirm('기록을 모두 지울까요?')) { clearLog(); renderHub(); } };
}

async function turnOnCamera() {
  if (cam.on) return;
  const set = s => { camStatus = s; const el = $('camStatus'); if (el) el.textContent = s; };
  try { await startCamera(video, set); log('공통', '카메라', 'on'); const b = $('camBtn'); if (b) b.textContent = '카메라 켜짐'; }
  catch (e) { set('⚠ 카메라 실패 · 🖱 마우스로'); }
}

// ---------------- 활동 화면 ----------------
let A = null, phase = 0, raf = 0, plot = null;
let veil = +(localStorage.getItem('mtl.veil') ?? 0.55);   // 영상 위 흰 막의 불투명도
let prevPinch = false, mouse = null;

function renderActivity(def) {
  A = def.mod; phase = 0;
  useModels([A.set.model, 'hand'], s => { camStatus = s; const el = $('camStatus'); if (el) el.textContent = s; });
  app.innerHTML = `
  <nav class="gnav"><a href="#/" class="back">‹ 활동</a><b>${def.icon} ${def.title}</b><span class="sp"></span>
    <label class="hint">영상 흐리게 <input type="range" id="veilS" min="0" max="0.95" step="0.05" value="${veil}"></label>
    <span class="hint" id="camStatus">${camStatus}</span>
    <button id="dpBtn" title="설계 원리 표시(교사용)">DP</button>
    <button class="pill" id="camBtn">${cam.on ? '카메라 켜짐' : '카메라 켜기'}</button></nav>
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
  $('dpBtn').onclick = () => { settings.showDP = !settings.showDP; saveSettings(); render(); };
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
  cam.wantPointer = !!A.wantsPointer?.(i);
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
  document.querySelector('.dpcanvas')?.remove();
  tagDP(settings.showDP);
  $('dpBtn').classList.toggle('primary', settings.showDP);
}

function flash(msg) {
  const el = $('inputHint'); if (!el) return;
  el.textContent = msg; el.classList.add('warn'); setTimeout(() => el.classList.remove('warn'), 1500);
}

// 활동이 쓰는 공통 기능
const shell = {
  get phase() { return phase; },
  setPhase, render, flash,
  raw: () => A.set.extract(cam, aspect()),
  // 손 포인터: 영상 위 손가락 자리 = 그래프 위 포인터 자리
  pointer: () => { if (!cam.hand) return mouse; const [x, y] = toCanvas(cam.hand.x, cam.hand.y); const p = plot.inv(x, y); return [p.x, p.y]; },
  // 영상 좌표(거울 반전, 0~1) → 그래프 좌표. 몸 조작 모듈(gesture.js)이 쓴다
  vid2plot: (mx, my) => { const [x, y] = toCanvas(mx, my); const p = plot.inv(x, y); return [p.x, p.y]; },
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
    if (cam.on) A.gesture?.(plot, phase);   // 몸으로 모델 조작(gesture.js)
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
  c.fillStyle = `rgba(${theme().veil},${veil})`; c.fillRect(0, 0, plot.W, plot.H);
  const mark = (P, ids) => ids.forEach(i => { const [x, y] = P(i); c.fillStyle = 'rgba(255,200,40,.95)'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); });
  if (A.set.model === 'pose' && cam.pose) {
    const lm = cam.pose, P = i => toCanvas(1 - lm[i].x, lm[i].y);
    c.strokeStyle = theme().bone; c.lineWidth = 3;
    SKELETON.forEach(([a, b]) => { c.beginPath(); c.moveTo(...P(a)); c.lineTo(...P(b)); c.stroke(); });
    mark(P, A.set.used);
  }
  if (A.set.model === 'face' && cam.face) {
    const lm = cam.face, P = i => toCanvas(1 - lm[i].x, lm[i].y);
    c.fillStyle = theme().dot;
    for (let i = 0; i < lm.length; i += 3) { const [x, y] = P(i); c.fillRect(x - 1, y - 1, 2, 2); }
    mark(P, A.set.used);
  }
  if (A.set.model === 'hand' && cam.hands?.[0]) {
    const lm = cam.hands[0], P = i => toCanvas(1 - lm[i].x, lm[i].y);
    c.strokeStyle = theme().bone; c.lineWidth = 3;
    HAND_LINKS.forEach(([a, b]) => { c.beginPath(); c.moveTo(...P(a)); c.lineTo(...P(b)); c.stroke(); });
    mark(P, A.set.used);
  }
}

// 특징 수치 패널(DP2)
let featTimer = 0;
function drawFeat() {
  const now = performance.now(); if (now - featTimer < 150) return; featTimer = now;
  const el = $('feat'); if (!el) return;
  const raw = shell.raw();
  const [fx, fy] = A.axes();
  el.innerHTML = `<h3>${A.set.part} → 숫자</h3>` + Object.entries(A.set.features).map(([k, f]) => `
    <div class="fv ${k === fx || k === fy ? 'use' : ''}" title="${f.formula} (단위: ${f.unit})"><b>${f.name}${k === fx ? ' (x)' : k === fy ? ' (y)' : ''}</b>
    <span class="num">${raw ? raw[k] : '–'}</span></div>`).join('') +
    `<p class="hint">🟡 = 계산에 쓰는 점${!raw && cam.on ? ` · ${A.set.part}이 잘 보이게` : ''}</p>`;
}

function applyTheme() { document.body.classList.toggle('light', !!settings.light); }
applyTheme();

// ---------------- 라우팅 ----------------
function route() {
  const id = location.hash.replace('#/', '');
  const def = ACTIVITIES.find(a => a.id === id && a.ready);
  if (def) renderActivity(def); else renderHub();
}
addEventListener('hashchange', route);
route();


// A3 거북목 코치: 자세 숫자 → 친구가 매긴 점수 예측(선형 회귀, 경사 하강) — 학습 요소 E1·E5
import { NECK as SET, toVec as tv, denorm as dn, norm } from '../core/features.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { gauss } from '../core/util.js';
import { mse, gdStep, ols } from '../ml/linreg.js';
import { shoot, poseCards, chips, questions, bindQuestions, store, r3 } from '../core/collect.js';
import { armLine } from '../core/gesture.js';
const arm = armLine();
let armT = 0;

const NAME = 'A3 선형회귀';
const F = SET.features;
// 자세 상황 카드. 점수는 친구가 매긴다(10 = 거북목 심함)
const CARDS = [
  { name: '바른 자세', icon: '🧘', short: '등 펴기', how: '등을 펴고 화면을 본다' },
  { name: '폰 보기', icon: '📱', short: '고개 숙임', how: '무릎 위 휴대폰을 본다' },
  { name: '노트북 몰입', icon: '💻', short: '목 쭉', how: '화면 글씨를 읽으려 목을 앞으로 뺀다' },
  { name: '턱 괴기', icon: '🤔', short: '한쪽 손', how: '턱을 괴고 화면을 본다' },
];
const BLUE = '#0066cc', ME = '#d1495b', OLS = '#3d9a50';

const st = { data: [], card: 0, score: 5, fx: 'neck', handles: [], confirmed: null, m: null, lr: 0.5, hist: [], showOls: false };
const save = store('mtl.a3.neck', st, ['data', 'fx', 'lr']);
let shell = null;
const $ = id => document.getElementById(id);
const xs = () => st.data.map(p => norm(SET, st.fx, p.raw[st.fx]));
const ys = () => st.data.map(p => p.score / 10);
const fromHandles = ([a, b]) => { const w = (b[1] - a[1]) / ((b[0] - a[0]) || 1e-6); return { w, b: a[1] - w * a[0] }; };
const err = m => mse(xs(), ys(), m.w, m.b) * 100;        // 점수² 단위
const f1 = v => (Math.abs(v) > 999 ? '∞' : v.toFixed(1));
const lineAt = (m, x) => [x, m.w * x + m.b];
const opts = sel => Object.entries(F).map(([k, f]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${f.name}</option>`).join('');

function sample() {
  const out = [];
  for (let i = 0; i < 24; i++) {
    const neck = Math.min(1.1, Math.max(0.15, gauss(0.65, 0.25)));
    const near = Math.min(0.55, Math.max(0.15, 0.55 - neck * 0.3 + gauss(0, 0.04)));
    const score = Math.min(10, Math.max(1, Math.round(10.5 - neck * 9 + gauss(0, 1.3))));
    out.push({ raw: { neck: +neck.toFixed(2), near: +near.toFixed(2) }, score, k: i % 4 });
  }
  return out;
}

export default {
  name: NAME, set: SET,
  axes: () => [st.fx, null],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2 && !st.arm,
  // 💪 팔뚝 방향 = 직선 기울기, 손목 높이 = 직선 위치. 1.5초 멈추면 확정
  gesture(g, ph) {
    if (!st.arm || ph !== 2 || st.confirmed) return;
    const r = arm.step(g, shell); if (!r) return;
    st.handles = [[0, r.b], [1, r.w + r.b]];
    const now = performance.now();
    if (r.done) { st.arm = false; log(NAME, '팔로 직선', { w: r3(r.w), b: r3(r.b) }); shell.render(); }
    else if (now - armT > 300) { armT = now; shell.render(); }
  },
  canEnter(ph) {
    if (ph >= 2 && st.data.length < 6) return '② 점 6개 이상 필요';
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 확정 먼저';
    return null;
  },
  panel(ph) {
    if (ph === 0) return `<h2>선형 회귀</h2>
      ${chips(['자세 숫자 x', '직선', '점수 ŷ'])}
      <div class="big">점수 = 기울기 × 자세 + 절편</div>
      <p class="sub">오차 = (예측 − 실제)² 평균 · 작을수록 좋음</p>
      <div class="ask">❓ 친구마다 점수가 다르면?</div>
      <div class="row"><button class="primary" id="go">자세 모으기 →</button></div>`;
    if (ph === 1) return `<h2>🐢 자세 + 친구 점수</h2>
      <p class="sub">한 명 자세 · 한 명 점수</p>
      ${poseCards(CARDS, st.card, false)}
      <div class="row">친구 점수 <input type="range" id="sc" min="1" max="10" value="${st.score}"><b class="count" style="font-size:32px">${st.score}</b></div>
      <p class="sub">1 = 바름 · 10 = 거북목</p>
      <div class="row"><button class="primary" id="one">📸 찍기</button><button id="undo">↶</button><span class="hint">${st.data.length}개</span></div>
      <div class="roles">🧍 자세 · 🔢 점수 · 📸 찍기</div>
      <details><summary>⚙ 특징 · 예시</summary>
        <div class="row">x <select id="fx">${opts(st.fx)}</select></div>
        <div class="row"><button id="sample">예시 데이터</button><button id="clear">모두 지우기</button></div></details>`;
    if (ph === 2) {
      const done = st.handles.length === 2, m = done ? fromHandles(st.handles) : null;
      return `<h2>✍ 내 직선 긋기</h2>
      <p class="sub">💪 팔뚝 = 직선 · 1.5초 멈추면 고정 / 🤏 · 🖱 두 점 찍기</p>
      <div class="row"><button id="armBtn" class="${st.arm ? 'on' : ''}" ${st.confirmed ? 'disabled' : ''}>💪 팔로 긋기</button></div>
      <div class="count">${st.handles.length} / 2</div>
      ${m ? `<div class="acc">오차 <b>${f1(err(m))}</b><small>점수² 평균</small></div><p class="sub">기울기 ${m.w.toFixed(2)} · 절편 ${(m.b * 10).toFixed(1)}</p>` : ''}
      <div class="row"><button class="primary" id="confirm" ${done && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '✓ 확정함' : '확정'}</button><button id="rp" ${st.confirmed ? 'disabled' : ''}>↺</button>${st.confirmed ? '<button id="go">기계와 비교 →</button>' : ''}</div>`;
    }
    if (ph === 3) {
      const o = ols(xs(), ys());
      return `<h2>기계: 경사 하강</h2>
      <p class="sub">내 직선에서 출발 · 오차가 줄어드는 쪽으로</p>
      <div class="row">보폭 <input type="range" id="lr" min="-2" max="0.6" step="0.1" value="${Math.log10(st.lr)}"><b class="kval">${st.lr.toFixed(2)}</b></div>
      <div class="row"><button class="primary" id="s1">▶ 1걸음</button><button id="s10">⏩ 10걸음</button><button id="s100">⏭ 100걸음</button><button id="fromMe">↺</button></div>
      <div class="acc">오차 <b>${f1(err(st.m))}</b><small>${st.hist.length}걸음</small></div>
      ${(() => { const g = gdStep(xs(), ys(), st.m.w, st.m.b, 0); const d = v => v > 0 ? '↓' : '↑'; return `<div class="why">💡 다음 걸음: 기울기 ${d(g.gw)} · 절편 ${d(g.gb)} (오차가 줄어드는 쪽)</div>`; })()}
      <p class="sub">${st.hist.slice(-6).map(f1).join(' → ')}</p>
      <div class="vs"><div><small>내 직선</small><b class="kval">${f1(st.confirmed.err)}</b></div><div class="mid">→</div><div><small>기계</small><b class="kval">${f1(err(st.m))}</b></div></div>
      <label class="row"><input type="checkbox" id="ols" ${st.showOls ? 'checked' : ''}> 최소 오차 직선 <span class="hint">(오차 ${f1(err(o))})</span></label>
      <div class="ask">🤔 보폭 2 → 어떻게 될까?</div>
      <div class="row"><button id="go">정리 →</button></div>`;
    }
    return `<h2>정리</h2>${questions(['내 직선과 기계 직선은 어디가 달랐나?', '보폭이 너무 크면? 너무 작으면?', '친구 점수가 들쭉날쭉하면 AI 코치를 믿을 수 있을까?'])}`;
  },
  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 1) {
      document.querySelectorAll('button.cls').forEach(b => b.onclick = () => { st.card = +b.dataset.c; shell.render(); });
      $('sc').oninput = e => { st.score = +e.target.value; shell.render(); };
      $('one').onclick = () => shoot(shell, 1, raw => { st.data.push({ raw, score: st.score, k: st.card }); log(NAME, '자세 데이터', { k: st.card, score: st.score, ...raw }); }, '어깨·얼굴이 안 보임').then(() => { save(); shell.render(); });
      $('undo').onclick = () => { st.data.pop(); save(); shell.render(); };
      $('sample').onclick = () => { st.data = sample(); save(); shell.render(); };
      $('clear').onclick = () => { if (confirm('모은 점을 모두 지울까요?')) { st.data = []; save(); shell.render(); } };
      $('fx').onchange = e => { st.fx = e.target.value; st.handles = []; st.confirmed = null; save(); shell.render(); };
    }
    if (ph === 2) {
      $('rp').onclick = () => { st.handles = []; shell.render(); };
      $('armBtn').onclick = () => { if (!shell.cameraOn()) return shell.flash('📷 카메라 켜기'); st.arm = !st.arm; arm.reset(); shell.render(); };
      $('confirm').onclick = () => {
        const m = fromHandles(st.handles); st.confirmed = { m, err: err(m) }; st.m = { ...m }; st.hist = [err(m)];
        log(NAME, '내 직선 확정', { w: r3(m.w), b: r3(m.b), mse: r3(err(m)) }); shell.render();
      };
    }
    if (ph === 3) {
      const walk = n => { for (let i = 0; i < n; i++) { const s = gdStep(xs(), ys(), st.m.w, st.m.b, st.lr); st.m = { w: s.w, b: s.b }; st.hist.push(err(st.m)); } log(NAME, '경사 하강', { n, lr: st.lr, mse: r3(err(st.m)) }); shell.render(); };
      $('s1').onclick = () => walk(1); $('s10').onclick = () => walk(10); $('s100').onclick = () => walk(100);
      $('fromMe').onclick = () => { st.m = { ...st.confirmed.m }; st.hist = [st.confirmed.err]; shell.render(); };
      $('lr').oninput = e => { st.lr = +(10 ** +e.target.value).toFixed(2); save(); shell.render(); };
      $('ols').onchange = e => { st.showOls = e.target.checked; log(NAME, '최소 오차 직선', st.showOls); };
    }
    bindQuestions(log, NAME);
  },
  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const raw = { neck: 0.6, near: 0.35 }; raw[st.fx] = +dn(SET, st.fx, p[0]).toFixed(2);
      st.data.push({ raw, score: Math.min(10, Math.max(1, Math.round(p[1] * 10))), k: st.card }); save(); shell.render();
    }
    if (ph === 2 && !st.confirmed) {
      if (st.handles.length < 2) st.handles.push(p);
      else { const d = h => Math.hypot(h[0] - p[0], h[1] - p[1]); st.handles[d(st.handles[0]) < d(st.handles[1]) ? 0 : 1] = p; }
      shell.render();
    }
  },
  draw(g, ph) {
    g.axes(`${F[st.fx].name} (${F[st.fx].unit})`, '친구 점수 (0~10)');
    for (let s = 2; s <= 10; s += 2) g.text([0, s / 10], String(s), '#86868b', -30, 4, 11);
    const X = xs(), Y = ys();
    let m = null;
    if (ph === 2 && st.handles.length === 2) m = fromHandles(st.handles);
    if (ph === 3 && st.m) m = st.m;
    if (m) X.forEach((x, i) => g.line([x, Y[i]], lineAt(m, x), 'rgba(209,73,91,.35)', 1.5));
    X.forEach((x, i) => g.dot([x, Y[i]], '#1d1d1f', 6));
    if (ph === 3 && st.confirmed) g.line(lineAt(st.confirmed.m, 0), lineAt(st.confirmed.m, 1), '#86868b', 2, [6, 4]);
    if (ph === 3 && st.showOls) { const o = ols(X, Y); g.line(lineAt(o, 0), lineAt(o, 1), OLS, 2, [2, 3]); }
    if (m) g.line(lineAt(m, 0), lineAt(m, 1), ph === 3 ? BLUE : ME, 3);
    if (ph === 2) st.handles.forEach(h => g.dot(h, ME, 9, true, 3));
    const raw = shell.raw();
    if (raw) {
      const x = norm(SET, st.fx, raw[st.fx]);
      if (m) { const yh = m.w * x + m.b; g.dot([x, yh], BLUE, 14, true, 3); g.text([x, yh], `내 자세 ${Math.round(yh * 10)}점`, BLUE, 18, 4, 13); }
      else g.line([x, 0], [x, 1], 'rgba(0,102,204,.5)', 2, [4, 4]);
    }
  },
  hint: ph => ph === 1 ? '어깨와 얼굴이 보이게 · 🖱 클릭 = 점(높이 = 점수)' : ph === 3 ? '회색 점선 = 내 직선 · 파랑 = 기계' : '',
};

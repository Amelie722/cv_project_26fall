// A4 졸음 경고 AI: 직선 하나로 졸음/깨어 있음 가르기(퍼셉트론) — 학습 요소 E2·E4·E5·E6
import { DROWSY as SET, toVec as tv, denorm as dn } from '../core/features.js';
import { COLORS } from '../core/plot.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { gauss } from '../core/util.js';
import { stepOne, epoch, errors, classify, fromPoints, score } from '../ml/perceptron.js';
import { shoot, poseCards, bar, chips, questions, bindQuestions, store, r3 } from '../core/collect.js';

const NAME = 'A4 퍼셉트론';
const F = SET.features;
const NAMES = ['깨어 있음', '졸음'];
const COL = [COLORS[1], COLORS[0]];
// 상황 카드. 필기·웃음은 깨어 있지만 졸음과 숫자가 비슷하다
const CARDS = [
  { name: '집중', icon: '👀', short: '화면 보기', how: '눈을 뜨고 화면을 본다', c: 0 },
  { name: '필기', icon: '✍️', short: '고개 숙임', how: '공책에 쓰듯 고개를 숙인다', c: 0 },
  { name: '웃음', icon: '😆', short: '눈 감기며', how: '크게 웃는다(눈이 감긴다)', c: 0 },
  { name: '꾸벅', icon: '😴', short: '눈 감고 숙임', how: '눈을 감고 고개를 떨군다', c: 1 },
  { name: '멍', icon: '😑', short: '반쯤 감김', how: '눈을 반쯤 감고 정면을 본다', c: 1 },
];
const TARGET = 6;

const st = { data: [], card: 0, set: 'train', fx: 'blink', fy: 'down', handles: [], confirmed: null, m: null, lr: 0.1, ptr: 0, ep: 0, upd: 0, last: null };
const save = store('mtl.a4.drowsy', st, ['data', 'fx', 'fy', 'lr']);
let shell = null;
const $ = id => document.getElementById(id);
const tag = c => `<span class="tag" style="background:${COL[c]}">${NAMES[c]}</span>`;
const vec = raw => tv(SET, raw, st.fx, st.fy);
const train = () => st.data.filter(p => p.set === 'train').map(p => ({ v: vec(p.raw), c: p.c }));
const test = () => st.data.filter(p => p.set === 'test').map(p => ({ v: vec(p.raw), c: p.c }));
const acc = (m, P) => P.length ? 1 - errors(m, P) / P.length : null;
const pct = a => a === null ? '–' : `${Math.round(a * 100)}%`;
const opts = sel => Object.entries(F).map(([k, f]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${f.name}</option>`).join('');
// 학생이 그은 두 점 → 모델. 졸음 쪽은 학습 점을 더 많이 맞히는 쪽으로 정한다
function mineModel() {
  const m = fromPoints(...st.handles), T = train(), flip = { w: m.w.map(v => -v), b: -m.b };
  return errors(m, T) <= errors(flip, T) ? m : flip;
}
// 모델의 경계선을 그래프 안에서 그릴 두 점
function linePts(m) {
  const [a, b] = m.w, c = m.b, out = [];
  if (Math.abs(b) > 1e-9) [0, 1].forEach(x => { const y = -(a * x + c) / b; if (y >= 0 && y <= 1) out.push([x, y]); });
  if (Math.abs(a) > 1e-9) [0, 1].forEach(y => { const x = -(b * y + c) / a; if (x >= 0 && x <= 1) out.push([x, y]); });
  return out.length >= 2 ? [out[0], out[out.length - 1]] : null;
}

function sample() {
  const M = [[0.1, 0.45], [0.2, 0.68], [0.62, 0.45], [0.82, 0.72], [0.5, 0.5]], S = [0.07, 0.05];
  const out = [], cl = v => +Math.min(1, Math.max(0, v)).toFixed(2);
  M.forEach((m, k) => { for (let i = 0; i < 8; i++) out.push({ raw: { blink: cl(gauss(m[0], S[0])), down: +dn(SET, 'down', cl(gauss((m[1] - 0.3) / 0.5, S[1] * 2))).toFixed(2), jaw: cl(gauss(0.1, 0.05)) }, c: CARDS[k].c, k, set: i < 6 ? 'train' : 'test' }); });
  return out;
}

export default {
  name: NAME, set: SET,
  axes: () => [st.fx, st.fy],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2,
  canEnter(ph) {
    const T = train();
    if (ph >= 2 && (T.length < 6 || new Set(T.map(p => p.c)).size < 2)) return '② 두 반 학습 점 6개 이상 필요';
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 확정 먼저';
    return null;
  },
  panel(ph) {
    if (ph === 0) return `<h2>퍼셉트론</h2>
      ${chips(['점 하나 보기', '맞으면 그대로', '틀리면 직선 이동'])}
      <div class="big">직선 하나로 ${tag(1)} / ${tag(0)}</div>
      <p class="sub">틀린 점 쪽으로 직선을 조금씩 민다</p>
      <div class="ask">❓ 웃을 때 눈 감김 → 졸음?</div>
      <div class="row"><button class="primary" id="go">얼굴 모으기 →</button></div>`;
    if (ph === 1) {
      const n = (k, s) => st.data.filter(p => p.k === k && p.set === s).length;
      return `<h2>😴 온라인 수업 졸음 경고</h2>
      ${poseCards(CARDS.map(c => ({ ...c, short: `${c.short} · ${NAMES[c.c]}` })), st.card, false)}
      <div class="seg"><button class="set ${st.set === 'train' ? 'on' : ''}" data-s="train">● 학습</button><button class="set ${st.set === 'test' ? 'on' : ''}" data-s="test">○ 시험</button></div>
      <div class="row"><button class="primary" id="shoot">📸 5장</button><button id="one">📸 1장</button><button id="undo">↶</button></div>
      ${CARDS.map((c, k) => bar(`${c.icon} ${c.name}`, n(k, 'train'), TARGET, COL[c.c], ` · 시험 ${n(k, 'test')}`)).join('')}
      <div class="roles">🙂 표정 · 📸 찍기 · 👀 확인</div>
      <details><summary>⚙ 특징 · 예시</summary>
        <div class="row">x <select id="fx">${opts(st.fx)}</select> y <select id="fy">${opts(st.fy)}</select></div>
        <div class="row"><button id="sample">예시 데이터</button><button id="clear">모두 지우기</button></div></details>`;
    }
    if (ph === 2) {
      const done = st.handles.length === 2, T = train();
      return `<h2>✍ 경계선 긋기</h2>
      <p class="sub">🤏 · 🖱 두 점 · 다시 찍으면 가까운 점 이동</p>
      <div class="count">${st.handles.length} / 2</div>
      ${done ? `<div class="acc">학습 점 <b>${pct(acc(mineModel(), T))}</b><small>틀림 ${errors(mineModel(), T)}개 · 시험은 ④</small></div>` : ''}
      <div class="row"><button class="primary" id="confirm" ${done && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '✓ 확정함' : '확정'}</button><button id="rp" ${st.confirmed ? 'disabled' : ''}>↺</button>${st.confirmed ? '<button id="go">기계와 비교 →</button>' : ''}</div>`;
    }
    if (ph === 3) {
      const T = train(), S = test(), e = errors(st.m, T);
      const L = st.last;
      return `<h2>기계 퍼셉트론</h2>
      <p class="sub">내 직선에서 출발 · 점 하나씩</p>
      <div class="row">보폭 <input type="range" id="lr" min="0.02" max="0.5" step="0.02" value="${st.lr}"><b class="kval">${st.lr}</b></div>
      <div class="row"><button class="primary" id="s1">▶ 점 하나</button><button id="ep">🔁 한 바퀴</button><button id="end">⏭ 끝까지</button><button id="fromMe">↺</button></div>
      ${L ? `<p class="why">💡 ${L.wrong ? '✕ 틀림 → 직선 이동' : '✓ 맞음 → 그대로'} ${tag(L.c)}</p>` : ''}
      <div class="acc">틀림 <b>${e}</b><small>${st.ep}바퀴 · 이동 ${st.upd}번</small></div>
      ${st.ep >= 100 && e ? '<p class="hint warn">100바퀴에도 0이 안 됨 → 직선 하나로 못 가름</p>' : ''}
      <div class="vs"><div><small>내 직선</small><b class="kval">${pct(acc(st.confirmed.m, S))}</b></div><div class="mid">vs</div><div><small>기계</small><b class="kval">${pct(acc(st.m, S))}</b></div></div>
      <p class="sub">시험 점 ${S.length}개 정확도</p>
      <div class="ask">🤔 필기·웃음 점은 어느 쪽에?</div>
      <div class="row"><button id="go">정리 →</button></div>`;
    }
    return `<h2>정리</h2>${questions(['기계 직선이 움직인 방향은? 왜?', '직선 하나로 가를 수 없는 점은 어떤 상황이었나?', '졸음 경고가 틀리면 누가 곤란할까? 어느 쪽 실수가 더 나쁠까?'])}`;
  },
  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 1) {
      document.querySelectorAll('button.cls').forEach(b => b.onclick = () => { st.card = +b.dataset.c; shell.render(); });
      document.querySelectorAll('button.set').forEach(b => b.onclick = () => { st.set = b.dataset.s; shell.render(); });
      const cap = n => shoot(shell, n, raw => { const k = st.card; st.data.push({ raw, c: CARDS[k].c, k, set: st.set }); log(NAME, '얼굴 데이터', { k, set: st.set, ...raw }); }, '얼굴이 안 보임').then(() => { save(); shell.render(); });
      $('shoot').onclick = () => cap(5); $('one').onclick = () => cap(1);
      $('undo').onclick = () => { st.data.pop(); save(); shell.render(); };
      $('sample').onclick = () => { st.data = sample(); save(); shell.render(); };
      $('clear').onclick = () => { if (confirm('모은 점을 모두 지울까요?')) { st.data = []; save(); shell.render(); } };
      $('fx').onchange = e => { st.fx = e.target.value; st.handles = []; st.confirmed = null; save(); shell.render(); };
      $('fy').onchange = e => { st.fy = e.target.value; st.handles = []; st.confirmed = null; save(); shell.render(); };
    }
    if (ph === 2) {
      $('rp').onclick = () => { st.handles = []; shell.render(); };
      $('confirm').onclick = () => {
        const m = mineModel(); st.confirmed = { m }; st.m = { w: [...m.w], b: m.b }; st.ptr = 0; st.ep = 0; st.upd = 0; st.last = null;
        log(NAME, '내 직선 확정', { w: m.w.map(r3), b: r3(m.b), trainErr: errors(m, train()) }); shell.render();
      };
    }
    if (ph === 3) {
      const one = () => { const T = train(); const p = T[st.ptr]; const r = stepOne(st.m, p, st.lr); st.m = r.m; if (r.wrong) st.upd++; st.last = { i: st.ptr, wrong: r.wrong, c: p.c }; st.ptr = (st.ptr + 1) % T.length; if (!st.ptr) st.ep++; };
      $('s1').onclick = () => { one(); shell.render(); };
      $('ep').onclick = () => { const T = train(); do one(); while (st.ptr); log(NAME, '한 바퀴', { ep: st.ep, err: errors(st.m, T) }); shell.render(); };
      $('end').onclick = () => {
        const T = train(); if (st.ptr) { do one(); while (st.ptr); }
        while (st.ep < 100 && errors(st.m, T)) { const r = epoch(st.m, T, st.lr); st.m = r.m; st.upd += r.errs; st.ep++; }
        st.last = null; log(NAME, '끝까지', { ep: st.ep, err: errors(st.m, T), w: st.m.w.map(r3), b: r3(st.m.b) }); shell.render();
      };
      $('fromMe').onclick = () => { st.m = { w: [...st.confirmed.m.w], b: st.confirmed.m.b }; st.ptr = 0; st.ep = 0; st.upd = 0; st.last = null; shell.render(); };
      $('lr').oninput = e => { st.lr = +e.target.value; save(); shell.render(); };
    }
    bindQuestions(log, NAME);
  },
  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const k = st.card, raw = { blink: 0.1, down: 0.5, jaw: 0.1 };
      raw[st.fx] = +dn(SET, st.fx, p[0]).toFixed(2); raw[st.fy] = +dn(SET, st.fy, p[1]).toFixed(2);
      st.data.push({ raw, c: CARDS[k].c, k, set: st.set }); save(); shell.render();
    }
    if (ph === 2 && !st.confirmed) {
      if (st.handles.length < 2) st.handles.push(p);
      else { const d = h => Math.hypot(h[0] - p[0], h[1] - p[1]); st.handles[d(st.handles[0]) < d(st.handles[1]) ? 0 : 1] = p; }
      shell.render();
    }
  },
  draw(g, ph) {
    g.axes(`${F[st.fx].name} (${F[st.fx].unit})`, `${F[st.fy].name} (${F[st.fy].unit})`);
    let m = null;
    if (ph === 2 && st.handles.length === 2) m = mineModel();
    if (ph === 3 && st.m) m = st.m;
    if (m) g.regions(q => (classify(m, q) ? 0 : 1) === 0 ? 0 : 1, 0.1);
    st.data.forEach(p => { const v = vec(p.raw); g.dot(v, COL[p.c], p.set === 'train' ? 6 : 7, p.set === 'test'); if ([1, 2].includes(p.k)) g.text(v, CARDS[p.k].icon, '#000', 6, -6, 11); });
    if (ph === 3 && st.confirmed) { const L = linePts(st.confirmed.m); if (L) g.line(L[0], L[1], '#86868b', 2, [6, 4]); }
    if (m) { const L = linePts(m); if (L) g.line(L[0], L[1], ph === 3 ? '#0066cc' : '#1d1d1f', 3); }
    if (ph === 2) st.handles.forEach(h => g.dot(h, '#1d1d1f', 9, true, 3));
    if (ph === 3 && st.last) { const p = train()[st.last.i]; if (p) g.dot(p.v, st.last.wrong ? '#000' : '#3d9a50', 14, true, 3); }
    const raw = shell.raw();
    if (raw && ph !== 4) {
      const v = vec(raw), c = m ? classify(m, v) : st.data.length ? null : null;
      g.dot(v, c === null ? '#1d1d1f' : COL[c], 16, true);
      g.text(v, c === null ? '지금 내 얼굴' : NAMES[c], c === null ? '#1d1d1f' : COL[c], 20, 4, 13);
    }
  },
  hint: ph => ph === 1 ? '얼굴 정면으로 · 🖱 클릭 = 점 추가' : ph === 3 ? '회색 점선 = 내 직선 · 파랑 = 기계' : '',
};

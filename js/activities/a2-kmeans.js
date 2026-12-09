// A2 단체사진 포즈 찾기: 정답 없이 비슷한 것끼리 묶기(k-평균) — 학습 요소 E1·E4
import { POSE_GROUP as SET, toVec as tv, denorm as dn } from '../core/features.js';
import { COLORS } from '../core/plot.js';
import { assign, update, wcss } from '../ml/kmeans.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { esc, gauss } from '../core/util.js';
import { shoot, poseCards, bar, chips, questions, bindQuestions, store, r3 } from '../core/collect.js';
import { fingerPicker } from '../core/gesture.js';
const kHand = fingerPicker(2, 5);

const NAME = 'A2 k-평균';
const F = SET.features;
// 단체사진 포즈 카드. 기계는 카드 이름을 모른다(점은 회색)
const CARDS = [
  { name: '만세', icon: '🙌', short: '두 팔 위로', how: '두 팔을 머리 위로 넓게 든다' },
  { name: '머리 하트', icon: '🫶', short: '팔로 하트', how: '두 팔을 머리 위로 올려 하트를 만든다' },
  { name: '브이', icon: '✌️', short: '얼굴 옆', how: '두 손으로 얼굴 옆에서 브이' },
  { name: '차렷', icon: '🧍', short: '팔 내림', how: '팔을 몸 옆에 붙인다' },
  { name: '기울이기', icon: '🤳', short: '옆으로 기울', how: '친구 쪽으로 몸을 기울인다' },
];
const TARGET = 6;

const st = { data: [], card: 0, fx: 'spread', fy: 'height', K: 3, mine: [], confirmed: null, C: null, L: null, phase: 'assign', it: 0, hist: [] };
const save = store('mtl.a2.pose', st, ['data', 'fx', 'fy', 'K']);
let shell = null;
const $ = id => document.getElementById(id);
const pts = () => st.data.map(p => tv(SET, p.raw, st.fx, st.fy));
const nearest = (q, C) => assign([q], C)[0];
const opts = sel => Object.entries(F).map(([k, f]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${f.name}</option>`).join('');
const f2 = v => v.toFixed(2);

function sample() {
  const M = [[3.2, 1.8, 0], [1.2, 1.9, 0], [1.0, 0.4, 0], [1.1, -1.5, 0], [1.3, -1.2, 18]];
  const S = [[0.4, 0.25, 5], [0.3, 0.25, 5], [0.3, 0.3, 6], [0.2, 0.2, 4], [0.35, 0.3, 6]];
  const out = []; M.forEach((m, k) => { for (let i = 0; i < 7; i++) out.push({ raw: { spread: +gauss(m[0], S[k][0]).toFixed(2), height: +gauss(m[1], S[k][1]).toFixed(2), tilt: Math.round(gauss(m[2], S[k][2]) * (Math.random() < 0.5 ? -1 : 1)) }, k }); });
  return out;
}

function startMachine(from) {
  const P = pts();
  st.C = from.map(c => [...c]); st.L = null; st.phase = 'assign'; st.it = 0; st.hist = [];
  log(NAME, '기계 시작', { from: st.C.map(c => c.map(r3)) });
  return P;
}
function stepMachine() {
  const P = pts();
  if (st.phase === 'assign') {
    const L = assign(P, st.C); const same = st.L && L.every((v, i) => v === st.L[i]);
    st.L = L; st.hist.push(wcss(P, L, st.C));
    if (same) { st.phase = 'done'; log(NAME, '수렴', { it: st.it, wcss: r3(st.hist.at(-1)) }); return; }
    st.phase = 'update';
  } else if (st.phase === 'update') { st.C = update(P, st.L, st.C); st.it++; st.phase = 'assign'; }
}
// 카드 × 군집 표(군집이 끝난 뒤에만 공개)
function crossTab() {
  const L = st.L; const K = st.C.length;
  const rows = CARDS.map((c, k) => { const cnt = Array(K).fill(0); st.data.forEach((p, i) => { if (p.k === k) cnt[L[i]]++; }); return { c, cnt }; }).filter(r => r.cnt.some(Boolean));
  return `<table class="mx"><tr><th>포즈＼군집</th>${st.C.map((_, j) => `<th><span class="tag" style="background:${COLORS[j]}">${j + 1}</span></th>`).join('')}</tr>
    ${rows.map(r => `<tr><th>${r.c.icon} ${esc(r.c.name)}</th>${r.cnt.map(v => `<td class="${v ? 'diag' : ''}">${v}</td>`).join('')}</tr>`).join('')}</table>`;
}

export default {
  name: NAME, set: SET,
  axes: () => [st.fx, st.fy],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2 && !st.gest,
  // ✋ 펼친 손가락 수 = 무리 수 k
  gesture(g, ph) {
    if (!st.gest || ph !== 2 || st.confirmed) return;
    const v = kHand.step(g, shell);
    if (v != null && v !== st.K) { st.K = v; st.mine = st.mine.slice(0, v); save(); log(NAME, 'k 변경(손가락)', v); shell.render(); }
  },
  canEnter(ph) {
    if (ph >= 2 && st.data.length < 10) return '② 점 10개 이상 필요';
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 확정 먼저';
    return null;
  },
  panel(ph) {
    if (ph === 0) return `<h2>k-평균 군집</h2>
      ${chips(['① 중심 k개', '② 가까운 중심에 배정', '③ 중심을 평균으로', '반복'])}
      <div class="big">정답 이름 없이 비슷한 포즈끼리 묶기</div>
      <p class="sub">기계는 ‘만세’라는 이름을 모른다</p>
      <div class="ask">❓ 하트와 만세를 같은 무리로 묶을까?</div>
      <div class="row"><button class="primary" id="go">포즈 모으기 →</button></div>`;
    if (ph === 1) {
      const n = k => st.data.filter(p => p.k === k).length;
      return `<h2>📸 단체사진 포즈</h2>
      <p class="sub">모둠원이 돌아가며 포즈</p>
      ${poseCards(CARDS, st.card, false)}
      <div class="row"><button class="primary" id="shoot">📸 3장</button><button id="one">📸 1장</button><button id="undo">↶</button></div>
      ${CARDS.map((c, k) => bar(`${c.icon} ${c.name}`, n(k), TARGET, '#86868b')).join('')}
      <div class="roles">🧍 포즈 · 📸 찍기 · 👀 확인</div>
      <details><summary>⚙ 특징 · 예시</summary>
        <div class="row">x <select id="fx">${opts(st.fx)}</select> y <select id="fy">${opts(st.fy)}</select></div>
        <div class="row"><button id="sample">예시 데이터</button><button id="clear">모두 지우기</button></div></details>`;
    }
    if (ph === 2) {
      const P = pts(), done = st.mine.length === st.K;
      const w = done ? wcss(P, assign(P, st.mine), st.mine) : null;
      return `<h2>중심 ${st.K}개 놓기</h2>
      <p class="sub">🤏 집기 · 🖱 클릭 → 무리 한가운데</p>
      <div class="row">k <input type="range" id="kS" min="2" max="5" value="${st.K}" ${st.confirmed ? 'disabled' : ''}><b class="kval">${st.K}</b><button id="kHand" class="${st.gest ? 'on' : ''}" ${st.confirmed ? 'disabled' : ''} title="펼친 손가락 수 = 무리 수 (0.7초 유지)">✋ k</button><button id="rp" ${st.confirmed ? 'disabled' : ''}>↺</button></div>
      <div class="count">${st.mine.length} / ${st.K}</div>
      ${done ? `<div class="acc">흩어짐 <b>${f2(w)}</b><small>점↔중심 거리² 합 · 작을수록 촘촘</small></div>` : ''}
      <div class="row"><button class="primary" id="confirm" ${done && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '✓ 확정함' : '확정'}</button>${st.confirmed ? '<button id="go">기계와 비교 →</button>' : ''}</div>`;
    }
    if (ph === 3) {
      const labels = { assign: '② 배정', update: '③ 평균으로', done: '멈춤' };
      const last = st.hist.at(-1);
      return `<h2>기계 k-평균</h2>
      <p class="sub">내 중심에서 출발</p>
      ${chips(['② 배정', '③ 평균으로'], st.phase === 'update' ? 1 : st.phase === 'done' ? 2 : 0)}
      <div class="row"><button class="primary" id="step" ${st.phase === 'done' ? 'disabled' : ''}>▶ ${labels[st.phase]}</button><button id="all">⏭ 끝까지</button><button id="fromMe">↺ 내 중심</button><button id="rand">🎲 무작위 시작</button></div>
      ${st.L ? `<div class="why">💡 ${st.phase === 'update' ? '점마다 가장 가까운 중심의 색으로 칠함' : st.phase === 'assign' ? '중심을 자기 색 점들의 평균 자리로 옮김' : '배정이 더 바뀌지 않아 멈춤'}</div>` : ''}
      <div class="acc">반복 <b>${st.it}</b><small>흩어짐 ${st.hist.map(f2).join(' → ') || '–'}</small></div>
      ${st.phase === 'done' ? `<div class="vs ${last < st.confirmed.w - 1e-9 ? '' : 'win'}"><div><small>내 중심</small><b class="kval">${f2(st.confirmed.w)}</b></div><div class="mid">→</div><div><small>기계</small><b class="kval">${f2(last)}</b></div></div>
        <h3>포즈 이름 공개</h3>${crossTab()}
        <div class="ask">🤔 🎲 여러 번 → 결과가 늘 같을까?</div>
        <div class="row"><button id="go">정리 →</button></div>` : ''}`;
    }
    return `<h2>정리</h2>${questions(['기계가 만든 무리와 포즈 이름이 어긋난 곳은? 왜?', '시작 중심을 바꾸면 결과가 달라졌나?', 'k를 정하는 것은 누구인가? 몇이 알맞을까?'])}`;
  },
  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 1) {
      document.querySelectorAll('button.cls').forEach(b => b.onclick = () => { st.card = +b.dataset.c; shell.render(); });
      const cap = n => shoot(shell, n, raw => { st.data.push({ raw, k: st.card }); log(NAME, '포즈 데이터', { k: st.card, ...raw }); }, '몸이 안 보임').then(() => { save(); shell.render(); });
      $('shoot').onclick = () => cap(3); $('one').onclick = () => cap(1);
      $('undo').onclick = () => { st.data.pop(); save(); shell.render(); };
      $('sample').onclick = () => { st.data = sample(); save(); shell.render(); };
      $('clear').onclick = () => { if (confirm('모은 점을 모두 지울까요?')) { st.data = []; save(); shell.render(); } };
      $('fx').onchange = e => { st.fx = e.target.value; st.mine = []; st.confirmed = null; save(); shell.render(); };
      $('fy').onchange = e => { st.fy = e.target.value; st.mine = []; st.confirmed = null; save(); shell.render(); };
    }
    if (ph === 2) {
      $('kS').oninput = e => { st.K = +e.target.value; st.mine = st.mine.slice(0, st.K); save(); shell.render(); };
      $('kHand').onclick = () => { st.gest = !st.gest; kHand.reset(st.K); shell.render(); };
      $('rp').onclick = () => { st.mine = []; shell.render(); };
      $('confirm').onclick = () => {
        const P = pts(); const w = wcss(P, assign(P, st.mine), st.mine);
        st.confirmed = { C: st.mine.map(c => [...c]), w }; startMachine(st.mine);
        log(NAME, '내 중심 확정', { K: st.K, C: st.mine.map(c => c.map(r3)), wcss: r3(w) }); shell.render();
      };
    }
    if (ph === 3) {
      if (!st.C) startMachine(st.confirmed.C);
      $('step').onclick = () => { stepMachine(); shell.render(); };
      $('all').onclick = () => { for (let i = 0; i < 200 && st.phase !== 'done'; i++) stepMachine(); shell.render(); };
      $('fromMe').onclick = () => { startMachine(st.confirmed.C); shell.render(); };
      $('rand').onclick = () => { const P = pts(); const C = [...P].sort(() => Math.random() - 0.5).slice(0, st.K); startMachine(C); shell.render(); };
    }
    bindQuestions(log, NAME);
  },
  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const raw = { spread: +dn(SET, 'spread', 0.3).toFixed(2), height: 0, tilt: 0 };
      raw[st.fx] = +dn(SET, st.fx, p[0]).toFixed(2); raw[st.fy] = +dn(SET, st.fy, p[1]).toFixed(2);
      st.data.push({ raw, k: st.card }); save(); shell.render();
    }
    if (ph === 2 && !st.confirmed) {
      if (st.mine.length < st.K) st.mine.push(p);
      else { let j = 0; st.mine.forEach((c, i) => { if (Math.hypot(c[0] - p[0], c[1] - p[1]) < Math.hypot(st.mine[j][0] - p[0], st.mine[j][1] - p[1])) j = i; }); st.mine[j] = p; }
      shell.render();
    }
  },
  draw(g, ph) {
    g.axes(`${F[st.fx].name} (${F[st.fx].unit})`, `${F[st.fy].name} (${F[st.fy].unit})`);
    const P = pts();
    let C = null, L = null;
    if (ph === 2 && st.mine.length) { C = st.mine; L = st.mine.length === st.K ? assign(P, C) : null; }
    if (ph === 3 && st.C) { C = st.C; L = st.L; }
    if (C && L) g.regions(q => nearest(q, C), 0.08);
    P.forEach((v, i) => {
      g.dot(v, L ? COLORS[L[i]] : '#86868b', 6);
      if (ph === 1) g.text(v, CARDS[st.data[i].k].icon, '#000', 6, -6, 11);
      if (L && C && ph === 3 && st.phase === 'update') g.line(v, C[L[i]], 'rgba(0,0,0,.12)', 1);
    });
    if (C) C.forEach((c, j) => { g.dot(c, '#1d1d1f', 12, true, 3); g.text(c, `✚${j + 1}`, COLORS[j], -8, 5, 15); });
    if (ph === 3 && st.confirmed) st.confirmed.C.forEach(c => g.dot(c, '#86868b', 8, true, 1.5));
    const raw = shell.raw();
    if (raw && ph === 1) { const v = tv(SET, raw, st.fx, st.fy); g.dot(v, '#1d1d1f', 16, true); g.text(v, '지금 내 포즈', '#1d1d1f', 20, 4, 13); }
  },
  hint: ph => ph === 1 ? '전신이 보이게 한 걸음 뒤로 · 🖱 클릭 = 점 추가' : ph === 3 ? '회색 ○ = 내가 놓은 중심' : '',
};

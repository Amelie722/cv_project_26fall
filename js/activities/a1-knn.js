// A1 내가 kNN — 학습 요소 E2·E3·E4·E6 (계획서 3절 매트릭스, 5.6절 재설계안: 얼굴 표정)
import { FACE as SET, toVec as tv, denorm as dn } from '../core/features.js';
const FEATURES = SET.features;
const toVec = (raw, fx, fy) => tv(SET, raw, fx, fy);
const denorm = (k, t) => dn(SET, k, t);
import { COLORS } from '../core/plot.js';
import { knnSteps, evaluate, predict } from '../ml/knn.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { esc, sleep, gauss } from '../core/util.js';
import { fingerPicker } from '../core/gesture.js';
const kHand = fingerPicker(1, 5);

const NAME = 'A1 kNN';
const STORE = 'mtl.a1.face';
const TARGET = 10;   // 반마다 모을 학습용 점 개수

// 상황 카드(계획서 5.6절): 영상통화 이모지 추천 AI. 반끼리 일부 겹치게 고른 표정
const CARD = {
  title: '영상통화 이모지 추천 AI',
  who: '영상통화 중 내 표정을 읽어 알맞은 이모지를 화면에 띄우는 AI를 우리 모둠 얼굴 데이터로 학습시킨다.',
  poses: [
    { name: '놀람', icon: '😮', short: '입 ○ 눈썹 ↑', how: '눈썹을 올리고 입을 벌린다', expect: '오른쪽 위' },
    { name: '하품', icon: '🥱', short: '입 크게 ○', how: '입을 크게 벌리고 눈썹은 그대로', expect: '오른쪽 아래' },
    { name: '무표정', icon: '😐', short: '그대로', how: '아무 표정 없이 화면을 본다', expect: '왼쪽 아래' },
    { name: '말하기', icon: '🗣', short: '입 조금', how: '"아에이오우"를 말하는 중에 찍는다', expect: '왼쪽 아래와 가운데 사이' },
  ],
  tricky: '입을 반쯤 벌리고 눈썹을 살짝 올린 표정',
};

const st = {
  names: CARD.poses.map(p => p.name),
  data: [],            // { raw: {spread,height,bend}, c, set: 'train'|'test' }
  fx: 'jaw', fy: 'brow',
  curCls: 0, curSet: 'train',
  K: 3,
  query: null,         // { v: [x,y], src }
  picks: [],           // 학생이 고른 이웃(학습용 점 번호)
  confirmed: null,     // 확정한 내 판단 { picks, cls }
  step: 0,             // ④ 단계 공개: 0 아직, 1 거리, 2 이웃 k개, 3 다수결
  regions: false,
  fool: null,          // 기계 속이기 결과
};
Object.assign(st, JSON.parse(localStorage.getItem(STORE) || '{}'));
const save = () => localStorage.setItem(STORE, JSON.stringify({ names: st.names, data: st.data, fx: st.fx, fy: st.fy, K: st.K }));

let shell = null;
const $ = id => document.getElementById(id);
const nC = () => st.names.length;
const vec = p => toVec(p.raw, st.fx, st.fy);
const train = () => st.data.filter(p => p.set === 'train').map(p => ({ v: vec(p), c: p.c }));
const test = () => st.data.filter(p => p.set === 'test').map(p => ({ v: vec(p), c: p.c }));
const fname = k => FEATURES[k].name;
const clsTag = c => `<span class="tag" style="background:${COLORS[c]}">${esc(st.names[c])}</span>`;

function newQuery(kind = 'random') {
  if (kind === 'tricky') {
    // 서로 다른 두 반의 평균 사이(경계 근처)
    const T = train(); const means = st.names.map((_, c) => { const pts = T.filter(p => p.c === c); return pts.length ? [avg(pts, 0), avg(pts, 1)] : null; }).filter(Boolean);
    if (means.length >= 2) {
      const [a, b] = shuffle(means).slice(0, 2); const t = 0.4 + Math.random() * 0.2;
      st.query = { v: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], src: '애매한 점' };
    } else kind = 'random';
  }
  if (kind === 'random') st.query = { v: [0.1 + Math.random() * 0.8, 0.1 + Math.random() * 0.8], src: '무작위 점' };
  st.picks = []; st.confirmed = null; st.step = 0; st.regions = false;
  log(NAME, '문제', { src: st.query.src, v: st.query.v.map(r3) });
}
const avg = (pts, i) => pts.reduce((s, p) => s + p.v[i], 0) / pts.length;
const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const r3 = v => Math.round(v * 1000) / 1000;

function sample() {
  // 반마다 평균과 퍼짐을 다르게 해 일부 겹치게 만든 예시
  const M = [
    { jaw: [0.45, 0.15], brow: [0.6, 0.15], smile: [0.1, 0.08], blink: [0.05, 0.05] },
    { jaw: [0.7, 0.15], brow: [0.25, 0.15], smile: [0.05, 0.05], blink: [0.45, 0.2] },
    { jaw: [0.05, 0.04], brow: [0.12, 0.08], smile: [0.1, 0.08], blink: [0.08, 0.06] },
    { jaw: [0.22, 0.1], brow: [0.2, 0.12], smile: [0.15, 0.1], blink: [0.08, 0.06] },
  ];
  const c01 = v => +Math.min(1, Math.max(0, v)).toFixed(2);
  const out = [];
  M.forEach((m, c) => {
    for (let i = 0; i < 11; i++) out.push({ raw: Object.fromEntries(Object.entries(m).map(([k, [mu, sd]]) => [k, c01(gauss(mu, sd))])), c, set: i < 8 ? 'train' : 'test' });
  });
  return out;
}

async function shoot(n) {
  if (shell.countdown) return;
  if (!shell.cameraOn()) { shell.flash('📷 카메라 켜기 · 🖱 클릭으로도 가능'); return; }
  await shell.count(3);
  let got = 0;
  for (let i = 0; i < n; i++) {
    shell.countdown = '📸';
    const raw = shell.raw();
    if (raw) { st.data.push({ raw, c: st.curCls, set: st.curSet }); got++; log(NAME, '얼굴 데이터', { c: st.curCls, set: st.curSet, ...raw }); }
    await sleep(400);
  }
  shell.countdown = got ? null : '얼굴이 안 보임';
  if (!got) setTimeout(() => { shell.countdown = null; }, 1200);
  save(); shell.render();
}

function machine() { return st.query ? knnSteps(train(), st.query.v, st.K) : null; }

function evalPanel() {
  const T = train(), S = test();
  if (!S.length) return `<p class="sub">시험 점 없음 → ②에서 ○ 시험 촬영</p>`;
  const e = evaluate(T, S, st.K, nC());
  const ks = [1, 3, 5, 7, 9].filter(k => k <= T.length);
  const byK = ks.map(k => `<td class="${k === st.K ? 'on' : ''}">${Math.round(evaluate(T, S, k, nC()).acc * 100)}%</td>`).join('');
  const keys = Object.keys(FEATURES), pairs = [];
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) pairs.push([keys[i], keys[j]]);
  const byPair = pairs.map(([a, b]) => {
    const tr = st.data.filter(p => p.set === 'train').map(p => ({ v: toVec(p.raw, a, b), c: p.c }));
    const te = st.data.filter(p => p.set === 'test').map(p => ({ v: toVec(p.raw, a, b), c: p.c }));
    const on = (a === st.fx && b === st.fy) || (a === st.fy && b === st.fx);
    return `<tr class="${on ? 'on' : ''}"><td>${fname(a)} + ${fname(b)}</td><td>${Math.round(evaluate(tr, te, st.K, nC()).acc * 100)}%</td></tr>`;
  }).join('');
  return `<div class="acc">정확도 <b>${Math.round(e.acc * 100)}%</b><small>${e.correct}/${e.total} · ✕ = 틀림</small></div>
    <table class="mx"><tr><th>정답＼AI</th>${st.names.map((_, c) => `<th>${clsTag(c)}</th>`).join('')}</tr>
    ${e.matrix.map((row, c) => `<tr><th>${clsTag(c)}</th>${row.map((v, j) => `<td class="${c === j ? 'diag' : v ? 'bad' : ''}">${v}</td>`).join('')}</tr>`).join('')}</table>
    <table class="mx"><tr><th>k</th>${ks.map(k => `<th>${k}</th>`).join('')}</tr><tr><th>정확도</th>${byK}</tr></table>
    <table class="mx"><tr><th>특징 쌍</th><th>정확도</th></tr>${byPair}</table>`;
}

export default {
  name: NAME,
  set: SET,
  axes: () => [st.fx, st.fy],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2 && !st.gest,
  // ✋ 펼친 손가락 수 = k (③ 확정 전, ④ 마지막 단계). 그래프 위에 매 프레임
  gesture(g, ph) {
    if (!st.gest || !((ph === 2 && !st.confirmed) || (ph === 3 && st.step >= 3))) return;
    const v = kHand.step(g, shell);
    if (v != null && v !== st.K) { st.K = v; st.picks = st.picks.slice(0, v); save(); log(NAME, 'k 변경(손가락)', v); shell.render(); }
  },

  canEnter(ph) {
    const T = train();
    if (ph >= 2 && (T.length < st.K || new Set(T.map(p => p.c)).size < 2)) return `② 학습 점 ${st.K}개 이상 필요`;
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 확정 먼저';
    return null;
  },

  panel(ph) {
    const chips = arr => `<div class="flow">${arr.map((t, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="chip">${t}</span>`).join('')}</div>`;
    if (ph === 0) return `<h2>kNN 분류</h2>
      ${chips(['① 거리 재기', '② 가까운 k개', '③ 다수결'])}
      <div class="big">새 점 = 가까운 이웃 <b>k개</b> 중 많은 반</div>
      <p class="sub">동점이면 더 가까운 이웃의 반</p>
      <div class="ask">❓ k = 1이면?</div>
      <div class="row"><button class="primary" id="go">데이터 모으기 →</button></div>`;

    if (ph === 1) {
      const cnt = (c, set) => st.data.filter(p => p.c === c && p.set === set).length;
      return `<h2>📹 ${CARD.title}</h2>
      <p class="sub" title="${esc(CARD.who)}">표정 → 이모지 AI 만들기</p>
      <div class="poses">${CARD.poses.map((p, c) => `<button class="pose cls ${st.curCls === c ? 'on' : ''}" data-c="${c}" style="--c:${COLORS[c]}" title="${esc(p.how)} · 예상 위치: ${esc(p.expect)}"><span class="ico">${p.icon}</span><b>${esc(st.names[c])}</b><small>${p.short}</small></button>`).join('')}</div>
      <div class="seg"><button class="set ${st.curSet === 'train' ? 'on' : ''}" data-s="train">● 학습</button><button class="set ${st.curSet === 'test' ? 'on' : ''}" data-s="test">○ 시험</button></div>
      <div class="row"><button class="primary" id="shoot">📸 5장</button><button id="one">📸 1장</button><button id="undo">↶</button></div>
      ${st.names.map((n, c) => `<div class="bar"><span>${esc(n)}</span><i style="width:${Math.min(100, cnt(c, 'train') / TARGET * 100)}%;background:${COLORS[c]}"></i><em>${cnt(c, 'train')}/${TARGET} · 시험 ${cnt(c, 'test')}</em></div>`).join('')}
      <div class="roles">🙂 표정 · 📸 찍기 · 👀 확인</div>
      <div class="ask">🤔 ${CARD.tricky} → 시험용 1~2장</div>
      <details><summary>⚙ 특징 · 예시</summary>
        <div class="row">x <select id="fx">${opts(st.fx)}</select> y <select id="fy">${opts(st.fy)}</select></div>
        <div class="row"><button id="sample">예시 데이터</button><button id="clear">모두 지우기</button></div>
      </details>`;
    }

    if (ph === 2) {
      const T = train();
      const myVotes = st.names.map((_, c) => st.picks.filter(i => T[i].c === c).length);
      const done = st.picks.length >= st.K;
      return `<h2>★의 이웃 ${st.K}개 고르기</h2>
      <p class="sub">🤏 집기 · 🖱 클릭</p>
      <div class="seg"><button id="qR">🎲 무작위</button><button id="qT">🤔 애매한 점</button><button id="qMe">🙂 내 표정</button></div>
      <div class="row">k <input type="range" id="kS" min="1" max="9" value="${st.K}" ${st.confirmed ? 'disabled' : ''}><b class="kval">${st.K}</b><button id="kHand" class="${st.gest ? 'on' : ''}" ${st.confirmed ? 'disabled' : ''} title="펼친 손가락 수 = k (0.7초 유지)">✋ k</button><button id="rp" ${st.confirmed ? 'disabled' : ''}>↺</button></div>
      <div class="count">${st.picks.length} / ${st.K}</div>
      <div class="votes">${st.names.map((n, c) => `<span>${clsTag(c)} ${myVotes[c]}</span>`).join('')}</div>
      ${done ? `<div class="big">내 판정 ${clsTag(tieBreak(myVotes, T))}</div>` : ''}
      <div class="row"><button class="primary" id="confirm" ${done && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '✓ 확정함' : '확정'}</button>${st.confirmed ? '<button id="go">기계와 비교 →</button>' : ''}</div>`;
    }

    if (ph === 3) {
      const m = machine();
      const names = ['거리', `이웃 ${st.K}개`, '다수결'];
      const stepper = `<div class="flow">${names.map((t, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="chip ${st.step > i ? 'on' : ''}">${i + 1} ${t}</span>`).join('')}</div>`;
      let res = '';
      if (m && st.step >= 2) res += `<p class="sub">거리 ${m.nn.map(n => n.d.toFixed(2)).join(' · ')}</p>`;
      if (m && st.step >= 3) {
        res += `<div class="votes">${Object.entries(m.votes).map(([c, v]) => `<span>${clsTag(+c)} ${v}</span>`).join('')}</div>`;
        if (st.confirmed) {
          const overlap = st.confirmed.picks.filter(i => m.nn.some(n => n.i === i)).length;
          res += `<div class="vs"><div><small>나</small>${clsTag(st.confirmed.cls)}</div><div class="mid">${st.confirmed.cls === m.cls ? '=' : '≠'}</div><div><small>기계</small>${clsTag(m.cls)}</div></div><p class="sub">겹친 이웃 ${overlap}/${st.K}</p>`;
          res += `<div class="why">💡 기계: ★에서 가장 가까운 ${st.K}개 중 ${st.names[m.cls]} ${m.votes[m.cls]}표${m.tied.length > 1 ? ' (동점 → 더 가까운 이웃)' : ''}</div>`;
        }
      }
      return `<h2>기계 kNN과 비교</h2>
      ${stepper}
      <div class="row"><button class="primary" id="step" ${st.step >= 3 ? 'disabled' : ''}>▶ 한 단계</button><button id="all">⏭ 끝까지</button><button id="reset">↺</button></div>
      ${res}
      ${st.step >= 3 ? `<div class="row">k <input type="range" id="kS" min="1" max="9" value="${st.K}"><b class="kval">${st.K}</b><button id="kHand" class="${st.gest ? 'on' : ''}" title="펼친 손가락 수 = k (0.7초 유지)">✋ k</button> <label><input type="checkbox" id="reg" ${st.regions ? 'checked' : ''}> 영역</label></div>
        ${evalPanel()}
        <h3>😈 기계 속이기</h3>
        <div class="poses">${CARD.poses.map((p, c) => `<button class="pose fool" data-c="${c}" style="--c:${COLORS[c]}"><span class="ico">${p.icon}</span><b>${esc(st.names[c])}</b><small>3초 뒤</small></button>`).join('')}</div>
        ${st.fool ? `<div class="vs ${st.fool.ok ? 'win' : ''}"><div><small>의도</small>${clsTag(st.fool.c)}</div><div class="mid">${st.fool.ok ? '≠' : '='}</div><div><small>기계</small>${clsTag(st.fool.pred)}</div></div><p class="sub">${st.fool.ok ? '속였다! 왜일까?' : '기계가 맞힘'}</p>` : ''}
        <div class="row"><button id="next">새 문제</button><button id="go">정리 →</button></div>` : ''}`;
    }

    return `<h2>정리</h2>
      ${['나와 기계의 이웃이 다른 이유?', 'k = 1, 3, 9 → 무엇이 달라졌나?', '입 벌림 하나로 놀람과 하품을 가를 수 있을까?', '실제 영상통화에 쓰려면 더 모을 데이터는?']
        .map((q, i) => `<p class="q"><b>Q${i + 1}</b> ${q}</p><textarea data-q="${i}" placeholder="내 말로"></textarea>`).join('')}
      <div class="row"><button class="primary" id="saveRef">저장</button></div>`;
  },

  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 1) {
      document.querySelectorAll('button.cls').forEach(b => b.onclick = () => { st.curCls = +b.dataset.c; shell.render(); });
      document.querySelectorAll('button.set').forEach(b => b.onclick = () => { st.curSet = b.dataset.s; shell.render(); });
      $('shoot').onclick = () => shoot(5);
      $('one').onclick = () => shoot(1);
      $('undo').onclick = () => { st.data.pop(); save(); shell.render(); };
      $('sample').onclick = () => { st.data = sample(); save(); log(NAME, '예시 데이터', st.data.length); shell.render(); };
      $('clear').onclick = () => { if (confirm('모은 점을 모두 지울까요?')) { st.data = []; st.query = null; save(); shell.render(); } };
      $('fx').onchange = e => { st.fx = e.target.value; save(); log(NAME, '특징 변경', [st.fx, st.fy]); shell.render(); };
      $('fy').onchange = e => { st.fy = e.target.value; save(); log(NAME, '특징 변경', [st.fx, st.fy]); shell.render(); };
    }
    if (ph === 2) {
      if (!st.query) newQuery();
      $('qR').onclick = () => { newQuery('random'); shell.render(); };
      $('qT').onclick = () => { newQuery('tricky'); shell.render(); };
      $('qMe').onclick = async () => {
        if (!shell.cameraOn()) return shell.flash('📷 카메라 켜기');
        await shell.count(3); const raw = shell.raw();
        if (!raw) return shell.flash('얼굴이 안 보임');
        st.query = { v: toVec(raw, st.fx, st.fy), src: '내 표정' }; st.picks = []; st.confirmed = null; st.step = 0;
        log(NAME, '문제', { src: '내 표정', ...raw }); shell.render();
      };
      $('kS').oninput = e => { st.K = +e.target.value; st.picks = st.picks.slice(0, st.K); save(); log(NAME, 'k 변경', st.K); shell.render(); };
      $('kHand').onclick = () => { st.gest = !st.gest; kHand.reset(st.K); shell.render(); };
      $('rp').onclick = () => { st.picks = []; shell.render(); };
      $('confirm').onclick = () => {
        const T = train(); const myVotes = st.names.map((_, c) => st.picks.filter(i => T[i].c === c).length);
        st.confirmed = { picks: [...st.picks], cls: tieBreak(myVotes, T) };
        const m = machine();
        log(NAME, '내 판단 확정', { K: st.K, query: st.query.v.map(r3), myPicks: st.picks, machinePicks: m.nn.map(n => n.i), myCls: st.confirmed.cls, machineCls: m.cls });
        shell.render();
      };
    }
    if (ph === 3) {
      $('step').onclick = () => { st.step = Math.min(3, st.step + 1); log(NAME, '과정 공개', st.step); shell.render(); };
      $('all').onclick = () => { st.step = 3; log(NAME, '과정 공개', 3); shell.render(); };
      $('reset').onclick = () => { st.step = 0; shell.render(); };
      if ($('kS')) $('kS').oninput = e => { st.K = +e.target.value; save(); log(NAME, 'k 변경', st.K); shell.render(); };
      if ($('kHand')) $('kHand').onclick = () => { st.gest = !st.gest; kHand.reset(st.K); shell.render(); };
      if ($('reg')) $('reg').onchange = e => { st.regions = e.target.checked; };
      document.querySelectorAll('button.fool').forEach(b => b.onclick = async () => {
        if (!shell.cameraOn()) return shell.flash('📷 카메라 켜기');
        const c = +b.dataset.c; await shell.count(3); const raw = shell.raw();
        if (!raw) return shell.flash('얼굴이 안 보임');
        const pred = predict(train(), toVec(raw, st.fx, st.fy), st.K);
        st.fool = { c, pred, ok: pred !== c, v: toVec(raw, st.fx, st.fy) };
        log(NAME, '기계 속이기', { intent: c, pred, ...raw }); shell.render();
      });
      if ($('next')) $('next').onclick = () => { newQuery(); shell.setPhase(2); };
    }
    if (ph === 4) $('saveRef').onclick = () => {
      document.querySelectorAll('textarea[data-q]').forEach(t => log(NAME, '정리답', { q: +t.dataset.q, a: t.value }));
      $('saveRef').textContent = '✓ 저장함';
    };
  },

  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const raw = Object.fromEntries(Object.keys(FEATURES).map(k => [k, +denorm(k, 0.05 + Math.random() * 0.3).toFixed(2)]));
      raw[st.fx] = +denorm(st.fx, p[0]).toFixed(2); raw[st.fy] = +denorm(st.fy, p[1]).toFixed(2);
      st.data.push({ raw, c: st.curCls, set: st.curSet }); save();
      log(NAME, '점 추가(마우스)', { c: st.curCls, set: st.curSet, ...raw }); shell.render();
    }
    if (ph === 2 && !st.confirmed && st.picks.length < st.K) {
      const T = train(); let best = -1, bd = 0.045;
      T.forEach((q, i) => { const d = Math.hypot(q.v[0] - p[0], q.v[1] - p[1]); if (d < bd && !st.picks.includes(i)) { bd = d; best = i; } });
      if (best >= 0) { st.picks.push(best); shell.render(); }
    }
  },

  draw(g, ph) {
    g.axes(`${fname(st.fx)} (${FEATURES[st.fx].unit})`, `${fname(st.fy)} (${FEATURES[st.fy].unit})`);
    const T = train(), m = ph === 3 ? machine() : null;
    if (ph === 3 && st.step >= 3 && st.regions && T.length) g.regions(q => predict(T, q, st.K));
    if (m && st.step >= 1) T.forEach(p => g.line(st.query.v, p.v, 'rgba(0,0,0,.12)', 1, [3, 4]));
    if (m && st.step >= 2) m.nn.forEach(n => g.line(st.query.v, T[n.i].v, '#3d9a50', 2));
    // 학습용 ●, 시험용 ○
    st.data.forEach(p => g.dot(vec(p), COLORS[p.c], p.set === 'train' ? 6 : 7, p.set === 'test'));
    if (ph === 3 && st.step >= 3) {
      const S = test(); const e = evaluate(T, S, st.K, nC());
      S.forEach((p, i) => { if (!e.results[i].ok) g.text(p.v, '✕', '#000', -5, 5, 14); });
    }
    if (ph === 1) {
      const raw = shell.raw();
      if (raw) { const v = toVec(raw, st.fx, st.fy); g.dot(v, COLORS[st.curCls], 16, true); g.dot(v, COLORS[st.curCls], 3); g.text(v, '지금 내 표정', COLORS[st.curCls], 20, 4, 13); }
    }
    if ((ph === 2 || ph === 3) && st.query) {
      const picks = ph === 2 ? st.picks : st.confirmed?.picks || [];
      picks.forEach((i, n) => { if (T[i]) { g.dot(T[i].v, '#111', 10, true, 2); g.text(T[i].v, String(n + 1), '#111', 9, -9); } });
      if (m && st.step >= 2) m.nn.forEach(n => { g.dot(T[n.i].v, '#3d9a50', 14, true, 3); g.text(T[n.i].v, n.d.toFixed(2), '#3d9a50', 10, 16); });
      g.star(st.query.v, m && st.step >= 3 ? COLORS[m.cls] : '#111');
    }
    if (ph === 3 && st.fool) { g.dot(st.fool.v, COLORS[st.fool.pred], 18, true, 3); g.text(st.fool.v, '속이려 한 표정', '#111', 20, 4, 12); }
  },

  hint(ph) {
    if (ph === 1) return '얼굴 정면으로 · 🖱 클릭 = 점 추가';
    return '';
  },
};

// 학생 다수결에도 기계와 같은 동점 규칙(더 가까운 이웃의 반)을 쓴다
function tieBreak(votes, T) {
  const max = Math.max(...votes); const tied = votes.map((v, c) => (v === max ? c : -1)).filter(c => c >= 0);
  if (tied.length === 1) return tied[0];
  const d = i => Math.hypot(T[i].v[0] - st.query.v[0], T[i].v[1] - st.query.v[1]);
  const first = [...st.picks].sort((a, b) => d(a) - d(b)).find(i => tied.includes(T[i].c));
  return T[first].c;
}
function opts(sel) { return Object.entries(FEATURES).map(([k, f]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${f.name}</option>`).join(''); }

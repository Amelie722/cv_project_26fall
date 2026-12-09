// A1 내가 kNN — 학습 요소 E2·E3·E4·E6 (계획서 3절 매트릭스, 5.1·5.5절)
import { FEATURES, toVec, denorm } from '../core/features.js';
import { COLORS } from '../core/plot.js';
import { knnSteps, evaluate, predict } from '../ml/knn.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { esc, sleep, gauss } from '../core/util.js';

const NAME = 'A1 kNN';
const STORE = 'mtl.a1';
const TARGET = 10;   // 반마다 모을 학습용 점 개수

// 상황 카드(계획서 5.5절): 체육대회 심판 보조 AI
const CARD = {
  title: '체육대회 심판 보조 AI',
  who: '반 대항 체육대회에서 심판의 수신호를 카메라가 읽어 전광판에 자동으로 띄우려 한다. 우리 모둠이 그 판정 AI를 학습시킨다.',
  poses: [
    { name: '터치다운', how: '두 팔을 머리 위로 곧게 올려 모은다', expect: '그래프 위쪽, 왼쪽' },
    { name: '세이프', how: '두 팔을 어깨 높이에서 옆으로 쭉 편다', expect: '그래프 가운데 높이, 오른쪽' },
    { name: '대기', how: '두 팔을 몸 옆으로 내린다', expect: '그래프 아래쪽, 왼쪽' },
  ],
  tricky: '팔을 45도로 비스듬히 든 자세',
};

const st = {
  names: CARD.poses.map(p => p.name),
  data: [],            // { raw: {spread,height,bend}, c, set: 'train'|'test' }
  fx: 'spread', fy: 'height',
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
  const M = [{ spread: 0.8, height: 2.0, bend: 20 }, { spread: 3.8, height: 0.0, bend: 10 }, { spread: 1.2, height: -1.8, bend: 15 }];
  const out = [];
  M.forEach((m, c) => {
    for (let i = 0; i < 11; i++) {
      out.push({ raw: { spread: +gauss(m.spread, 0.7).toFixed(2), height: +gauss(m.height, 0.6).toFixed(2), bend: Math.round(gauss(m.bend, 12)) }, c, set: i < 8 ? 'train' : 'test' });
    }
  });
  return out;
}

async function shoot(n) {
  if (shell.countdown) return;
  if (!shell.cameraOn()) { shell.flash('카메라를 켜야 몸으로 찍을 수 있다. 마우스로는 그래프를 클릭.'); return; }
  await shell.count(3);
  let got = 0;
  for (let i = 0; i < n; i++) {
    shell.countdown = '📸';
    const raw = shell.raw();
    if (raw) { st.data.push({ raw: { spread: raw.spread, height: raw.height, bend: raw.bend }, c: st.curCls, set: st.curSet }); got++; log(NAME, '몸 데이터', { c: st.curCls, set: st.curSet, ...raw }); }
    await sleep(400);
  }
  shell.countdown = got ? null : '몸이 안 보임';
  if (!got) setTimeout(() => { shell.countdown = null; }, 1200);
  save(); shell.render();
}

function machine() { return st.query ? knnSteps(train(), st.query.v, st.K) : null; }

function evalPanel() {
  const T = train(), S = test();
  if (!S.length) return `<p class="hint">시험용 점이 없다. ②에서 '시험용'으로 친구가 자세를 찍으면 정확도를 잴 수 있다.</p>`;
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
  return `<h3>시험 데이터로 평가 (k = ${st.K})</h3>
    <p>정확도 <b>${Math.round(e.acc * 100)}%</b> (${e.correct}/${e.total}). 그래프에서 ✕ 표시가 틀린 시험 점.</p>
    <table class="mx"><tr><th>정답＼예측</th>${st.names.map((_, c) => `<th>${clsTag(c)}</th>`).join('')}</tr>
    ${e.matrix.map((row, c) => `<tr><th>${clsTag(c)}</th>${row.map((v, j) => `<td class="${c === j ? 'diag' : v ? 'bad' : ''}">${v}</td>`).join('')}</tr>`).join('')}</table>
    <table class="mx"><tr><th>k</th>${ks.map(k => `<th>${k}</th>`).join('')}</tr><tr><th>정확도</th>${byK}</tr></table>
    <table class="mx"><tr><th>특징 쌍</th><th>정확도</th></tr>${byPair}</table>`;
}

export default {
  name: NAME,
  axes: () => [st.fx, st.fy],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2,

  canEnter(ph) {
    const T = train();
    if (ph >= 2 && (T.length < st.K || new Set(T.map(p => p.c)).size < 2)) return `②에서 학습용 점을 두 반 이상, ${st.K}개 이상 모아야 한다.`;
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③에서 내 판단을 확정해야 ④가 열린다.';
    return null;
  },

  panel(ph) {
    if (ph === 0) return `<h2>① 개념: k-최근접 이웃(kNN)</h2>
      <p>새 자세가 어느 반인지 모를 때, 모아 둔 자세 가운데 <b>가장 가까운 k개</b>를 찾고, 그 k개가 가장 많이 속한 반으로 정한다.</p>
      <ol><li>거리 재기: 새 점에서 모든 점까지 직선 거리를 잰다.</li><li>이웃 고르기: 거리가 짧은 순서로 k개를 고른다.</li><li>다수결: k개 중 가장 많은 반으로 판정한다. 표가 같으면 더 가까운 이웃의 반으로 정한다.</li></ol>
      <p>오늘의 상황: <b>${CARD.title}</b>. 심판 수신호 ${st.names.length}가지를 구분하는 AI를 몸으로 만든다.</p>
      <div class="ask">미리 생각하기: k를 1로 하면 어떤 일이 생길까?</div>
      <div class="row"><button class="primary" id="go">② 데이터 모으기로</button></div>`;

    if (ph === 1) {
      const cnt = (c, set) => st.data.filter(p => p.c === c && p.set === set).length;
      return `<h2>② 몸으로 데이터 모으기</h2>
      <div class="scenario"><b>상황 카드 · ${CARD.title}</b><p>${CARD.who}</p>
        <table class="poses">${CARD.poses.map((p, c) => `<tr><td>${clsTag(c)}</td><td>${p.how}<br><small>점이 갈 곳 예상: ${p.expect}</small></td></tr>`).join('')}</table>
        <p class="hint">역할: 자세 취하는 사람 · 찍기 버튼 누르는 사람 · 점이 예상한 곳에 찍혔는지 확인하는 사람</p></div>
      <div class="row">반: ${st.names.map((n, c) => `<button class="cls ${st.curCls === c ? 'on' : ''}" data-c="${c}" style="--c:${COLORS[c]}">${esc(n)}</button>`).join('')}</div>
      <div class="row">용도: <button class="set ${st.curSet === 'train' ? 'on' : ''}" data-s="train">학습용 ●</button><button class="set ${st.curSet === 'test' ? 'on' : ''}" data-s="test">시험용 ○</button><span class="hint">시험용은 다른 친구가 찍기</span></div>
      <div class="row"><button class="primary" id="shoot">3초 뒤 5번 찍기</button><button id="one">3초 뒤 1번</button><button id="undo">마지막 점 지우기</button></div>
      ${st.names.map((n, c) => `<div class="bar"><span>${esc(n)}</span><i style="width:${Math.min(100, cnt(c, 'train') / TARGET * 100)}%;background:${COLORS[c]}"></i><em>학습 ${cnt(c, 'train')}/${TARGET} · 시험 ${cnt(c, 'test')}</em></div>`).join('')}
      <p class="ask">애매한 자세도 넣어 보기: "${CARD.tricky}"를 시험용으로 1~2개 찍고, 어느 반으로 판정될지 나중에 확인한다.</p>
      <details><summary>특징 바꾸기 · 기타</summary>
        <div class="row">x축 <select id="fx">${opts(st.fx)}</select> y축 <select id="fy">${opts(st.fy)}</select></div>
        <p class="hint">특징을 바꾸면 이미 모은 점이 새 자리로 옮겨진다.</p>
        <div class="row"><button id="sample">예시 데이터 넣기</button><button id="clear">모두 지우기</button></div>
        <p class="hint">마우스: 그래프 클릭 = 지금 고른 반·용도로 점 추가</p>
      </details>
      <div class="ask">성찰: 어떤 자세를 더 모아야 판정이 좋아질까?</div>`;
    }

    if (ph === 2) {
      const T = train();
      const myVotes = st.names.map((_, c) => st.picks.filter(i => T[i].c === c).length);
      const done = st.picks.length >= st.K;
      const mine = done ? myVotes.indexOf(Math.max(...myVotes)) : null;
      return `<h2>③ 내가 kNN이 되기</h2>
      <p>★ 새 자세와 가장 가깝다고 생각하는 점 <b>${st.K}개</b>를 고른다. 카메라: 검지로 가리키고 엄지와 붙여 집기. 마우스: 클릭.</p>
      <div class="row"><button id="qR">무작위 문제</button><button id="qT">애매한 문제</button><button id="qMe">내 자세를 ★로 (3초 뒤)</button></div>
      <div class="row">k = <input type="range" id="kS" min="1" max="9" step="2" value="${st.K}" ${st.confirmed ? 'disabled' : ''}><b>${st.K}</b> <button id="rp" ${st.confirmed ? 'disabled' : ''}>다시 고르기</button></div>
      <div class="stat">고른 이웃 ${st.picks.length}/${st.K}\n${st.names.map((n, c) => `${n} ${myVotes[c]}표`).join(' · ')}</div>
      ${done ? `<p>내 판정: ${clsTag(tieBreak(myVotes, T))}</p>` : ''}
      <div class="row"><button class="primary" id="confirm" ${done && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '확정함' : '이 판단으로 확정'}</button>${st.confirmed ? '<button id="go">④ 기계와 비교로</button>' : ''}</div>
      <p class="hint">확정하기 전에는 기계의 답을 볼 수 없다.</p>`;
    }

    if (ph === 3) {
      const m = machine(); const T = train();
      const labels = ['거리 재기', `가까운 ${st.K}개 고르기`, '다수결'];
      let res = '';
      if (m && st.step >= 1) res += `<p>1. 모든 학습용 점 ${T.length}개까지 거리를 쟀다(회색 점선).</p>`;
      if (m && st.step >= 2) res += `<p>2. 가장 가까운 ${st.K}개(초록 테두리): 거리 ${m.nn.map(n => n.d.toFixed(2)).join(', ')}</p>`;
      if (m && st.step >= 3) {
        res += `<p>3. 다수결: ${Object.entries(m.votes).map(([c, v]) => `${esc(st.names[c])} ${v}표`).join(' · ')}${m.tied.length > 1 ? ' (동점 → 더 가까운 이웃의 반)' : ''} → 기계 판정 ${clsTag(m.cls)}</p>`;
        if (st.confirmed) {
          const overlap = st.confirmed.picks.filter(i => m.nn.some(n => n.i === i)).length;
          res += `<div class="cmp"><div>내 판정 ${clsTag(st.confirmed.cls)}</div><div>기계 판정 ${clsTag(m.cls)}</div><div>겹친 이웃 ${overlap}/${st.K}개</div></div>`;
        }
      }
      return `<h2>④ 기계 kNN과 비교</h2>
      <p>기계가 판단하는 과정을 한 단계씩 연다.</p>
      <div class="row"><button class="primary" id="step" ${st.step >= 3 ? 'disabled' : ''}>한 단계: ${labels[Math.min(st.step, 2)]}</button><button id="all">끝까지</button><button id="reset">처음부터</button></div>
      ${res}
      ${st.step >= 3 ? `<div class="row">k = <input type="range" id="kS" min="1" max="9" step="2" value="${st.K}"><b>${st.K}</b> <label><input type="checkbox" id="reg" ${st.regions ? 'checked' : ''}> 판정 영역 색칠</label></div>
        <p class="hint">k를 바꾸면 판정과 정확도가 바로 다시 계산된다.</p>
        ${evalPanel()}
        <h3>기계 속이기</h3>
        <p>기계가 틀릴 것 같은 자세를 생각해 본다. 실제로 하려는 수신호를 고른 뒤 3초 뒤 그 자세를 취한다.</p>
        <div class="row">${st.names.map((n, c) => `<button class="fool" data-c="${c}" style="--c:${COLORS[c]}">${esc(n)}을(를) 하겠다</button>`).join('')}</div>
        ${st.fool ? `<p class="${st.fool.ok ? 'good' : ''}">${st.fool.ok ? '속였다!' : '기계가 맞혔다.'} 의도 ${clsTag(st.fool.c)} → 기계 판정 ${clsTag(st.fool.pred)}. 왜 그렇게 판정했을까?</p>` : ''}
        <div class="row"><button id="next">새 문제(③으로)</button><button id="go">⑤ 정리로</button></div>` : ''}`;
    }

    return `<h2>⑤ 정리: 설명해 보기</h2>
      ${['내가 고른 이웃과 기계가 고른 이웃이 달랐다면 그 까닭은 무엇인가?', 'k를 1, 3, 9로 바꾸면 판정과 정확도가 어떻게 달라졌나? 왜 그런가?', '팔 벌림과 손 높이를 어깨너비로 나눈 까닭은 무엇일까?', '심판 보조 AI를 실제 체육대회에 쓰려면 어떤 데이터를 더 모아야 할까?']
        .map((q, i) => `<p><b>Q${i + 1}.</b> ${q}</p><textarea data-q="${i}" placeholder="내 말로 적기"></textarea>`).join('')}
      <div class="row"><button class="primary" id="saveRef">답 기록하기</button></div>`;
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
        if (!shell.cameraOn()) return shell.flash('카메라를 켜야 한다.');
        await shell.count(3); const raw = shell.raw();
        if (!raw) return shell.flash('몸이 안 보임');
        st.query = { v: toVec(raw, st.fx, st.fy), src: '내 자세' }; st.picks = []; st.confirmed = null; st.step = 0;
        log(NAME, '문제', { src: '내 자세', ...raw }); shell.render();
      };
      $('kS').oninput = e => { st.K = +e.target.value; st.picks = st.picks.slice(0, st.K); save(); log(NAME, 'k 변경', st.K); shell.render(); };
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
      if ($('reg')) $('reg').onchange = e => { st.regions = e.target.checked; };
      document.querySelectorAll('button.fool').forEach(b => b.onclick = async () => {
        if (!shell.cameraOn()) return shell.flash('카메라를 켜야 한다.');
        const c = +b.dataset.c; await shell.count(3); const raw = shell.raw();
        if (!raw) return shell.flash('몸이 안 보임');
        const pred = predict(train(), toVec(raw, st.fx, st.fy), st.K);
        st.fool = { c, pred, ok: pred !== c, v: toVec(raw, st.fx, st.fy) };
        log(NAME, '기계 속이기', { intent: c, pred, ...raw }); shell.render();
      });
      if ($('next')) $('next').onclick = () => { newQuery(); shell.setPhase(2); };
    }
    if (ph === 4) $('saveRef').onclick = () => {
      document.querySelectorAll('textarea[data-q]').forEach(t => log(NAME, '정리답', { q: +t.dataset.q, a: t.value }));
      $('saveRef').textContent = '기록함';
    };
  },

  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const other = Object.keys(FEATURES).find(k => k !== st.fx && k !== st.fy);
      const raw = { [st.fx]: +denorm(st.fx, p[0]).toFixed(2), [st.fy]: +denorm(st.fy, p[1]).toFixed(2), [other]: +denorm(other, 0.3 + Math.random() * 0.4).toFixed(2) };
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
      if (raw) { const v = toVec(raw, st.fx, st.fy); g.dot(v, COLORS[st.curCls], 16, true); g.dot(v, COLORS[st.curCls], 3); g.text(v, '지금 내 몸', COLORS[st.curCls], 20, 4, 13); }
    }
    if ((ph === 2 || ph === 3) && st.query) {
      const picks = ph === 2 ? st.picks : st.confirmed?.picks || [];
      picks.forEach((i, n) => { if (T[i]) { g.dot(T[i].v, '#111', 10, true, 2); g.text(T[i].v, String(n + 1), '#111', 9, -9); } });
      if (m && st.step >= 2) m.nn.forEach(n => { g.dot(T[n.i].v, '#3d9a50', 14, true, 3); g.text(T[n.i].v, n.d.toFixed(2), '#3d9a50', 10, 16); });
      g.star(st.query.v, m && st.step >= 3 ? COLORS[m.cls] : '#111');
    }
    if (ph === 3 && st.fool) { g.dot(st.fool.v, COLORS[st.fool.pred], 18, true, 3); g.text(st.fool.v, '내가 속이려 한 자세', '#111', 20, 4, 12); }
  },

  hint(ph) {
    if (ph === 1) return '카메라: 상반신 전체가 보이게 서서 찍기. 마우스: 그래프를 클릭하면 점이 추가된다.';
    if (ph === 2) return '★ 주변의 점을 집어서(또는 클릭해서) 이웃으로 고른다.';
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

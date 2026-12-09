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
    { name: '터치다운', icon: '🙌', short: '두 팔 ↑', how: '두 팔을 머리 위로 곧게 올려 모은다', expect: '그래프 위쪽, 왼쪽' },
    { name: '세이프', icon: '🙆', short: '두 팔 ↔', how: '두 팔을 어깨 높이에서 옆으로 쭉 편다', expect: '그래프 가운데 높이, 오른쪽' },
    { name: '대기', icon: '🧍', short: '두 팔 ↓', how: '두 팔을 몸 옆으로 내린다', expect: '그래프 아래쪽, 왼쪽' },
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
  if (!shell.cameraOn()) { shell.flash('📷 카메라 켜기 · 🖱 클릭으로도 가능'); return; }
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
  axes: () => [st.fx, st.fy],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2,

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
      return `<h2>🏅 ${CARD.title}</h2>
      <p class="sub" title="${esc(CARD.who)}">심판 수신호를 읽는 AI 만들기</p>
      <div class="poses">${CARD.poses.map((p, c) => `<button class="pose cls ${st.curCls === c ? 'on' : ''}" data-c="${c}" style="--c:${COLORS[c]}" title="${esc(p.how)} · 예상 위치: ${esc(p.expect)}"><span class="ico">${p.icon}</span><b>${esc(st.names[c])}</b><small>${p.short}</small></button>`).join('')}</div>
      <div class="seg"><button class="set ${st.curSet === 'train' ? 'on' : ''}" data-s="train">● 학습</button><button class="set ${st.curSet === 'test' ? 'on' : ''}" data-s="test">○ 시험</button></div>
      <div class="row"><button class="primary" id="shoot">📸 5장</button><button id="one">📸 1장</button><button id="undo">↶</button></div>
      ${st.names.map((n, c) => `<div class="bar"><span>${esc(n)}</span><i style="width:${Math.min(100, cnt(c, 'train') / TARGET * 100)}%;background:${COLORS[c]}"></i><em>${cnt(c, 'train')}/${TARGET} · 시험 ${cnt(c, 'test')}</em></div>`).join('')}
      <div class="roles">🙆 자세 · 📸 찍기 · 👀 확인</div>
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
      <div class="seg"><button id="qR">🎲 무작위</button><button id="qT">🤔 애매한 점</button><button id="qMe">🙆 내 자세</button></div>
      <div class="row">k <input type="range" id="kS" min="1" max="9" step="2" value="${st.K}" ${st.confirmed ? 'disabled' : ''}><b class="kval">${st.K}</b><button id="rp" ${st.confirmed ? 'disabled' : ''}>↺</button></div>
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
        }
      }
      return `<h2>기계 kNN과 비교</h2>
      ${stepper}
      <div class="row"><button class="primary" id="step" ${st.step >= 3 ? 'disabled' : ''}>▶ 한 단계</button><button id="all">⏭ 끝까지</button><button id="reset">↺</button></div>
      ${res}
      ${st.step >= 3 ? `<div class="row">k <input type="range" id="kS" min="1" max="9" step="2" value="${st.K}"><b class="kval">${st.K}</b> <label><input type="checkbox" id="reg" ${st.regions ? 'checked' : ''}> 영역</label></div>
        ${evalPanel()}
        <h3>😈 기계 속이기</h3>
        <div class="poses">${CARD.poses.map((p, c) => `<button class="pose fool" data-c="${c}" style="--c:${COLORS[c]}"><span class="ico">${p.icon}</span><b>${esc(st.names[c])}</b><small>3초 뒤</small></button>`).join('')}</div>
        ${st.fool ? `<div class="vs ${st.fool.ok ? 'win' : ''}"><div><small>의도</small>${clsTag(st.fool.c)}</div><div class="mid">${st.fool.ok ? '≠' : '='}</div><div><small>기계</small>${clsTag(st.fool.pred)}</div></div><p class="sub">${st.fool.ok ? '속였다! 왜일까?' : '기계가 맞힘'}</p>` : ''}
        <div class="row"><button id="next">새 문제</button><button id="go">정리 →</button></div>` : ''}`;
    }

    return `<h2>정리</h2>
      ${['나와 기계의 이웃이 다른 이유?', 'k = 1, 3, 9 → 무엇이 달라졌나?', '왜 어깨너비로 나눌까?', '실제 체육대회에 쓰려면 더 모을 데이터는?']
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
        if (!shell.cameraOn()) return shell.flash('📷 카메라 켜기');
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
      $('saveRef').textContent = '✓ 저장함';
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
    if (ph === 1) return '상반신이 다 보이게 · 🖱 클릭 = 점 추가';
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

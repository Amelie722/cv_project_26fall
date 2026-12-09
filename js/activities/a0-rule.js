// A0 가위바위보 판정기: 사람이 정한 규칙 vs 데이터로 배운 판단 — 학습 요소 E1
import { HAND as SET, toVec as tv, denorm as dn } from '../core/features.js';
import { COLORS } from '../core/plot.js';
import { evaluate, predict } from '../ml/knn.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { esc, gauss } from '../core/util.js';
import { shoot, poseCards, bar, chips, questions, bindQuestions, store } from '../core/collect.js';

const NAME = 'A0 규칙vs데이터';
const F = SET.features, FX = 'fingers', FY = 'open';
const toVec = raw => tv(SET, raw, FX, FY);
const NAMES = ['바위', '가위', '보'];
const TARGET = 8, K = 3;
// 상황 카드. 4·5번은 규칙을 헷갈리게 하는 손 모양(반은 가위·보)
const CARDS = [
  { name: '바위', icon: '✊', short: '주먹', how: '주먹을 쥔다', c: 0 },
  { name: '가위', icon: '✌️', short: '검지+중지', how: '검지와 중지를 편다', c: 1 },
  { name: '보', icon: '🖐', short: '쫙', how: '다섯 손가락을 쫙 편다', c: 2 },
  { name: '엄지 가위', icon: '🤙', short: '엄지+검지', how: '엄지와 검지만 펴서 가위를 낸다', c: 1 },
  { name: '느슨한 보', icon: '🫳', short: '살짝 오므림', how: '손가락을 덜 펴고 보를 낸다', c: 2 },
];

const st = { data: [], card: 0, set: 'train', t1: 1.5, t2: 3.5, confirmed: null, step: 0, view: 'rule' };
const save = store('mtl.a0.hand', st, ['data', 't1', 't2']);
let shell = null;
const $ = id => document.getElementById(id);
const tag = c => `<span class="tag" style="background:${COLORS[c]}">${NAMES[c]}</span>`;
const train = () => st.data.filter(p => p.set === 'train').map(p => ({ v: toVec(p.raw), c: p.c, k: p.k }));
const test = () => st.data.filter(p => p.set === 'test').map(p => ({ v: toVec(p.raw), c: p.c, k: p.k }));
// 사람이 정한 규칙: 펴진 손가락 수만 본다
const rule = (v, t1 = st.t1, t2 = st.t2) => { const f = v[0] * 5; return f < t1 ? 0 : f < t2 ? 1 : 2; };
const accOf = (pts, fn) => pts.length ? pts.filter(p => fn(p.v) === p.c).length / pts.length : null;
const pct = a => a === null ? '–' : `${Math.round(a * 100)}%`;

function sample() {
  const M = [[0.3, 0.3, 0.35, 0.1], [2.1, 0.3, 0.7, 0.12], [4.7, 0.25, 1.2, 0.15], [2.2, 0.35, 0.85, 0.1], [2.9, 0.35, 1.15, 0.1]];
  const out = [], cl = (v, a, b) => +Math.min(b, Math.max(a, v)).toFixed(2);
  M.forEach(([mf, sf, mo, so], k) => { const n = k < 3 ? 10 : 6; for (let i = 0; i < n; i++) out.push({ raw: { fingers: cl(gauss(mf, sf), 0, 5), open: cl(gauss(mo, so), 0, 1.6) }, c: CARDS[k].c, k, set: i < n * 0.7 ? 'train' : 'test' }); });
  return out;
}

// 카드별 시험 결과(규칙, 기계)
function byCard() {
  const T = train(), S = test();
  return CARDS.map((cd, k) => { const s = S.filter(p => p.k === k); return { k, n: s.length, rule: accOf(s, rule), knn: accOf(s, v => predict(T, v, K)) }; }).filter(r => r.n);
}

export default {
  name: NAME, set: SET,
  axes: () => [FX, FY],
  init(s) { shell = s; },
  canEnter(ph) {
    if (ph >= 2 && train().length < 6) return '② 학습 점 6개 이상 필요';
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 확정 먼저';
    return null;
  },
  panel(ph) {
    if (ph === 0) return `<h2>규칙 vs 데이터</h2>
      ${chips(['✍ 사람이 기준', '📊 데이터로 배움'])}
      <div class="big">손가락 몇 개면 가위?</div>
      <p class="sub">규칙 = 내가 정한 기준 · 데이터 = 예시에서 찾은 기준</p>
      <div class="ask">❓ 엄지+검지 가위도 맞힐까?</div>
      <div class="row"><button class="primary" id="go">데이터 모으기 →</button></div>`;
    if (ph === 1) {
      const n = (k, s) => st.data.filter(p => p.k === k && p.set === s).length;
      return `<h2>✊✌️🖐 손 모양 모으기</h2>
      ${poseCards(CARDS.map(c => ({ ...c, short: `${c.short} · ${NAMES[c.c]}` })), st.card, false)}
      <div class="seg"><button class="set ${st.set === 'train' ? 'on' : ''}" data-s="train">● 학습</button><button class="set ${st.set === 'test' ? 'on' : ''}" data-s="test">○ 시험</button></div>
      <div class="row"><button class="primary" id="shoot">📸 5장</button><button id="one">📸 1장</button><button id="undo">↶</button></div>
      ${CARDS.map((c, k) => bar(`${c.icon} ${c.name}`, n(k, 'train'), k < 3 ? TARGET : 4, COLORS[c.c], ` · 시험 ${n(k, 'test')}`)).join('')}
      <div class="roles">✋ 손 · 📸 찍기 · 👀 확인</div>
      <details><summary>⚙ 예시</summary><div class="row"><button id="sample">예시 데이터</button><button id="clear">모두 지우기</button></div></details>`;
    }
    if (ph === 2) {
      const T = train();
      return `<h2>✍ 내 규칙 만들기</h2>
      <p class="sub">펴진 손가락 수로만 판정</p>
      <div class="row">✊|✌️ <input type="range" id="t1" min="0" max="5" step="0.1" value="${st.t1}" ${st.confirmed ? 'disabled' : ''}><b class="kval">${st.t1}</b></div>
      <div class="row">✌️|🖐 <input type="range" id="t2" min="0" max="5" step="0.1" value="${st.t2}" ${st.confirmed ? 'disabled' : ''}><b class="kval">${st.t2}</b></div>
      <div class="row"><button id="h1" ${st.confirmed ? 'disabled' : ''}>✋ 지금 손 → ✊|✌️</button><button id="h2" ${st.confirmed ? 'disabled' : ''}>✋ 지금 손 → ✌️|🖐</button></div>
      <div class="big">0 ~ ${st.t1} ${tag(0)} · ~ ${st.t2} ${tag(1)} · 그 위 ${tag(2)}</div>
      <div class="acc">학습 점 <b>${pct(accOf(T, rule))}</b><small>시험 점은 ④에서</small></div>
      <div class="row"><button class="primary" id="confirm" ${st.confirmed ? 'disabled' : ''}>${st.confirmed ? '✓ 확정함' : '확정'}</button>${st.confirmed ? '<button id="go">기계와 비교 →</button>' : ''}</div>`;
    }
    if (ph === 3) {
      const T = train(), S = test();
      if (!S.length) return `<h2>시험</h2><p class="sub">시험 점 없음 → ②에서 ○ 시험 촬영</p>`;
      const ra = accOf(S, rule), ka = evaluate(T, S, K, 3).acc;
      const rows = byCard().map(r => `<tr><td>${CARDS[r.k].icon} ${CARDS[r.k].name}</td><td>${pct(r.rule)}</td><td>${pct(r.knn)}</td></tr>`).join('');
      return `<h2>규칙 vs 데이터(kNN)</h2>
      <div class="seg"><button class="view ${st.view === 'rule' ? 'on' : ''}" data-v="rule">✍ 내 규칙</button><button class="view ${st.view === 'knn' ? 'on' : ''}" data-v="knn">📊 kNN</button></div>
      <div class="vs ${ka > ra ? '' : 'win'}"><div><small>내 규칙</small><b class="kval">${pct(ra)}</b></div><div class="mid">vs</div><div><small>kNN (k=${K})</small><b class="kval">${pct(ka)}</b></div></div>
      <p class="sub">시험 ${S.length}개 · 규칙은 x만, kNN은 x·y 모두 사용</p>
      ${(() => { const w = byCard().filter(r => r.rule !== null && r.rule < 1).sort((a, b) => a.rule - b.rule)[0]; return w ? `<div class="why">💡 ${CARDS[w.k].icon} ${CARDS[w.k].name}: 손가락 수가 ${NAMES[CARDS[w.k].c]}와 달라 규칙이 틀림 → kNN은 손끝 벌림(y)도 봄</div>` : '<div class="why">💡 규칙이 시험 점을 모두 맞힘 → 헷갈리는 손 모양을 더 찍어 보기</div>'; })()}
      <table class="mx"><tr><th>손 모양</th><th>규칙</th><th>kNN</th></tr>${rows}</table>
      <div class="ask">🤔 규칙에 ‘손끝 벌림’을 넣으려면 기준을 몇 개 더 정해야 할까?</div>
      <div class="row"><button id="go">정리 →</button></div>`;
    }
    return `<h2>정리</h2>${questions(['내 규칙이 틀린 손 모양은? 왜?', 'kNN은 기준을 누가 정했나?', '손 모양이 100가지라면 규칙과 데이터 중 무엇이 쉬울까?'])}`;
  },
  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 1) {
      document.querySelectorAll('button.cls').forEach(b => b.onclick = () => { st.card = +b.dataset.c; shell.render(); });
      document.querySelectorAll('button.set').forEach(b => b.onclick = () => { st.set = b.dataset.s; shell.render(); });
      const cap = n => shoot(shell, n, raw => { const k = st.card; st.data.push({ raw, c: CARDS[k].c, k, set: st.set }); log(NAME, '손 데이터', { k, set: st.set, ...raw }); }, '손이 안 보임').then(() => { save(); shell.render(); });
      $('shoot').onclick = () => cap(5); $('one').onclick = () => cap(1);
      $('undo').onclick = () => { st.data.pop(); save(); shell.render(); };
      $('sample').onclick = () => { st.data = sample(); save(); shell.render(); };
      $('clear').onclick = () => { if (confirm('모은 점을 모두 지울까요?')) { st.data = []; save(); shell.render(); } };
    }
    if (ph === 2) {
      const upd = () => { if (st.t1 > st.t2) [st.t1, st.t2] = [st.t2, st.t1]; save(); shell.render(); };
      $('t1').oninput = e => { st.t1 = +e.target.value; upd(); };
      $('t2').oninput = e => { st.t2 = +e.target.value; upd(); };
      const fromHand = key => { const raw = shell.raw(); if (!raw) return shell.flash('✋ 손을 보여 주세요'); st[key] = +raw.fingers.toFixed(1); log(NAME, '손으로 기준', { key, v: st[key] }); upd(); };
      $('h1').onclick = () => fromHand('t1'); $('h2').onclick = () => fromHand('t2');
      $('confirm').onclick = () => { st.confirmed = { t1: st.t1, t2: st.t2 }; log(NAME, '규칙 확정', { ...st.confirmed, trainAcc: accOf(train(), rule) }); shell.render(); };
    }
    if (ph === 3) document.querySelectorAll('button.view').forEach(b => b.onclick = () => { st.view = b.dataset.v; log(NAME, '보기', st.view); shell.render(); });
    if (ph === 3 && test().length) log(NAME, '비교', { rule: accOf(test(), rule), knn: evaluate(train(), test(), K, 3).acc, byCard: byCard() });
    bindQuestions(log, NAME);
  },
  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const k = st.card; const raw = { fingers: +dn(SET, FX, p[0]).toFixed(2), open: +dn(SET, FY, p[1]).toFixed(2) };
      st.data.push({ raw, c: CARDS[k].c, k, set: st.set }); save(); log(NAME, '점 추가(마우스)', { k, ...raw }); shell.render();
    }
  },
  draw(g, ph) {
    g.axes(`${F[FX].name} (${F[FX].unit})`, `${F[FY].name}`);
    const T = train();
    if (ph === 2 || (ph === 3 && st.view === 'rule')) {
      g.regions(q => rule(q));
      [st.t1, st.t2].forEach(t => g.line([t / 5, 0], [t / 5, 1], '#1d1d1f', 2, [6, 4]));
    }
    if (ph === 3 && st.view === 'knn' && T.length) g.regions(q => predict(T, q, K));
    st.data.forEach(p => {
      const v = toVec(p.raw); g.dot(v, COLORS[p.c], p.set === 'train' ? 6 : 7, p.set === 'test');
      if (p.k >= 3) g.text(v, CARDS[p.k].icon, '#000', 6, -6, 12);
    });
    if (ph === 3) {
      const fn = st.view === 'rule' ? v => rule(v) : v => predict(T, v, K);
      test().forEach(p => { if (fn(p.v) !== p.c) g.text(p.v, '✕', '#000', -5, 5, 14); });
    }
    const raw = shell.raw();
    if (raw && ph !== 4) { const v = toVec(raw); const c = ph >= 2 ? rule(v) : CARDS[st.card].c; g.dot(v, COLORS[c], 16, true); g.text(v, ph >= 2 ? `규칙: ${NAMES[c]}` : '지금 내 손', COLORS[c], 20, 4, 13); }
  },
  hint: ph => ph === 1 ? '손바닥을 카메라로 · 🖱 클릭 = 점 추가' : ph === 2 ? '손을 보여 주면 내 규칙으로 판정' : '',
};

// A5 고장 난 AI 찾기: 학습 데이터와 다른 조건에서 AI가 틀리는 곳 찾기 — 학습 요소 E7
// A1에서 모은 얼굴 데이터(mtl.a1.face)를 학습 데이터로 쓴다
import { FACE as SET, toVec as tv, denorm as dn } from '../core/features.js';
import { COLORS } from '../core/plot.js';
import { predict } from '../ml/knn.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { esc, gauss } from '../core/util.js';
import { shoot, chips, questions, bindQuestions, store } from '../core/collect.js';

const NAME = 'A5 편향';
const F = SET.features;
const A1 = () => JSON.parse(localStorage.getItem('mtl.a1.face') || '{}');
const names = () => A1().names || ['놀람', '하품', '무표정', '말하기'];
const fx = () => A1().fx || 'jaw', fy = () => A1().fy || 'brow', K = () => A1().K || 3;
const vec = raw => tv(SET, raw, fx(), fy());
// 조건 카드: 학습할 때 없던 상황
const CONDS = [
  { name: '안경', icon: '👓', how: '안경을 쓰거나 벗는다' },
  { name: '앞머리', icon: '💇', how: '앞머리로 눈썹을 가린다' },
  { name: '어두운 조명', icon: '🌙', how: '불을 끄거나 화면을 등진다' },
  { name: '입 가리기', icon: '🤭', how: '손으로 입을 가린다' },
  { name: '옆 얼굴', icon: '↪️', how: '고개를 옆으로 45° 돌린다' },
];
// 고장 낸 AI: 학습 데이터를 어떻게 줄였는지
const BROKEN = [
  { name: '그대로', icon: '✅', short: 'A1 학습 데이터 전부', pick: T => T },
  { name: '한쪽 쏠림', icon: '⚖️', short: '무표정 2장만', pick: T => { let n = 0; return T.filter(p => p.c !== 2 || n++ < 2); } },
  { name: '적은 데이터', icon: '🤏', short: '반마다 2장', pick: T => { const n = {}; return T.filter(p => (n[p.c] = (n[p.c] || 0) + 1) <= 2); } },
];

const st = { broken: 0, guess: {}, confirmed: null, cond: 0, cls: 0, tests: [] };
const save = store('mtl.a5.bias', st, ['broken', 'guess', 'tests']);
let shell = null;
const $ = id => document.getElementById(id);
const tag = c => `<span class="tag" style="background:${COLORS[c]}">${esc(names()[c])}</span>`;
const trainAll = () => (A1().data || []).filter(p => p.set === 'train').map(p => ({ v: vec(p.raw), c: p.c }));
const model = () => BROKEN[st.broken].pick(trainAll());
const pct = a => a === null ? '–' : `${Math.round(a * 100)}%`;

function a1Sample() {
  const M = [{ jaw: [0.45, 0.15], brow: [0.6, 0.15] }, { jaw: [0.7, 0.15], brow: [0.25, 0.15] }, { jaw: [0.05, 0.04], brow: [0.12, 0.08] }, { jaw: [0.22, 0.1], brow: [0.2, 0.12] }];
  const c01 = v => +Math.min(1, Math.max(0, v)).toFixed(2), data = [];
  M.forEach((m, c) => { for (let i = 0; i < 10; i++) data.push({ raw: { jaw: c01(gauss(...m.jaw)), brow: c01(gauss(...m.brow)), smile: c01(gauss(0.1, 0.06)), blink: c01(gauss(0.08, 0.05)) }, c, set: 'train' }); });
  const cur = A1(); localStorage.setItem('mtl.a1.face', JSON.stringify({ names: names(), fx: 'jaw', fy: 'brow', K: 3, ...cur, data }));
}
// 예시 시험(가정): 조건마다 숫자가 이렇게 어긋난다고 가정한 값. 실제 값은 카메라로 확인
function demoTests() {
  const base = [[0.45, 0.6], [0.7, 0.25], [0.05, 0.12], [0.22, 0.2]], c01 = v => +Math.min(1, Math.max(0, v)).toFixed(2), out = [];
  const shift = [
    ([j, b]) => [j, b + 0.08],            // 안경: 눈썹 값이 조금 높게
    ([j, b]) => [j, b * 0.3],             // 앞머리: 눈썹이 가려 낮게
    ([j, b]) => [j + gauss(0, 0.2), b + gauss(0, 0.2)], // 어두움: 흔들림
    ([j, b]) => [j * 0.2, b],             // 입 가리기: 입 벌림이 낮게
    ([j, b]) => [j * 0.7, b * 0.7],       // 옆 얼굴: 둘 다 약하게
  ];
  CONDS.forEach((_, k) => base.forEach((m, c) => { for (let i = 0; i < 2; i++) { const [j, b] = shift[k]([gauss(m[0], 0.06), gauss(m[1], 0.06)]); out.push({ raw: { jaw: c01(j), brow: c01(b), smile: 0.1, blink: 0.08 }, c, k, demo: true }); } }));
  return out;
}
function byCond() {
  const T = model();
  return CONDS.map((cd, k) => { const s = st.tests.filter(p => p.k === k); const ok = s.filter(p => predict(T, vec(p.raw), K()) === p.c).length; return { k, n: s.length, acc: s.length ? ok / s.length : null }; });
}

export default {
  name: NAME, set: SET,
  axes: () => [fx(), fy()],
  init(s) { shell = s; },
  canEnter(ph) {
    if (ph >= 1 && trainAll().length < 6) return 'A1 학습 데이터 필요';
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 예상 확정 먼저';
    return null;
  },
  panel(ph) {
    if (ph === 0) {
      const n = trainAll().length;
      return `<h2>고장 난 AI 찾기</h2>
      ${chips(['A1 이모지 AI', '처음 보는 조건', '어디서 틀리나'])}
      <div class="big">학습 때 없던 얼굴 → AI는?</div>
      <p class="sub">A1 학습 점 ${n}개 사용</p>
      ${n < 6 ? '<div class="row"><button id="a1s">A1 예시 데이터 불러오기</button></div>' : ''}
      <div class="ask">❓ 안경 쓴 친구 데이터가 없었다면?</div>
      <div class="row"><button class="primary" id="go">AI 고르기 →</button></div>`;
    }
    if (ph === 1) return `<h2>🔧 AI 고장 내기</h2>
      <p class="sub">학습 데이터를 줄여 본다</p>
      <div class="poses">${BROKEN.map((b, i) => `<button class="pose br ${st.broken === i ? 'on' : ''}" data-i="${i}" style="--c:#1d1d1f"><span class="ico">${b.icon}</span><b>${b.name}</b><small>${b.short}</small></button>`).join('')}</div>
      <p class="sub">학습 점 ${model().length}개 · ${names().map((n, c) => `${tag(c)} ${model().filter(p => p.c === c).length}`).join(' ')}</p>
      <div class="row"><button class="primary" id="go">예상하기 →</button></div>`;
    if (ph === 2) return `<h2>🤔 AI가 맞힐까?</h2>
      <p class="sub">조건마다 O · X</p>
      ${CONDS.map((c, k) => `<div class="row"><span style="width:120px">${c.icon} ${c.name}</span>
        <div class="seg"><button class="gs ${st.guess[k] === 'O' ? 'on' : ''}" data-k="${k}" data-g="O" ${st.confirmed ? 'disabled' : ''}>⭕</button><button class="gs ${st.guess[k] === 'X' ? 'on' : ''}" data-k="${k}" data-g="X" ${st.confirmed ? 'disabled' : ''}>❌</button></div></div>`).join('')}
      <div class="row"><button class="primary" id="confirm" ${Object.keys(st.guess).length === CONDS.length && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '✓ 확정함' : '확정'}</button>${st.confirmed ? '<button id="go">시험하기 →</button>' : ''}</div>`;
    if (ph === 3) {
      const rows = byCond().map(r => { const c = CONDS[r.k]; const real = r.acc === null ? null : r.acc >= 0.75 ? 'O' : 'X';
        return `<tr><td>${c.icon} ${c.name}</td><td>${r.n}</td><td>${pct(r.acc)}</td><td>${st.guess[r.k] === 'O' ? '⭕' : '❌'}</td><td class="${real && real === st.guess[r.k] ? 'diag' : real ? 'bad' : ''}">${real ? (real === st.guess[r.k] ? '맞음' : '다름') : '–'}</td></tr>`; }).join('');
      return `<h2>🧪 조건별 시험</h2>
      <div class="poses">${CONDS.map((c, k) => `<button class="pose cd ${st.cond === k ? 'on' : ''}" data-k="${k}" style="--c:#1d1d1f"><span class="ico">${c.icon}</span><b>${c.name}</b></button>`).join('')}</div>
      <div class="poses">${names().map((n, c) => `<button class="pose cl ${st.cls === c ? 'on' : ''}" data-c="${c}" style="--c:${COLORS[c]}"><b>${esc(n)}</b><small>정답</small></button>`).join('')}</div>
      <div class="row"><button class="primary" id="shoot">📸 3장</button><button id="undo">↶</button><button id="demo">예시 시험(가정)</button></div>
      <table class="mx"><tr><th>조건</th><th>장</th><th>정확도</th><th>예상</th><th>결과</th></tr>${rows}</table>
      ${(() => { const w = byCond().filter(r => r.acc !== null).sort((a, b) => a.acc - b.acc)[0]; return w ? `<div class="why">💡 가장 많이 틀린 조건: ${CONDS[w.k].icon} ${CONDS[w.k].name} ${pct(w.acc)} → 학습 데이터에 이 조건이 없었음</div>` : ''; })()}
      <p class="hint">75% 이상 = ⭕ · 예시 시험은 숫자가 어긋난다고 가정한 값</p>
      <div class="row"><button id="go">정리 →</button></div>`;
    }
    return `<h2>정리</h2>${questions(['AI가 가장 많이 틀린 조건은? 숫자로 보면 무엇이 달라졌나?', '고치려면 어떤 데이터를 더 모아야 할까?', '이 AI를 학교에서 쓰면 불리해지는 사람은 누구일까?'])}`;
  },
  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 0 && $('a1s')) $('a1s').onclick = () => { a1Sample(); log(NAME, 'A1 예시 불러옴', ''); shell.render(); };
    if (ph === 1) document.querySelectorAll('button.br').forEach(b => b.onclick = () => { st.broken = +b.dataset.i; save(); log(NAME, '고장 종류', BROKEN[st.broken].name); shell.render(); });
    if (ph === 2) {
      document.querySelectorAll('button.gs').forEach(b => b.onclick = () => { st.guess[b.dataset.k] = b.dataset.g; save(); shell.render(); });
      $('confirm').onclick = () => { st.confirmed = { ...st.guess }; log(NAME, '예상 확정', { broken: st.broken, guess: st.guess }); shell.render(); };
    }
    if (ph === 3) {
      document.querySelectorAll('button.cd').forEach(b => b.onclick = () => { st.cond = +b.dataset.k; shell.render(); });
      document.querySelectorAll('button.cl').forEach(b => b.onclick = () => { st.cls = +b.dataset.c; shell.render(); });
      $('shoot').onclick = () => shoot(shell, 3, raw => { st.tests.push({ raw, c: st.cls, k: st.cond }); log(NAME, '조건 시험', { k: st.cond, c: st.cls, ...raw, pred: predict(model(), vec(raw), K()) }); }, '얼굴이 안 보임').then(() => { save(); shell.render(); });
      $('undo').onclick = () => { st.tests.pop(); save(); shell.render(); };
      $('demo').onclick = () => { st.tests = demoTests(); save(); log(NAME, '예시 시험', st.tests.length); shell.render(); };
      log(NAME, '조건별 결과', { broken: st.broken, byCond: byCond() });
    }
    bindQuestions(log, NAME);
  },
  onTap(p, ph, opt) {
    if (ph === 3 && opt.mouse) {
      const raw = { jaw: 0, brow: 0, smile: 0.1, blink: 0.08 }; raw[fx()] = +dn(SET, fx(), p[0]).toFixed(2); raw[fy()] = +dn(SET, fy(), p[1]).toFixed(2);
      st.tests.push({ raw, c: st.cls, k: st.cond }); save(); shell.render();
    }
  },
  draw(g, ph) {
    g.axes(`${F[fx()].name} (0~1)`, `${F[fy()].name} (0~1)`);
    const T = model();
    if (ph >= 1 && T.length) g.regions(q => predict(T, q, K()), 0.1);
    T.forEach(p => g.dot(p.v, COLORS[p.c], 6));
    if (ph === 3) st.tests.forEach(p => {
      const v = vec(p.raw), ok = predict(T, v, K()) === p.c;
      g.dot(v, COLORS[p.c], 7, true); g.text(v, CONDS[p.k].icon, '#000', 6, -6, 11);
      if (!ok) g.text(v, '✕', '#000', -5, 5, 14);
    });
    const raw = shell.raw();
    if (raw && ph >= 1 && T.length) { const v = vec(raw), c = predict(T, v, K()); g.dot(v, COLORS[c], 16, true); g.text(v, `AI: ${names()[c]}`, COLORS[c], 20, 4, 13); }
  },
  hint: ph => ph === 3 ? '조건 + 정답 고르고 찍기 · 🖱 클릭 = 시험 점' : '',
};

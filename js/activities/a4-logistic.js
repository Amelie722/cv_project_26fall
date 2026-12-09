// A4 졸음 경고 AI: 8초 동안의 눈 감김 → 졸음 확률(로지스틱 회귀) — 학습 요소 E2·E4·E5·E6
// 실제 졸음 감지처럼 사진 한 장이 아니라 시간 구간(눈 감긴 시간 비율, 가장 길게 감은 시간)으로 판단한다
import { DROWSY as SET } from '../core/features.js';
import { COLORS } from '../core/plot.js';
import { log } from '../core/log.js';
import { settings } from '../core/settings.js';
import { gauss, sleep } from '../core/util.js';
import { prob, loss, gdStep } from '../ml/logreg.js';
import { poseCards, bar, chips, questions, bindQuestions, store, r3 } from '../core/collect.js';

const NAME = 'A4 로지스틱';
const WIN = 8, DT = 0.1, CLOSED = 0.5;          // 8초, 0.1초마다, 눈 감김 0.5 이상 = 감음
const FEAT = {
  perclos: { name: '눈 감긴 시간 비율', unit: '0~1', max: 1, formula: `${WIN}초 중 눈 감김 점수가 ${CLOSED} 이상인 시간 ÷ ${WIN}초 (PERCLOS와 같은 방식)` },
  longest: { name: '가장 길게 감은 시간', unit: '초(0~4)', max: 4, formula: `${WIN}초 안에서 눈을 계속 감고 있던 가장 긴 시간` },
};
const NAMES = ['깨어 있음', '졸음'];
const COL = [COLORS[1], COLORS[0]];
// 8초 연기 카드. 웃음·필기는 깨어 있지만 눈 감김 점수가 올라간다
const CARDS = [
  { name: '집중', icon: '👀', short: '보통 깜빡임', how: '화면을 보며 평소처럼 깜빡인다', c: 0 },
  { name: '수다·웃음', icon: '😆', short: '자주 웃기', how: '친구와 이야기하며 크게 웃는다', c: 0 },
  { name: '필기', icon: '✍️', short: '아래 보기', how: '공책에 쓰듯 눈을 아래로 내린다', c: 0 },
  { name: '꾸벅', icon: '😪', short: '2~3초 감기', how: '눈을 2~3초 감았다 뜨기를 되풀이한다', c: 1 },
  { name: '멍', icon: '😑', short: '반쯤 감김', how: '눈꺼풀을 반쯤 내리고 멍하게 있는다', c: 1 },
];
const TARGET = 4;

const st = { data: [], card: 0, set: 'train', fx: 'perclos', x0: null, steep: 10, confirmed: null, m: null, lr: 5, hist: [], thr: 0.5, recording: 0 };
const save = store('mtl.a4.window', st, ['data', 'fx', 'lr', 'thr']);
let shell = null;
const $ = id => document.getElementById(id);
const tag = c => `<span class="tag" style="background:${COL[c]}">${NAMES[c]}</span>`;
const nx = (raw, k = st.fx) => Math.min(1, raw[k] / FEAT[k].max);
const pts = set => st.data.filter(p => !set || p.set === set).map(p => ({ x: nx(p.raw), y: p.c, k: p.k, set: p.set }));
const XY = set => { const P = pts(set); return [P.map(p => p.x), P.map(p => p.y)]; };
const mine = () => st.x0 === null ? null : { w: st.steep, b: -st.steep * st.x0 };
const pct = a => a === null ? '–' : `${Math.round(a * 100)}%`;
const f2 = v => v.toFixed(2);
const accAt = (m, set, thr) => { const P = pts(set); return P.length ? P.filter(p => (prob(m, p.x) >= thr ? 1 : 0) === p.y).length / P.length : null; };
const errs = (m, set, thr) => { const P = pts(set); return { miss: P.filter(p => p.y === 1 && prob(m, p.x) < thr).length, fake: P.filter(p => p.y === 0 && prob(m, p.x) >= thr).length, n: P.length }; };

// 눈 감김 점수 시계열 → 시간 구간 특징
function windowFeatures(seq) {
  let closed = 0, run = 0, best = 0;
  seq.forEach(b => { if (b >= CLOSED) { closed++; run++; best = Math.max(best, run); } else run = 0; });
  return { perclos: +(closed / (seq.length || 1)).toFixed(2), longest: +Math.min(4, best * DT).toFixed(1) };
}
// 지금 상태: 최근 8초 버퍼
const live = [];
function pushLive() { const r = shell.raw(); const t = performance.now(); if (r) live.push([t, r.blink]); while (live.length && t - live[0][0] > WIN * 1000) live.shift(); }

async function record() {
  if (shell.countdown || st.recording) return;
  if (!shell.cameraOn()) return shell.flash('📷 카메라 켜기 · 🖱 클릭으로도 가능');
  await shell.count(3);
  const seq = []; st.recording = 1;
  for (let i = 0; i < WIN / DT; i++) {
    shell.countdown = `🎬 ${Math.ceil(WIN - i * DT)}`;
    const r = shell.raw(); if (r) seq.push(r.blink);
    await sleep(DT * 1000);
  }
  shell.countdown = null; st.recording = 0;
  if (seq.length < WIN / DT * 0.6) { shell.flash('얼굴이 자주 안 보임 → 다시'); return; }
  const raw = windowFeatures(seq), k = st.card;
  st.data.push({ raw, c: CARDS[k].c, k, set: st.set }); save();
  log(NAME, '8초 데이터', { k, set: st.set, ...raw, frames: seq.length });
  shell.render();
}

function sample() {
  const M = [[0.05, 0.03, 0.2, 0.1], [0.2, 0.07, 0.5, 0.2], [0.3, 0.1, 1.0, 0.4], [0.55, 0.12, 2.5, 0.6], [0.4, 0.12, 1.5, 0.5]];
  const out = [], cl = (v, a, b) => Math.min(b, Math.max(a, v));
  M.forEach(([mp, sp, ml, sl], k) => { for (let i = 0; i < 6; i++) out.push({ raw: { perclos: +cl(gauss(mp, sp), 0, 1).toFixed(2), longest: +cl(gauss(ml, sl), 0, 4).toFixed(1) }, c: CARDS[k].c, k, set: i < 4 ? 'train' : 'test' }); });
  return out;
}

export default {
  name: NAME,
  set: { ...SET, features: { blink: SET.features.blink, down: SET.features.down } },
  axes: () => ['blink', null],
  init(s) { shell = s; },
  wantsPointer: ph => ph === 2,
  canEnter(ph) {
    const T = pts('train');
    if (ph >= 2 && (T.length < 6 || new Set(T.map(p => p.y)).size < 2)) return '② 두 반 학습 데이터 6개 이상 필요';
    if (ph === 3 && settings.lockCompare && !st.confirmed) return '③ 확정 먼저';
    return null;
  },
  panel(ph) {
    if (ph === 0) return `<h2>로지스틱 회귀</h2>
      ${chips(['8초 관찰', '눈 감긴 비율', '졸음 확률 0~1', '문턱 넘으면 경고'])}
      <div class="big">S자 곡선 = 졸음 확률</div>
      <p class="sub" title="실제 졸음 감지는 1분 중 눈 감긴 시간 비율(PERCLOS), 가장 길게 감은 시간, 하품·고개 끄덕임 횟수 등을 쓴다">사진 1장 ✕ · 시간 구간 ○</p>
      <div class="ask">❓ 눈 깜빡임과 조는 것, 사진 한 장으로 구분될까?</div>
      <div class="row"><button class="primary" id="go">8초씩 모으기 →</button></div>`;
    if (ph === 1) {
      const n = (k, s) => st.data.filter(p => p.k === k && p.set === s).length;
      return `<h2>🚗 졸음 경고 AI</h2>
      <p class="sub">8초 연기 · 한 명 연기, 한 명 촬영</p>
      ${poseCards(CARDS.map(c => ({ ...c, short: `${c.short} · ${NAMES[c.c]}` })), st.card, false)}
      <div class="seg"><button class="set ${st.set === 'train' ? 'on' : ''}" data-s="train">● 학습</button><button class="set ${st.set === 'test' ? 'on' : ''}" data-s="test">○ 시험</button></div>
      <div class="row"><button class="primary" id="shoot">🎬 8초 촬영</button><button id="undo">↶</button></div>
      ${CARDS.map((c, k) => bar(`${c.icon} ${c.name}`, n(k, 'train'), TARGET, COL[c.c], ` · 시험 ${n(k, 'test')}`)).join('')}
      <div class="roles">🎭 연기 · 🎬 촬영 · 👀 확인</div>
      <details><summary>⚙ 특징 · 예시</summary>
        <div class="row">x <select id="fx">${Object.entries(FEAT).map(([k, f]) => `<option value="${k}" ${k === st.fx ? 'selected' : ''}>${f.name}</option>`).join('')}</select></div>
        <div class="row"><button id="sample">예시 데이터</button><button id="clear">모두 지우기</button></div></details>`;
    }
    if (ph === 2) {
      const m = mine(), [X, Y] = XY('train');
      return `<h2>✍ 내 S곡선</h2>
      <p class="sub">🤏 · 🖱 확률 50% 자리 찍기</p>
      <div class="row">가파름 <input type="range" id="steep" min="2" max="40" value="${st.steep}" ${st.confirmed ? 'disabled' : ''}><b class="kval">${st.steep}</b></div>
      ${m ? `<div class="acc">오차 <b>${f2(loss(X, Y, m))}</b><small>로그 손실 · 작을수록 좋음</small></div><p class="sub">학습 데이터 정확도 ${pct(accAt(m, 'train', 0.5))} (50% 기준)</p>` : '<div class="count">0 / 1</div>'}
      <div class="row"><button class="primary" id="confirm" ${m && !st.confirmed ? '' : 'disabled'}>${st.confirmed ? '✓ 확정함' : '확정'}</button>${st.confirmed ? '<button id="go">기계와 비교 →</button>' : ''}</div>`;
    }
    if (ph === 3) {
      const [X, Y] = XY('train'), m = st.m, S = pts('test');
      const g = gdStep(X, Y, m, 0), nxt = { w: m.w - st.lr * g.gw, b: m.b - st.lr * g.gb };
      const mid = mm => -mm.b / (mm.w || 1e-9);
      const e = errs(m, 'test', st.thr), eMine = errs(st.confirmed.m, 'test', st.thr);
      return `<h2>기계: 경사 하강</h2>
      <p class="sub">내 곡선에서 출발</p>
      <div class="row">보폭 <input type="range" id="lr" min="0" max="1.6" step="0.1" value="${Math.log10(st.lr)}"><b class="kval">${st.lr}</b></div>
      <div class="row"><button class="primary" id="s1">▶ 1걸음</button><button id="s10">⏩ 10</button><button id="s100">⏭ 100</button><button id="s1000">1000</button><button id="fromMe">↺</button></div>
      <div class="acc">오차 <b>${f2(loss(X, Y, m))}</b><small>${st.hist.length - 1}걸음</small></div>
      <div class="why">💡 다음 걸음: 50% 자리 ${mid(nxt) > mid(m) ? '→ 오른쪽' : '← 왼쪽'} · ${nxt.w > m.w ? '더 가파르게' : '더 완만하게'}</div>
      <div class="row">🚨 경고 문턱 <input type="range" id="thr" min="0.1" max="0.9" step="0.05" value="${st.thr}"><b class="kval">${Math.round(st.thr * 100)}%</b></div>
      <div class="vs"><div><small>내 곡선</small><b class="kval">${pct(accAt(st.confirmed.m, 'test', st.thr))}</b><small>놓침 ${eMine.miss} · 헛경고 ${eMine.fake}</small></div><div class="mid">vs</div><div><small>기계</small><b class="kval">${pct(accAt(m, 'test', st.thr))}</b><small>놓침 ${e.miss} · 헛경고 ${e.fake}</small></div></div>
      <p class="sub">시험 ${S.length}개 · 놓침 = 졸음인데 경고 없음</p>
      <div class="ask">🤔 문턱을 낮추면 놓침과 헛경고는?</div>
      <div class="row"><button id="go">정리 →</button></div>`;
    }
    return `<h2>정리</h2>${questions(['사진 한 장 대신 8초를 보는 이유는?', '경고 문턱을 정할 때 놓침과 헛경고 중 무엇을 더 줄여야 할까? 왜?', '연기한 졸음 데이터로 만든 AI를 실제 운전에 써도 될까?'])}`;
  },
  bind(ph) {
    const go = $('go'); if (go) go.onclick = () => shell.setPhase(ph + 1);
    if (ph === 1) {
      document.querySelectorAll('button.cls').forEach(b => b.onclick = () => { st.card = +b.dataset.c; shell.render(); });
      document.querySelectorAll('button.set').forEach(b => b.onclick = () => { st.set = b.dataset.s; shell.render(); });
      $('shoot').onclick = record;
      $('undo').onclick = () => { st.data.pop(); save(); shell.render(); };
      $('sample').onclick = () => { st.data = sample(); save(); shell.render(); };
      $('clear').onclick = () => { if (confirm('모은 데이터를 모두 지울까요?')) { st.data = []; save(); shell.render(); } };
      $('fx').onchange = e => { st.fx = e.target.value; st.x0 = null; st.confirmed = null; save(); shell.render(); };
    }
    if (ph === 2) {
      $('steep').oninput = e => { st.steep = +e.target.value; shell.render(); };
      $('confirm').onclick = () => {
        const m = mine(), [X, Y] = XY('train'); st.confirmed = { m }; st.m = { ...m }; st.hist = [loss(X, Y, m)];
        log(NAME, '내 곡선 확정', { x0: r3(st.x0), steep: st.steep, loss: r3(loss(X, Y, m)) }); shell.render();
      };
    }
    if (ph === 3) {
      const walk = n => { const [X, Y] = XY('train'); for (let i = 0; i < n; i++) { const s = gdStep(X, Y, st.m, st.lr); st.m = { w: s.w, b: s.b }; st.hist.push(loss(X, Y, st.m)); } log(NAME, '경사 하강', { n, lr: st.lr, loss: r3(st.hist.at(-1)) }); shell.render(); };
      $('s1').onclick = () => walk(1); $('s10').onclick = () => walk(10); $('s100').onclick = () => walk(100); $('s1000').onclick = () => walk(1000);
      $('fromMe').onclick = () => { const [X, Y] = XY('train'); st.m = { ...st.confirmed.m }; st.hist = [loss(X, Y, st.m)]; shell.render(); };
      $('lr').oninput = e => { st.lr = +(10 ** +e.target.value).toFixed(1); save(); shell.render(); };
      $('thr').oninput = e => { st.thr = +e.target.value; save(); log(NAME, '경고 문턱', st.thr); shell.render(); };
    }
    bindQuestions(log, NAME);
  },
  onTap(p, ph, opt) {
    if (ph === 1 && opt.mouse) {
      const k = st.card, raw = { perclos: 0.1, longest: 0.3 };
      raw[st.fx] = +(p[0] * FEAT[st.fx].max).toFixed(2);
      st.data.push({ raw, c: CARDS[k].c, k, set: st.set }); save(); shell.render();
    }
    if (ph === 2 && !st.confirmed) { st.x0 = Math.min(1, Math.max(0, p[0])); shell.render(); }
  },
  draw(g, ph) {
    g.axes(`${FEAT[st.fx].name} (${FEAT[st.fx].unit})`, '졸음 확률');
    [0, 0.5, 1].forEach(v => g.text([0, v], `${v * 100}%`, '#86868b', -38, 4, 11));
    // 점: 졸음은 위(1), 깨어 있음은 아래(0). 겹치지 않게 조금씩 띄움
    st.data.forEach((p, i) => {
      const x = nx(p.raw), y = p.c ? 0.97 - (i % 4) * 0.025 : 0.03 + (i % 4) * 0.025;
      g.dot([x, y], COL[p.c], p.set === 'train' ? 6 : 7, p.set === 'test');
      if ([1, 2].includes(p.k)) g.text([x, y], CARDS[p.k].icon, '#000', 6, p.c ? 14 : -6, 11);
    });
    const curve = (m, color, w, dash = []) => { let prev = null; for (let i = 0; i <= 60; i++) { const x = i / 60, q = [x, prob(m, x)]; if (prev) g.line(prev, q, color, w, dash); prev = q; } };
    if (ph === 3 && st.confirmed) curve(st.confirmed.m, '#86868b', 2, [6, 4]);
    const m = ph === 2 ? mine() : ph === 3 ? st.m : null;
    if (m) curve(m, ph === 3 ? '#0066cc' : '#1d1d1f', 3);
    if (ph === 2 && st.x0 !== null) g.dot([st.x0, 0.5], '#1d1d1f', 9, true, 3);
    if (ph === 3) g.line([0, st.thr], [1, st.thr], '#d1495b', 1.5, [3, 3]);
    // 지금 상태(최근 8초)
    pushLive();
    if (live.length > 10 && ph !== 4) {
      const raw = windowFeatures(live.map(v => v[1])), x = nx(raw);
      const y = m ? prob(m, x) : 0.5;
      g.dot([x, y], '#1d1d1f', 14, true, 3);
      g.text([x, y], m ? `지금 ${Math.round(y * 100)}%${ph === 3 && y >= st.thr ? ' 🚨' : ''}` : '최근 8초', '#1d1d1f', 18, 4, 13);
    }
  },
  hint: ph => ph === 1 ? '🎬 8초 동안 연기 · 🖱 클릭 = 데이터(x 위치)' : ph === 3 ? '회색 점선 = 내 곡선 · 파랑 = 기계 · 빨강 점선 = 경고 문턱' : '',
};

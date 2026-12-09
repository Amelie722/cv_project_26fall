// 데이터 모으기 공통 부품: 촬영, 상황 카드, 개수 막대, 정리 질문
import { sleep, esc } from './util.js';
import { COLORS } from './plot.js';

// 3초 세고 n장 찍기. 장마다 onRaw(raw) 호출. 찍힌 장수를 돌려준다
export async function shoot(shell, n, onRaw, miss = '안 보임') {
  if (shell.countdown) return 0;
  if (!shell.cameraOn()) { shell.flash('📷 카메라 켜기 · 🖱 클릭으로도 가능'); return 0; }
  await shell.count(3);
  let got = 0;
  for (let i = 0; i < n; i++) {
    shell.countdown = '📸';
    const raw = shell.raw();
    if (raw) { onRaw(raw); got++; }
    await sleep(400);
  }
  shell.countdown = got ? null : miss;
  if (!got) setTimeout(() => { shell.countdown = null; }, 1200);
  return got;
}

// 상황 카드 버튼. colored = 반 색 테두리(분류), 아니면 회색(군집처럼 정답이 없는 활동)
export const poseCards = (poses, cur, colored = true) => `<div class="poses">${poses.map((p, c) => `
  <button class="pose cls ${cur === c ? 'on' : ''}" data-c="${c}" style="--c:${colored ? COLORS[c] : '#1d1d1f'}" title="${esc(p.how)}">
  <span class="ico">${p.icon}</span><b>${esc(p.name)}</b><small>${esc(p.short)}</small></button>`).join('')}</div>`;

export const bar = (label, n, target, color, extra = '') =>
  `<div class="bar"><span>${esc(label)}</span><i style="width:${Math.min(100, n / target * 100)}%;background:${color}"></i><em>${n}/${target}${extra}</em></div>`;

export const chips = (arr, on = -1) => `<div class="flow">${arr.map((t, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="chip ${i < on ? 'on' : ''}">${t}</span>`).join('')}</div>`;

export const questions = qs => qs.map((q, i) => `<p class="q"><b>Q${i + 1}</b> ${q}</p><textarea data-q="${i}" placeholder="내 말로"></textarea>`).join('')
  + `<div class="row"><button class="primary" id="saveRef">저장</button></div>`;

export function bindQuestions(log, name) {
  const b = document.getElementById('saveRef'); if (!b) return;
  b.onclick = () => { document.querySelectorAll('textarea[data-q]').forEach(t => log(name, '정리답', { q: +t.dataset.q, a: t.value })); b.textContent = '✓ 저장함'; };
}

export const store = (key, st, keys) => {
  Object.assign(st, JSON.parse(localStorage.getItem(key) || '{}'));
  return () => localStorage.setItem(key, JSON.stringify(Object.fromEntries(keys.map(k => [k, st[k]]))));
};
export const r3 = v => Math.round(v * 1000) / 1000;

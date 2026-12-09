// 몸으로 모델 조작(체화): 손가락 수 → 정수(k, K), 팔뚝 기울기 → 직선 기울기, 손 위치 → 값.
// 데이터가 몸에서 오지 않아도 "모델을 몸으로 움직이는" 활동을 만들 때 쓴다.
// 손 떨림 때문에 값이 튀지 않도록, 같은 값을 HOLD ms 동안 유지해야 확정한다.
import { cam } from './vision.js';
import { HAND, HAND_LINKS } from './features.js';

const HOLD = 700;
const ACC = '#36e2b4';

// 같은 값이 ms 동안 이어지면 done
export function makeHold(ms = HOLD) {
  let v = null, t0 = 0;
  return (x, now = performance.now()) => {
    if (x == null) { v = null; return { value: null, prog: 0, done: false }; }
    if (x !== v) { v = x; t0 = now; }
    const prog = Math.min(1, (now - t0) / ms);
    return { value: v, prog, done: prog >= 1 };
  };
}

// 펴진 손가락 수(0~5 정수). 손이 안 보이면 null
export function fingers() {
  const r = HAND.extract(cam);
  return r ? Math.round(r.fingers) : null;
}

// 확정 진행 고리 + 값 표시. at = 그래프 좌표
function ring(g, at, label, prog) {
  const c = g.ctx, x = g.X(at[0]), y = g.Y(at[1]);
  c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.18)';
  c.beginPath(); c.arc(x, y, 30, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = ACC; c.beginPath(); c.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); c.stroke();
  c.fillStyle = ACC; c.font = 'bold 22px sans-serif'; c.textAlign = 'center';
  c.fillText(label, x, y + 8); c.textAlign = 'left';
}

// 손가락 수로 정수 고르기. step()을 매 프레임 부르고, 새로 확정된 값이 있으면 그 값을 돌려준다.
export function fingerPicker(min, max) {
  const hold = makeHold();
  let last = null;
  return {
    step(g, shell) {
      const h = cam.hands?.[0];
      const n = fingers();
      const v = n == null || n < min ? null : Math.min(max, n);
      const s = hold(v);
      if (h) {
        // 손가락 수 계산에 쓰는 점(손목·손끝·둘째 마디)을 보이게 한다(DP2·DP3)
        const P = i => shell.vid2plot(1 - h[i].x, h[i].y), c = g.ctx;
        c.strokeStyle = 'rgba(54,226,180,.6)'; c.lineWidth = 2;
        HAND_LINKS.forEach(([a, b]) => { const A = P(a), B = P(b); c.beginPath(); c.moveTo(g.X(A[0]), g.Y(A[1])); c.lineTo(g.X(B[0]), g.Y(B[1])); c.stroke(); });
        HAND.used.forEach(i => { const q = P(i); c.fillStyle = 'rgba(255,200,40,.95)'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(g.X(q[0]), g.Y(q[1]), 4, 0, 7); c.fill(); c.stroke(); c.strokeStyle = 'rgba(54,226,180,.6)'; c.lineWidth = 2; });
        const p = P(9);
        ring(g, p, v == null ? '✋' : String(v), s.prog);
      }
      if (s.done && s.value !== last) { last = s.value; return s.value; }
      return null;
    },
    reset(v = null) { last = v; },
  };
}

// 팔뚝(팔꿈치→손목)을 화면 기준으로. 손목이 더 높이 든 쪽 팔을 쓴다.
export function forearm() {
  const lm = cam.pose; if (!lm) return null;
  const ok = i => lm[i] && (lm[i].visibility ?? 1) > 0.5;
  const arms = [[13, 15], [14, 16]].filter(([e, w]) => ok(e) && ok(w));
  if (!arms.length) return null;
  const [e, w] = arms.sort((a, b) => lm[a[1]].y - lm[b[1]].y)[0];
  return { e: { x: 1 - lm[e].x, y: lm[e].y }, w: { x: 1 - lm[w].x, y: lm[w].y } };
}

// 팔뚝 방향 그대로 그래프 위 직선을 만든다. 직선은 손목을 지난다.
// 돌려주는 값: { w: 기울기, b: 절편, still: 확정 진행 0~1, done }
export function armLine(maxSlope = 6) {
  let ref = null, t0 = 0;
  return {
    step(g, shell, now = performance.now()) {
      const f = forearm(); if (!f) { ref = null; return null; }
      const E = shell.vid2plot(f.e.x, f.e.y), W = shell.vid2plot(f.w.x, f.w.y);
      let dx = W[0] - E[0]; if (Math.abs(dx) < 1e-3) dx = 1e-3;
      const w = Math.max(-maxSlope, Math.min(maxSlope, (W[1] - E[1]) / dx));
      const b = W[1] - w * W[0];
      // 팔을 1.5초 가만히 두면 확정
      if (!ref || Math.abs(Math.atan(w) - Math.atan(ref.w)) > 0.06 || Math.abs(W[1] - ref.y) > 0.04) { ref = { w, y: W[1] }; t0 = now; }
      const still = Math.min(1, (now - t0) / 1500);
      g.line(E, W, ACC, 6);
      ring(g, W, '💪', still);
      return { w, b, still, done: still >= 1 };
    },
    reset() { ref = null; },
  };
}

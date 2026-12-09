// 로지스틱 회귀(특징 1개): 확률 p = 1 / (1 + e^-(w·x + b)). 설명용 구현
export const sigmoid = z => 1 / (1 + Math.exp(-z));
export const prob = (m, x) => sigmoid(m.w * x + m.b);
// 로그 손실(교차 엔트로피) 평균. 정답 확률을 낮게 말할수록 커진다
export function loss(xs, ys, m) {
  const eps = 1e-12;
  return xs.reduce((s, x, i) => { const p = Math.min(1 - eps, Math.max(eps, prob(m, x))); return s - (ys[i] ? Math.log(p) : Math.log(1 - p)); }, 0) / xs.length;
}
// 경사 하강 한 걸음: 손실을 w, b로 미분한 값 = 평균((p − 정답)·x), 평균(p − 정답)
export function gdStep(xs, ys, m, lr) {
  const n = xs.length; let gw = 0, gb = 0;
  xs.forEach((x, i) => { const e = prob(m, x) - ys[i]; gw += e * x / n; gb += e / n; });
  return { w: m.w - lr * gw, b: m.b - lr * gb, gw, gb };
}

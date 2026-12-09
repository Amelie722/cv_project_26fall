// 선형 회귀 y = w·x + b: 설명용 구현. 오차(MSE), 경사 하강 한 걸음, 최소제곱 해
export const mse = (xs, ys, w, b) => xs.reduce((s, x, i) => s + (w * x + b - ys[i]) ** 2, 0) / xs.length;

// 경사 하강 한 걸음: MSE를 w, b로 미분한 값의 반대 방향으로 lr만큼 이동
export function gdStep(xs, ys, w, b, lr) {
  const n = xs.length; let gw = 0, gb = 0;
  xs.forEach((x, i) => { const e = w * x + b - ys[i]; gw += 2 * e * x / n; gb += 2 * e / n; });
  return { w: w - lr * gw, b: b - lr * gb, gw, gb };
}

// 최소제곱 해(정답 직선). 기울기 = 공분산 ÷ x 분산
export function ols(xs, ys) {
  const n = xs.length, mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
  const w = sxx ? sxy / sxx : 0; return { w, b: my - w * mx };
}

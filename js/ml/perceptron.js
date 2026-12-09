// 퍼셉트론: 설명용 구현. 점 하나씩 보며 틀린 경우에만 직선을 고친다.
// 직선 w0·x + w1·y + b = 0, 값 > 0 이면 반 1, 아니면 반 0 (scikit-learn과 같음)
export const score = (m, v) => m.w[0] * v[0] + m.w[1] * v[1] + m.b;
export const classify = (m, v) => (score(m, v) > 0 ? 1 : 0);

// 한 점 보기: t·값 ≤ 0(틀렸거나 직선 위)이면 w ← w + lr·t·v, b ← b + lr·t (t = +1 또는 −1)
export function stepOne(m, p, lr) {
  const t = p.c === 1 ? 1 : -1;
  if (t * score(m, p.v) > 0) return { m, wrong: false };
  return { m: { w: [m.w[0] + lr * t * p.v[0], m.w[1] + lr * t * p.v[1]], b: m.b + lr * t }, wrong: true };
}
// 한 바퀴(에폭): 모든 점을 순서대로 본다
export function epoch(m, pts, lr) {
  let errs = 0; for (const p of pts) { const r = stepOne(m, p, lr); m = r.m; if (r.wrong) errs++; }
  return { m, errs };
}
export const errors = (m, pts) => pts.filter(p => classify(m, p.v) !== p.c).length;
// 두 점을 지나는 직선 → 모델(점 a에서 b 방향의 왼쪽을 반 1로)
export function fromPoints(a, b) {
  const w = [-(b[1] - a[1]), b[0] - a[0]];
  return { w, b: -(w[0] * a[0] + w[1] * a[1]) };
}

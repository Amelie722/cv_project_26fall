// k-평균 군집: 설명용 구현. 배정과 갱신을 따로 불러 한 단계씩 보여 준다.
// pts: [[x, y]], centers: [[x, y]]
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

// 배정: 점마다 가장 가까운 중심(거리가 같으면 번호가 작은 중심)
export function assign(pts, centers) {
  return pts.map(p => { let best = 0; centers.forEach((c, j) => { if (d2(p, c) < d2(p, centers[best])) best = j; }); return best; });
}
// 갱신: 중심 = 배정된 점들의 평균. 점이 없는 중심은 그대로 둔다
export function update(pts, labels, centers) {
  return centers.map((c, j) => {
    const mine = pts.filter((_, i) => labels[i] === j);
    return mine.length ? [mine.reduce((s, p) => s + p[0], 0) / mine.length, mine.reduce((s, p) => s + p[1], 0) / mine.length] : [...c];
  });
}
// 군집 안 제곱거리 합(WCSS). 작을수록 군집이 촘촘하다
export const wcss = (pts, labels, centers) => pts.reduce((s, p, i) => s + d2(p, centers[labels[i]]), 0);

// 끝까지: 배정이 바뀌지 않을 때까지 반복
export function run(pts, centers, maxIter = 100) {
  let C = centers.map(c => [...c]), L = assign(pts, C), it = 0;
  for (; it < maxIter; it++) {
    C = update(pts, L, C);
    const L2 = assign(pts, C);
    if (L2.every((v, i) => v === L[i])) { L = L2; break; }
    L = L2;
  }
  return { centers: C, labels: L, iter: it + 1, wcss: wcss(pts, L, C) };
}

// kNN 분류: 설명용 구현. 화면에서 단계별로 보여 줄 수 있도록 중간 결과를 모두 돌려준다.
// train: [{ v: [x, y], c: 반 번호 }], q: [x, y]

export function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

// 1단계: 모든 점까지 거리 계산
// 2단계: 거리가 짧은 순으로 k개 선택 (거리가 같으면 먼저 모은 점)
// 3단계: 다수결. 표가 같으면 동점인 반 가운데 가장 가까운 이웃이 속한 반
export function knnSteps(train, q, k) {
  const dists = train.map((p, i) => ({ i, d: distance(p.v, q) }));
  const sorted = [...dists].sort((a, b) => a.d - b.d || a.i - b.i);
  const nn = sorted.slice(0, Math.min(k, sorted.length));
  const votes = {};
  nn.forEach(n => { const c = train[n.i].c; votes[c] = (votes[c] || 0) + 1; });
  const max = Math.max(0, ...Object.values(votes));
  const tied = Object.keys(votes).filter(c => votes[c] === max).map(Number);
  let cls = tied.length ? tied[0] : null;
  if (tied.length > 1) cls = train[nn.find(n => tied.includes(train[n.i].c)).i].c;
  return { dists, nn, votes, tied, cls };
}

export const predict = (train, q, k) => knnSteps(train, q, k).cls;

// 시험 데이터 평가: 정확도와 혼동표(행 = 정답, 열 = 예측)
export function evaluate(train, test, k, nClasses) {
  const matrix = Array.from({ length: nClasses }, () => Array(nClasses).fill(0));
  let correct = 0;
  const results = test.map(p => {
    const pred = predict(train, p.v, k);
    if (pred === p.c) correct++;
    if (pred !== null) matrix[p.c][pred]++;
    return { pred, ok: pred === p.c };
  });
  return { acc: test.length ? correct / test.length : null, correct, total: test.length, matrix, results };
}

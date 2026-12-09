// 무작위 데이터에 대해 js/ml/knn.js 결과를 JSON으로 내보낸다. verify_knn.py가 scikit-learn과 비교.
import { knnSteps, evaluate } from '../js/ml/knn.js';
let seed = 42; const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const cases = [];
for (let t = 0; t < 200; t++) {
  const nC = 2 + (t % 3), n = 10 + Math.floor(rand() * 40), k = [1, 3, 5, 7, 9][t % 5];
  const train = Array.from({ length: n }, () => ({ v: [rand(), rand()], c: Math.floor(rand() * nC) }));
  const test = Array.from({ length: 15 }, () => ({ v: [rand(), rand()], c: Math.floor(rand() * nC) }));
  const out = test.map(p => { const s = knnSteps(train, p.v, k); return { nn: s.nn.map(x => x.i), votes: s.votes, tied: s.tied, cls: s.cls }; });
  cases.push({ nC, k, train, test, out, acc: evaluate(train, test, k, nC).acc });
}
process.stdout.write(JSON.stringify(cases));

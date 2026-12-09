// k-평균·선형 회귀·퍼셉트론 결과를 JSON으로 내보낸다. verify_ml.py가 scikit-learn과 비교.
import { run } from '../js/ml/kmeans.js';
import { ols, gdStep, mse } from '../js/ml/linreg.js';
import { epoch, errors } from '../js/ml/perceptron.js';
let seed = 7; const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const km = [], lr = [], pc = [];
for (let t = 0; t < 100; t++) {
  const K = 2 + (t % 4), n = 15 + Math.floor(rand() * 40);
  const pts = Array.from({ length: n }, () => [rand(), rand()]);
  const init = pts.slice(0, K).map(p => [...p]);
  km.push({ pts, init, ...run(pts, init, 300) });
  const xs = Array.from({ length: n }, () => rand()), w0 = rand() * 2 - 1, b0 = rand();
  const ys = xs.map(x => w0 * x + b0 + (rand() - 0.5) * 0.3);
  let m = { w: 0, b: 0 }; for (let i = 0; i < 20000; i++) { const s = gdStep(xs, ys, m.w, m.b, 0.5); m = { w: s.w, b: s.b }; }
  lr.push({ xs, ys, ols: ols(xs, ys), gd: m, mse: mse(xs, ys, m.w, m.b) });
  // 직선으로 나뉘는 데이터
  const a = rand() * 2 - 1, c = rand() * 0.4 + 0.3;
  const P = Array.from({ length: n }, () => { const v = [rand(), rand()]; return { v, c: v[1] - a * (v[0] - 0.5) - c >= 0 ? 1 : 0 }; })
    .filter(p => Math.abs(p.v[1] - a * (p.v[0] - 0.5) - c) > 0.03);
  let M = { w: [0, 0], b: 0 }, ep = 0; for (; ep < 5000; ep++) { const r = epoch(M, P, 0.1); M = r.m; if (!r.errs) break; }
  pc.push({ P, M, ep, errs: errors(M, P) });
}
process.stdout.write(JSON.stringify({ km, lr, pc }));
// 로지스틱 회귀: 경사 하강을 오래 돌린 결과
import { gdStep as lgStep } from '../js/ml/logreg.js';
const lg = [];
for (let t = 0; t < 50; t++) {
  const n = 20 + Math.floor(rand() * 30), x0 = 0.3 + rand() * 0.4;
  const xs = Array.from({ length: n }, () => rand());
  const ys = xs.map(x => (rand() < 1 / (1 + Math.exp(-8 * (x - x0))) ? 1 : 0));
  let m = { w: 0, b: 0 }; for (let i = 0; i < 200000; i++) { const s = lgStep(xs, ys, m, 2); m = { w: s.w, b: s.b }; }
  lg.push({ xs, ys, m });
}
process.stdout.write('\n' + JSON.stringify({ lg }));

"""js/ml 의 k-평균·선형 회귀·퍼셉트론을 scikit-learn과 비교한다.
실행: node tests/ml_export.mjs > /tmp/ml.json && python tests/verify_ml.py /tmp/ml.json
- k-평균: 같은 시작 중심으로 KMeans(init=중심, n_init=1, algorithm='lloyd')와 중심·배정 일치
- 선형 회귀: 최소제곱 해와 경사 하강 결과가 LinearRegression과 일치
- 로지스틱 회귀: 경사 하강 결과가 규제 없는 LogisticRegression과 계수가 같거나 손실이 같음(최솟값이 평평한 경우)
- 퍼셉트론: 직선으로 나뉘는 데이터에서 오류 0으로 수렴, 같은 순서·학습률의 sklearn Perceptron과 가중치 일치
"""
import json, sys
import numpy as np
from sklearn.cluster import KMeans
from sklearn.linear_model import LinearRegression, Perceptron

raw = open(sys.argv[1]).read().split("\n")
D = json.loads(raw[0]); LG = json.loads(raw[1])["lg"] if len(raw) > 1 else []
ok_km = 0
for c in D["km"]:
    X = np.array(c["pts"]); init = np.array(c["init"])
    sk = KMeans(n_clusters=len(init), init=init, n_init=1, algorithm="lloyd", tol=0, max_iter=300).fit(X)
    if np.allclose(sk.cluster_centers_, np.array(c["centers"]), atol=1e-9) and (sk.labels_ == np.array(c["labels"])).all(): ok_km += 1
ok_ols = ok_gd = 0
for c in D["lr"]:
    X = np.array(c["xs"]).reshape(-1, 1); y = np.array(c["ys"])
    sk = LinearRegression().fit(X, y)
    if abs(sk.coef_[0] - c["ols"]["w"]) < 1e-9 and abs(sk.intercept_ - c["ols"]["b"]) < 1e-9: ok_ols += 1
    if abs(sk.coef_[0] - c["gd"]["w"]) < 1e-4 and abs(sk.intercept_ - c["gd"]["b"]) < 1e-4: ok_gd += 1
ok_pc = ok_sk = 0
for c in D["pc"]:
    if c["errs"] == 0: ok_pc += 1
    X = np.array([p["v"] for p in c["P"]]); y = np.array([p["c"] for p in c["P"]])
    if len(set(y)) < 2: ok_sk += 1; continue
    sk = Perceptron(max_iter=5000, tol=None, shuffle=False, eta0=0.1).fit(X, y)
    if (sk.predict(X) == y).all() and np.allclose(sk.coef_[0], c["M"]["w"]) and np.isclose(sk.intercept_[0], c["M"]["b"]): ok_sk += 1
from sklearn.linear_model import LogisticRegression
ok_lg = 0; n_lg = 0; n_sep = 0
for c in LG:
    y = np.array(c["ys"])
    if len(set(y)) < 2: continue
    xs = np.array(c["xs"])
    if xs[y == 1].min() > xs[y == 0].max() or xs[y == 0].min() > xs[y == 1].max():
        n_sep += 1; continue   # 완전히 갈리는 데이터: 최솟값이 없어 계수가 끝없이 커짐(비교 제외)
    n_lg += 1
    X = np.array(c["xs"]).reshape(-1, 1)
    sk = LogisticRegression(C=np.inf, tol=1e-12, max_iter=10000).fit(X, y)
    def L(w, b):
        p = np.clip(1 / (1 + np.exp(-(w * X[:, 0] + b))), 1e-12, 1 - 1e-12)
        return -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
    same = abs(sk.coef_[0][0] - c["m"]["w"]) < 1e-3 and abs(sk.intercept_[0] - c["m"]["b"]) < 1e-3
    if same or L(c["m"]["w"], c["m"]["b"]) <= L(sk.coef_[0][0], sk.intercept_[0]) + 1e-6: ok_lg += 1
n = len(D["km"])
print(f"k-평균 중심·배정 일치: {ok_km}/{n}")
print(f"최소제곱 해 일치: {ok_ols}/{n}")
print(f"경사 하강 → 최소제곱 수렴: {ok_gd}/{n}")
print(f"퍼셉트론 오류 0 수렴: {ok_pc}/{n} (sklearn Perceptron과 가중치까지 일치: {ok_sk}/{n})")
print(f"로지스틱 경사 하강 → LogisticRegression(규제 없음)과 계수 일치 또는 손실 같음: {ok_lg}/{n_lg} (완전히 갈리는 {n_sep}세트 제외)")
sys.exit(0 if ok_km == ok_ols == ok_gd == ok_pc == ok_sk == n and ok_lg == n_lg else 1)

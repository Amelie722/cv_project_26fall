"""js/ml/knn.js 의 kNN 결과를 scikit-learn과 비교한다.
실행: node tests/knn_export.mjs > /tmp/knn.json && python tests/verify_knn.py /tmp/knn.json
- 이웃 k개: KNeighborsClassifier.kneighbors 와 같은 점을 고르는지
- 판정: 표가 갈리지 않은 경우 predict 와 같은지
- 동점: 웹앱 규칙(동점인 반 가운데 가장 가까운 이웃의 반)을 따르는지
"""
import json, sys
import numpy as np
from sklearn.neighbors import KNeighborsClassifier

cases = json.load(open(sys.argv[1]))
n_q = n_nn = n_cls = n_tie = n_tie_ok = 0
for case in cases:
    X = np.array([p["v"] for p in case["train"]]); y = np.array([p["c"] for p in case["train"]])
    Q = np.array([p["v"] for p in case["test"]])
    k = case["k"]
    clf = KNeighborsClassifier(n_neighbors=k, algorithm="brute").fit(X, y)
    _, idx = clf.kneighbors(Q)
    pred = clf.predict(Q)
    for qi, o in enumerate(case["out"]):
        n_q += 1
        if sorted(o["nn"]) == sorted(idx[qi].tolist()): n_nn += 1
        if len(o["tied"]) == 1:
            if o["cls"] == pred[qi]: n_cls += 1
            else: n_cls += 0
        else:
            n_tie += 1
            first = next(i for i in idx[qi] if y[i] in o["tied"])  # idx는 거리순
            if o["cls"] == y[first]: n_tie_ok += 1
no_tie = n_q - n_tie
print(f"질의 {n_q}개")
print(f"이웃 k개 일치: {n_nn}/{n_q}")
print(f"판정 일치(동점 아님): {n_cls}/{no_tie}")
print(f"동점 규칙 일치: {n_tie_ok}/{n_tie}")
sys.exit(0 if n_nn == n_q and n_cls == no_tie and n_tie_ok == n_tie else 1)

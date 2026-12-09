# 몸으로 배우는 기계학습

고등학생이 웹캠 앞에서 몸을 움직여 기계학습 알고리즘의 판단 절차를 다루는 웹앱.
논문 「고등학생의 기계학습 알고리즘 학습을 위한 컴퓨터 비전 기반 체화학습 웹앱 설계·개발」의 개발 산출물이다.

- 설계 근거: 웹 설계 계획서(학습 요소 E1~E7 × 설계 원리 DP1~DP7 매트릭스)
- 현재 구현: 공통 틀 + A1 내가 kNN. A0, A2~A5는 준비 중

## 실행

```bash
python serve.py          # http://localhost:8765
```

- 카메라 API는 localhost나 HTTPS에서만 동작한다. `index.html`을 파일로 바로 열지 않는다.
- 배포는 GitHub Pages 같은 HTTPS 정적 호스팅에 폴더를 그대로 올린다.
- 카메라가 없으면 마우스로 같은 활동을 한다.
- 처음 카메라를 켤 때 MediaPipe 인식 모델을 CDN에서 내려받는다.

## 개인정보

- 영상은 브라우저 안(MediaPipe WASM)에서만 처리하고 저장·전송하지 않는다.
- 저장하는 것: 자세에서 계산한 특징 값 3개(팔 벌림, 손 높이, 팔꿈치 굽힘)와 라벨, 활동 기록. 모두 브라우저 localStorage에 있다.
- 교사는 시작 화면의 '교사 설정과 기록'에서 활동 기록을 CSV로 내려받는다.

## 활동 구성과 설계 원리

| 활동 | 알고리즘 | 학습 요소 | 상태 |
| --- | --- | --- | --- |
| A0 규칙이냐 데이터냐 | 임계값 규칙 vs kNN | E1 | 준비 중 |
| A1 내가 kNN | kNN 분류 | E2 E3 E4 E6 | 구현 |
| A2 내 손이 중심 | k-평균 | E1 E4 | 준비 중 |
| A3 내 팔이 회귀선 | 선형 회귀 | E1 E5 | 준비 중 |
| A4 내 팔이 경계선 | 퍼셉트론 | E2 E4 E5 E6 | 준비 중 |
| A5 고장 난 AI 찾기 | kNN 편향 실험 | E7 | 준비 중 |

모든 활동은 같은 5단계를 거친다.

| 단계 | 내용 | 설계 원리 |
| --- | --- | --- |
| ① 개념 먼저 | 판단 절차 3단계 제시, 미리 생각하기 질문 | DP7, DP3 |
| ② 몸으로 데이터 모으기 | 상황 카드, 3초 뒤 촬영, 웹캠 영상 위 특징 공간에 점이 바로 찍힘 | DP1, DP2, DP4, DP6 |
| ③ 내가 알고리즘 | 학생이 이웃을 직접 고르고 판단을 확정 | DP1, DP5 |
| ④ 기계와 비교 | 거리 → 이웃 → 다수결을 한 단계씩 공개, 시험 정확도, 기계 속이기 | DP3, DP5, DP6 |
| ⑤ 정리 | 성찰 질문에 답 기록 | DP7 |

## 파일 구조

```
index.html, css/style.css, serve.py
js/app.js                 시작 화면(허브), 활동 화면 골격, 웹캠 겹침 그래프, 특징 수치 패널
js/core/vision.js         MediaPipe 몸 자세·손 추적
js/core/features.js       랜드마크 → 특징 값(어깨너비로 정규화)
js/core/plot.js           특징 공간 그래프
js/core/log.js            활동 기록, CSV
js/core/settings.js       교사 설정
js/ml/knn.js              kNN(설명용 구현, 단계별 중간 결과 반환)
js/activities/a1-knn.js   A1 활동
tests/                    알고리즘 정확성 검토
```

## 알고리즘 정확성 검토

```bash
pip install scikit-learn numpy
node tests/knn_export.mjs > /tmp/knn.json && python tests/verify_knn.py /tmp/knn.json
```

무작위 데이터 200세트(질의 3,000개)에서 scikit-learn `KNeighborsClassifier`와 비교한다.
이웃 k개, 표가 갈리지 않은 판정, 동점 규칙(동점인 반 가운데 가장 가까운 이웃의 반)이 모두 일치해야 통과한다.

// 랜드마크 → 특징 값. 활동마다 특징 묶음(set) 하나를 쓴다.
// set = { model, features: {키: {name, unit, min, max, formula}}, extract(cam, aspect), overlay }

// ---------- 몸(Pose 33개) ----------
// 모든 길이는 어깨너비로 나눈다. 카메라와 가깝든 멀든 비슷한 값이 나오게 하려는 것.
const visible = (lm, ids) => ids.every(i => lm[i] && (lm[i].visibility ?? 1) > 0.5);
const r2 = v => Math.round(v * 100) / 100;

export const POSE = {
  model: 'pose',
  part: '몸',
  features: {
    spread: { name: '팔 벌림', unit: '어깨너비의 배', min: 0, max: 4.5, formula: '두 손목 사이 거리 ÷ 어깨너비' },
    height: { name: '손 높이', unit: '어깨너비의 배', min: -2.5, max: 2.5, formula: '(어깨 높이 − 두 손목 평균 높이) ÷ 어깨너비' },
    bend: { name: '팔꿈치 굽힘', unit: '도', min: 0, max: 150, formula: '180° − 왼팔(화면 오른쪽) 팔꿈치 각도' },
  },
  used: [11, 12, 13, 15, 16],
  extract(cam, aspect = 4 / 3) {
    const lm = cam.pose;
    if (!lm || !visible(lm, this.used)) return null;
    const P = i => ({ x: lm[i].x * aspect, y: lm[i].y });
    const ls = P(11), rs = P(12), le = P(13), lw = P(15), rw = P(16);
    const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y) || 1e-3;
    const a1 = Math.atan2(ls.y - le.y, ls.x - le.x), a2 = Math.atan2(lw.y - le.y, lw.x - le.x);
    let ang = Math.abs(a1 - a2) * 180 / Math.PI; if (ang > 180) ang = 360 - ang;
    return {
      spread: r2(Math.hypot(lw.x - rw.x, lw.y - rw.y) / sw),
      height: r2(((ls.y + rs.y) / 2 - (lw.y + rw.y) / 2) / sw),
      bend: Math.round(180 - ang),
    };
  },
};
export const SKELETON = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];

// ---------- 얼굴(Face Landmarker 블렌드셰이프) ----------
// 블렌드셰이프 = 모델이 얼굴 랜드마크에서 계산한 표정 근육 움직임 점수(0~1)
const avg2 = (b, a, c) => r2(((b[a] ?? 0) + (b[c] ?? 0)) / 2);
export const FACE = {
  model: 'face',
  part: '얼굴',
  features: {
    jaw: { name: '입 벌림', unit: '0~1', min: 0, max: 1, formula: '블렌드셰이프 jawOpen' },
    brow: { name: '눈썹 올림', unit: '0~1', min: 0, max: 1, formula: '블렌드셰이프 browInnerUp' },
    smile: { name: '입꼬리 올림', unit: '0~1', min: 0, max: 1, formula: '블렌드셰이프 mouthSmileLeft·Right 평균' },
    blink: { name: '눈 감김', unit: '0~1', min: 0, max: 1, formula: '블렌드셰이프 eyeBlinkLeft·Right 평균' },
  },
  // 강조할 얼굴 랜드마크: 입술 안쪽 위·아래, 입꼬리, 눈썹, 눈꺼풀
  used: [13, 14, 61, 291, 105, 334, 159, 145, 386, 374],
  extract(cam) {
    const b = cam.blend; if (!b) return null;
    return { jaw: r2(b.jawOpen ?? 0), brow: r2(b.browInnerUp ?? 0), smile: avg2(b, 'mouthSmileLeft', 'mouthSmileRight'), blink: avg2(b, 'eyeBlinkLeft', 'eyeBlinkRight') };
  },
};

// ---------- 몸: 단체사진 포즈(A2) ----------
export const POSE_GROUP = {
  model: 'pose',
  part: '몸',
  features: {
    spread: POSE.features.spread,
    height: POSE.features.height,
    tilt: { name: '몸 기울기', unit: '도', min: -35, max: 35, formula: '어깨선 기울기(화면 기준, 오른쪽이 내려가면 +)' },
  },
  used: [11, 12, 15, 16],
  extract(cam, aspect = 4 / 3) {
    const lm = cam.pose;
    if (!lm || !visible(lm, this.used)) return null;
    const P = i => ({ x: (1 - lm[i].x) * aspect, y: lm[i].y });   // 화면(거울) 기준
    const a = P(11), b = P(12), lw = P(15), rw = P(16);
    const sw = Math.hypot(a.x - b.x, a.y - b.y) || 1e-3;
    const [L, R] = a.x < b.x ? [a, b] : [b, a];
    return {
      spread: r2(Math.hypot(lw.x - rw.x, lw.y - rw.y) / sw),
      height: r2(((a.y + b.y) / 2 - (lw.y + rw.y) / 2) / sw),
      tilt: Math.round(Math.atan2(R.y - L.y, R.x - L.x) * 180 / Math.PI),
    };
  },
};

// ---------- 몸: 거북목(A3) ----------
// 정면 카메라 기준. 고개를 앞으로 빼면 코가 어깨선에 가까워지고(목 높이↓) 얼굴이 커진다(얼굴 크기↑)
export const NECK = {
  model: 'pose',
  part: '몸',
  features: {
    neck: { name: '목 높이', unit: '어깨너비의 배', min: 0, max: 1.2, formula: '(어깨 중앙 높이 − 코 높이) ÷ 어깨너비' },
    near: { name: '얼굴 크기', unit: '어깨너비의 배', min: 0.1, max: 0.6, formula: '두 귀 사이 거리 ÷ 어깨너비' },
  },
  used: [0, 7, 8, 11, 12],
  extract(cam, aspect = 4 / 3) {
    const lm = cam.pose;
    if (!lm || !visible(lm, this.used)) return null;
    const P = i => ({ x: lm[i].x * aspect, y: lm[i].y });
    const n = P(0), le = P(7), re = P(8), a = P(11), b = P(12);
    const sw = Math.hypot(a.x - b.x, a.y - b.y) || 1e-3;
    return { neck: r2(((a.y + b.y) / 2 - n.y) / sw), near: r2(Math.hypot(le.x - re.x, le.y - re.y) / sw) };
  },
};

// ---------- 얼굴: 졸음(A4) ----------
// 고개 숙임 = 눈과 턱 사이에서 코끝이 어디쯤 있는지. 고개를 숙이면 코끝이 턱 쪽으로 내려가 값이 커진다
export const DROWSY = {
  model: 'face',
  part: '얼굴',
  features: {
    blink: FACE.features.blink,
    down: { name: '고개 숙임', unit: '0~1', min: 0.3, max: 0.8, formula: '(코끝 높이 − 눈 높이) ÷ (턱 높이 − 눈 높이)' },
    jaw: FACE.features.jaw,
  },
  used: [1, 33, 263, 152, 159, 145, 386, 374],
  extract(cam) {
    const b = cam.blend, lm = cam.face; if (!b || !lm) return null;
    const eye = (lm[33].y + lm[263].y) / 2, chin = lm[152].y;
    return { blink: avg2(b, 'eyeBlinkLeft', 'eyeBlinkRight'), down: r2((lm[1].y - eye) / ((chin - eye) || 1e-3)), jaw: r2(b.jawOpen ?? 0) };
  },
};

// ---------- 손(Hand Landmarker 21개, A0) ----------
// 손가락 펴짐 = 손목에서 손끝까지 ÷ 손목에서 둘째 마디까지. 1.0 근처면 굽힘, 1.4 이상이면 폄
const TIPS = [4, 8, 12, 16, 20], PIPS = [2, 6, 10, 14, 18];
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export const HAND = {
  model: 'hand',
  part: '손',
  features: {
    fingers: { name: '펴진 손가락', unit: '개(0~5)', min: 0, max: 5, formula: '손가락마다 (손목→손끝 ÷ 손목→둘째 마디 − 1.0) ÷ 0.4 를 0~1로 잘라 더함' },
    open: { name: '손끝 벌림', unit: '손바닥 길이의 배', min: 0, max: 1.6, formula: '이웃한 손끝 사이 거리의 합 ÷ 손바닥 길이(손목→가운뎃손가락 뿌리)' },
  },
  used: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 9],   // 손목, 둘째 마디, 손끝, 손바닥 기준점
  extract(cam) {
    const h = cam.hands?.[0]; if (!h) return null;
    const palm = dist(h[0], h[9]) || 1e-3;
    const fingers = TIPS.reduce((s, t, i) => s + Math.min(1, Math.max(0, (dist(h[0], h[t]) / (dist(h[0], h[PIPS[i]]) || 1e-3) - 1.0) / 0.4)), 0);
    let gap = 0; for (let i = 0; i < 4; i++) gap += dist(h[TIPS[i]], h[TIPS[i + 1]]);
    return { fingers: r2(fingers), open: r2(gap / palm) };
  },
};
export const HAND_LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

// ---------- 좌표 변환 ----------
const clamp01 = v => Math.min(1, Math.max(0, v));
export const norm = (set, key, v) => { const f = set.features[key]; return clamp01((v - f.min) / (f.max - f.min)); };
export const denorm = (set, key, t) => { const f = set.features[key]; return f.min + t * (f.max - f.min); };
export const toVec = (set, raw, fx, fy) => [norm(set, fx, raw[fx]), norm(set, fy, raw[fy])];

// 몸 자세 랜드마크(MediaPipe Pose, 33개) → 특징 값
// 모든 길이는 어깨너비로 나눈다. 카메라와 가깝든 멀든 비슷한 값이 나오게 하려는 것.

export const FEATURES = {
  spread: {
    name: '팔 벌림', unit: '어깨너비의 배', min: 0, max: 4.5,
    formula: '두 손목 사이 거리 ÷ 어깨너비',
  },
  height: {
    name: '손 높이', unit: '어깨너비의 배', min: -2.5, max: 2.5,
    formula: '(어깨 높이 − 두 손목 평균 높이) ÷ 어깨너비',
  },
  bend: {
    name: '팔꿈치 굽힘', unit: '도', min: 0, max: 150,
    formula: '180° − 왼팔(화면 오른쪽) 팔꿈치 각도',
  },
};

// 특징 계산에 쓰는 랜드마크: 11·12 어깨, 13 팔꿈치, 15·16 손목
export const USED_LANDMARKS = [11, 12, 13, 15, 16];
export const SKELETON = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];

const visible = (lm, ids) => ids.every(i => lm[i] && (lm[i].visibility ?? 1) > 0.5);

// aspect = 영상 가로 ÷ 세로. 정규화 좌표의 가로·세로 비율을 맞춘다.
export function extract(lm, aspect = 4 / 3) {
  if (!lm || !visible(lm, USED_LANDMARKS)) return null;
  const P = i => ({ x: lm[i].x * aspect, y: lm[i].y });
  const ls = P(11), rs = P(12), le = P(13), lw = P(15), rw = P(16);
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y) || 1e-3;
  const spread = Math.hypot(lw.x - rw.x, lw.y - rw.y) / sw;
  const height = ((ls.y + rs.y) / 2 - (lw.y + rw.y) / 2) / sw;
  const a1 = Math.atan2(ls.y - le.y, ls.x - le.x), a2 = Math.atan2(lw.y - le.y, lw.x - le.x);
  let ang = Math.abs(a1 - a2) * 180 / Math.PI; if (ang > 180) ang = 360 - ang;
  return { spread: round(spread), height: round(height), bend: Math.round(180 - ang), shoulder: round(sw) };
}

const round = v => Math.round(v * 100) / 100;
const clamp01 = v => Math.min(1, Math.max(0, v));

// 특징 값 → 그래프 좌표(0~1)
export const norm = (key, v) => clamp01((v - FEATURES[key].min) / (FEATURES[key].max - FEATURES[key].min));
export const denorm = (key, t) => FEATURES[key].min + t * (FEATURES[key].max - FEATURES[key].min);
export const toVec = (raw, fx, fy) => [norm(fx, raw[fx]), norm(fy, raw[fy])];

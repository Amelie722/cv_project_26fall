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

// ---------- 좌표 변환 ----------
const clamp01 = v => Math.min(1, Math.max(0, v));
export const norm = (set, key, v) => { const f = set.features[key]; return clamp01((v - f.min) / (f.max - f.min)); };
export const denorm = (set, key, t) => { const f = set.features[key]; return f.min + t * (f.max - f.min); };
export const toVec = (set, raw, fx, fy) => [norm(set, fx, raw[fx]), norm(set, fy, raw[fy])];

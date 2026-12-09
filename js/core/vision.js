// 카메라 입력: MediaPipe Tasks Vision(몸 자세 + 손). 영상은 브라우저 안에서만 처리하고 저장·전송하지 않는다.
// 카메라가 없으면 마우스로 같은 활동을 한다.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const cam = {
  on: false,
  video: null,
  pose: null,        // 최근 몸 랜드마크 33개(원본 좌표, 거울 반전 전)
  hand: null,        // { x, y, pinch } 화면 기준 0~1(거울 반전, 위가 0)
  wantHands: false,  // 손 포인터가 필요한 단계에서만 손 추적
};

let poser = null, hander = null, lastT = -1, smooth = null;

export async function startCamera(video, status = () => {}) {
  status('인식 모델을 내려받는 중… (처음 한 번)');
  const vision = await import(`${MP}/vision_bundle.mjs`);
  const fileset = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
  poser = await vision.PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1,
  });
  hander = await vision.HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: HAND_MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1,
  });
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  video.srcObject = stream;
  await video.play();
  cam.video = video;
  cam.on = true;
  status('카메라 켜짐');
}

// 매 프레임 호출
export function tick() {
  const v = cam.video;
  if (!cam.on || !poser || !v || v.readyState < 2 || v.currentTime === lastT) return;
  lastT = v.currentTime;
  const now = performance.now();
  const r = poser.detectForVideo(v, now);
  cam.pose = r.landmarks?.[0] ?? null;
  if (!cam.wantHands) { cam.hand = null; return; }
  const h = hander.detectForVideo(v, now).landmarks?.[0];
  if (!h) { cam.hand = null; return; }
  const tip = h[8], thumb = h[4], wrist = h[0], mid = h[9];
  const size = Math.hypot(wrist.x - mid.x, wrist.y - mid.y) || 0.1;
  const pinch = Math.hypot(tip.x - thumb.x, tip.y - thumb.y) / size < 0.35;
  const p = { x: 1 - (tip.x + thumb.x) / 2, y: (tip.y + thumb.y) / 2 };
  smooth = smooth ? { x: smooth.x + (p.x - smooth.x) * 0.5, y: smooth.y + (p.y - smooth.y) * 0.5 } : p;
  cam.hand = { ...smooth, pinch };
}

export const aspect = () => (cam.video?.videoWidth || 640) / (cam.video?.videoHeight || 480);

// 카메라 입력: MediaPipe Tasks Vision(몸 자세·얼굴·손). 영상은 브라우저 안에서만 처리하고 저장·전송하지 않는다.
// 활동마다 필요한 인식 모델만 불러 노트북 부담을 줄인다. 카메라가 없으면 마우스로 같은 활동을 한다.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELS = {
  pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  hand: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
};

export const cam = {
  on: false,
  video: null,
  pose: null,        // 몸 랜드마크 33개(원본 좌표, 거울 반전 전)
  face: null,        // 얼굴 랜드마크 478개
  blend: null,       // 얼굴 블렌드셰이프 { jawOpen: 0.3, ... }
  hands: null,       // 손 랜드마크 21개 배열들
  hand: null,        // 포인터 { x, y, pinch } 화면 기준 0~1(거울 반전, 위가 0)
  want: new Set(),   // 지금 활동이 쓰는 모델
  wantPointer: false,
};

let vision = null, fileset = null, lastT = -1, smooth = null;
const runners = {};
const loading = {};

async function load(kind) {
  if (runners[kind]) return;
  if (loading[kind]) return loading[kind];
  loading[kind] = (async () => {
    vision ||= await import(`${MP}/vision_bundle.mjs`);
    fileset ||= await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
    const base = { baseOptions: { modelAssetPath: MODELS[kind], delegate: 'GPU' }, runningMode: 'VIDEO' };
    if (kind === 'pose') runners.pose = await vision.PoseLandmarker.createFromOptions(fileset, { ...base, numPoses: 1 });
    if (kind === 'face') runners.face = await vision.FaceLandmarker.createFromOptions(fileset, { ...base, numFaces: 1, outputFaceBlendshapes: true });
    if (kind === 'hand') runners.hand = await vision.HandLandmarker.createFromOptions(fileset, { ...base, numHands: 1 });
  })();
  return loading[kind];
}

// 활동이 쓰는 모델 지정. 카메라가 켜져 있으면 바로 불러온다.
export async function useModels(kinds, status = () => {}) {
  cam.want = new Set(kinds);
  if (!cam.on) return;
  status('모델 내려받는 중…');
  for (const k of kinds) await load(k);
  status('켜짐');
}

export async function startCamera(video, status = () => {}) {
  status('모델 내려받는 중…');
  for (const k of cam.want) await load(k);
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  video.srcObject = stream;
  await video.play();
  cam.video = video;
  cam.on = true;
  status('켜짐');
}

// 매 프레임 호출
export function tick() {
  const v = cam.video;
  if (!cam.on || !v || v.readyState < 2 || v.currentTime === lastT) return;
  lastT = v.currentTime;
  const now = performance.now();
  if (cam.want.has('pose') && runners.pose) cam.pose = runners.pose.detectForVideo(v, now).landmarks?.[0] ?? null;
  if (cam.want.has('face') && runners.face) {
    const r = runners.face.detectForVideo(v, now);
    cam.face = r.faceLandmarks?.[0] ?? null;
    const cats = r.faceBlendshapes?.[0]?.categories;
    cam.blend = cats ? Object.fromEntries(cats.map(c => [c.categoryName, c.score])) : null;
  }
  if ((cam.want.has('hand') || cam.wantPointer) && runners.hand) {
    const h = runners.hand.detectForVideo(v, now).landmarks?.[0];
    cam.hands = h ? [h] : null;
    cam.hand = h && cam.wantPointer ? pointerFrom(h) : null;
  } else cam.hand = null;
}

function pointerFrom(h) {
  const tip = h[8], thumb = h[4], wrist = h[0], mid = h[9];
  const size = Math.hypot(wrist.x - mid.x, wrist.y - mid.y) || 0.1;
  const pinch = Math.hypot(tip.x - thumb.x, tip.y - thumb.y) / size < 0.35;
  const p = { x: 1 - (tip.x + thumb.x) / 2, y: (tip.y + thumb.y) / 2 };
  smooth = smooth ? { x: smooth.x + (p.x - smooth.x) * 0.5, y: smooth.y + (p.y - smooth.y) * 0.5 } : p;
  return { ...smooth, pinch };
}

export const aspect = () => (cam.video?.videoWidth || 640) / (cam.video?.videoHeight || 480);

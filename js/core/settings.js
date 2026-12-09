// 교사 설정. 브라우저 localStorage에 저장.
const KEY = 'mtl.settings';
const DEFAULTS = {
  lockCompare: true,   // ③에서 '확정'을 눌러야 ④가 열림 (DP5)
  showDP: false,       // 화면 요소 옆에 설계 원리 꼬리표 표시(교사·연구자용)
  light: false,        // 밝은 화면(프로젝터용). 기본은 어두운 게임 화면
};
export const settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
export function saveSettings() { localStorage.setItem(KEY, JSON.stringify(settings)); }

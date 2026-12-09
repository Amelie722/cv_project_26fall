// 교사 설정. 브라우저 localStorage에 저장.
const KEY = 'mtl.settings';
const DEFAULTS = {
  lockCompare: true,   // ③에서 '확정'을 눌러야 ④가 열림 (DP5)
};
export const settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
export function saveSettings() { localStorage.setItem(KEY, JSON.stringify(settings)); }

// 활동 기록: 사용자 평가(3.6절)에서 학생의 사용 흐름을 확인하는 보조 자료.
// 브라우저 localStorage에만 저장하고, 교사가 CSV로 내려받는다. 영상·랜드마크 원본은 기록하지 않는다.
const KEY = 'mtl.log';
const rows = JSON.parse(localStorage.getItem(KEY) || '[]');

export function getGroup() { return localStorage.getItem('mtl.group') || ''; }
export function setGroup(g) { localStorage.setItem('mtl.group', g); }

export function log(activity, event, detail = '') {
  rows.push({
    time: new Date().toISOString(),
    group: getGroup(),
    activity, event,
    detail: typeof detail === 'string' ? detail : JSON.stringify(detail),
  });
  localStorage.setItem(KEY, JSON.stringify(rows));
}

export const logCount = () => rows.length;

export function downloadCSV() {
  const esc = s => `"${String(s).replace(/"/g, '""')}"`;
  const head = 'time,group,activity,event,detail';
  const body = rows.map(r => [r.time, r.group, r.activity, r.event, r.detail].map(esc).join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...body].join('\n')], { type: 'text/csv' }));
  a.download = `move-to-learn-log-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

export function clearLog() { rows.length = 0; localStorage.removeItem(KEY); }

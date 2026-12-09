// 특징 공간 그래프 그리기. 데이터 좌표는 0~1, 위쪽이 +.
export const COLORS = ['#d1495b', '#2e86ab', '#3d9a50', '#e0a030', '#7b5ea7'];

// 화면 테마: 어두운 게임 화면(기본) / 밝은 화면(body.light)
const light = () => document.body.classList.contains('light');
export const theme = () => light()
  ? { bg: '#ffffff', grid: '#eeeeee', axis: '#999999', text: '#333333', veil: '255,255,255', bone: 'rgba(60,60,60,.55)', dot: 'rgba(60,60,60,.35)' }
  : { bg: '#0f141e', grid: 'rgba(255,255,255,.06)', axis: 'rgba(255,255,255,.35)', text: '#c9d1e0', veil: '11,14,20', bone: 'rgba(255,255,255,.55)', dot: 'rgba(255,255,255,.35)' };
// 활동 코드가 쓰는 검정 계열 색을 어두운 화면에서는 밝게 바꾼다
const DARKS = ['#000', '#111', '#1d1d1f', '#222', '#333'];
const ink = c => {
  if (light() || typeof c !== 'string') return c;
  if (DARKS.includes(c)) return '#eef1f7';
  if (c === '#86868b') return '#8b94a7';
  return c.replace(/^rgba\(0,\s*0,\s*0,/, 'rgba(255,255,255,');
};

export function makePlot(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, PAD = 44;
  const X = x => PAD + x * (W - PAD - 12);
  const Y = y => H - PAD - y * (H - PAD - 12);
  const inv = (sx, sy) => ({ x: (sx - PAD) / (W - PAD - 12), y: (H - PAD - sy) / (H - PAD - 12) });

  return {
    ctx, W, H, X, Y, inv,
    clear() { ctx.clearRect(0, 0, W, H); ctx.fillStyle = theme().bg; ctx.fillRect(0, 0, W, H); },
    axes(xl, yl) {
      const t = theme(); ctx.strokeStyle = t.grid; ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        ctx.beginPath(); ctx.moveTo(X(i / 10), Y(0)); ctx.lineTo(X(i / 10), Y(1)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X(0), Y(i / 10)); ctx.lineTo(X(1), Y(i / 10)); ctx.stroke();
      }
      ctx.strokeStyle = t.axis; ctx.beginPath(); ctx.moveTo(X(0), Y(1)); ctx.lineTo(X(0), Y(0)); ctx.lineTo(X(1), Y(0)); ctx.stroke();
      ctx.fillStyle = t.text; ctx.font = '13px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(xl + ' →', X(1), H - 14);
      ctx.save(); ctx.translate(16, Y(0)); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'left'; ctx.fillText(yl + ' →', 0, 0); ctx.restore();
      ctx.textAlign = 'left';
    },
    // 결정 영역: fn(x, y) → 반 번호
    regions(fn, alpha = light() ? 0.13 : 0.2, step = 0.025) {
      for (let x = 0; x < 1; x += step) for (let y = 0; y < 1; y += step) {
        const c = fn([x + step / 2, y + step / 2]); if (c === null || c === undefined) continue;
        ctx.globalAlpha = alpha; ctx.fillStyle = COLORS[c];
        ctx.fillRect(X(x), Y(y + step), X(x + step) - X(x) + 1, Y(y) - Y(y + step) + 1);
      }
      ctx.globalAlpha = 1;
    },
    dot(v, color, r = 6, hollow = false, lw = 2.5) {
      ctx.beginPath(); ctx.arc(X(v[0]), Y(v[1]), r, 0, Math.PI * 2);
      color = ink(color);
      if (hollow) { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); } else { ctx.fillStyle = color; ctx.fill(); }
    },
    line(a, b, color = '#888', w = 1.5, dash = []) {
      ctx.setLineDash(dash); ctx.strokeStyle = ink(color); ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(b[0]), Y(b[1])); ctx.stroke(); ctx.setLineDash([]);
    },
    text(v, s, color = '#222', dx = 8, dy = -8, size = 12) {
      ctx.fillStyle = ink(color); ctx.font = `${size}px sans-serif`; ctx.fillText(s, X(v[0]) + dx, Y(v[1]) + dy);
    },
    star(v, color = '#111') {
      ctx.fillStyle = ink(color); ctx.font = '26px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★', X(v[0]), Y(v[1]) + 9); ctx.textAlign = 'left';
    },
    banner(s) {
      ctx.fillStyle = light() ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.85)'; ctx.font = 'bold 90px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(s, W / 2, H / 2 + 30); ctx.textAlign = 'left';
    },
  };
}

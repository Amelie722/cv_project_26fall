// 특징 공간 그래프 그리기. 데이터 좌표는 0~1, 위쪽이 +.
export const COLORS = ['#d1495b', '#2e86ab', '#3d9a50', '#e0a030', '#7b5ea7'];

export function makePlot(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, PAD = 44;
  const X = x => PAD + x * (W - PAD - 12);
  const Y = y => H - PAD - y * (H - PAD - 12);
  const inv = (sx, sy) => ({ x: (sx - PAD) / (W - PAD - 12), y: (H - PAD - sy) / (H - PAD - 12) });

  return {
    ctx, W, H, X, Y, inv,
    clear() { ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); },
    axes(xl, yl) {
      ctx.strokeStyle = '#eee'; ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        ctx.beginPath(); ctx.moveTo(X(i / 10), Y(0)); ctx.lineTo(X(i / 10), Y(1)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X(0), Y(i / 10)); ctx.lineTo(X(1), Y(i / 10)); ctx.stroke();
      }
      ctx.strokeStyle = '#999'; ctx.beginPath(); ctx.moveTo(X(0), Y(1)); ctx.lineTo(X(0), Y(0)); ctx.lineTo(X(1), Y(0)); ctx.stroke();
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(xl + ' →', X(1), H - 14);
      ctx.save(); ctx.translate(16, Y(0)); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'left'; ctx.fillText(yl + ' →', 0, 0); ctx.restore();
      ctx.textAlign = 'left';
    },
    // 결정 영역: fn(x, y) → 반 번호
    regions(fn, alpha = 0.13, step = 0.025) {
      for (let x = 0; x < 1; x += step) for (let y = 0; y < 1; y += step) {
        const c = fn([x + step / 2, y + step / 2]); if (c === null || c === undefined) continue;
        ctx.globalAlpha = alpha; ctx.fillStyle = COLORS[c];
        ctx.fillRect(X(x), Y(y + step), X(x + step) - X(x) + 1, Y(y) - Y(y + step) + 1);
      }
      ctx.globalAlpha = 1;
    },
    dot(v, color, r = 6, hollow = false, lw = 2.5) {
      ctx.beginPath(); ctx.arc(X(v[0]), Y(v[1]), r, 0, Math.PI * 2);
      if (hollow) { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); } else { ctx.fillStyle = color; ctx.fill(); }
    },
    line(a, b, color = '#888', w = 1.5, dash = []) {
      ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(b[0]), Y(b[1])); ctx.stroke(); ctx.setLineDash([]);
    },
    text(v, s, color = '#222', dx = 8, dy = -8, size = 12) {
      ctx.fillStyle = color; ctx.font = `${size}px sans-serif`; ctx.fillText(s, X(v[0]) + dx, Y(v[1]) + dy);
    },
    star(v, color = '#111') {
      ctx.fillStyle = color; ctx.font = '26px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★', X(v[0]), Y(v[1]) + 9); ctx.textAlign = 'left';
    },
    banner(s) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.font = 'bold 90px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(s, W / 2, H / 2 + 30); ctx.textAlign = 'left';
    },
  };
}

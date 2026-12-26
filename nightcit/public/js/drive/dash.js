// Приборная панель: спидометр, тахометр и передача
export function createDash(canvas) {
  const g = canvas.getContext('2d');
  const dial = (cx, value, max, marks, label, red) => {
    const cy = 92, r = 76, from = Math.PI * 0.75, sweep = Math.PI * 1.5;
    const at = (v) => from + (Math.min(v, max) / max) * sweep;
    g.fillStyle = '#0b0e1cf0';
    g.beginPath();
    g.arc(cx, cy, r + 8, 0, 7);
    g.fill();
    g.strokeStyle = '#8fa2c8';
    g.lineWidth = 3;
    g.stroke();
    if (red) {
      g.strokeStyle = '#ff3b4e';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(cx, cy, r - 5, at(red), at(max));
      g.stroke();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 12px system-ui, sans-serif';
    for (let v = 0; v <= max; v += marks / 2) {
      const a = at(v), big = v % marks === 0;
      g.strokeStyle = '#fff';
      g.lineWidth = big ? 2.5 : 1;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r - (big ? 12 : 7)), cy + Math.sin(a) * (r - (big ? 12 : 7)));
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.stroke();
      if (big) {
        g.fillStyle = '#fff';
        g.fillText(v, cx + Math.cos(a) * (r - 23), cy + Math.sin(a) * (r - 23));
      }
    }
    const a = at(value);
    g.strokeStyle = '#ff7a1a';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - Math.cos(a) * 12, cy - Math.sin(a) * 12);
    g.lineTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    g.stroke();
    g.fillStyle = '#22263c';
    g.beginPath();
    g.arc(cx, cy, 9, 0, 7);
    g.fill();
    g.fillStyle = '#9fb0d8';
    g.font = '11px system-ui, sans-serif';
    g.fillText(label, cx, cy + 62);
  };
  return (car, spec) => {
    const kmh = Math.abs(car.speed) * 3.6;
    g.clearRect(0, 0, canvas.width, canvas.height);
    dial(90, kmh, 260, 40, 'км/ч', 0);
    dial(330, car.rpm / 1000, 8, 1, 'x1000 об/мин', spec.redline / 1000);
    g.fillStyle = '#0b0e1cf0';
    g.beginPath();
    g.roundRect(176, 44, 68, 104, 14);
    g.fill();
    g.fillStyle = '#7cf6ff';
    g.font = 'bold 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(car.gear < 0 ? 'R' : Math.abs(car.speed) < 0.1 ? 'N' : `D${car.gear}`, 210, 74);
    g.fillStyle = '#fff';
    g.fillText(Math.round(kmh), 210, 118);
  };
}

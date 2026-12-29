// Общая громкость игры: у каждого места свой звук, а ручка одна
let level = 1;
const outs = new Map();
// куда подключать звук вместо ctx.destination
export function master(ctx) {
  let out = outs.get(ctx);
  if (!out) {
    out = ctx.createGain();
    out.gain.value = level;
    out.connect(ctx.destination);
    outs.set(ctx, out);
  }
  return out;
}
export function setMaster(v) {
  level = v;
  for (const [ctx, out] of outs) out.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}

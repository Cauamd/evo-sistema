// "Color to alpha": remove o fundo liso do recorte, preservando o glow original da logo.
import sharp from "sharp";
const [src, out, mode] = process.argv.slice(2);
const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, C = 4;
const px = (x, y) => [0, 1, 2].map((k) => data[(y * W + x) * C + k]);
const corners = [px(2, 2), px(W - 3, 2), px(2, H - 3), px(W - 3, H - 3)];
const bg = [0, 1, 2].map((k) => corners.reduce((s, c) => s + c[k], 0) / 4);
console.log("bg", bg.map(Math.round));
const outBuf = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  const p = [0, 1, 2].map((k) => data[i * C + k]);
  let a = 0;
  for (let k = 0; k < 3; k++) {
    const d = mode === "light" ? (bg[k] - p[k]) / bg[k] : (p[k] - bg[k]) / (255 - bg[k]);
    a = Math.max(a, d);
  }
  a = Math.min(1, Math.max(0, a));
  if (a < 0.03) a = 0;
  for (let k = 0; k < 3; k++) {
    const c = a ? (p[k] - bg[k] * (1 - a)) / a : 0;
    outBuf[i * 4 + k] = Math.max(0, Math.min(255, Math.round(c)));
  }
  outBuf[i * 4 + 3] = Math.round(a * 255);
}
await sharp(outBuf, { raw: { width: W, height: H, channels: 4 } }).trim({ threshold: 1 }).png().toFile(out);
const m = await sharp(out).metadata();
console.log(out, m.width, m.height);

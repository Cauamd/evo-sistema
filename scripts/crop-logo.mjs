// Recorta o cubo do brand book (02 Logo.png) sem redesenhar a logo.
import sharp from "sharp";
const src = process.argv[2];
const out = process.argv[3];
const [l, t, w, h] = process.argv.slice(4, 8).map(Number);
const img = await sharp(src).extract({ left: l, top: t, width: w, height: h }).png().toFile(out);
console.log(img);

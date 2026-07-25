// One-off asset pipeline: turns the AI-generated character images
// (character on a flat dark background) into transparent, trimmed,
// game-ready sprites in public/game/.
//
//   node scripts/process-sprites.js
//
// Uses a flood fill seeded from the image border so only the background
// becomes transparent — dark clothing inside the character outline is kept.
const sharp = require("sharp");
const path = require("path");

const GAME_DIR = path.join(__dirname, "..", "public", "game");
const SPRITES = ["trader-punk", "trader-suit", "trader-hacker"];
const TOLERANCE = 90; // max RGB distance from the border background color (bright magenta key)
const OUT_HEIGHT = 320;

function colorDist(data, i, r, g, b) {
  const dr = data[i] - r;
  const dg = data[i + 1] - g;
  const db = data[i + 2] - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

async function processSprite(name) {
  const src = path.join(GAME_DIR, `raw-${name}.png`);
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;

  // Seed background color from the four corners (they're all background).
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4];
  let br = 0, bg = 0, bb = 0;
  for (const c of corners) { br += data[c]; bg += data[c + 1]; bb += data[c + 2]; }
  br /= 4; bg /= 4; bb /= 4;

  // BFS flood fill from every border pixel.
  const visited = new Uint8Array(w * h);
  const queue = [];
  for (let x = 0; x < w; x++) { queue.push(x); queue.push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { queue.push(y * w); queue.push(y * w + w - 1); }

  while (queue.length) {
    const p = queue.pop();
    if (visited[p]) continue;
    visited[p] = 1;
    const i = p * 4;
    if (colorDist(data, i, br, bg, bb) > TOLERANCE) continue;
    data[i + 3] = 0; // background -> transparent
    const x = p % w, y = (p / w) | 0;
    if (x > 0) queue.push(p - 1);
    if (x < w - 1) queue.push(p + 1);
    if (y > 0) queue.push(p - w);
    if (y < h - 1) queue.push(p + w);
  }

  // Defringe: kill any leftover strongly-magenta pixels (anti-aliased halo).
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (data[i + 3] > 0 && data[i] > 170 && data[i + 2] > 170 && data[i + 1] < 110) {
      data[i + 3] = 0;
    }
  }

  // Bounding box of remaining opaque pixels.
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error(`${name}: everything became transparent — lower TOLERANCE`);

  const out = path.join(GAME_DIR, `${name}.png`);
  await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .resize({ height: OUT_HEIGHT, kernel: "nearest" })
    .png()
    .toFile(out);
  console.log(`${name}: ${maxX - minX + 1}x${maxY - minY + 1} -> ${out}`);
}

(async () => {
  for (const s of SPRITES) await processSprite(s);
})().catch((e) => { console.error(e); process.exit(1); });

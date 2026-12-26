// Architectural floorplan icon for room-floorplan (pure Node PNG generator).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}
function distToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function insideRoundRect(x, y, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x1 - r, x));
  const cy = Math.max(y0 + r, Math.min(y1 - r, y));
  return Math.hypot(x - cx, y - cy) <= r;
}

function mix(c1, c2, t) {
  const r = Math.round(((c1 >> 16) & 255) * (1 - t) + ((c2 >> 16) & 255) * t);
  const g = Math.round(((c1 >> 8) & 255) * (1 - t) + ((c2 >> 8) & 255) * t);
  const b = Math.round((c1 & 255) * (1 - t) + (c2 & 255) * t);
  return (r << 16) | (g << 8) | b;
}

const BG = 0x345747;       // architectural sage green
const PAPER = 0xf5f3ec;    // warm drafting cream
const SOFT = 0xd6e0da;     // soft interior fill
const GRID = 0x466d5b;     // subtle blueprint grid line

function sample(u, v) {
  let color = BG;
  // Subtle blueprint grid inside background
  if (Math.abs((u * 8) - Math.round(u * 8)) < 0.045 || Math.abs((v * 8) - Math.round(v * 8)) < 0.045) {
    color = GRID;
  }
  const stroke = 0.055;
  const half = stroke / 2;

  // Furniture blocks (soft muted fills)
  // Bed in top-left room
  if (insideRoundRect(u, v, 0.24, 0.24, 0.44, 0.44, 0.015)) {
    color = SOFT;
    if (insideRoundRect(u, v, 0.26, 0.26, 0.33, 0.31, 0.01) || insideRoundRect(u, v, 0.35, 0.26, 0.42, 0.31, 0.01)) {
      color = PAPER;
    }
  }
  // Sofa in right room
  if (insideRoundRect(u, v, 0.62, 0.32, 0.76, 0.50, 0.02)) {
    color = SOFT;
  }

  // Outer perimeter walls (with doorway opening on bottom)
  const walls = [
    [0.18, 0.18, 0.82, 0.18], // top
    [0.82, 0.18, 0.82, 0.82], // right
    [0.18, 0.82, 0.18, 0.18], // left
    [0.18, 0.82, 0.56, 0.82], // bottom-left
    [0.72, 0.82, 0.82, 0.82], // bottom-right
    [0.50, 0.18, 0.50, 0.52], // interior vertical wall (top)
    [0.50, 0.68, 0.50, 0.82], // interior vertical wall (bottom)
    [0.18, 0.54, 0.36, 0.54]  // interior horizontal divider
  ];
  let d = Infinity;
  for (const [x1, y1, x2, y2] of walls) {
    d = Math.min(d, distToSeg(u, v, x1, y1, x2, y2));
  }
  if (d <= half) return PAPER;

  // Interior door leaf & swing arc (hinge at 0.50, 0.68, radius 0.16)
  const dDoor1 = distToSeg(u, v, 0.50, 0.68, 0.34, 0.68);
  const arcR1 = Math.hypot(u - 0.50, v - 0.68);
  const inArc1 = u <= 0.50 && v <= 0.68 && Math.abs(arcR1 - 0.16) <= 0.014;
  // Exterior door leaf & swing arc (hinge at 0.56, 0.82, radius 0.16)
  const dDoor2 = distToSeg(u, v, 0.56, 0.82, 0.56, 0.66);
  const arcR2 = Math.hypot(u - 0.56, v - 0.82);
  const inArc2 = u >= 0.56 && v <= 0.82 && Math.abs(arcR2 - 0.16) <= 0.014;

  if (dDoor1 <= 0.016 || dDoor2 <= 0.016) return PAPER;
  if (inArc1 || inArc2) return mix(BG, PAPER, 0.78);

  return color;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // 2x2 supersampling for crisp edges
      let r = 0, g = 0, b = 0;
      for (const oy of [0.25, 0.75]) {
        for (const ox of [0.25, 0.75]) {
          const c = sample((x + ox) / n, (y + oy) / n);
          r += (c >> 16) & 255;
          g += (c >> 8) & 255;
          b += c & 255;
        }
      }
      const rgb = (Math.round(r / 4) << 16) | (Math.round(g / 4) << 8) | Math.round(b / 4);
      data.writeUIntBE(rgb, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated architectural icons: 180, 192, 512');

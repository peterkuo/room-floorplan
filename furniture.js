'use strict';

// Architectural catalog, top-down Canvas rendering, snap math, and starter layouts.
// All world units are centimeters (cm). Origin (0,0) is top-left of typical room bounds.

const FINISH_COLORS = [
  '#ece6da', // linen
  '#dfcfb9', // oak
  '#c7b195', // walnut
  '#d4e0d8', // sage
  '#d2dde3', // slate
  '#e5d2ca', // clay
  '#e2e2db', // stone
  '#5b645e'  // charcoal
];

const CATALOG_CATS = [
  { id: 'living', key: 'catLiving' },
  { id: 'bedroom', key: 'catBedroom' },
  { id: 'dining', key: 'catDining' },
  { id: 'bath', key: 'catBath' }
];

const CATALOG_ITEMS = [
  // Living
  { type: 'sofa', cat: 'living', key: 'fSofa', w: 220, d: 90, color: '#d4e0d8' },
  { type: 'loveseat', cat: 'living', key: 'fLoveseat', w: 155, d: 85, color: '#d2dde3' },
  { type: 'armchair', cat: 'living', key: 'fArmchair', w: 80, d: 80, color: '#e5d2ca' },
  { type: 'coffee', cat: 'living', key: 'fCoffee', w: 120, d: 60, color: '#dfcfb9' },
  { type: 'tv', cat: 'living', key: 'fTvConsole', w: 180, d: 42, color: '#c7b195' },
  { type: 'bookshelf', cat: 'living', key: 'fBookshelf', w: 100, d: 34, color: '#dfcfb9' },
  { type: 'rug', cat: 'living', key: 'fRug', w: 220, d: 150, color: '#ece6da', layer: 'floor' },
  { type: 'plant', cat: 'living', key: 'fPlant', w: 44, d: 44, color: '#d4e0d8' },
  // Bedroom
  { type: 'bed-single', cat: 'bedroom', key: 'fSingleBed', w: 100, d: 195, color: '#ece6da' },
  { type: 'bed-double', cat: 'bedroom', key: 'fDoubleBed', w: 152, d: 195, color: '#ece6da' },
  { type: 'bed-king', cat: 'bedroom', key: 'fKingBed', w: 182, d: 200, color: '#d2dde3' },
  { type: 'nightstand', cat: 'bedroom', key: 'fNightstand', w: 48, d: 42, color: '#dfcfb9' },
  { type: 'wardrobe', cat: 'bedroom', key: 'fWardrobe', w: 160, d: 60, color: '#dfcfb9' },
  { type: 'desk', cat: 'bedroom', key: 'fDesk', w: 120, d: 60, color: '#dfcfb9' },
  { type: 'office-chair', cat: 'bedroom', key: 'fOfficeChair', w: 58, d: 58, color: '#d2dde3' },
  // Dining & Kitchen
  { type: 'dining-table', cat: 'dining', key: 'fDiningTable', w: 160, d: 85, color: '#dfcfb9' },
  { type: 'round-table', cat: 'dining', key: 'fRoundTable', w: 100, d: 100, color: '#dfcfb9' },
  { type: 'dining-chair', cat: 'dining', key: 'fDiningChair', w: 46, d: 46, color: '#ece6da' },
  { type: 'kitchen', cat: 'dining', key: 'fKitchen', w: 220, d: 65, color: '#e2e2db' },
  { type: 'stove', cat: 'dining', key: 'fStove', w: 75, d: 65, color: '#e2e2db' },
  { type: 'fridge', cat: 'dining', key: 'fFridge', w: 72, d: 72, color: '#e2e2db' },
  // Bath & Custom
  { type: 'tub', cat: 'bath', key: 'fTub', w: 160, d: 75, color: '#f2f4f2' },
  { type: 'shower', cat: 'bath', key: 'fShower', w: 90, d: 90, color: '#eef2f1' },
  { type: 'toilet', cat: 'bath', key: 'fToilet', w: 42, d: 68, color: '#f6f7f5' },
  { type: 'sink', cat: 'bath', key: 'fSink', w: 68, d: 48, color: '#f2f4f2' },
  { type: 'washer', cat: 'bath', key: 'fWasher', w: 60, d: 62, color: '#e2e2db' },
  { type: 'custom', cat: 'bath', key: 'fCustom', w: 100, d: 60, color: '#ece6da' }
];

const CATALOG_MAP = Object.fromEntries(CATALOG_ITEMS.map(item => [item.type, item]));

function uid(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 9);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function darkenHex(hex, amount) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ece6da';
  const n = parseInt(clean.slice(1), 16);
  const f = 1 - amount;
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * f)));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function isDarkHex(hex) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ece6da';
  const n = parseInt(clean.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.45;
}

// Architectural top-down rendering in item local coordinates (centered at 0,0)
function drawFurnitureShape(ctx, item) {
  const w = item.w;
  const d = item.d;
  const hw = w / 2;
  const hd = d / 2;
  const fill = item.color || '#ece6da';
  const stroke = isDarkHex(fill) ? '#1f2822' : '#3a463d';
  const softStroke = isDarkHex(fill) ? '#c9d1cb' : darkenHex(fill, 0.28);
  const shade = isDarkHex(fill) ? darkenHex(fill, 0.18) : darkenHex(fill, 0.1);
  const t = item.type;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.fillStyle = fill;

  if (t === 'rug') {
    roundRectPath(ctx, -hw, -hd, w, d, 2);
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    roundRectPath(ctx, -hw + 6, -hd + 6, w - 12, d - 12, 1);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.1;
    roundRectPath(ctx, -hw, -hd, w, d, 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'sofa' || t === 'loveseat' || t === 'armchair') {
    const seats = t === 'sofa' ? 3 : (t === 'loveseat' ? 2 : 1);
    const arm = Math.min(16, w * 0.14);
    const back = Math.min(22, d * 0.26);
    // Base frame
    roundRectPath(ctx, -hw, -hd, w, d, 6);
    ctx.fill();
    ctx.stroke();
    // Backrest cushion
    ctx.fillStyle = shade;
    roundRectPath(ctx, -hw + 2, -hd + 2, w - 4, back, 4);
    ctx.fill();
    ctx.stroke();
    // Armrests
    roundRectPath(ctx, -hw + 2, -hd + back - 2, arm, d - back - 2, 4);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, hw - arm - 2, -hd + back - 2, arm, d - back - 2, 4);
    ctx.fill();
    ctx.stroke();
    // Seat cushions
    const innerW = w - arm * 2 - 4;
    const seatW = innerW / seats;
    for (let i = 0; i < seats; i++) {
      ctx.fillStyle = fill;
      roundRectPath(ctx, -hw + arm + 2 + i * seatW + 1, -hd + back + 1, seatW - 2, d - back - 6, 3);
      ctx.fill();
      ctx.strokeStyle = softStroke;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (t === 'bed-single' || t === 'bed-double' || t === 'bed-king') {
    roundRectPath(ctx, -hw, -hd, w, d, 5);
    ctx.fill();
    ctx.stroke();
    // Headboard bar
    ctx.fillStyle = '#c7b195';
    roundRectPath(ctx, -hw, -hd, w, Math.min(12, d * 0.06), 3);
    ctx.fill();
    ctx.stroke();
    // Folded duvet/blanket covering lower 64%
    const blanketY = -hd + d * 0.32;
    ctx.fillStyle = shade;
    roundRectPath(ctx, -hw + 3, blanketY, w - 6, hd - blanketY - 3, 3);
    ctx.fill();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Folded cuff
    ctx.fillStyle = '#ffffffb0';
    roundRectPath(ctx, -hw + 3, blanketY, w - 6, Math.min(20, d * 0.1), 2);
    ctx.fill();
    ctx.stroke();
    // Pillows
    const pillows = t === 'bed-single' ? 1 : 2;
    const pad = 10;
    const gap = 8;
    const pW = (w - pad * 2 - gap * (pillows - 1)) / pillows;
    const pH = Math.min(34, d * 0.18);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < pillows; i++) {
      roundRectPath(ctx, -hw + pad + i * (pW + gap), -hd + 16, pW, pH, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (t === 'round-table') {
    const r = Math.min(hw, hd);
    ctx.beginPath();
    ctx.ellipse(0, 0, hw, hd, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, hw * 0.85, hd * 0.85, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r * 0.12), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'coffee' || t === 'dining-table' || t === 'desk') {
    roundRectPath(ctx, -hw, -hd, w, d, t === 'coffee' ? 6 : 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 0.9;
    // Subtle wood grain lines
    const rows = t === 'dining-table' ? 3 : 2;
    for (let i = 1; i <= rows; i++) {
      const y = -hd + (d * i) / (rows + 1);
      ctx.beginPath();
      ctx.moveTo(-hw + 8, y);
      ctx.lineTo(hw - 8, y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (t === 'tv') {
    roundRectPath(ctx, -hw, -hd, w, d, 3);
    ctx.fill();
    ctx.stroke();
    // Flat-screen bar on top
    ctx.fillStyle = '#2c382f';
    roundRectPath(ctx, -hw * 0.72, -hd * 0.25, w * 0.72, Math.max(6, d * 0.2), 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (t === 'wardrobe' || t === 'bookshelf') {
    roundRectPath(ctx, -hw, -hd, w, d, 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.1;
    if (t === 'wardrobe') {
      // Hanger rail + door line
      ctx.beginPath();
      ctx.moveTo(-hw + 8, 0);
      ctx.lineTo(hw - 8, 0);
      ctx.moveTo(0, -hd);
      ctx.lineTo(0, hd);
      ctx.stroke();
      // Diagonal fold lines
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(-hw + 12, -hd + 8);
      ctx.lineTo(hw - 12, hd - 8);
      ctx.moveTo(hw - 12, -hd + 8);
      ctx.lineTo(-hw + 12, hd - 8);
      ctx.stroke();
    } else {
      const cols = Math.max(2, Math.round(w / 32));
      for (let i = 1; i < cols; i++) {
        const x = -hw + (w * i) / cols;
        ctx.beginPath();
        ctx.moveTo(x, -hd + 2);
        ctx.lineTo(x, hd - 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (t === 'nightstand') {
    roundRectPath(ctx, -hw, -hd, w, d, 3);
    ctx.fill();
    ctx.stroke();
    // Subtle lamp circle
    ctx.fillStyle = '#fffef9';
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(hw, hd) * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'dining-chair' || t === 'office-chair') {
    roundRectPath(ctx, -hw + 2, -hd + 8, w - 4, d - 10, t === 'office-chair' ? 10 : 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shade;
    roundRectPath(ctx, -hw, -hd, w, Math.min(12, d * 0.24), 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'kitchen') {
    roundRectPath(ctx, -hw, -hd, w, d, 2);
    ctx.fill();
    ctx.stroke();
    // Sink basin on right half
    const sw = Math.min(54, w * 0.28);
    const sd = Math.min(38, d * 0.6);
    ctx.fillStyle = '#eef2f1';
    roundRectPath(ctx, hw - sw - 16, -sd / 2, sw, sd, 5);
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hw - sw / 2 - 16, 0, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    // 2 burners on left half
    const bx = -hw + Math.min(48, w * 0.26);
    for (const oy of [-12, 12]) {
      ctx.beginPath();
      ctx.arc(bx, oy, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx + 22, oy, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (t === 'stove') {
    roundRectPath(ctx, -hw, -hd, w, d, 3);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.3;
    const pts = [[-hw * 0.42, -hd * 0.36, 9], [hw * 0.42, -hd * 0.36, 7.5], [-hw * 0.42, hd * 0.36, 7.5], [hw * 0.42, hd * 0.36, 10]];
    for (const [cx, cy, r] of pts) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (t === 'fridge') {
    roundRectPath(ctx, -hw, -hd, w, d, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-hw + 3, hd - 9);
    ctx.lineTo(hw - 3, hd - 9);
    ctx.strokeStyle = softStroke;
    ctx.stroke();
    // Handle
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hw - 12, hd - 5);
    ctx.lineTo(hw - 26, hd - 5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'tub') {
    roundRectPath(ctx, -hw, -hd, w, d, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e7eff0';
    roundRectPath(ctx, -hw + 9, -hd + 9, w - 18, d - 18, Math.min(22, (d - 18) * 0.42));
    ctx.fill();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Drain
    ctx.beginPath();
    ctx.arc(-hw + 26, 0, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'shower') {
    roundRectPath(ctx, -hw, -hd, w, d, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hd + 4);
    ctx.lineTo(hw - 4, hd - 4);
    ctx.moveTo(hw - 4, -hd + 4);
    ctx.lineTo(-hw + 4, hd - 4);
    ctx.stroke();
    ctx.fillStyle = '#fffef9';
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'toilet') {
    // Cistern tank
    roundRectPath(ctx, -hw + 2, -hd + 1, w - 4, Math.min(18, d * 0.28), 3);
    ctx.fill();
    ctx.stroke();
    // Bowl
    ctx.beginPath();
    ctx.ellipse(0, hd * 0.22, hw * 0.78, hd * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, hd * 0.26, hw * 0.55, hd * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'sink') {
    roundRectPath(ctx, -hw, -hd, w, d, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e7eff0';
    ctx.beginPath();
    ctx.ellipse(0, 3, hw * 0.72, hd * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 5, 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -hd + 4);
    ctx.lineTo(0, -hd + 13);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'washer') {
    roundRectPath(ctx, -hw, -hd, w, d, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 4, Math.min(hw, hd) * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-hw + 6, -hd + 11);
    ctx.lineTo(hw - 6, -hd + 11);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (t === 'plant') {
    const r = Math.min(hw, hd);
    // Ceramic pot rim
    ctx.fillStyle = '#dfd8cd';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Leaves radiating
    ctx.fillStyle = '#89a78e';
    ctx.strokeStyle = '#345747';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(r * 0.48, 0, r * 0.44, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Custom / generic architectural box
  roundRectPath(ctx, -hw, -hd, w, d, 3);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = softStroke;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(-hw + 5, -hd + 5);
  ctx.lineTo(hw - 5, hd - 5);
  ctx.moveTo(hw - 5, -hd + 5);
  ctx.lineTo(-hw + 5, hd - 5);
  ctx.stroke();
  ctx.restore();
}

// Mini SVG icon geometry for catalog buttons (pure element descriptor, no HTML strings)
function catalogIconShapes(type) {
  switch (type) {
    case 'sofa':
    case 'loveseat':
      return [
        ['rect', { x: 4, y: 6, width: 32, height: 16, rx: 3 }],
        ['rect', { x: 4, y: 6, width: 32, height: 5, rx: 2 }],
        ['line', { x1: 9, y1: 11, x2: 9, y2: 22 }],
        ['line', { x1: 31, y1: 11, x2: 31, y2: 22 }],
        ...(type === 'sofa'
          ? [['line', { x1: 16, y1: 11, x2: 16, y2: 22 }], ['line', { x1: 24, y1: 11, x2: 24, y2: 22 }]]
          : [['line', { x1: 20, y1: 11, x2: 20, y2: 22 }]])
      ];
    case 'armchair':
      return [
        ['rect', { x: 10, y: 5, width: 20, height: 18, rx: 3 }],
        ['rect', { x: 10, y: 5, width: 20, height: 5, rx: 2 }],
        ['line', { x1: 14, y1: 10, x2: 14, y2: 23 }],
        ['line', { x1: 26, y1: 10, x2: 26, y2: 23 }]
      ];
    case 'bed-single':
    case 'bed-double':
    case 'bed-king':
      return [
        ['rect', { x: type === 'bed-single' ? 12 : 8, y: 3, width: type === 'bed-single' ? 16 : 24, height: 22, rx: 2 }],
        ['line', { x1: type === 'bed-single' ? 12 : 8, y1: 11, x2: type === 'bed-single' ? 28 : 32, y2: 11 }],
        ...(type === 'bed-single'
          ? [['rect', { x: 15, y: 5, width: 10, height: 4, rx: 1 }]]
          : [['rect', { x: 10, y: 5, width: 9, height: 4, rx: 1 }], ['rect', { x: 21, y: 5, width: 9, height: 4, rx: 1 }]])
      ];
    case 'round-table':
      return [['ellipse', { cx: 20, cy: 14, rx: 11, ry: 10 }]];
    case 'plant':
      return [
        ['circle', { cx: 20, cy: 14, r: 5 }],
        ['line', { x1: 20, y1: 14, x2: 20, y2: 4 }],
        ['line', { x1: 20, y1: 14, x2: 29, y2: 9 }],
        ['line', { x1: 20, y1: 14, x2: 28, y2: 21 }],
        ['line', { x1: 20, y1: 14, x2: 12, y2: 21 }],
        ['line', { x1: 20, y1: 14, x2: 11, y2: 9 }]
      ];
    case 'rug':
      return [
        ['rect', { x: 5, y: 5, width: 30, height: 18, rx: 1 }],
        ['rect', { x: 8, y: 8, width: 24, height: 12, rx: 1, 'stroke-dasharray': '2 2' }]
      ];
    case 'toilet':
      return [
        ['rect', { x: 14, y: 3, width: 12, height: 6, rx: 1 }],
        ['ellipse', { cx: 20, cy: 17, rx: 6, ry: 8 }]
      ];
    case 'tub':
      return [
        ['rect', { x: 5, y: 6, width: 30, height: 16, rx: 2 }],
        ['rect', { x: 8, y: 9, width: 24, height: 10, rx: 4 }]
      ];
    case 'shower':
      return [
        ['rect', { x: 10, y: 4, width: 20, height: 20, rx: 1 }],
        ['line', { x1: 10, y1: 4, x2: 30, y2: 24 }],
        ['line', { x1: 30, y1: 4, x2: 10, y2: 24 }]
      ];
    case 'sink':
      return [
        ['rect', { x: 9, y: 6, width: 22, height: 16, rx: 2 }],
        ['ellipse', { cx: 20, cy: 15, rx: 7, ry: 5 }]
      ];
    case 'stove':
      return [
        ['rect', { x: 9, y: 4, width: 22, height: 20, rx: 2 }],
        ['circle', { cx: 15, cy: 10, r: 3 }],
        ['circle', { cx: 25, cy: 10, r: 3 }],
        ['circle', { cx: 15, cy: 18, r: 3 }],
        ['circle', { cx: 25, cy: 18, r: 3 }]
      ];
    case 'washer':
      return [
        ['rect', { x: 10, y: 4, width: 20, height: 20, rx: 2 }],
        ['circle', { cx: 20, cy: 15, r: 6 }],
        ['line', { x1: 10, y1: 8, x2: 30, y2: 8 }]
      ];
    case 'wardrobe':
      return [
        ['rect', { x: 5, y: 7, width: 30, height: 14, rx: 1 }],
        ['line', { x1: 20, y1: 7, x2: 20, y2: 21 }],
        ['line', { x1: 5, y1: 14, x2: 35, y2: 14 }]
      ];
    case 'tv':
      return [
        ['rect', { x: 5, y: 9, width: 30, height: 10, rx: 1 }],
        ['line', { x1: 10, y1: 12, x2: 30, y2: 12 }]
      ];
    case 'custom':
      return [
        ['rect', { x: 8, y: 6, width: 24, height: 16, rx: 1 }],
        ['line', { x1: 8, y1: 6, x2: 32, y2: 22 }],
        ['line', { x1: 32, y1: 6, x2: 8, y2: 22 }]
      ];
    default:
      return [['rect', { x: 6, y: 6, width: 28, height: 16, rx: 2 }]];
  }
}

// Geometry helpers for walls & openings
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return { dist: Math.hypot(px - x1, py - y1), t: 0, x: x1, y: y1 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const x = x1 + t * dx;
  const y = y1 + t * dy;
  return { dist: Math.hypot(px - x, py - y), t, x, y };
}

function findNearestWall(px, py, walls, maxDist = 42) {
  let best = null;
  for (const w of walls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (len < 30) continue;
    const hit = distToSegment(px, py, w.x1, w.y1, w.x2, w.y2);
    if (hit.dist <= maxDist && (!best || hit.dist < best.dist)) {
      best = { wall: w, dist: hit.dist, t: hit.t, x: hit.x, y: hit.y, len };
    }
  }
  return best;
}

// Build realistic starter floorplans
function buildPreset(name, langText) {
  const label = key => (langText && langText[key]) || key;
  if (name === 'bedroom') {
    return {
      title: label('presetBedroom'),
      walls: [
        { id: 'w1', x1: 0, y1: 0, x2: 420, y2: 0, thickness: 15 },
        { id: 'w2', x1: 420, y1: 0, x2: 420, y2: 360, thickness: 15 },
        { id: 'w3', x1: 420, y1: 360, x2: 0, y2: 360, thickness: 15 },
        { id: 'w4', x1: 0, y1: 360, x2: 0, y2: 0, thickness: 15 }
      ],
      openings: [
        { id: 'o1', kind: 'window', wallId: 'w1', t: 0.5, width: 160, flip: 1 },
        { id: 'o2', kind: 'door', wallId: 'w3', t: 0.22, width: 88, flip: -1 }
      ],
      furniture: [
        { id: 'f1', type: 'rug', x: 210, y: 170, w: 230, d: 180, angle: 0, color: '#ece6da', label: label('fRug'), layer: 'floor', locked: false },
        { id: 'f2', type: 'bed-double', x: 210, y: 112, w: 152, d: 195, angle: 0, color: '#ece6da', label: label('fDoubleBed'), locked: false },
        { id: 'f3', type: 'nightstand', x: 100, y: 42, w: 48, d: 42, angle: 0, color: '#dfcfb9', label: label('fNightstand'), locked: false },
        { id: 'f4', type: 'nightstand', x: 320, y: 42, w: 48, d: 42, angle: 0, color: '#dfcfb9', label: label('fNightstand'), locked: false },
        { id: 'f5', type: 'wardrobe', x: 382, y: 240, w: 150, d: 58, angle: 90, color: '#dfcfb9', label: label('fWardrobe'), locked: false },
        { id: 'f6', type: 'desk', x: 76, y: 205, w: 115, d: 58, angle: 90, color: '#dfcfb9', label: label('fDesk'), locked: false },
        { id: 'f7', type: 'office-chair', x: 138, y: 205, w: 56, d: 56, angle: -90, color: '#d2dde3', label: label('fOfficeChair'), locked: false },
        { id: 'f8', type: 'plant', x: 40, y: 42, w: 44, d: 44, angle: 0, color: '#d4e0d8', label: label('fPlant'), locked: false }
      ],
      dims: [
        { id: 'd1', x1: 286, y1: 180, x2: 353, y2: 180 },
        { id: 'd2', x1: 210, y1: 210, x2: 210, y2: 352 }
      ]
    };
  }
  if (name === 'blank') {
    return {
      title: label('presetBlank'),
      walls: [
        { id: 'w1', x1: 0, y1: 0, x2: 480, y2: 0, thickness: 15 },
        { id: 'w2', x1: 480, y1: 0, x2: 480, y2: 360, thickness: 15 },
        { id: 'w3', x1: 480, y1: 360, x2: 0, y2: 360, thickness: 15 },
        { id: 'w4', x1: 0, y1: 360, x2: 0, y2: 0, thickness: 15 }
      ],
      openings: [
        { id: 'o1', kind: 'door', wallId: 'w3', t: 0.2, width: 90, flip: -1 },
        { id: 'o2', kind: 'window', wallId: 'w1', t: 0.5, width: 160, flip: 1 }
      ],
      furniture: [],
      dims: []
    };
  }
  // Default: Studio (1BR) 7.2m x 5.4m
  return {
    title: label('presetStudio'),
    walls: [
      { id: 'w1', x1: 0, y1: 0, x2: 720, y2: 0, thickness: 16 },
      { id: 'w2', x1: 720, y1: 0, x2: 720, y2: 540, thickness: 16 },
      { id: 'w3', x1: 720, y1: 540, x2: 0, y2: 540, thickness: 16 },
      { id: 'w4', x1: 0, y1: 540, x2: 0, y2: 0, thickness: 16 },
      // Bath partition (bottom-right zone 210x210)
      { id: 'w5', x1: 500, y1: 330, x2: 500, y2: 540, thickness: 12 },
      { id: 'w6', x1: 500, y1: 330, x2: 720, y2: 330, thickness: 12 },
      // Soft divider between bedroom & living
      { id: 'w7', x1: 270, y1: 0, x2: 270, y2: 240, thickness: 12 }
    ],
    openings: [
      { id: 'o1', kind: 'window', wallId: 'w1', t: 0.19, width: 150, flip: 1 },
      { id: 'o2', kind: 'window', wallId: 'w1', t: 0.68, width: 200, flip: 1 },
      { id: 'o3', kind: 'door', wallId: 'w3', t: 0.56, width: 92, flip: 1 },
      { id: 'o4', kind: 'door', wallId: 'w5', t: 0.34, width: 78, flip: 1 }
    ],
    furniture: [
      // Bedroom zone (left-top)
      { id: 'f1', type: 'bed-double', x: 154, y: 110, w: 152, d: 195, angle: 0, color: '#ece6da', label: label('fDoubleBed'), locked: false },
      { id: 'f2', type: 'nightstand', x: 38, y: 38, w: 46, d: 42, angle: 0, color: '#dfcfb9', label: label('fNightstand'), locked: false },
      { id: 'f3', type: 'wardrobe', x: 40, y: 350, w: 156, d: 58, angle: 90, color: '#dfcfb9', label: label('fWardrobe'), locked: false },
      // Living zone (center-right-top)
      { id: 'f4', type: 'rug', x: 500, y: 162, w: 220, d: 160, angle: 0, color: '#ece6da', label: label('fRug'), layer: 'floor', locked: false },
      { id: 'f5', type: 'sofa', x: 500, y: 66, w: 220, d: 88, angle: 0, color: '#d4e0d8', label: label('fSofa'), locked: false },
      { id: 'f6', type: 'coffee', x: 500, y: 168, w: 118, d: 56, angle: 0, color: '#dfcfb9', label: label('fCoffee'), locked: false },
      { id: 'f7', type: 'tv', x: 500, y: 292, w: 170, d: 42, angle: 180, color: '#c7b195', label: label('fTvConsole'), locked: false },
      { id: 'f8', type: 'plant', x: 672, y: 60, w: 44, d: 44, angle: 0, color: '#d4e0d8', label: label('fPlant'), locked: false },
      // Dining & Kitchen (bottom-left)
      { id: 'f9', type: 'kitchen', x: 120, y: 496, w: 210, d: 65, angle: 180, color: '#e2e2db', label: label('fKitchen'), locked: false },
      { id: 'f10', type: 'fridge', x: 268, y: 494, w: 70, d: 70, angle: 180, color: '#e2e2db', label: label('fFridge'), locked: false },
      { id: 'f11', type: 'round-table', x: 210, y: 340, w: 96, d: 96, angle: 0, color: '#dfcfb9', label: label('fRoundTable'), locked: false },
      { id: 'f12', type: 'dining-chair', x: 138, y: 340, w: 44, d: 44, angle: 90, color: '#ece6da', label: label('fDiningChair'), locked: false },
      { id: 'f13', type: 'dining-chair', x: 282, y: 340, w: 44, d: 44, angle: -90, color: '#ece6da', label: label('fDiningChair'), locked: false },
      // Bath (bottom-right)
      { id: 'f14', type: 'shower', x: 668, y: 382, w: 88, d: 88, angle: 0, color: '#eef2f1', label: label('fShower'), locked: false },
      { id: 'f15', type: 'toilet', x: 674, y: 492, w: 42, d: 66, angle: 90, color: '#f6f7f5', label: label('fToilet'), locked: false },
      { id: 'f16', type: 'sink', x: 545, y: 506, w: 66, d: 46, angle: 180, color: '#f2f4f2', label: label('fSink'), locked: false }
    ],
    dims: [
      { id: 'd1', x1: 632, y1: 118, x2: 632, y2: 270 },
      { id: 'd2', x1: 276, y1: 120, x2: 386, y2: 120 },
      { id: 'd3', x1: 196, y1: 210, x2: 196, y2: 288 }
    ]
  };
}

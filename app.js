'use strict';

(() => {
  const el = id => document.getElementById(id);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LANG_KEY = 'room-floorplan.language';
  const STATE_KEY = 'room-floorplan.state';
  const MAX_HISTORY = 50;
  const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  const CM_PER_IN = 2.54;
  const SQM_TO_PING = 0.3025;
  const SQM_TO_SQFT = 10.7639;

  // --- Language & Toast ---
  const languageSelect = el('language');
  const helpDialog = document.querySelector('dialog');
  const toastEl = el('toast');
  let toastTimer = 0;

  let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { langChoice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

  function currentLang() {
    return langChoice || detectLanguage(navigator.languages, navigator.language);
  }
  function tr(key) {
    const code = currentLang();
    return (messages[code] && messages[code][key]) || messages.en[key] || key;
  }

  function showToast(message, durationMs = 1800) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.textContent = String(message ?? '');
    if (typeof toastEl.showPopover === 'function') {
      try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } catch {}
      try { toastEl.showPopover(); } catch {}
    }
    toastEl.classList.add('show');
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
      if (typeof toastEl.hidePopover === 'function') {
        try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } catch {}
      }
    }, durationMs);
  }

  // --- Safe State Normalization ---
  const finite = (v, fallback = 0, min = -10000, max = 10000) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const cleanHex = v => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : '#ece6da');
  const cleanStr = (v, max = 40) => String(v ?? '').trim().slice(0, max);

  function sanitizeDoc(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const walls = Array.isArray(raw.walls) ? raw.walls.slice(0, 300).map((w, i) => {
      if (!w || typeof w !== 'object') return null;
      const x1 = finite(w.x1, 0, -5000, 5000);
      const y1 = finite(w.y1, 0, -5000, 5000);
      const x2 = finite(w.x2, 0, -5000, 5000);
      const y2 = finite(w.y2, 0, -5000, 5000);
      if (Math.hypot(x2 - x1, y2 - y1) < 5) return null;
      return {
        id: cleanStr(w.id, 32) || ('w' + i),
        x1, y1, x2, y2,
        thickness: finite(w.thickness, 15, 5, 60)
      };
    }).filter(Boolean) : [];
    const wallIds = new Set(walls.map(w => w.id));
    const openings = Array.isArray(raw.openings) ? raw.openings.slice(0, 200).map((o, i) => {
      if (!o || typeof o !== 'object' || !wallIds.has(o.wallId)) return null;
      return {
        id: cleanStr(o.id, 32) || ('o' + i),
        kind: o.kind === 'window' ? 'window' : 'door',
        wallId: o.wallId,
        t: finite(o.t, 0.5, 0.05, 0.95),
        width: finite(o.width, o.kind === 'window' ? 140 : 86, 30, 500),
        flip: [1, -1, 2, -2].includes(Number(o.flip)) ? Number(o.flip) : 1
      };
    }).filter(Boolean) : [];
    const furniture = Array.isArray(raw.furniture) ? raw.furniture.slice(0, 300).map((f, i) => {
      if (!f || typeof f !== 'object') return null;
      const type = CATALOG_MAP[f.type] ? f.type : 'custom';
      return {
        id: cleanStr(f.id, 32) || ('f' + i),
        type,
        x: finite(f.x, 150, -5000, 5000),
        y: finite(f.y, 150, -5000, 5000),
        w: finite(f.w, 100, 15, 1200),
        d: finite(f.d, 60, 15, 1200),
        angle: finite(f.angle, 0, -360, 360),
        color: cleanHex(f.color),
        label: cleanStr(f.label, 32),
        layer: f.layer === 'floor' || type === 'rug' ? 'floor' : 'main',
        locked: Boolean(f.locked)
      };
    }).filter(Boolean) : [];
    const dims = Array.isArray(raw.dims) ? raw.dims.slice(0, 200).map((dm, i) => {
      if (!dm || typeof dm !== 'object') return null;
      const x1 = finite(dm.x1, 0, -5000, 5000);
      const y1 = finite(dm.y1, 0, -5000, 5000);
      const x2 = finite(dm.x2, 0, -5000, 5000);
      const y2 = finite(dm.y2, 0, -5000, 5000);
      if (Math.hypot(x2 - x1, y2 - y1) < 5) return null;
      return { id: cleanStr(dm.id, 32) || ('d' + i), x1, y1, x2, y2 };
    }).filter(Boolean) : [];

    return {
      title: cleanStr(raw.title, 60) || tr('presetStudio'),
      unit: raw.unit === 'imperial' ? 'imperial' : 'metric',
      snap: [1, 5, 10].includes(Number(raw.snap)) ? Number(raw.snap) : 10,
      showDims: raw.showDims !== false,
      showLabels: raw.showLabels !== false,
      walls, openings, furniture, dims
    };
  }

  function loadInitialDoc() {
    try {
      const saved = localStorage.getItem(STATE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const clean = sanitizeDoc(parsed);
        if (clean && (clean.walls.length || clean.furniture.length || clean.dims.length)) {
          return clean;
        }
      }
    } catch {}
    const preset = buildPreset('studio', messages[currentLang()] || messages.en);
    return {
      ...preset,
      unit: 'metric',
      snap: 10,
      showDims: true,
      showLabels: true
    };
  }

  function cloneDoc(d) {
    return JSON.parse(JSON.stringify(d));
  }

  let doc = loadInitialDoc();
  let undoStack = [];
  let redoStack = [];
  let tool = 'select';
  let activeCat = 'living';
  let selection = null; // { kind: 'furniture'|'wall'|'opening'|'dim', id }
  let activeDrag = null;
  let hoverWall = null;
  let hoverPoint = null;
  let snapGuides = [];
  let spaceDown = false;
  let clearConfirmTimer = 0;
  let clearConfirming = false;
  let saveTimer = 0;
  let rafId = 0;

  // Viewport transform: screenX = (worldX - cam.x) * cam.scale + viewW / 2
  const cam = { x: 360, y: 270, scale: 1 };
  let viewW = 800;
  let viewH = 560;

  // Active pointers for pinch-zoom support
  const pointers = new Map();
  let pinchState = null;

  window.floorplanCanReload = () => !activeDrag;

  function persistNow() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(doc));
    } catch {}
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 180);
  }

  function pushUndo(snapshot = cloneDoc(doc)) {
    undoStack.push(snapshot);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    syncHistoryButtons();
  }

  function syncHistoryButtons() {
    el('btnUndo').disabled = undoStack.length === 0;
    el('btnRedo').disabled = redoStack.length === 0;
  }

  function doUndo() {
    if (!undoStack.length) return;
    redoStack.push(cloneDoc(doc));
    doc = undoStack.pop();
    if (selection && !findSelectedItem()) selection = null;
    syncHistoryButtons();
    syncControls();
    syncInspector();
    scheduleSave();
    requestDraw();
  }
  function doRedo() {
    if (!redoStack.length) return;
    undoStack.push(cloneDoc(doc));
    doc = redoStack.pop();
    if (selection && !findSelectedItem()) selection = null;
    syncHistoryButtons();
    syncControls();
    syncInspector();
    scheduleSave();
    requestDraw();
  }

  // --- Units & Formatting ---
  function formatLen(cm, forceShort = false) {
    if (doc.unit === 'imperial') {
      const totalIn = Math.round(cm / CM_PER_IN);
      const ft = Math.floor(totalIn / 12);
      const inch = totalIn % 12;
      if (ft === 0) return inch + '"';
      return inch === 0 ? ft + "'" : ft + "' " + inch + '"';
    }
    const r = Math.round(cm);
    if (!forceShort && r >= 100 && r % 10 === 0) return (r / 100).toFixed(2).replace(/\.?0+$/, '') + ' m';
    return r + ' cm';
  }

  function formatLenExact(cm) {
    if (doc.unit === 'imperial') return (cm / CM_PER_IN).toFixed(1) + '"';
    return Math.round(cm) + ' cm';
  }

  function toDisplayUnit(cm) {
    return doc.unit === 'imperial' ? Number((cm / CM_PER_IN).toFixed(1)) : Math.round(cm);
  }
  function fromDisplayUnit(val) {
    return doc.unit === 'imperial' ? val * CM_PER_IN : val;
  }

  function computeBounds(target = doc) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const expand = (x, y) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    };
    for (const w of target.walls) {
      expand(w.x1, w.y1);
      expand(w.x2, w.y2);
    }
    for (const f of target.furniture) {
      const rad = (f.angle * Math.PI) / 180;
      const c = Math.abs(Math.cos(rad));
      const s = Math.abs(Math.sin(rad));
      const rx = (f.w * c + f.d * s) / 2;
      const ry = (f.w * s + f.d * c) / 2;
      expand(f.x - rx, f.y - ry);
      expand(f.x + rx, f.y + ry);
    }
    for (const dm of target.dims) {
      expand(dm.x1, dm.y1);
      expand(dm.x2, dm.y2);
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 480, maxY: 360, w: 480, h: 360 };
    return { minX, minY, maxX, maxY, w: Math.max(100, maxX - minX), h: Math.max(100, maxY - minY) };
  }

  function formatAreaText() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const w of doc.walls) {
      minX = Math.min(minX, w.x1, w.x2);
      maxX = Math.max(maxX, w.x1, w.x2);
      minY = Math.min(minY, w.y1, w.y2);
      maxY = Math.max(maxY, w.y1, w.y2);
    }
    const bw = Number.isFinite(minX) ? Math.max(0, maxX - minX) : 0;
    const bh = Number.isFinite(minY) ? Math.max(0, maxY - minY) : 0;
    const sqm = (bw * bh) / 10000;
    if (doc.unit === 'imperial') {
      return Math.round(sqm * SQM_TO_SQFT) + ' sq ft  (' + formatLen(bw, true) + ' × ' + formatLen(bh, true) + ')';
    }
    const base = sqm.toFixed(1) + ' m²';
    if (currentLang() === 'zh-TW') {
      return base + ' · ' + (sqm * SQM_TO_PING).toFixed(1) + ' 坪';
    }
    return base + '  (' + (bw / 100).toFixed(1) + '×' + (bh / 100).toFixed(1) + ' m)';
  }

  // --- Coordinate Conversion ---
  const board = el('board');
  const ctx = board.getContext('2d');
  const canvasWrap = el('canvasWrap');

  function screenToWorld(sx, sy) {
    return {
      x: (sx - viewW / 2) / cam.scale + cam.x,
      y: (sy - viewH / 2) / cam.scale + cam.y
    };
  }
  function worldToScreen(wx, wy) {
    return {
      x: (wx - cam.x) * cam.scale + viewW / 2,
      y: (wy - cam.y) * cam.scale + viewH / 2
    };
  }
  function snapVal(v, step = doc.snap) {
    return Math.round(v / step) * step;
  }

  function fitToView() {
    const b = computeBounds();
    const padX = Math.max(70, viewW * 0.12);
    const padY = Math.max(90, viewH * 0.16);
    const sx = (viewW - padX * 2) / Math.max(120, b.w);
    const sy = (viewH - padY * 2) / Math.max(120, b.h);
    cam.scale = Math.max(0.28, Math.min(2.2, Math.min(sx, sy)));
    cam.x = (b.minX + b.maxX) / 2;
    cam.y = (b.minY + b.maxY) / 2;
    syncZoomLabel();
    requestDraw();
  }

  function zoomAt(factor, sx = viewW / 2, sy = viewH / 2) {
    const before = screenToWorld(sx, sy);
    cam.scale = Math.max(0.22, Math.min(3.5, cam.scale * factor));
    const after = screenToWorld(sx, sy);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
    syncZoomLabel();
    requestDraw();
  }

  function syncZoomLabel() {
    el('zoomLabel').textContent = Math.round(cam.scale * 100) + '%';
  }

  function resizeCanvas() {
    const rect = canvasWrap.getBoundingClientRect();
    viewW = Math.max(240, Math.round(rect.width));
    viewH = Math.max(200, Math.round(rect.height));
    // Clamp DPR to 2 to protect iOS Safari canvas memory budget
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    board.width = Math.round(viewW * dpr);
    board.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    requestDraw();
  }

  function requestDraw() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      render();
    });
  }

  // --- Hit Testing & Geometry ---
  function getOpeningGeometry(op) {
    const w = doc.walls.find(item => item.id === op.wallId);
    if (!w) return null;
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;
    const angle = Math.atan2(dy, dx);
    const half = Math.min(op.width, len - 6) / 2;
    const safeT = Math.max(half / len, Math.min(1 - half / len, op.t));
    const cx = w.x1 + dx * safeT;
    const cy = w.y1 + dy * safeT;
    return {
      wall: w, cx, cy, angle, len,
      width: half * 2,
      thickness: w.thickness
    };
  }

  function localOfFurniture(f, wx, wy) {
    const rad = -(f.angle * Math.PI) / 180;
    const dx = wx - f.x;
    const dy = wy - f.y;
    return {
      x: dx * Math.cos(rad) - dy * Math.sin(rad),
      y: dx * Math.sin(rad) + dy * Math.cos(rad)
    };
  }

  function worldOfFurniture(f, lx, ly) {
    const rad = (f.angle * Math.PI) / 180;
    return {
      x: f.x + lx * Math.cos(rad) - ly * Math.sin(rad),
      y: f.y + lx * Math.sin(rad) + ly * Math.cos(rad)
    };
  }

  function findSelectedItem() {
    if (!selection) return null;
    if (selection.kind === 'furniture') return doc.furniture.find(f => f.id === selection.id) || null;
    if (selection.kind === 'wall') return doc.walls.find(w => w.id === selection.id) || null;
    if (selection.kind === 'opening') return doc.openings.find(o => o.id === selection.id) || null;
    if (selection.kind === 'dim') return doc.dims.find(d => d.id === selection.id) || null;
    return null;
  }

  function hitHandles(wx, wy) {
    if (!selection) return null;
    const tol = 14 / cam.scale;
    const item = findSelectedItem();
    if (!item) return null;

    if (selection.kind === 'furniture' && !item.locked) {
      const lp = localOfFurniture(item, wx, wy);
      const hw = item.w / 2;
      const hd = item.d / 2;
      // Rotate handle
      const rotY = -hd - 28 / cam.scale;
      if (Math.hypot(lp.x, lp.y - rotY) <= tol * 1.15) return { mode: 'rotate' };
      // 4 corners for free custom sizing
      const corners = [
        ['nw', -hw, -hd],
        ['ne', hw, -hd],
        ['se', hw, hd],
        ['sw', -hw, hd]
      ];
      for (const [id, cx, cy] of corners) {
        if (Math.hypot(lp.x - cx, lp.y - cy) <= tol) return { mode: 'resize', corner: id };
      }
    }
    if (selection.kind === 'wall') {
      if (Math.hypot(wx - item.x1, wy - item.y1) <= tol) return { mode: 'wall-end', end: 1 };
      if (Math.hypot(wx - item.x2, wy - item.y2) <= tol) return { mode: 'wall-end', end: 2 };
    }
    if (selection.kind === 'dim') {
      if (Math.hypot(wx - item.x1, wy - item.y1) <= tol) return { mode: 'dim-end', end: 1 };
      if (Math.hypot(wx - item.x2, wy - item.y2) <= tol) return { mode: 'dim-end', end: 2 };
    }
    return null;
  }

  function hitTest(wx, wy) {
    const tol = 11 / cam.scale;
    // 1. Dimension lines (topmost annotations)
    for (let i = doc.dims.length - 1; i >= 0; i--) {
      const dm = doc.dims[i];
      if (distToSegment(wx, wy, dm.x1, dm.y1, dm.x2, dm.y2).dist <= tol) {
        return { kind: 'dim', id: dm.id };
      }
    }
    // 2. Openings (doors & windows)
    for (let i = doc.openings.length - 1; i >= 0; i--) {
      const g = getOpeningGeometry(doc.openings[i]);
      if (!g) continue;
      if (Math.hypot(wx - g.cx, wy - g.cy) <= Math.max(g.width / 2, 18 / cam.scale)) {
        const dx = wx - g.cx;
        const dy = wy - g.cy;
        const lx = dx * Math.cos(-g.angle) - dy * Math.sin(-g.angle);
        const ly = dx * Math.sin(-g.angle) + dy * Math.cos(-g.angle);
        if (Math.abs(lx) <= g.width / 2 + 4 / cam.scale && Math.abs(ly) <= Math.max(g.thickness / 2 + 8 / cam.scale, 14 / cam.scale)) {
          return { kind: 'opening', id: doc.openings[i].id };
        }
      }
    }
    // 3. Main furniture (top to bottom)
    for (let i = doc.furniture.length - 1; i >= 0; i--) {
      const f = doc.furniture[i];
      if (f.layer === 'floor') continue;
      const lp = localOfFurniture(f, wx, wy);
      if (Math.abs(lp.x) <= f.w / 2 + 2 / cam.scale && Math.abs(lp.y) <= f.d / 2 + 2 / cam.scale) {
        return { kind: 'furniture', id: f.id };
      }
    }
    // 4. Walls
    for (let i = doc.walls.length - 1; i >= 0; i--) {
      const w = doc.walls[i];
      if (distToSegment(wx, wy, w.x1, w.y1, w.x2, w.y2).dist <= Math.max(w.thickness / 2 + 4 / cam.scale, tol)) {
        return { kind: 'wall', id: w.id };
      }
    }
    // 5. Floor items (rugs)
    for (let i = doc.furniture.length - 1; i >= 0; i--) {
      const f = doc.furniture[i];
      if (f.layer !== 'floor') continue;
      const lp = localOfFurniture(f, wx, wy);
      if (Math.abs(lp.x) <= f.w / 2 && Math.abs(lp.y) <= f.d / 2) {
        return { kind: 'furniture', id: f.id };
      }
    }
    return null;
  }

  function snapEndpoint(wx, wy, ignoreWallId = null) {
    const endTol = 18 / cam.scale;
    for (const w of doc.walls) {
      if (w.id === ignoreWallId) continue;
      if (Math.hypot(wx - w.x1, wy - w.y1) <= endTol) return { x: w.x1, y: w.y1, snapped: true };
      if (Math.hypot(wx - w.x2, wy - w.y2) <= endTol) return { x: w.x2, y: w.y2, snapped: true };
    }
    return { x: snapVal(wx), y: snapVal(wy), snapped: false };
  }

  // --- Shared Rendering Core (screen canvas & PNG export) ---
  function drawScene(c, targetDoc, opts = {}) {
    const {
      isExport = false,
      showGrid = true,
      selected = null,
      scale = 1,
      viewRect = null
    } = opts;

    // 1. Grid
    if (showGrid && viewRect) {
      const minor = scale < 0.52 ? 50 : 20;
      const major = 100;
      const startX = Math.floor(viewRect.x1 / minor) * minor;
      const endX = Math.ceil(viewRect.x2 / minor) * minor;
      const startY = Math.floor(viewRect.y1 / minor) * minor;
      const endY = Math.ceil(viewRect.y2 / minor) * minor;

      c.lineWidth = 1 / scale;
      c.strokeStyle = '#e9e5da';
      c.beginPath();
      for (let x = startX; x <= endX; x += minor) {
        if (x % major === 0) continue;
        c.moveTo(x, viewRect.y1);
        c.lineTo(x, viewRect.y2);
      }
      for (let y = startY; y <= endY; y += minor) {
        if (y % major === 0) continue;
        c.moveTo(viewRect.x1, y);
        c.lineTo(viewRect.x2, y);
      }
      c.stroke();

      c.strokeStyle = '#dcd7c9';
      c.beginPath();
      for (let x = Math.floor(viewRect.x1 / major) * major; x <= endX; x += major) {
        c.moveTo(x, viewRect.y1);
        c.lineTo(x, viewRect.y2);
      }
      for (let y = Math.floor(viewRect.y1 / major) * major; y <= endY; y += major) {
        c.moveTo(viewRect.x1, y);
        c.lineTo(viewRect.x2, y);
      }
      c.stroke();
    }

    // 2. Subtle room floor footprint fill
    if (targetDoc.walls.length >= 3) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const w of targetDoc.walls) {
        minX = Math.min(minX, w.x1, w.x2);
        maxX = Math.max(maxX, w.x1, w.x2);
        minY = Math.min(minY, w.y1, w.y2);
        maxY = Math.max(maxY, w.y1, w.y2);
      }
      if (Number.isFinite(minX)) {
        c.fillStyle = isExport ? '#fdfcf8' : '#fffef9';
        c.fillRect(minX, minY, maxX - minX, maxY - minY);
      }
    }

    // 3. Floor layer furniture (rugs)
    for (const f of targetDoc.furniture) {
      if (f.layer === 'floor') drawFurnitureItem(c, f, targetDoc.showLabels, selected, scale);
    }

    // 4. Walls
    c.save();
    c.lineCap = 'square';
    for (const w of targetDoc.walls) {
      const isSel = !isExport && selected?.kind === 'wall' && selected.id === w.id;
      c.strokeStyle = isSel ? '#345747' : '#2c382f';
      c.lineWidth = w.thickness;
      c.beginPath();
      c.moveTo(w.x1, w.y1);
      c.lineTo(w.x2, w.y2);
      c.stroke();
      // Subtle inner core highlight
      c.strokeStyle = isSel ? '#4d7a64' : '#3a463d';
      c.lineWidth = Math.max(2, w.thickness - 5);
      c.beginPath();
      c.moveTo(w.x1, w.y1);
      c.lineTo(w.x2, w.y2);
      c.stroke();
    }
    c.restore();

    // 5. Openings (Doors & Windows)
    for (const op of targetDoc.openings) {
      const g = getOpeningGeometryFor(targetDoc, op);
      if (!g) continue;
      const isSel = !isExport && selected?.kind === 'opening' && selected.id === op.id;
      c.save();
      c.translate(g.cx, g.cy);
      c.rotate(g.angle);
      const hw = g.width / 2;
      const ht = g.thickness / 2;
      // Cutout mask
      c.fillStyle = isExport ? '#ffffff' : '#fffef9';
      c.fillRect(-hw, -ht - 1.5, g.width, g.thickness + 3);

      if (op.kind === 'window') {
        c.strokeStyle = isSel ? '#345747' : '#2c382f';
        c.lineWidth = 1.6;
        c.strokeRect(-hw, -ht, g.width, g.thickness);
        // Glazing double line
        c.fillStyle = '#d7e6ec';
        c.fillRect(-hw + 1, -3, g.width - 2, 6);
        c.strokeStyle = isSel ? '#345747' : '#587580';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(-hw, -2);
        c.lineTo(hw, -2);
        c.moveTo(-hw, 2);
        c.lineTo(hw, 2);
        c.stroke();
      } else {
        // Door hinge orientation from flip: 1, -1, 2, -2
        const hingeSign = (op.flip === 1 || op.flip === -1) ? -1 : 1;
        const swingSign = (op.flip === 1 || op.flip === 2) ? 1 : -1;
        const hx = hingeSign * hw;
        const r = g.width;
        // Swing arc
        c.save();
        c.strokeStyle = isSel ? '#345747' : '#6d7a72';
        c.lineWidth = 1.2;
        c.setLineDash([4, 3]);
        c.beginPath();
        const startA = swingSign > 0 ? 0 : -Math.PI / 2;
        const endA = swingSign > 0 ? Math.PI / 2 : 0;
        if (hingeSign < 0) {
          c.arc(hx, 0, r, startA, endA);
        } else {
          c.arc(hx, 0, r, swingSign > 0 ? Math.PI / 2 : Math.PI, swingSign > 0 ? Math.PI : Math.PI * 1.5);
        }
        c.stroke();
        c.restore();
        // Door leaf
        c.strokeStyle = isSel ? '#345747' : '#2c382f';
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(hx, 0);
        c.lineTo(hx, swingSign * r);
        c.stroke();
        // Jamb ticks
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(-hw, -ht);
        c.lineTo(-hw, ht);
        c.moveTo(hw, -ht);
        c.lineTo(hw, ht);
        c.stroke();
      }
      c.restore();
    }

    // 6. Wall length labels when showDims
    if (targetDoc.showDims) {
      c.save();
      const fontSize = Math.max(9.5, Math.min(13, 11 / Math.max(scale, 0.7)));
      c.font = '600 ' + fontSize + 'px system-ui, -apple-system, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const w of targetDoc.walls) {
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        if (len < 60) continue;
        const mx = (w.x1 + w.x2) / 2;
        const my = (w.y1 + w.y2) / 2;
        let angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
        if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
        const nx = -Math.sin(angle);
        const ny = Math.cos(angle);
        // Push outward slightly from center of bounds
        const b = computeBounds(targetDoc);
        const cx = (b.minX + b.maxX) / 2;
        const cy = (b.minY + b.maxY) / 2;
        const dot = (mx - cx) * nx + (my - cy) * ny;
        const dir = dot >= 0 ? 1 : -1;
        const off = w.thickness / 2 + 16;
        const tx = mx + nx * dir * off;
        const ty = my + ny * dir * off;
        const text = formatLen(len);
        const tw = c.measureText(text).width + 8;
        c.fillStyle = isExport ? '#ffffffe8' : '#faf8f3e8';
        c.fillRect(tx - tw / 2, ty - fontSize * 0.68, tw, fontSize * 1.36);
        c.fillStyle = '#4f5d53';
        c.fillText(text, tx, ty);
      }
      c.restore();
    }

    // 7. Main furniture layer
    for (const f of targetDoc.furniture) {
      if (f.layer !== 'floor') drawFurnitureItem(c, f, targetDoc.showLabels, selected, scale);
    }

    // 8. Circulation / custom dimension lines
    if (targetDoc.showDims || (!isExport && selected?.kind === 'dim')) {
      for (const dm of targetDoc.dims) {
        const isSel = !isExport && selected?.kind === 'dim' && selected.id === dm.id;
        drawDimensionLine(c, dm.x1, dm.y1, dm.x2, dm.y2, isSel, scale);
      }
    }

    // 9. Alignment guides while dragging
    if (!isExport && snapGuides.length) {
      c.save();
      c.strokeStyle = '#345747aa';
      c.lineWidth = 1 / scale;
      c.setLineDash([5 / scale, 4 / scale]);
      for (const g of snapGuides) {
        c.beginPath();
        if (g.axis === 'x') {
          c.moveTo(g.val, viewRect.y1);
          c.lineTo(g.val, viewRect.y2);
        } else {
          c.moveTo(viewRect.x1, g.val);
          c.lineTo(viewRect.x2, g.val);
        }
        c.stroke();
      }
      c.restore();
    }

    // 10. Active selection handles
    if (!isExport && selected) {
      drawSelectionHandles(c, scale);
    }
  }

  function getOpeningGeometryFor(targetDoc, op) {
    const w = targetDoc.walls.find(item => item.id === op.wallId);
    if (!w) return null;
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;
    const angle = Math.atan2(dy, dx);
    const half = Math.min(op.width, len - 6) / 2;
    const safeT = Math.max(half / len, Math.min(1 - half / len, op.t));
    return {
      wall: w,
      cx: w.x1 + dx * safeT,
      cy: w.y1 + dy * safeT,
      angle,
      len,
      width: half * 2,
      thickness: w.thickness
    };
  }

  function drawFurnitureItem(c, f, showLabels, selected, scale) {
    c.save();
    c.translate(f.x, f.y);
    c.rotate((f.angle * Math.PI) / 180);
    drawFurnitureShape(c, f);

    if (showLabels && f.label && !['plant', 'toilet', 'nightstand'].includes(f.type)) {
      const text = f.label || '';
      const minSide = Math.min(f.w, f.d);
      if (text && minSide >= 34) {
        c.save();
        // Keep text readable upright even if item rotated 180°
        let textRot = 0;
        const normAngle = ((f.angle % 360) + 360) % 360;
        if (normAngle > 90 && normAngle < 270) textRot = Math.PI;
        c.rotate(textRot);
        const fs = Math.max(9, Math.min(12.5, Math.min(f.w / Math.max(4, text.length * 0.9), minSide * 0.28)));
        c.font = '600 ' + fs + 'px system-ui, -apple-system, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = isDarkHex(f.color) ? '#f7f7f2' : '#26322a';
        const label = text.slice(0, 14);
        let ly = 0;
        if (f.layer === 'floor') ly = f.d * 0.38;
        else if (f.type === 'tv') ly = f.d * 0.24 * (textRot ? -1 : 1);
        else if (f.type === 'shower') ly = -f.d * 0.28;
        else if (f.type === 'sink') ly = -f.d * 0.14 * (textRot ? -1 : 1);
        c.fillText(label, 0, ly);
        c.restore();
      }
    }

    if (selected?.kind === 'furniture' && selected.id === f.id) {
      c.strokeStyle = f.locked ? '#8a6b48' : '#345747';
      c.lineWidth = 2 / Math.max(0.5, scale);
      c.setLineDash(f.locked ? [5 / scale, 4 / scale] : []);
      c.strokeRect(-f.w / 2 - 2, -f.d / 2 - 2, f.w + 4, f.d + 4);
      c.setLineDash([]);
    }
    c.restore();
  }

  function drawDimensionLine(c, x1, y1, x2, y2, isSel, scale) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 6) return;
    const isTight = len < 60;
    const color = isSel ? '#246454' : (isTight ? '#b5542b' : '#345747');
    let angle = Math.atan2(y2 - y1, x2 - x1);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const tick = 7 / Math.max(0.65, scale);

    c.save();
    c.strokeStyle = color;
    c.lineWidth = (isSel ? 2.2 : 1.5) / Math.max(0.7, scale);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    // End ticks
    c.moveTo(x1 - nx * tick, y1 - ny * tick);
    c.lineTo(x1 + nx * tick, y1 + ny * tick);
    c.moveTo(x2 - nx * tick, y2 - ny * tick);
    c.lineTo(x2 + nx * tick, y2 + ny * tick);
    c.stroke();

    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const fs = Math.max(10, Math.min(13, 11.5 / Math.max(scale, 0.7)));
    c.font = '700 ' + fs + 'px system-ui, -apple-system, sans-serif';
    const text = formatLen(len, true);
    const tw = c.measureText(text).width + 10;
    const th = fs * 1.45;
    c.fillStyle = isSel ? '#e3ebe6' : (isTight ? '#fdf0ea' : '#fffef9f2');
    roundRectPath(c, mx - tw / 2, my - th / 2, tw, th, th / 2);
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 1 / Math.max(0.7, scale);
    c.stroke();

    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, mx, my + 0.5);
    c.restore();
  }

  function drawSelectionHandles(c, scale) {
    const item = findSelectedItem();
    if (!item) return;
    const r = 6 / scale;

    const drawHandle = (x, y, fill = '#fffef9', stroke = '#345747') => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = 2 / scale;
      c.strokeStyle = stroke;
      c.stroke();
    };

    if (selection.kind === 'furniture' && !item.locked) {
      const hw = item.w / 2;
      const hd = item.d / 2;
      for (const [cx, cy] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
        const pt = worldOfFurniture(item, cx, cy);
        drawHandle(pt.x, pt.y);
      }
      const rotTop = worldOfFurniture(item, 0, -hd - 2);
      const rotBtn = worldOfFurniture(item, 0, -hd - 28 / scale);
      c.save();
      c.strokeStyle = '#345747';
      c.lineWidth = 1.5 / scale;
      c.beginPath();
      c.moveTo(rotTop.x, rotTop.y);
      c.lineTo(rotBtn.x, rotBtn.y);
      c.stroke();
      c.restore();
      drawHandle(rotBtn.x, rotBtn.y, '#345747', '#fffef9');
      // Subtle size readout badge below item
      const bPt = worldOfFurniture(item, 0, hd + 18 / scale);
      const label = formatLenExact(item.w) + ' × ' + formatLenExact(item.d);
      c.save();
      const fs = 11 / scale;
      c.font = '600 ' + fs + 'px system-ui, sans-serif';
      const tw = c.measureText(label).width + 10 / scale;
      c.fillStyle = '#2c382f';
      roundRectPath(c, bPt.x - tw / 2, bPt.y - fs * 0.85, tw, fs * 1.7, 5 / scale);
      c.fill();
      c.fillStyle = '#fffef9';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, bPt.x, bPt.y);
      c.restore();
    } else if (selection.kind === 'wall' || selection.kind === 'dim') {
      drawHandle(item.x1, item.y1);
      drawHandle(item.x2, item.y2);
    } else if (selection.kind === 'opening') {
      const g = getOpeningGeometry(item);
      if (g) drawHandle(g.cx, g.cy, '#e3ebe6', '#345747');
    }
  }

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.fillStyle = '#faf8f3';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(viewW / 2, viewH / 2);
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);

    const tl = screenToWorld(0, 0);
    const br = screenToWorld(viewW, viewH);
    drawScene(ctx, doc, {
      isExport: false,
      showGrid: true,
      selected: selection,
      scale: cam.scale,
      viewRect: { x1: tl.x, y1: tl.y, x2: br.x, y2: br.y }
    });

    // Live wall or dimension preview
    if (activeDrag?.mode === 'draw-wall') {
      const { x1, y1, x2, y2 } = activeDrag;
      ctx.save();
      ctx.strokeStyle = '#345747';
      ctx.lineWidth = 14;
      ctx.globalAlpha = 0.72;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
      drawDimensionLine(ctx, x1, y1, x2, y2, true, cam.scale);
    } else if (activeDrag?.mode === 'draw-dim') {
      drawDimensionLine(ctx, activeDrag.x1, activeDrag.y1, activeDrag.x2, activeDrag.y2, true, cam.scale);
    }

    // Hover snap preview for door / window / wall
    if ((tool === 'door' || tool === 'window') && hoverWall) {
      const g = {
        cx: hoverWall.x,
        cy: hoverWall.y,
        angle: Math.atan2(hoverWall.wall.y2 - hoverWall.wall.y1, hoverWall.wall.x2 - hoverWall.wall.x1),
        width: tool === 'window' ? 140 : 86,
        thickness: hoverWall.wall.thickness
      };
      ctx.save();
      ctx.translate(g.cx, g.cy);
      ctx.rotate(g.angle);
      ctx.fillStyle = '#34574730';
      ctx.strokeStyle = '#345747';
      ctx.lineWidth = 2 / cam.scale;
      ctx.fillRect(-g.width / 2, -g.thickness / 2 - 4, g.width, g.thickness + 8);
      ctx.strokeRect(-g.width / 2, -g.thickness / 2 - 4, g.width, g.thickness + 8);
      ctx.restore();
    } else if (tool === 'wall' && hoverPoint) {
      ctx.save();
      ctx.strokeStyle = '#345747';
      ctx.lineWidth = 2 / cam.scale;
      ctx.beginPath();
      ctx.arc(hoverPoint.x, hoverPoint.y, (hoverPoint.snapped ? 8 : 5) / cam.scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    el('areaReadout').textContent = formatAreaText();
  }

  // --- Pointer Events (mouse + touch + pinch) ---
  function getLocalXY(evt) {
    const rect = board.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  function orthoClamp(x1, y1, x2, y2, freeAngle) {
    if (freeAngle) return { x: x2, y: y2 };
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 10) return { x: x2, y: y2 };
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const nearest = Math.round(deg / 90) * 90;
    if (Math.abs(deg - nearest) <= 7) {
      if (Math.abs(nearest) === 90) return { x: x1, y: y2 };
      return { x: x2, y: y1 };
    }
    return { x: x2, y: y2 };
  }

  board.addEventListener('pointerdown', evt => {
    board.focus({ preventScroll: true });
    board.setPointerCapture(evt.pointerId);
    const pt = getLocalXY(evt);
    pointers.set(evt.pointerId, pt);

    // 2-finger pinch zoom
    if (pointers.size === 2) {
      activeDrag = null;
      const [a, b] = [...pointers.values()];
      pinchState = {
        dist: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
        scale: cam.scale,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        camX: cam.x,
        camY: cam.y
      };
      return;
    }

    const wPt = screenToWorld(pt.x, pt.y);

    // Middle click or Space+drag pans
    if (evt.button === 1 || spaceDown) {
      activeDrag = { mode: 'pan', sx: pt.x, sy: pt.y, camX: cam.x, camY: cam.y };
      return;
    }
    if (evt.button !== 0) return;

    if (tool === 'wall') {
      const start = snapEndpoint(wPt.x, wPt.y);
      activeDrag = { mode: 'draw-wall', x1: start.x, y1: start.y, x2: start.x, y2: start.y };
      requestDraw();
      return;
    }
    if (tool === 'dim') {
      const start = snapEndpoint(wPt.x, wPt.y);
      activeDrag = { mode: 'draw-dim', x1: start.x, y1: start.y, x2: start.x, y2: start.y };
      requestDraw();
      return;
    }
    if (tool === 'door' || tool === 'window') {
      const nearest = findNearestWall(wPt.x, wPt.y, doc.walls, 52 / Math.max(0.45, cam.scale));
      if (!nearest) {
        showToast(tr('toastWallNeeded'));
        return;
      }
      pushUndo();
      const op = {
        id: uid('o'),
        kind: tool,
        wallId: nearest.wall.id,
        t: Math.max(0.1, Math.min(0.9, nearest.t)),
        width: tool === 'window' ? Math.min(140, nearest.len - 16) : Math.min(86, nearest.len - 16),
        flip: 1
      };
      doc.openings.push(op);
      selection = { kind: 'opening', id: op.id };
      syncInspector();
      scheduleSave();
      requestDraw();
      return;
    }

    // Select mode: check handles first
    const handle = hitHandles(wPt.x, wPt.y);
    if (handle) {
      const item = findSelectedItem();
      const before = cloneDoc(doc);
      if (handle.mode === 'rotate') {
        activeDrag = { mode: 'rotate', id: item.id, before, moved: false };
      } else if (handle.mode === 'resize') {
        activeDrag = {
          mode: 'resize',
          id: item.id,
          corner: handle.corner,
          startW: item.w,
          startD: item.d,
          startX: item.x,
          startY: item.y,
          angle: item.angle,
          before,
          moved: false
        };
      } else if (handle.mode === 'wall-end') {
        activeDrag = { mode: 'wall-end', id: item.id, end: handle.end, before, moved: false };
      } else if (handle.mode === 'dim-end') {
        activeDrag = { mode: 'dim-end', id: item.id, end: handle.end, before, moved: false };
      }
      return;
    }

    const hit = hitTest(wPt.x, wPt.y);
    if (hit) {
      selection = hit;
      const item = findSelectedItem();
      const before = cloneDoc(doc);
      if (hit.kind === 'furniture' && !item.locked) {
        activeDrag = {
          mode: 'move-furniture',
          id: item.id,
          ox: wPt.x - item.x,
          oy: wPt.y - item.y,
          before,
          moved: false
        };
      } else if (hit.kind === 'opening') {
        activeDrag = { mode: 'slide-opening', id: item.id, before, moved: false };
      } else if (hit.kind === 'wall') {
        activeDrag = {
          mode: 'move-wall',
          id: item.id,
          sx: wPt.x,
          sy: wPt.y,
          ox1: item.x1, oy1: item.y1,
          ox2: item.x2, oy2: item.y2,
          before,
          moved: false
        };
      } else if (hit.kind === 'dim') {
        activeDrag = {
          mode: 'move-dim',
          id: item.id,
          sx: wPt.x,
          sy: wPt.y,
          ox1: item.x1, oy1: item.y1,
          ox2: item.x2, oy2: item.y2,
          before,
          moved: false
        };
      }
      syncInspector();
      requestDraw();
      return;
    }

    // Empty canvas click: deselect and allow pan
    selection = null;
    syncInspector();
    activeDrag = { mode: 'pan', sx: pt.x, sy: pt.y, camX: cam.x, camY: cam.y };
    requestDraw();
  });

  board.addEventListener('pointermove', evt => {
    const pt = getLocalXY(evt);
    if (pointers.has(evt.pointerId)) pointers.set(evt.pointerId, pt);

    if (pinchState && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
      const newScale = Math.max(0.22, Math.min(3.5, pinchState.scale * (d / pinchState.dist)));
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      cam.scale = newScale;
      cam.x = pinchState.camX - (midX - pinchState.cx) / newScale;
      cam.y = pinchState.camY - (midY - pinchState.cy) / newScale;
      syncZoomLabel();
      requestDraw();
      return;
    }

    const wPt = screenToWorld(pt.x, pt.y);
    snapGuides = [];

    if (!activeDrag) {
      if (tool === 'door' || tool === 'window') {
        hoverWall = findNearestWall(wPt.x, wPt.y, doc.walls, 52 / Math.max(0.45, cam.scale));
        hoverPoint = null;
        requestDraw();
      } else if (tool === 'wall') {
        hoverWall = null;
        hoverPoint = snapEndpoint(wPt.x, wPt.y);
        requestDraw();
      } else if (hoverWall || hoverPoint) {
        hoverWall = null;
        hoverPoint = null;
        requestDraw();
      }
      return;
    }

    if (activeDrag.mode === 'pan') {
      cam.x = activeDrag.camX - (pt.x - activeDrag.sx) / cam.scale;
      cam.y = activeDrag.camY - (pt.y - activeDrag.sy) / cam.scale;
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'draw-wall') {
      const sn = snapEndpoint(wPt.x, wPt.y);
      const cl = orthoClamp(activeDrag.x1, activeDrag.y1, sn.x, sn.y, evt.shiftKey);
      activeDrag.x2 = cl.x;
      activeDrag.y2 = cl.y;
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'draw-dim') {
      const sn = snapEndpoint(wPt.x, wPt.y);
      const cl = orthoClamp(activeDrag.x1, activeDrag.y1, sn.x, sn.y, evt.shiftKey);
      activeDrag.x2 = cl.x;
      activeDrag.y2 = cl.y;
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'move-furniture') {
      const f = doc.furniture.find(item => item.id === activeDrag.id);
      if (!f) return;
      let nx = snapVal(wPt.x - activeDrag.ox);
      let ny = snapVal(wPt.y - activeDrag.oy);
      // Smart alignment snap guides against other furniture centers
      const guideTol = 6;
      for (const other of doc.furniture) {
        if (other.id === f.id) continue;
        if (Math.abs(nx - other.x) <= guideTol) {
          nx = other.x;
          snapGuides.push({ axis: 'x', val: other.x });
        }
        if (Math.abs(ny - other.y) <= guideTol) {
          ny = other.y;
          snapGuides.push({ axis: 'y', val: other.y });
        }
      }
      if (nx !== f.x || ny !== f.y) activeDrag.moved = true;
      f.x = nx;
      f.y = ny;
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'rotate') {
      const f = doc.furniture.find(item => item.id === activeDrag.id);
      if (!f) return;
      let deg = (Math.atan2(wPt.y - f.y, wPt.x - f.x) * 180) / Math.PI + 90;
      if (!evt.shiftKey) deg = Math.round(deg / 15) * 15;
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;
      if (deg !== f.angle) activeDrag.moved = true;
      f.angle = Math.round(deg);
      syncInspectorValues();
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'resize') {
      const f = doc.furniture.find(item => item.id === activeDrag.id);
      if (!f) return;
      const rad = -(activeDrag.angle * Math.PI) / 180;
      const dx = wPt.x - activeDrag.startX;
      const dy = wPt.y - activeDrag.startY;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      const nw = Math.max(20, Math.min(900, snapVal(Math.abs(lx) * 2, Math.min(doc.snap, 5))));
      const nd = Math.max(20, Math.min(900, snapVal(Math.abs(ly) * 2, Math.min(doc.snap, 5))));
      if (nw !== f.w || nd !== f.d) activeDrag.moved = true;
      f.w = nw;
      f.d = nd;
      syncInspectorValues();
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'slide-opening') {
      const op = doc.openings.find(item => item.id === activeDrag.id);
      const w = op && doc.walls.find(item => item.id === op.wallId);
      if (!op || !w) return;
      const hit = distToSegment(wPt.x, wPt.y, w.x1, w.y1, w.x2, w.y2);
      const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const margin = Math.min(0.45, (op.width / 2 + 4) / Math.max(len, 1));
      const nt = Math.max(margin, Math.min(1 - margin, hit.t));
      if (Math.abs(nt - op.t) > 0.002) activeDrag.moved = true;
      op.t = nt;
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'wall-end') {
      const w = doc.walls.find(item => item.id === activeDrag.id);
      if (!w) return;
      const sn = snapEndpoint(wPt.x, wPt.y, w.id);
      const otherX = activeDrag.end === 1 ? w.x2 : w.x1;
      const otherY = activeDrag.end === 1 ? w.y2 : w.y1;
      const cl = orthoClamp(otherX, otherY, sn.x, sn.y, evt.shiftKey);
      if (activeDrag.end === 1) { w.x1 = cl.x; w.y1 = cl.y; }
      else { w.x2 = cl.x; w.y2 = cl.y; }
      activeDrag.moved = true;
      syncInspectorValues();
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'move-wall') {
      const w = doc.walls.find(item => item.id === activeDrag.id);
      if (!w) return;
      const ddx = snapVal(wPt.x - activeDrag.sx);
      const ddy = snapVal(wPt.y - activeDrag.sy);
      w.x1 = activeDrag.ox1 + ddx;
      w.y1 = activeDrag.oy1 + ddy;
      w.x2 = activeDrag.ox2 + ddx;
      w.y2 = activeDrag.oy2 + ddy;
      if (ddx || ddy) activeDrag.moved = true;
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'dim-end') {
      const dm = doc.dims.find(item => item.id === activeDrag.id);
      if (!dm) return;
      const sn = snapEndpoint(wPt.x, wPt.y);
      const otherX = activeDrag.end === 1 ? dm.x2 : dm.x1;
      const otherY = activeDrag.end === 1 ? dm.y2 : dm.y1;
      const cl = orthoClamp(otherX, otherY, sn.x, sn.y, evt.shiftKey);
      if (activeDrag.end === 1) { dm.x1 = cl.x; dm.y1 = cl.y; }
      else { dm.x2 = cl.x; dm.y2 = cl.y; }
      activeDrag.moved = true;
      syncInspectorValues();
      requestDraw();
      return;
    }

    if (activeDrag.mode === 'move-dim') {
      const dm = doc.dims.find(item => item.id === activeDrag.id);
      if (!dm) return;
      const ddx = snapVal(wPt.x - activeDrag.sx);
      const ddy = snapVal(wPt.y - activeDrag.sy);
      dm.x1 = activeDrag.ox1 + ddx;
      dm.y1 = activeDrag.oy1 + ddy;
      dm.x2 = activeDrag.ox2 + ddx;
      dm.y2 = activeDrag.oy2 + ddy;
      if (ddx || ddy) activeDrag.moved = true;
      requestDraw();
    }
  });

  function endPointer(evt) {
    pointers.delete(evt.pointerId);
    if (pointers.size < 2) pinchState = null;
    if (!activeDrag) return;
    snapGuides = [];
    const drag = activeDrag;
    activeDrag = null;

    if (drag.mode === 'draw-wall') {
      if (Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) >= 20) {
        pushUndo();
        const nw = { id: uid('w'), x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2, thickness: 15 };
        doc.walls.push(nw);
        selection = { kind: 'wall', id: nw.id };
        syncInspector();
        scheduleSave();
      }
      requestDraw();
      return;
    }
    if (drag.mode === 'draw-dim') {
      if (Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) >= 15) {
        pushUndo();
        const nd = { id: uid('d'), x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2 };
        doc.dims.push(nd);
        selection = { kind: 'dim', id: nd.id };
        syncInspector();
        scheduleSave();
      }
      requestDraw();
      return;
    }
    if (drag.moved && drag.before) {
      pushUndo(drag.before);
      scheduleSave();
      requestDraw();
    }
  }

  board.addEventListener('pointerup', endPointer);
  board.addEventListener('pointercancel', endPointer);
  board.addEventListener('wheel', evt => {
    evt.preventDefault();
    const pt = getLocalXY(evt);
    const factor = evt.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomAt(factor, pt.x, pt.y);
  }, { passive: false });
  board.addEventListener('dblclick', evt => {
    const pt = getLocalXY(evt);
    const wPt = screenToWorld(pt.x, pt.y);
    if (!hitTest(wPt.x, wPt.y)) fitToView();
  });

  // --- Tool & Drawer Management ---
  function setTool(next) {
    tool = next;
    activeDrag = null;
    hoverWall = null;
    hoverPoint = null;
    for (const id of ['toolSelect', 'toolWall', 'toolDoor', 'toolWindow', 'toolDim']) {
      const btn = el(id);
      const isAct = btn.dataset.tool === next;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    }
    board.style.cursor = next === 'select' ? 'default' : 'crosshair';
    const hintMap = {
      wall: 'hintWall',
      door: 'hintDoor',
      window: 'hintWindow',
      dim: 'hintDim'
    };
    const badge = el('hintBadge');
    if (hintMap[next]) {
      badge.textContent = tr(hintMap[next]);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
    requestDraw();
  }

  function closeDrawers() {
    el('catalogPanel').classList.remove('open');
    el('inspectorPanel').classList.remove('open');
    el('drawerBackdrop').hidden = true;
  }
  function openDrawer(panelId) {
    closeDrawers();
    el(panelId).classList.add('open');
    el('drawerBackdrop').hidden = false;
  }

  // --- Catalog UI ---
  function makeSvgIcon(shapes) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 40 28');
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, attrs] of shapes) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      svg.appendChild(node);
    }
    return svg;
  }

  function renderCatalog() {
    const tabs = el('catalogCats');
    tabs.replaceChildren();
    for (const cat of CATALOG_CATS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-tab' + (activeCat === cat.id ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', activeCat === cat.id ? 'true' : 'false');
      btn.textContent = tr(cat.key);
      btn.onclick = () => {
        activeCat = cat.id;
        renderCatalog();
      };
      tabs.appendChild(btn);
    }

    const grid = el('catalogGrid');
    grid.replaceChildren();
    for (const item of CATALOG_ITEMS) {
      if (item.cat !== activeCat) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'furn-card';
      btn.appendChild(makeSvgIcon(catalogIconShapes(item.type)));
      const nm = document.createElement('span');
      nm.className = 'f-name';
      nm.textContent = tr(item.key);
      const sz = document.createElement('span');
      sz.className = 'f-size';
      sz.textContent = doc.unit === 'imperial'
        ? Math.round(item.w / CM_PER_IN) + '×' + Math.round(item.d / CM_PER_IN) + '"'
        : item.w + '×' + item.d;
      btn.append(nm, sz);
      btn.onclick = () => addFurniture(item);
      grid.appendChild(btn);
    }
  }

  function addFurniture(spec) {
    pushUndo();
    const jitter = ((doc.furniture.length % 5) - 2) * 14;
    const item = {
      id: uid('f'),
      type: spec.type,
      x: snapVal(cam.x + jitter),
      y: snapVal(cam.y + jitter),
      w: spec.w,
      d: spec.d,
      angle: 0,
      color: spec.color,
      label: tr(spec.key),
      layer: spec.layer || 'main',
      locked: false
    };
    doc.furniture.push(item);
    selection = { kind: 'furniture', id: item.id };
    setTool('select');
    syncInspector();
    scheduleSave();
    requestDraw();
    if (window.innerWidth < 960) closeDrawers();
    showToast(tr('toastAdded') + ' · ' + item.label);
  }

  // --- Inspector UI ---
  function renderSwatches(currentColor) {
    const box = el('propColor');
    box.replaceChildren();
    for (const hex of FINISH_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch' + (hex.toLowerCase() === (currentColor || '').toLowerCase() ? ' active' : '');
      btn.style.background = hex;
      btn.setAttribute('aria-label', hex);
      btn.onclick = () => {
        const item = findSelectedItem();
        if (!item || selection?.kind !== 'furniture') return;
        pushUndo();
        item.color = hex;
        renderSwatches(hex);
        scheduleSave();
        requestDraw();
      };
      box.appendChild(btn);
    }
  }

  function syncInspector() {
    const item = findSelectedItem();
    const empty = el('inspectorEmpty');
    const form = el('inspectorForm');
    el('btnMobileInspector').classList.toggle('has-sel', Boolean(item));

    if (!item) {
      empty.hidden = false;
      form.hidden = true;
      return;
    }
    empty.hidden = true;
    form.hidden = false;

    const k = selection.kind;
    el('selType').textContent =
      k === 'furniture' ? tr('typeFurniture')
      : k === 'wall' ? tr('typeWall')
      : k === 'opening' ? tr(item.kind === 'window' ? 'typeWindow' : 'typeDoor')
      : tr('typeDim');

    el('wrapLabel').hidden = k !== 'furniture';
    el('wrapWidth').hidden = k === 'dim';
    el('wrapDepth').hidden = !(k === 'furniture' || k === 'wall');
    el('wrapAngle').hidden = k !== 'furniture';
    el('wrapColor').hidden = k !== 'furniture';
    el('btnRotate90').hidden = k !== 'furniture';
    el('btnFlip').hidden = k !== 'opening' && k !== 'furniture';
    el('btnDuplicate').hidden = k !== 'furniture';
    el('btnLock').hidden = k !== 'furniture';

    if (k === 'wall') {
      el('lblWidth').textContent = tr('lengthLabel') + (doc.unit === 'imperial' ? ' (in)' : ' (cm)');
      el('lblDepth').textContent = tr('thicknessLabel') + (doc.unit === 'imperial' ? ' (in)' : ' (cm)');
    } else if (k === 'opening') {
      el('lblWidth').textContent = tr('widthLabel') + (doc.unit === 'imperial' ? ' (in)' : ' (cm)');
    } else if (k === 'furniture') {
      el('lblWidth').textContent = tr('widthLabel') + (doc.unit === 'imperial' ? ' (in)' : ' (cm)');
      el('lblDepth').textContent = tr('depthLabel') + (doc.unit === 'imperial' ? ' (in)' : ' (cm)');
      el('btnLock').textContent = item.locked ? tr('unlock') : tr('lock');
      renderSwatches(item.color);
    }
    syncInspectorValues();
  }

  function syncInspectorValues() {
    const item = findSelectedItem();
    if (!item) return;
    if (selection.kind === 'furniture') {
      if (document.activeElement !== el('propLabel')) el('propLabel').value = item.label || '';
      if (document.activeElement !== el('propWidth')) el('propWidth').value = toDisplayUnit(item.w);
      if (document.activeElement !== el('propDepth')) el('propDepth').value = toDisplayUnit(item.d);
      if (document.activeElement !== el('propAngle')) el('propAngle').value = Math.round(item.angle);
    } else if (selection.kind === 'wall') {
      const len = Math.hypot(item.x2 - item.x1, item.y2 - item.y1);
      if (document.activeElement !== el('propWidth')) el('propWidth').value = toDisplayUnit(len);
      if (document.activeElement !== el('propDepth')) el('propDepth').value = toDisplayUnit(item.thickness);
    } else if (selection.kind === 'opening') {
      if (document.activeElement !== el('propWidth')) el('propWidth').value = toDisplayUnit(item.width);
    }
  }

  function syncControls() {
    el('planTitle').value = doc.title;
    el('unitSelect').value = doc.unit;
    el('snapSelect').value = String(doc.snap);
    el('toggleDims').classList.toggle('active', doc.showDims);
    el('toggleDims').setAttribute('aria-pressed', doc.showDims ? 'true' : 'false');
    el('toggleLabels').classList.toggle('active', doc.showLabels);
    el('toggleLabels').setAttribute('aria-pressed', doc.showLabels ? 'true' : 'false');
    renderCatalog();
  }

  function deleteSelected() {
    if (!selection) return;
    pushUndo();
    const { kind, id } = selection;
    if (kind === 'furniture') doc.furniture = doc.furniture.filter(x => x.id !== id);
    else if (kind === 'wall') {
      doc.walls = doc.walls.filter(x => x.id !== id);
      doc.openings = doc.openings.filter(o => o.wallId !== id);
    } else if (kind === 'opening') doc.openings = doc.openings.filter(x => x.id !== id);
    else if (kind === 'dim') doc.dims = doc.dims.filter(x => x.id !== id);
    selection = null;
    syncInspector();
    scheduleSave();
    requestDraw();
  }

  // --- Export PNG (Watermark-free, High-Res, iOS Memory-Safe) ---
  function exportPng() {
    const b = computeBounds();
    const margin = 80;
    const headerH = 74;
    const footerH = 44;
    const worldW = Math.max(300, b.w + margin * 2);
    const worldH = Math.max(240, b.h + margin * 2);

    // Clamp max export dimension to 2800px for iOS Safari canvas limits
    let pxScale = 2.2;
    const maxDim = 2800;
    if (worldW * pxScale > maxDim) pxScale = maxDim / worldW;
    if ((worldH * pxScale + headerH + footerH) > maxDim) pxScale = (maxDim - headerH - footerH) / worldH;
    pxScale = Math.max(1, pxScale);

    const outW = Math.round(worldW * pxScale);
    const outH = Math.round(worldH * pxScale) + headerH + footerH;
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const c = out.getContext('2d');

    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, outW, outH);

    // Clean architectural header
    c.fillStyle = '#2c382f';
    c.font = '700 24px system-ui, -apple-system, sans-serif';
    c.textBaseline = 'middle';
    c.fillText(doc.title || tr('appTitle'), 28, 30);

    c.fillStyle = '#5c685f';
    c.font = '500 14px system-ui, -apple-system, sans-serif';
    c.fillText(formatAreaText(), 28, 56);

    c.textAlign = 'right';
    c.fillText(new Date().toISOString().slice(0, 10), outW - 28, 30);
    c.textAlign = 'left';

    c.strokeStyle = '#dfdfd5';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(28, headerH - 4);
    c.lineTo(outW - 28, headerH - 4);
    c.stroke();

    // Render floorplan scene
    c.save();
    c.translate(0, headerH);
    c.scale(pxScale, pxScale);
    c.translate(-b.minX + margin, -b.minY + margin);
    drawScene(c, doc, {
      isExport: true,
      showGrid: true,
      selected: null,
      scale: pxScale,
      viewRect: { x1: b.minX - margin, y1: b.minY - margin, x2: b.maxX + margin, y2: b.maxY + margin }
    });
    c.restore();

    // Subtle graphic scale bar in bottom-left
    const barCm = doc.unit === 'imperial' ? 304.8 : 200; // 10 ft or 2 m
    const barPx = barCm * pxScale;
    const bx = 28;
    const by = outH - 22;
    c.strokeStyle = '#2c382f';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(bx, by);
    c.lineTo(bx + barPx, by);
    c.moveTo(bx, by - 6);
    c.lineTo(bx, by + 2);
    c.moveTo(bx + barPx / 2, by - 4);
    c.lineTo(bx + barPx / 2, by + 2);
    c.moveTo(bx + barPx, by - 6);
    c.lineTo(bx + barPx, by + 2);
    c.stroke();
    c.fillStyle = '#5c685f';
    c.font = '600 12px system-ui, sans-serif';
    c.fillText('0', bx - 3, by - 13);
    c.fillText(doc.unit === 'imperial' ? '10 ft' : '2 m', bx + barPx - 12, by - 13);

    const slug = (doc.title || 'floorplan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room';
    const filename = 'room-floorplan-' + slug + '.png';

    const trigger = url => {
      const a = document.createElement('a');
      a.setAttribute('href', url);
      a.setAttribute('download', filename);
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(tr('toastPngSaved'));
    };

    if (out.toBlob) {
      out.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        trigger(url);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, 'image/png');
    } else {
      trigger(out.toDataURL('image/png'));
    }
  }

  // --- JSON Backup / Restore ---
  function exportJson() {
    const payload = JSON.stringify({ app: 'room-floorplan', version: RELEASE, ...doc }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', 'room-floorplan-backup.json');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(tr('toastJsonSaved'));
  }

  function importJsonFile(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showToast(tr('toastJsonBad'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const clean = sanitizeDoc(parsed);
        if (!clean) throw Error('bad');
        pushUndo();
        doc = clean;
        selection = null;
        syncControls();
        syncInspector();
        fitToView();
        scheduleSave();
        showToast(tr('toastJsonLoaded'));
      } catch {
        showToast(tr('toastJsonBad'));
      }
    };
    reader.onerror = () => showToast(tr('toastJsonBad'));
    reader.readAsText(file);
  }

  // --- Translations ---
  el('version').textContent = RELEASE + ' · Beta';
  languageSelect.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    languageSelect.add(new Option(text.name, code));
  }

  function translate() {
    const code = currentLang();
    const t = messages[code];
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle;
    languageSelect.options[0].textContent = t.auto;
    languageSelect.value = langChoice || 'auto';
    el('language').setAttribute('aria-label', t.language);
    el('help').setAttribute('aria-label', t.help);
    el('close').setAttribute('aria-label', t.close);
    el('closeCatalog').setAttribute('aria-label', t.close);
    el('closeInspector').setAttribute('aria-label', t.close);
    el('btnUndo').setAttribute('aria-label', t.undo);
    el('btnRedo').setAttribute('aria-label', t.redo);
    el('zoomOut').setAttribute('aria-label', t.zoomOut);
    el('zoomIn').setAttribute('aria-label', t.zoomIn);
    el('zoomLabel').setAttribute('aria-label', t.zoomFit);
    for (const node of document.querySelectorAll('[data-text]')) {
      const k = node.dataset.text;
      if (t[k]) node.textContent = t[k];
    }
    const fb = el('feedback');
    if (fb) {
      const params = new URLSearchParams({ app: 'room-floorplan', v: RELEASE, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    setTool(tool);
    renderCatalog();
    syncInspector();
    requestDraw();
  }

  languageSelect.onchange = () => {
    langChoice = matchLanguage(languageSelect.value);
    try {
      if (langChoice) localStorage.setItem(LANG_KEY, langChoice);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!langChoice) translate(); });

  // --- Wire all Controls ---
  el('help').onclick = () => helpDialog.showModal();
  el('closeCatalog').onclick = closeDrawers;
  el('closeInspector').onclick = closeDrawers;
  el('drawerBackdrop').onclick = closeDrawers;
  el('btnMobileCatalog').onclick = () => openDrawer('catalogPanel');
  el('btnMobileInspector').onclick = () => openDrawer('inspectorPanel');

  for (const id of ['toolSelect', 'toolWall', 'toolDoor', 'toolWindow', 'toolDim']) {
    el(id).onclick = () => setTool(el(id).dataset.tool);
  }
  el('btnUndo').onclick = doUndo;
  el('btnRedo').onclick = doRedo;
  el('zoomOut').onclick = () => zoomAt(1 / 1.2);
  el('zoomIn').onclick = () => zoomAt(1.2);
  el('zoomLabel').onclick = fitToView;
  el('btnExportPng').onclick = exportPng;

  el('presetSelect').onchange = () => {};
  el('applyPreset').onclick = () => {
    const key = el('presetSelect').value;
    pushUndo();
    const built = buildPreset(key, messages[currentLang()] || messages.en);
    doc = {
      ...built,
      unit: doc.unit,
      snap: doc.snap,
      showDims: doc.showDims,
      showLabels: doc.showLabels
    };
    selection = null;
    syncControls();
    syncInspector();
    fitToView();
    scheduleSave();
    if (window.innerWidth < 960) closeDrawers();
    showToast(tr('toastPresetLoaded'));
  };

  el('planTitle').oninput = () => {
    doc.title = cleanStr(el('planTitle').value, 60);
    scheduleSave();
  };
  el('unitSelect').onchange = () => {
    doc.unit = el('unitSelect').value === 'imperial' ? 'imperial' : 'metric';
    syncControls();
    syncInspector();
    scheduleSave();
    requestDraw();
  };
  el('snapSelect').onchange = () => {
    const v = Number(el('snapSelect').value);
    doc.snap = [1, 5, 10].includes(v) ? v : 10;
    scheduleSave();
  };
  el('toggleDims').onclick = () => {
    doc.showDims = !doc.showDims;
    syncControls();
    scheduleSave();
    requestDraw();
  };
  el('toggleLabels').onclick = () => {
    doc.showLabels = !doc.showLabels;
    syncControls();
    scheduleSave();
    requestDraw();
  };

  // Property edits
  el('propLabel').oninput = () => {
    const item = findSelectedItem();
    if (!item || selection?.kind !== 'furniture') return;
    item.label = cleanStr(el('propLabel').value, 32);
    scheduleSave();
    requestDraw();
  };
  el('propWidth').onchange = () => {
    const item = findSelectedItem();
    const rawVal = Number(el('propWidth').value);
    if (!item || !Number.isFinite(rawVal)) return;
    const cm = Math.max(15, Math.min(1800, fromDisplayUnit(rawVal)));
    pushUndo();
    if (selection.kind === 'furniture') item.w = cm;
    else if (selection.kind === 'opening') item.width = Math.max(30, Math.min(400, cm));
    else if (selection.kind === 'wall') {
      const a = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
      item.x2 = Math.round(item.x1 + Math.cos(a) * cm);
      item.y2 = Math.round(item.y1 + Math.sin(a) * cm);
    }
    scheduleSave();
    requestDraw();
  };
  el('propDepth').onchange = () => {
    const item = findSelectedItem();
    const rawVal = Number(el('propDepth').value);
    if (!item || !Number.isFinite(rawVal)) return;
    pushUndo();
    if (selection.kind === 'furniture') item.d = Math.max(15, Math.min(1200, fromDisplayUnit(rawVal)));
    else if (selection.kind === 'wall') item.thickness = Math.max(5, Math.min(60, fromDisplayUnit(rawVal)));
    scheduleSave();
    requestDraw();
  };
  el('propAngle').onchange = () => {
    const item = findSelectedItem();
    const val = Number(el('propAngle').value);
    if (!item || selection.kind !== 'furniture' || !Number.isFinite(val)) return;
    pushUndo();
    item.angle = Math.max(-360, Math.min(360, Math.round(val)));
    scheduleSave();
    requestDraw();
  };

  el('btnRotate90').onclick = () => {
    const item = findSelectedItem();
    if (!item || selection?.kind !== 'furniture' || item.locked) return;
    pushUndo();
    item.angle = (item.angle + 90) % 360;
    if (item.angle > 180) item.angle -= 360;
    syncInspectorValues();
    scheduleSave();
    requestDraw();
  };
  el('btnFlip').onclick = () => {
    const item = findSelectedItem();
    if (!item) return;
    pushUndo();
    if (selection.kind === 'opening') {
      const cycle = [1, -1, 2, -2];
      item.flip = cycle[(cycle.indexOf(item.flip) + 1) % cycle.length];
    } else if (selection.kind === 'furniture') {
      item.angle = (item.angle + 180) % 360;
      if (item.angle > 180) item.angle -= 360;
      syncInspectorValues();
    }
    scheduleSave();
    requestDraw();
  };
  el('btnDuplicate').onclick = () => {
    const item = findSelectedItem();
    if (!item || selection?.kind !== 'furniture') return;
    pushUndo();
    const copy = { ...item, id: uid('f'), x: item.x + 25, y: item.y + 25, locked: false };
    doc.furniture.push(copy);
    selection = { kind: 'furniture', id: copy.id };
    syncInspector();
    scheduleSave();
    requestDraw();
  };
  el('btnLock').onclick = () => {
    const item = findSelectedItem();
    if (!item || selection?.kind !== 'furniture') return;
    pushUndo();
    item.locked = !item.locked;
    syncInspector();
    scheduleSave();
    requestDraw();
    showToast(tr(item.locked ? 'toastLocked' : 'toastUnlocked'));
  };
  el('btnDelete').onclick = deleteSelected;

  el('btnBackupJson').onclick = exportJson;
  el('btnRestoreJson').onclick = () => {
    el('importFile').value = '';
    el('importFile').click();
  };
  el('importFile').onchange = evt => {
    importJsonFile(evt.target.files?.[0]);
  };

  el('btnClearAll').onclick = () => {
    const btn = el('btnClearAll');
    if (!clearConfirming) {
      clearConfirming = true;
      btn.classList.add('confirming');
      btn.textContent = tr('confirmClear');
      clearTimeout(clearConfirmTimer);
      clearConfirmTimer = setTimeout(() => {
        clearConfirming = false;
        btn.classList.remove('confirming');
        btn.textContent = tr('clear');
      }, 3000);
      return;
    }
    clearTimeout(clearConfirmTimer);
    clearConfirming = false;
    btn.classList.remove('confirming');
    btn.textContent = tr('clear');
    pushUndo();
    doc.walls = [];
    doc.openings = [];
    doc.furniture = [];
    doc.dims = [];
    selection = null;
    syncInspector();
    scheduleSave();
    requestDraw();
    showToast(tr('toastCleared'));
  };

  // --- Keyboard shortcuts (never intercept Ctrl/Cmd+S so download.js handles offline HTML) ---
  document.addEventListener('keydown', evt => {
    const tag = evt.target?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (evt.code === 'Space' && !typing) {
      spaceDown = true;
      board.style.cursor = 'grab';
      return;
    }
    if (typing) return;
    if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'z') {
      evt.preventDefault();
      if (evt.shiftKey) doRedo();
      else doUndo();
      return;
    }
    if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'y') {
      evt.preventDefault();
      doRedo();
      return;
    }
    if (evt.key === 'Escape') {
      closeDrawers();
      if (tool !== 'select') setTool('select');
      else if (selection) {
        selection = null;
        syncInspector();
        requestDraw();
      }
      return;
    }
    if ((evt.key === 'Delete' || evt.key === 'Backspace') && selection) {
      evt.preventDefault();
      deleteSelected();
      return;
    }
    if (evt.key.toLowerCase() === 'r' && selection?.kind === 'furniture') {
      el('btnRotate90').click();
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(evt.key) && selection?.kind === 'furniture') {
      const f = findSelectedItem();
      if (!f || f.locked) return;
      evt.preventDefault();
      const step = evt.shiftKey ? 20 : 5;
      pushUndo();
      if (evt.key === 'ArrowUp') f.y -= step;
      if (evt.key === 'ArrowDown') f.y += step;
      if (evt.key === 'ArrowLeft') f.x -= step;
      if (evt.key === 'ArrowRight') f.x += step;
      scheduleSave();
      requestDraw();
    }
  });
  document.addEventListener('keyup', evt => {
    if (evt.code === 'Space') {
      spaceDown = false;
      board.style.cursor = tool === 'select' ? 'default' : 'crosshair';
    }
  });

  // --- Init ---
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resizeCanvas()) : null;
  if (ro) ro.observe(canvasWrap);
  window.addEventListener('resize', resizeCanvas);

  translate();
  syncControls();
  syncHistoryButtons();
  resizeCanvas();
  fitToView();
})();

const W = 640;
const H = 420;

const inkCanvas = document.getElementById('ink-canvas');
const overlayCanvas = document.getElementById('overlay-canvas');
const inkCtx = inkCanvas.getContext('2d');
const overlayCtx = overlayCanvas.getContext('2d');

const brushSizeInput = document.getElementById('brush-size');
const toolButtons = document.querySelectorAll('.tool-btn');
const brushSizeVal = document.getElementById('brush-size-val');
const brushAlphaInput = document.getElementById('brush-alpha');
const brushAlphaVal = document.getElementById('brush-alpha-val');
const stageStatus = document.getElementById('stage-status');
const frameCounter = document.getElementById('frame-counter');
const addFrameBtn = document.getElementById('add-frame-btn');
const timelineEl = document.getElementById('timeline');

let frames = [];
let currentFrame = 0;
let tool = 'pen';
let color = '#171615';
let brushSize = 5;
let brushAlpha = 1;
let drawing = false;
let startPt = null;
let lastPt = null;
let hoverPt = null;

function makeLayerCanvas() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
}

function makeTestSquiggle(ctx) {
  ctx.strokeStyle = '#171615';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 40);
  ctx.lineTo(180, 120);
  ctx.stroke();
}

function makeFrame() {
  return {
    ink: makeLayerCanvas(),
    undo: [],
    redo: []
  };
}

function restoreFrameToStage() {
  const f = frames[currentFrame];
  inkCtx.clearRect(0, 0, W, H);
  inkCtx.drawImage(f.ink, 0, 0);
  stageStatus.textContent = 'Frame ' + (currentFrame + 1) + ' / ' + frames.length + ' | Ink | ' + W + 'x' + H;
  frameCounter.textContent = (currentFrame + 1) + ' / ' + frames.length;
}

function pointerPos(clientX, clientY) {
  const rect = overlayCanvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * W,
    y: ((clientY - rect.top) / rect.height) * H
  };
}

function drawStamp(ctx, x, y) {
  if (tool === 'eraser') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, brushSize * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.fillStyle = color;
  if (tool === 'pencil') {
    ctx.globalAlpha = brushAlpha * 0.35;
    const spread = Math.max(1.5, brushSize * 0.45);
    for (let i = 0; i < 4; i++) {
      const ox = (Math.random() - 0.5) * spread;
      const oy = (Math.random() - 0.5) * spread;
      ctx.fillRect(x + ox, y + oy, Math.max(1.2, brushSize * 0.35), Math.max(1.2, brushSize * 0.35));
    }
  } else {
    ctx.globalAlpha = brushAlpha;
    ctx.beginPath();
    ctx.arc(x, y, brushSize * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShape(ctx, a, b) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = brushSize;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = brushAlpha;
  ctx.beginPath();
  if (tool === 'line') {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  } else if (tool === 'rect') {
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.restore();
    return;
  } else if (tool === 'circle') {
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const rx = Math.abs(b.x - a.x) / 2;
    const ry = Math.abs(b.y - a.y) / 2;
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

function renderOverlay() {
  overlayCtx.clearRect(0, 0, W, H);
  if (drawing && startPt && lastPt && (tool === 'line' || tool === 'rect' || tool === 'circle')) {
    drawShape(overlayCtx, startPt, lastPt);
  }
}

function syncActiveLayerToStage() {
  const layer = frames[currentFrame].ink;
  inkCtx.clearRect(0, 0, W, H);
  inkCtx.drawImage(layer, 0, 0);
}

function beginPointer(clientX, clientY) {
  const pt = pointerPos(clientX, clientY);
  hoverPt = pt;
  drawing = true;
  startPt = pt;
  lastPt = pt;
  drawStamp(frames[currentFrame].ink.getContext('2d'), pt.x, pt.y);
  syncActiveLayerToStage();
}

function movePointer(clientX, clientY) {
  const pt = pointerPos(clientX, clientY);
  hoverPt = pt;
  if (!drawing) return;
  drawStamp(frames[currentFrame].ink.getContext('2d'), pt.x, pt.y);
  lastPt = pt;
  syncActiveLayerToStage();
}

function endPointer() {
  if (!drawing) return;
  if ((tool === 'line' || tool === 'rect' || tool === 'circle') && startPt && lastPt) {
    drawShape(frames[currentFrame].ink.getContext('2d'), startPt, lastPt);
    syncActiveLayerToStage();
  }
  drawing = false;
  startPt = null;
  lastPt = null;
  renderOverlay();
}

overlayCanvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  beginPointer(e.clientX, e.clientY);
});

window.addEventListener('mousemove', (e) => {
  if (drawing) movePointer(e.clientX, e.clientY);
});

window.addEventListener('mouseup', endPointer);

function setTool(next) {
  console.log('tool', next);
  tool = next;
  for (let i = 0; i < toolButtons.length; i++) {
    toolButtons[i].classList.toggle('active', toolButtons[i].dataset.tool === next);
  }
}

for (let i = 0; i < toolButtons.length; i++) {
  toolButtons[i].onclick = () => setTool(toolButtons[i].dataset.tool);
}

brushSizeInput.addEventListener('input', () => {
  brushSize = Number(brushSizeInput.value);
  brushSizeVal.textContent = String(brushSize);
});

brushAlphaInput.addEventListener('input', () => {
  const v = Number(brushAlphaInput.value);
  brushAlpha = v / 100;
  brushAlphaVal.textContent = v + '%';
});

addFrameBtn.onclick = () => {
  console.log('add frame');
  frames.splice(currentFrame + 1, 0, makeFrame());
  currentFrame++;
  restoreFrameToStage();
};

frames = [makeFrame()];
restoreFrameToStage();
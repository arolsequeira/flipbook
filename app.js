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
    sketch: makeLayerCanvas(),
    undo: [],
    redo: []
  };
}

function drawTintedFrame(frame, tintColor, alpha) {
  tintCtx.clearRect(0, 0, W, H);
  tintCtx.globalCompositeOperation = 'source-over';
  if (visSketchInput.checked) tintCtx.drawImage(frame.sketch, 0, 0);
  if (visInkInput.checked) tintCtx.drawImage(frame.ink, 0, 0);
  tintCtx.globalCompositeOperation = 'source-in';
  tintCtx.fillStyle = tintColor;
  tintCtx.fillRect(0, 0, W, H);
  tintCtx.globalCompositeOperation = 'source-over';

  onionCtx.save();
  onionCtx.globalAlpha = alpha;
  onionCtx.drawImage(tintCanvas, 0, 0);
  onionCtx.restore();
}

function renderOnion() {
  onionCtx.clearRect(0, 0, W, H);
  if (!onionOn || playing) return;
  for (let d = 1; d <= onionDepth; d++) {
    const prev = currentFrame - d;
    const next = currentFrame + d;
    const alpha = d === 1 ? 0.28 : 0.13;
    if (prev >= 0) drawTintedFrame(frames[prev], '#d9412e', alpha);
    if (next < frames.length) drawTintedFrame(frames[next], '#2f73b8', alpha);
  }
}

function restoreFrameToStage() {
  const f = frames[currentFrame];
  inkCtx.clearRect(0, 0, W, H);
  inkCtx.drawImage(f.ink, 0, 0);
  stageStatus.textContent = 'Frame ' + (currentFrame + 1) + ' / ' + frames.length + ' | Ink | ' + W + 'x' + H;
  frameCounter.textContent = (currentFrame + 1) + ' / ' + frames.length;
}

function updateThumb(idx) {
  const card = timelineEl.children[idx];
  if (!card) return;
  const c = card.querySelector('canvas');
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(frames[idx].ink, 0, 0, c.width, c.height);
}

function renderTimeline() {
  timelineEl.innerHTML = '';
  for (let i = 0; i < frames.length; i++) {
    const card = document.createElement('div');
    card.className = 'frame-card' + (i === currentFrame ? ' active' : '');
    const thumb = document.createElement('canvas');
    thumb.width = 160;
    thumb.height = 105;
    const num = document.createElement('span');
    num.className = 'frame-num';
    num.textContent = String(i + 1);
    card.appendChild(thumb);
    card.appendChild(num);
    card.onclick = () => selectFrame(i);
    timelineEl.appendChild(card);
    updateThumb(i);
  }
}

function selectFrame(idx) {
  console.log('frame', idx);
  currentFrame = Math.max(0, Math.min(frames.length - 1, idx));
  const cards = timelineEl.querySelectorAll('.frame-card');
  for (let i = 0; i < cards.length; i++) {
    cards[i].classList.toggle('active', i === currentFrame);
  }
  restoreFrameToStage();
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

function drawStrokeSegment(ctx, p0, p1) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, brushSize * 0.25);
  const count = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    drawStamp(ctx, p0.x + dx * t, p0.y + dy * t);
  }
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

function floodFill(layerCanvas, sx, sy) {
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  if (x0 < 0 || x0 >= W || y0 < 0 || y0 >= H) return;
  const ctx = layerCanvas.getContext('2d');
  const img = ctx.getImageData(0, 0, W, H);
  const data = img.data;
  const startOff = (y0 * W + x0) * 4;
  const tr = data[startOff];
  const tg = data[startOff + 1];
  const tb = data[startOff + 2];
  const ta = data[startOff + 3];
  const hexNum = parseInt(color.slice(1), 16);
  const fill = [(hexNum >> 16) & 255, (hexNum >> 8) & 255, hexNum & 255, Math.round(brushAlpha * 255)];

  if (Math.abs(tr - fill[0]) < 4 && Math.abs(tg - fill[1]) < 4 && Math.abs(tb - fill[2]) < 4 && Math.abs(ta - fill[3]) < 4) {
    return;
  }

  function match(off) {
    return Math.abs(data[off] - tr) <= 24 &&
      Math.abs(data[off + 1] - tg) <= 24 &&
      Math.abs(data[off + 2] - tb) <= 24 &&
      Math.abs(data[off + 3] - ta) <= 24;
  }

  const stack = [[x0, y0]];
  const visited = new Uint8Array(W * H);

  while (stack.length) {
    const pt = stack.pop();
    let x = pt[0];
    const y = pt[1];
    while (x >= 0 && !visited[y * W + x] && match((y * W + x) * 4)) x--;
    x++;
    let spanUp = false;
    let spanDown = false;
    while (x < W && !visited[y * W + x] && match((y * W + x) * 4)) {
      const idx = y * W + x;
      visited[idx] = 1;
      const off = idx * 4;
      data[off] = fill[0];
      data[off + 1] = fill[1];
      data[off + 2] = fill[2];
      data[off + 3] = fill[3];

      if (y > 0) {
        const upOk = !visited[(y - 1) * W + x] && match(((y - 1) * W + x) * 4);
        if (!spanUp && upOk) {
          stack.push([x, y - 1]);
          spanUp = true;
        } else if (spanUp && !upOk) {
          spanUp = false;
        }
      }
      if (y < H - 1) {
        const dnOk = !visited[(y + 1) * W + x] && match(((y + 1) * W + x) * 4);
        if (!spanDown && dnOk) {
          stack.push([x, y + 1]);
          spanDown = true;
        } else if (spanDown && !dnOk) {
          spanDown = false;
        }
      }
      x++;
    }
  }
  ctx.putImageData(img, 0, 0);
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
  if (tool === 'fill') {
    floodFill(frames[currentFrame].ink, pt.x, pt.y);
    syncActiveLayerToStage();
    return;
  }

  drawing = true;
  startPt = pt;
  lastPt = pt;
  if (tool === 'pen' || tool === 'pencil' || tool === 'eraser') {
    drawStamp(frames[currentFrame].ink.getContext('2d'), pt.x, pt.y);
    syncActiveLayerToStage();
  }
  renderOverlay();
}

function movePointer(clientX, clientY) {
  const pt = pointerPos(clientX, clientY);
  hoverPt = pt;
  if (!drawing) {
    renderOverlay();
    return;
  }
  if (tool === 'pen' || tool === 'pencil' || tool === 'eraser') {
    drawStrokeSegment(frames[currentFrame].ink.getContext('2d'), lastPt, pt);
    lastPt = pt;
    syncActiveLayerToStage();
  } else {
    lastPt = pt;
  }
  renderOverlay();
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

function startPlayback() {
  if (frames.length < 2) return;
  playing = true;
  playDir = 1;
  playBtn.textContent = 'Stop';
  playBtn.classList.add('on');
  onionCtx.clearRect(0, 0, W, H);
  overlayCtx.clearRect(0, 0, W, H);
  playTimer = setInterval(() => {
    if (pingPong) {
      let next = currentFrame + playDir;
      if (next >= frames.length || next < 0) {
        playDir *= -1;
        next = currentFrame + playDir;
      }
      selectFrame(next);
    } else {
      selectFrame((currentFrame + 1) % frames.length);
    }
  }, Math.round(1000 / fps));
}

function stopPlayback() {
  playing = false;
  clearInterval(playTimer);
  playTimer = null;
  playBtn.textContent = 'Play';
  playBtn.classList.remove('on');
  restoreFrameToStage();
}

playBtn.onclick = () => {
  if (playing) stopPlayback();
  else startPlayback();
};

pingpongBtn.onclick = () => {
  pingPong = !pingPong;
  pingpongBtn.classList.toggle('on', pingPong);
  pingpongBtn.textContent = pingPong ? 'Ping-Pong' : 'Loop';
};

fpsInput.addEventListener('input', () => {
  fps = Number(fpsInput.value);
  fpsVal.textContent = String(fps);
  if (playing) {
    stopPlayback();
    startPlayback();
  }
});

addFrameBtn.onclick = () => {
  console.log('add frame');
  frames.splice(currentFrame + 1, 0, makeFrame());
  currentFrame++;
  restoreFrameToStage();
};

dupFrameBtn.onclick = () => {
  if (playing) stopPlayback();
  const src = frames[currentFrame];
  const copy = makeFrame();
  copy.ink.getContext('2d').drawImage(src.ink, 0, 0);
  copy.sketch.getContext('2d').drawImage(src.sketch, 0, 0);
  frames.splice(currentFrame + 1, 0, copy);
  renderTimeline();
  selectFrame(currentFrame + 1);
  scheduleAutosave();
};

moveLeftBtn.onclick = () => {
  if (currentFrame === 0) return;
  const f = frames.splice(currentFrame, 1)[0];
  frames.splice(currentFrame - 1, 0, f);
  renderTimeline();
  selectFrame(currentFrame - 1);
  scheduleAutosave();
};

moveRightBtn.onclick = () => {
  if (currentFrame >= frames.length - 1) return;
  const f = frames.splice(currentFrame, 1)[0];
  frames.splice(currentFrame + 1, 0, f);
  renderTimeline();
  selectFrame(currentFrame + 1);
  scheduleAutosave();
};

delFrameBtn.onclick = () => {
  if (playing) stopPlayback();
  if (frames.length <= 1) {
    pushUndo(frames[0]);
    frames[0].ink.getContext('2d').clearRect(0, 0, W, H);
    frames[0].sketch.getContext('2d').clearRect(0, 0, W, H);
    restoreFrameToStage();
    updateThumb(0);
    scheduleAutosave();
    return;
  }
  frames.splice(currentFrame, 1);
  currentFrame = Math.max(0, Math.min(frames.length - 1, currentFrame));
  renderTimeline();
  selectFrame(currentFrame);
  scheduleAutosave();
};

frames = [makeFrame()];
restoreFrameToStage();
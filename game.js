(() => {
  const GRID_SIZE = 20;
  const BASE_TICK_MS = 140;
  const MIN_TICK_MS = 95;

  const DIRS = {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 },
  };

  // DOM Elements
  const homeScreen = document.getElementById('home-screen');
  const gameScreen = document.getElementById('game-screen');
  const howToModal = document.getElementById('how-to-play-modal');
  const pauseOverlay = document.getElementById('pause-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');

  const btnPlay = document.getElementById('btn-play');
  const btnHowToPlay = document.getElementById('btn-how-to-play');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const btnModalPlay = document.getElementById('btn-modal-play');

  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const btnMenu = document.getElementById('btn-menu');
  const btnResume = document.getElementById('btn-resume');
  const btnPauseMenu = document.getElementById('btn-pause-menu');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnGoMenu = document.getElementById('btn-go-menu');

  const statTime = document.getElementById('stat-time');
  const statBalls = document.getElementById('stat-balls');
  const statLength = document.getElementById('stat-length');
  const statWalls = document.getElementById('stat-walls');

  const goTime = document.getElementById('go-time');
  const goBalls = document.getElementById('go-balls');
  const goLength = document.getElementById('go-length');

  const queueSizeBadge = document.getElementById('queue-size-badge');
  const queueCellsEl = document.getElementById('queue-cells');
  const latestEnqueueEl = document.getElementById('latest-enqueue-val');
  const latestDequeueEl = document.getElementById('latest-dequeue-val');
  const opEnqueueBox = document.getElementById('op-latest-enqueue');
  const opDequeueBox = document.getElementById('op-latest-dequeue');
  const queueHistoryEl = document.getElementById('queue-history');

  const gameCanvas = document.getElementById('game-canvas');
  const gameCtx = gameCanvas.getContext('2d');
  const previewCanvas = document.getElementById('preview-canvas');
  const previewCtx = previewCanvas.getContext('2d');

  // Game State
  const wormQueue = new Queue(6);
  let state = 'home'; // 'home' | 'playing' | 'paused' | 'gameover'
  let direction = DIRS.RIGHT;
  let dirQueue = [];
  let food = null;
  let walls = [];
  let ballsEaten = 0;

  let prevSegments = [];
  let currSegments = [];
  let eatEffects = [];

  let lastTickTime = 0;
  let elapsedMs = 0;
  let lastFrameTime = 0;
  let animFrameId = null;
  let previewAnimId = null;

  // High-DPI Canvas Setup
  function setupCanvas(canvas, ctx, logicalSizeW, logicalSizeH) {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = logicalSizeW * dpr;
    canvas.height = logicalSizeH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setupCanvas(gameCanvas, gameCtx, 560, 560);
  setupCanvas(previewCanvas, previewCtx, 280, 120);

  // ==================== UTILITIES ====================
  function formatTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const sec = String(totalSec % 60).padStart(2, '0');
    return `${min}:${sec}`;
  }

  function isOpposite(a, b) {
    return a.x === -b.x && a.y === -b.y;
  }

  function currentTickMs() {
    return Math.max(MIN_TICK_MS, BASE_TICK_MS - Math.floor(ballsEaten * 1.5));
  }

  function isOccupied(x, y) {
    const onWorm = wormQueue.toArray().some((s) => s.x === x && s.y === y);
    if (onWorm) return true;
    if (walls.some((w) => w.x === x && w.y === y)) return true;
    if (food && food.x === x && food.y === y) return true;
    return false;
  }

  function randomFreeCell(minDistFromHead = 0) {
    const head = wormQueue.peekRear();
    const candidates = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (isOccupied(x, y)) continue;
        if (head && minDistFromHead > 0) {
          const dist = Math.abs(x - head.x) + Math.abs(y - head.y);
          if (dist < minDistFromHead) continue;
        }
        candidates.push({ x, y });
      }
    }
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // ==================== SCREEN NAVIGATION ====================
  function showHome() {
    state = 'home';
    stopGameLoop();
    gameScreen.hidden = true;
    homeScreen.hidden = false;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    startPreviewLoop();
  }

  function startGame() {
    stopPreviewLoop();
    homeScreen.hidden = true;
    howToModal.hidden = true;
    gameScreen.hidden = false;
    resetGame();
  }

  function openHowToPlay() {
    howToModal.hidden = false;
  }

  function closeHowToPlay() {
    howToModal.hidden = true;
  }

  // ==================== GAME LIFECYCLE ====================
  function resetGame() {
    wormQueue.clear();
    direction = DIRS.RIGHT;
    dirQueue = [];
    walls = [];
    eatEffects = [];
    ballsEaten = 0;
    elapsedMs = 0;

    // Initial 3 segments: tail (FRONT) -> head (REAR)
    const startY = Math.floor(GRID_SIZE / 2);
    const startX = 5;
    for (let i = 0; i < 3; i++) {
      wormQueue.enqueue({ x: startX + i, y: startY });
    }

    currSegments = wormQueue.toArray();
    prevSegments = currSegments.map((s) => ({ ...s }));

    food = randomFreeCell(2);
    state = 'playing';
    btnPause.textContent = 'PAUSE';
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;

    updateStatsUI();
    updateQueueUI(true, false);

    const now = performance.now();
    lastTickTime = now;
    lastFrameTime = now;
    stopGameLoop();
    animFrameId = requestAnimationFrame(gameLoop);
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      btnPause.textContent = 'RESUME';
      pauseOverlay.hidden = false;
    } else if (state === 'paused') {
      state = 'playing';
      btnPause.textContent = 'PAUSE';
      pauseOverlay.hidden = true;
      const now = performance.now();
      lastFrameTime = now;
      lastTickTime = now;
    }
  }

  function triggerGameOver() {
    state = 'gameover';
    goTime.textContent = formatTime(elapsedMs);
    goBalls.textContent = String(ballsEaten).padStart(2, '0');
    goLength.textContent = String(wormQueue.size).padStart(2, '0');
    gameoverOverlay.hidden = false;
  }

  function stopGameLoop() {
    if (animFrameId !== null) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  // ==================== GAME STEP ====================
  function stepGame(now) {
    if (dirQueue.length > 0) {
      direction = dirQueue.shift();
    }

    const head = wormQueue.peekRear();
    const nextX = head.x + direction.x;
    const nextY = head.y + direction.y;

    // Border collision
    if (nextX < 0 || nextX >= GRID_SIZE || nextY < 0 || nextY >= GRID_SIZE) {
      triggerGameOver();
      return;
    }

    // Wall collision
    if (walls.some((w) => w.x === nextX && w.y === nextY)) {
      triggerGameOver();
      return;
    }

    const willEat = food && food.x === nextX && food.y === nextY;
    const segments = wormQueue.toArray();

    // Self collision (ignore tail if it is about to dequeue)
    const bodyToCheck = willEat ? segments : segments.slice(1);
    if (bodyToCheck.some((s) => s.x === nextX && s.y === nextY)) {
      triggerGameOver();
      return;
    }

    // Snapshot previous positions for smooth interpolation
    prevSegments = segments.map((s) => ({ ...s }));

    // Enqueue new head at REAR
    wormQueue.enqueue({ x: nextX, y: nextY });

    let didDequeue = false;
    if (willEat) {
      ballsEaten += 1;
      eatEffects.push({ x: food.x, y: food.y, start: now });
      food = randomFreeCell(2);

      // Spawn a new red wall obstacle safely away from the head
      const newWall = randomFreeCell(3);
      if (newWall) {
        walls.push({ x: newWall.x, y: newWall.y, spawnedAt: now });
      }
      // Duplicate tail anchor in prevSegments so length matches currSegments
      prevSegments.unshift({ ...prevSegments[0] });
    } else {
      // Dequeue oldest tail segment from FRONT
      wormQueue.dequeue();
      didDequeue = true;
    }

    currSegments = wormQueue.toArray();
    updateStatsUI();
    updateQueueUI(true, didDequeue);
  }

  function gameLoop(now) {
    const dt = now - lastFrameTime;
    lastFrameTime = now;

    if (state === 'playing') {
      elapsedMs += dt;
      statTime.textContent = formatTime(elapsedMs);

      const tickInterval = currentTickMs();
      if (now - lastTickTime >= tickInterval) {
        lastTickTime = now;
        stepGame(now);
      }
    }

    const progress =
      state === 'playing'
        ? Math.min(1, (now - lastTickTime) / currentTickMs())
        : 1;

    renderArena(gameCtx, 560, now, progress);
    animFrameId = requestAnimationFrame(gameLoop);
  }

  // ==================== RENDERING ====================
  function renderArena(ctx, size, now, progress) {
    const cell = size / GRID_SIZE;

    // Arena background
    ctx.fillStyle = '#0e1118';
    ctx.fillRect(0, 0, size, size);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i++) {
      const pos = Math.round(i * cell) + 0.5;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
    }
    ctx.stroke();

    // Food eat ring effect
    eatEffects = eatEffects.filter((eff) => now - eff.start < 320);
    for (const eff of eatEffects) {
      const t = (now - eff.start) / 320;
      const cx = (eff.x + 0.5) * cell;
      const cy = (eff.y + 0.5) * cell;
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${1 - t})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.32 + t * 0.45), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Walls (red rounded squares with subtle glow & brief spawn scale)
    for (const wall of walls) {
      const age = Math.min(1, (now - wall.spawnedAt) / 220);
      const scale = 0.5 + 0.5 * age;
      const pad = cell * 0.14;
      const boxSize = (cell - pad * 2) * scale;
      const offset = (cell - boxSize) / 2;
      const wx = wall.x * cell + offset;
      const wy = wall.y * cell + offset;

      ctx.save();
      ctx.globalAlpha = age;
      ctx.shadowColor = 'rgba(239, 68, 68, 0.45)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ef4444';
      drawRoundedRect(ctx, wx, wy, boxSize, boxSize, 5);
      ctx.fill();
      ctx.restore();
    }

    // Food (golden yellow ball with subtle glow)
    if (food) {
      const pulse = 1 + Math.sin(now * 0.006) * 0.08;
      const fx = (food.x + 0.5) * cell;
      const fy = (food.y + 0.5) * cell;
      const radius = cell * 0.3 * pulse;

      ctx.save();
      ctx.shadowColor = 'rgba(250, 204, 21, 0.55)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(fx, fy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Worm segments (smoothly interpolated)
    const count = currSegments.length;
    for (let i = 0; i < count; i++) {
      const curr = currSegments[i];
      const prev = prevSegments[i] || curr;
      const ix = prev.x + (curr.x - prev.x) * progress;
      const iy = prev.y + (curr.y - prev.y) * progress;

      const isHead = i === count - 1;
      const pad = isHead ? cell * 0.08 : cell * 0.12;
      const segSize = cell - pad * 2;
      const sx = ix * cell + pad;
      const sy = iy * cell + pad;

      ctx.save();
      ctx.shadowColor = isHead
        ? 'rgba(74, 222, 128, 0.5)'
        : 'rgba(34, 197, 94, 0.32)';
      ctx.shadowBlur = isHead ? 12 : 8;
      ctx.fillStyle = isHead ? '#4ade80' : '#22c55e';
      drawRoundedRect(ctx, sx, sy, segSize, segSize, segSize * 0.36);
      ctx.fill();
      ctx.restore();

      if (isHead) {
        drawWormEyes(ctx, ix * cell + cell / 2, iy * cell + cell / 2, cell);
      }
    }
  }

  function drawWormEyes(ctx, cx, cy, cell) {
    const eyeOffsetForward = cell * 0.14;
    const eyeOffsetSide = cell * 0.15;
    const eyeRadius = Math.max(2, cell * 0.085);

    const perpX = -direction.y;
    const perpY = direction.x;

    const e1x = cx + direction.x * eyeOffsetForward + perpX * eyeOffsetSide;
    const e1y = cy + direction.y * eyeOffsetForward + perpY * eyeOffsetSide;
    const e2x = cx + direction.x * eyeOffsetForward - perpX * eyeOffsetSide;
    const e2y = cy + direction.y * eyeOffsetForward - perpY * eyeOffsetSide;

    ctx.fillStyle = '#07130b';
    ctx.beginPath();
    ctx.arc(e1x, e1y, eyeRadius, 0, Math.PI * 2);
    ctx.arc(e2x, e2y, eyeRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  // ==================== HOME PREVIEW ANIMATION ====================
  function renderPreview(now) {
    const w = 280;
    const h = 120;
    const cell = 20;

    previewCtx.fillStyle = '#0e1118';
    previewCtx.fillRect(0, 0, w, h);

    // Subtle grid
    previewCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    previewCtx.lineWidth = 1;
    previewCtx.beginPath();
    for (let x = cell; x < w; x += cell) {
      previewCtx.moveTo(x + 0.5, 0);
      previewCtx.lineTo(x + 0.5, h);
    }
    for (let y = cell; y < h; y += cell) {
      previewCtx.moveTo(0, y + 0.5);
      previewCtx.lineTo(w, y + 0.5);
    }
    previewCtx.stroke();

    // Decorative red wall
    previewCtx.save();
    previewCtx.shadowColor = 'rgba(239, 68, 68, 0.45)';
    previewCtx.shadowBlur = 8;
    previewCtx.fillStyle = '#ef4444';
    drawRoundedRect(previewCtx, 183, 23, 14, 14, 4);
    previewCtx.fill();
    drawRoundedRect(previewCtx, 63, 83, 14, 14, 4);
    previewCtx.fill();
    previewCtx.restore();

    // Decorative golden food
    const pulse = 1 + Math.sin(now * 0.005) * 0.1;
    previewCtx.save();
    previewCtx.shadowColor = 'rgba(250, 204, 21, 0.55)';
    previewCtx.shadowBlur = 10;
    previewCtx.fillStyle = '#facc15';
    previewCtx.beginPath();
    previewCtx.arc(230, 70, 5.5 * pulse, 0, Math.PI * 2);
    previewCtx.fill();
    previewCtx.restore();

    // Animated slithering worm
    const t = now * 0.0022;
    const segCount = 6;
    for (let i = 0; i < segCount; i++) {
      const phase = t - (segCount - 1 - i) * 0.36;
      const sx = ((phase * 38) % (w + 60)) - 30;
      const sy = 56 + Math.sin(phase * 1.4) * 18;
      const isHead = i === segCount - 1;
      const size = isHead ? 15 : 13;

      previewCtx.save();
      previewCtx.shadowColor = isHead
        ? 'rgba(74, 222, 128, 0.5)'
        : 'rgba(34, 197, 94, 0.32)';
      previewCtx.shadowBlur = 8;
      previewCtx.fillStyle = isHead ? '#4ade80' : '#22c55e';
      drawRoundedRect(previewCtx, sx - size / 2, sy - size / 2, size, size, 5);
      previewCtx.fill();
      previewCtx.restore();

      if (isHead) {
        previewCtx.fillStyle = '#07130b';
        previewCtx.beginPath();
        previewCtx.arc(sx + 3, sy - 2.5, 1.5, 0, Math.PI * 2);
        previewCtx.arc(sx + 3, sy + 2.5, 1.5, 0, Math.PI * 2);
        previewCtx.fill();
      }
    }

    previewAnimId = requestAnimationFrame(renderPreview);
  }

  function startPreviewLoop() {
    stopPreviewLoop();
    previewAnimId = requestAnimationFrame(renderPreview);
  }

  function stopPreviewLoop() {
    if (previewAnimId !== null) {
      cancelAnimationFrame(previewAnimId);
      previewAnimId = null;
    }
  }

  // ==================== UI UPDATES ====================
  function updateStatsUI() {
    statTime.textContent = formatTime(elapsedMs);
    statBalls.textContent = String(ballsEaten);
    statLength.textContent = String(wormQueue.size);
    statWalls.textContent = String(walls.length);
  }

  function updateQueueUI(didEnqueue, didDequeue) {
    const items = wormQueue.toArray();
    queueSizeBadge.textContent = `SIZE: ${items.length}`;

    // Render cells FRONT -> REAR
    queueCellsEl.innerHTML = '';
    items.forEach((seg, idx) => {
      const cellEl = document.createElement('span');
      cellEl.className = 'queue-cell';
      if (idx === 0) cellEl.classList.add('queue-cell--front');
      if (idx === items.length - 1) cellEl.classList.add('queue-cell--rear');
      cellEl.textContent = `[${seg.id}]`;
      queueCellsEl.appendChild(cellEl);
    });

    latestEnqueueEl.textContent = wormQueue.lastEnqueue
      ? `[${wormQueue.lastEnqueue}]`
      : '--';
    latestDequeueEl.textContent = wormQueue.lastDequeue
      ? `[${wormQueue.lastDequeue}]`
      : '--';

    if (didEnqueue) flashBadge(opEnqueueBox, 'op-badge--flash-green');
    if (didDequeue) flashBadge(opDequeueBox, 'op-badge--flash-yellow');

    // Render operation history
    queueHistoryEl.innerHTML = '';
    for (const entry of wormQueue.history) {
      const li = document.createElement('li');
      li.className = 'history-item';
      const opClass =
        entry.op === 'ENQUEUE' ? 'history-op--enqueue' : 'history-op--dequeue';
      li.innerHTML = `<span class="${opClass}">${entry.op} [${entry.id}]</span><span>${entry.pos}</span>`;
      queueHistoryEl.appendChild(li);
    }
  }

  function flashBadge(el, className) {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    setTimeout(() => el.classList.remove(className), 180);
  }

  // ==================== INPUT & EVENTS ====================
  function queueDirection(nextDir) {
    const lastPlanned =
      dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : direction;
    if (isOpposite(nextDir, lastPlanned)) return;
    if (nextDir.x === lastPlanned.x && nextDir.y === lastPlanned.y) return;
    if (dirQueue.length < 2) {
      dirQueue.push(nextDir);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (!howToModal.hidden && e.key === 'Escape') {
      closeHowToPlay();
      return;
    }

    if (state === 'home') return;

    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      e.preventDefault();
    }

    if (key === ' ' || key === 'p') {
      if (state === 'playing' || state === 'paused') togglePause();
      return;
    }

    if (key === 'r') {
      if (state === 'playing' || state === 'paused' || state === 'gameover') {
        resetGame();
      }
      return;
    }

    if (state !== 'playing') return;

    if (key === 'arrowup' || key === 'w') queueDirection(DIRS.UP);
    else if (key === 'arrowdown' || key === 's') queueDirection(DIRS.DOWN);
    else if (key === 'arrowleft' || key === 'a') queueDirection(DIRS.LEFT);
    else if (key === 'arrowright' || key === 'd') queueDirection(DIRS.RIGHT);
  });

  btnPlay.addEventListener('click', startGame);
  btnHowToPlay.addEventListener('click', openHowToPlay);
  btnCloseModal.addEventListener('click', closeHowToPlay);
  modalBackdrop.addEventListener('click', closeHowToPlay);
  btnModalPlay.addEventListener('click', startGame);

  btnPause.addEventListener('click', togglePause);
  btnRestart.addEventListener('click', resetGame);
  btnMenu.addEventListener('click', showHome);
  btnResume.addEventListener('click', togglePause);
  btnPauseMenu.addEventListener('click', showHome);
  btnPlayAgain.addEventListener('click', resetGame);
  btnGoMenu.addEventListener('click', showHome);

  // Start on Home Screen
  showHome();
})();

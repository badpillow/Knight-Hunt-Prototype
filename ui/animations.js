(() => {
  "use strict";

  const KH = (window.KnightHunt = window.KnightHunt || {});

  let introTimers = [];
  let fxTimers = [];
  const spawnMarks = new Map();
  const slideMarks = new Map();
  let fxLayerEl = null;

  function init(fxEl) {
    fxLayerEl = fxEl;
  }

  function cancelAll() {
    introTimers.forEach(id => clearTimeout(id));
    introTimers = [];
    fxTimers.forEach(id => clearTimeout(id));
    fxTimers = [];
    spawnMarks.clear();
    slideMarks.clear();
    if (fxLayerEl) fxLayerEl.innerHTML = "";
  }

  function scheduleLaunch({
    isInitialLaunch,
    animationsEnabled,
    onEmpty,
    onKnightSpawn,
    onEnemiesSpawn,
    onComplete
  }) {
    cancelAll();

    if (!animationsEnabled) {
      KH.audio.play("gameStart");
      onKnightSpawn({ animate: false });
      onEnemiesSpawn({ animate: false });
      onComplete();
      return;
    }

    onEmpty();
    KH.audio.play("gameStart");

    const knightDelay = isInitialLaunch ? 500 : 440;
    const enemiesDelay = isInitialLaunch ? 820 : 740;

    const t1 = window.setTimeout(() => {
      onKnightSpawn({ animate: true });
    }, knightDelay);

    const t2 = window.setTimeout(() => {
      onEnemiesSpawn({ animate: true });
      onComplete();
    }, enemiesDelay);

    introTimers.push(t1, t2);
  }

  function markSpawned(items, { baseDelayMs = 0, staggerMs = 0, animationsEnabled = true, skipAudio = false } = {}) {
    items.forEach((item, idx) => {
      const pieceId = typeof item === "object" ? item.id : item;
      const soundType = typeof item === "object" ? item.soundType : null;
      const visualDelay = animationsEnabled ? (baseDelayMs + idx * staggerMs) : 0;

      if (animationsEnabled) {
        spawnMarks.set(pieceId, { delayMs: visualDelay });
      }

      if (!skipAudio && soundType) {
        const audioDelay = animationsEnabled ? visualDelay : (baseDelayMs + idx * Math.max(55, staggerMs));
        if (audioDelay <= 0) {
          KH.audio.play(soundType);
        } else {
          const tid = window.setTimeout(() => {
            KH.audio.play(soundType);
          }, audioDelay);
          fxTimers.push(tid);
        }
      }
    });
  }

  function markSlide(pieceId, toRow, toCol, fromRow, fromCol) {
    slideMarks.set(pieceId, {
      row: toRow,
      col: toCol,
      rowDiff: fromRow - toRow,
      colDiff: fromCol - toCol
    });
  }

  function consumePieceAnim(pieceId, row, col, animationsEnabled) {
    const spawn = spawnMarks.get(pieceId) || null;
    const s = slideMarks.get(pieceId);
    const lunge = s && s.row === row && s.col === col ? s : null;
    return {
      spawn: animationsEnabled ? spawn : null,
      lunge: animationsEnabled ? lunge : null
    };
  }

  function flushPieceAnims() {
    spawnMarks.clear();
    slideMarks.clear();
  }

  function appendTransientFx(node, lifetimeMs) {
    if (!fxLayerEl) return;
    fxLayerEl.appendChild(node);
    const tid = window.setTimeout(() => {
      node.remove();
    }, lifetimeMs);
    fxTimers.push(tid);
  }

  function spawnCaptureFx({ row, col, capturedKey, pieceStyle, scoreText, isFriendlyLoss, isCascade = false, animationsEnabled }) {
    if (!animationsEnabled || !fxLayerEl) return;

    const cell = document.createElement("div");
    cell.className = "fx-cell";
    cell.style.left = `${col * 12.5}%`;
    cell.style.top = `${row * 12.5}%`;

    const ring = document.createElement("div");
    ring.className = `fx-ring ${isFriendlyLoss ? "loss" : isCascade ? "cascade" : ""}`.trim();
    cell.appendChild(ring);

    if (capturedKey) {
      const ghost = document.createElement("div");
      ghost.className = `fx-ghost ${isFriendlyLoss ? "loss" : ""}`.trim();
      ghost.innerHTML = KH.graphics.getPieceSvg(capturedKey, pieceStyle);
      cell.appendChild(ghost);
    }

    if (scoreText) {
      const label = document.createElement("div");
      label.className = `fx-float-score ${scoreText === "WIN!" ? "king" : isCascade ? "cascade" : ""}`.trim();
      label.textContent = scoreText;
      cell.appendChild(label);
    }

    appendTransientFx(cell, 700);
  }

  function emitCascadeDots(squares, origin, excludeKeys = new Set()) {
    if (!fxLayerEl || !squares || squares.length === 0) return 0;

    const stepMs = 55;
    const seen = new Set();
    let maxDist = 0;

    for (const sq of squares) {
      const key = `${sq.row},${sq.col}`;
      if (seen.has(key) || excludeKeys.has(key)) continue;
      seen.add(key);

      const dist = Math.max(Math.abs(sq.row - origin.row), Math.abs(sq.col - origin.col));
      if (dist < 1) continue;
      if (dist > maxDist) maxDist = dist;

      const delay = dist * stepMs;
      const cell = document.createElement("div");
      cell.className = "fx-dot-cell";
      cell.style.left = `${sq.col * 12.5}%`;
      cell.style.top = `${sq.row * 12.5}%`;

      const dot = document.createElement("div");
      dot.className = "fx-blast-dot";
      dot.style.animationDelay = `${delay}ms`;
      cell.appendChild(dot);

      appendTransientFx(cell, delay + 260);
    }

    return maxDist * stepMs;
  }

  function spawnKnightBlastRing({ origin, excludeKeys = new Set(), animationsEnabled }) {
    if (!animationsEnabled || !fxLayerEl) return 0;

    const allSquares = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        allSquares.push({ row: r, col: c });
      }
    }
    return emitCascadeDots(allSquares, origin, excludeKeys);
  }

  function spawnControlledWave({ origin, controlledSquares, excludeKeys = new Set(), animationsEnabled }) {
    if (!animationsEnabled || !fxLayerEl || !controlledSquares || controlledSquares.length === 0) return 0;
    return emitCascadeDots(controlledSquares, origin, excludeKeys);
  }

  function spawnCascadeCaptures({ items, pieceStyle, animationsEnabled }) {
    if (!items || items.length === 0) return 0;

    let maxDelay = 0;
    items.forEach((item, idx) => {
      const delay = Math.max(75, item.dist * 60) + idx * 55;
      if (delay > maxDelay) maxDelay = delay;

      if (animationsEnabled && fxLayerEl) {
        const holdCell = document.createElement("div");
        holdCell.className = "fx-cell";
        holdCell.style.left = `${item.col * 12.5}%`;
        holdCell.style.top = `${item.row * 12.5}%`;

        const pending = document.createElement("div");
        pending.className = "fx-pending-piece";
        pending.innerHTML = KH.graphics.getPieceSvg(item.capturedKey, pieceStyle);
        holdCell.appendChild(pending);
        appendTransientFx(holdCell, delay);
      }

      const tid = window.setTimeout(() => {
        if (item.soundType) KH.audio.play(item.soundType);
        if (animationsEnabled) {
          spawnCaptureFx({
            row: item.row,
            col: item.col,
            capturedKey: item.capturedKey,
            pieceStyle,
            scoreText: item.scoreText,
            isFriendlyLoss: false,
            isCascade: true,
            animationsEnabled: true
          });
        }
      }, animationsEnabled ? delay : idx * 65);

      fxTimers.push(tid);
    });

    return animationsEnabled ? maxDelay : (items.length - 1) * 65;
  }

  function spawnPromoteFx({ row, col, animationsEnabled }) {
    if (!animationsEnabled || !fxLayerEl) return;

    const cell = document.createElement("div");
    cell.className = "fx-cell";
    cell.style.left = `${col * 12.5}%`;
    cell.style.top = `${row * 12.5}%`;

    const ring = document.createElement("div");
    ring.className = "fx-ring promote";
    cell.appendChild(ring);

    const label = document.createElement("div");
    label.className = "fx-float-score king";
    label.textContent = "KNIGHT!";
    cell.appendChild(label);

    appendTransientFx(cell, 700);
  }

  KH.animations = {
    init,
    cancelAll,
    scheduleLaunch,
    markSpawned,
    markSlide,
    consumePieceAnim,
    flushPieceAnims,
    spawnCaptureFx,
    spawnKnightBlastRing,
    spawnControlledWave,
    spawnCascadeCaptures,
    spawnPromoteFx
  };
})();
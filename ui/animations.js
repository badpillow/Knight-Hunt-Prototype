(() => {
  "use strict";

  const KH = (window.KnightHunt = window.KnightHunt || {});

  let introTimers = [];
  let fxTimers = [];
  const spawnMarks = new Map();
  let lungeTarget = null;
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
    lungeTarget = null;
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

  function markLunge(toRow, toCol, fromRow, fromCol) {
    lungeTarget = {
      row: toRow,
      col: toCol,
      rowDiff: fromRow - toRow,
      colDiff: fromCol - toCol
    };
  }

  function consumePieceAnim(pieceId, row, col, animationsEnabled) {
    const spawn = spawnMarks.get(pieceId) || null;
    const lunge =
      lungeTarget && lungeTarget.row === row && lungeTarget.col === col
        ? lungeTarget
        : null;
    return {
      spawn: animationsEnabled ? spawn : null,
      lunge: animationsEnabled ? lunge : null
    };
  }

  function flushPieceAnims() {
    spawnMarks.clear();
    lungeTarget = null;
  }

  function appendTransientFx(node, lifetimeMs) {
    if (!fxLayerEl) return;
    fxLayerEl.appendChild(node);
    const tid = window.setTimeout(() => {
      node.remove();
    }, lifetimeMs);
    fxTimers.push(tid);
  }

  function spawnCaptureFx({ row, col, capturedKey, pieceStyle, scoreText, isFriendlyLoss, animationsEnabled }) {
    if (!animationsEnabled || !fxLayerEl) return;

    const cell = document.createElement("div");
    cell.className = "fx-cell";
    cell.style.left = `${col * 12.5}%`;
    cell.style.top = `${row * 12.5}%`;

    const ring = document.createElement("div");
    ring.className = `fx-ring ${isFriendlyLoss ? "loss" : ""}`.trim();
    cell.appendChild(ring);

    if (capturedKey) {
      const ghost = document.createElement("div");
      ghost.className = `fx-ghost ${isFriendlyLoss ? "loss" : ""}`.trim();
      ghost.innerHTML = KH.graphics.getPieceSvg(capturedKey, pieceStyle);
      cell.appendChild(ghost);
    }

    if (scoreText) {
      const label = document.createElement("div");
      label.className = `fx-float-score ${scoreText === "WIN!" ? "king" : ""}`.trim();
      label.textContent = scoreText;
      cell.appendChild(label);
    }

    appendTransientFx(cell, 700);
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
    markLunge,
    consumePieceAnim,
    flushPieceAnims,
    spawnCaptureFx,
    spawnPromoteFx
  };
})();
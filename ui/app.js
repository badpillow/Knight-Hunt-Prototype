(() => {
  "use strict";

  const KH = window.KnightHunt;
  const { utils, audio, graphics, animations, modes } = KH;

  const SETTINGS_STORAGE_KEY = "knight_hunt_settings_v1";
  const savedSettings = (() => {
    try { return JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}"); }
    catch { return {}; }
  })();

  const HIGHLIGHT_BG = {
    "#f59e0b": "rgba(245, 158, 11, 0.45)",
    "#22c55e": "rgba(34, 197, 94, 0.42)",
    "#ef4444": "rgba(239, 68, 68, 0.45)",
    "#38bdf8": "rgba(56, 189, 248, 0.44)"
  };

  const uiState = {
    modeId: "hunt",
    modeState: null,
    showMoves: savedSettings.showMoves !== undefined ? Boolean(savedSettings.showMoves) : true,
    showDanger: Boolean(savedSettings.showDanger),
    volume: savedSettings.volume !== undefined ? Number(savedSettings.volume) : 80,
    soundOn: savedSettings.soundOn !== undefined ? Boolean(savedSettings.soundOn) : true,
    animationsOn: savedSettings.animationsOn !== undefined ? Boolean(savedSettings.animationsOn) : true,
    boardStyle: graphics.BOARD_STYLES[savedSettings.boardStyle] ? savedSettings.boardStyle : "classic",
    pieceStyle: graphics.PIECE_STYLES[savedSettings.pieceStyle] ? savedSettings.pieceStyle : "classic",
    practiceMode: false,
    waitingForGesture: false,
    launching: false,
    selectedId: null,
    highlights: new Map(),
    arrows: [],
    elapsedSeconds: 0,
    timerInterval: null,
    statusText: "Preparing board...",
    statusTone: ""
  };

  const boardEl = document.getElementById("board");
  const fxLayerEl = document.getElementById("fxLayer");
  const annotationLayerEl = document.getElementById("annotationLayer");
  const launchGateEl = document.getElementById("launchGate");
  const statusEl = document.getElementById("status");
  const phaseBadgeEl = document.getElementById("phaseBadge");
  const multBadgeEl = document.getElementById("multBadge");
  const poolStripEl = document.getElementById("poolStrip");
  const poolTagsEl = document.getElementById("poolTags");
  const footerNoteEl = document.getElementById("footerNote");

  const modeSelectEl = document.getElementById("modeSelect");
  const settingsBtn = document.getElementById("settingsBtn");
  const settingsMenuEl = document.getElementById("settingsMenu");
  const volumeSliderEl = document.getElementById("volumeSlider");
  const volumeValEl = document.getElementById("volumeVal");
  const animToggleBtn = document.getElementById("animToggle");
  const boardStyleSelectEl = document.getElementById("boardStyleSelect");
  const pieceStyleSelectEl = document.getElementById("pieceStyleSelect");

  const movesToggleBtn = document.getElementById("movesToggle");
  const dangerToggleBtn = document.getElementById("dangerToggle");
  const practiceToggleBtn = document.getElementById("practiceToggle");
  const restartBtn = document.getElementById("restartBtn");
  const clearMarksBtn = document.getElementById("clearMarksBtn");
  const audioToggleBtn = document.getElementById("audioToggle");

  let dragState = null;
  let arrowDrag = null;

  function activeMode() {
    return modes.get(uiState.modeId);
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
        showMoves: uiState.showMoves,
        showDanger: uiState.showDanger,
        volume: uiState.volume,
        soundOn: uiState.soundOn,
        animationsOn: uiState.animationsOn,
        boardStyle: uiState.boardStyle,
        pieceStyle: uiState.pieceStyle
      }));
    } catch {
      // Ignore storage errors
    }
  }

  function setStatus(text, tone = "") {
    uiState.statusText = text;
    uiState.statusTone = tone;
    statusEl.textContent = text;
    statusEl.className = `status ${tone}`.trim();
  }

  function startTimer() {
    if (uiState.practiceMode || uiState.timerInterval || uiState.modeState?.gameOver) return;
    uiState.timerInterval = window.setInterval(() => {
      if (!uiState.practiceMode && !uiState.modeState?.gameOver) {
        uiState.elapsedSeconds += 1;
        updateStatsDisplay();
      }
    }, 1000);
  }

  function stopTimer() {
    if (uiState.timerInterval) {
      clearInterval(uiState.timerInterval);
      uiState.timerInterval = null;
    }
  }

  function syncAudioUI() {
    const activeSound = uiState.soundOn && uiState.volume > 0;
    audio.setVolume(uiState.volume / 100);
    audio.setMuted(!activeSound);
    volumeSliderEl.value = String(uiState.volume);
    volumeValEl.textContent = `${uiState.volume}%`;
    audioToggleBtn.textContent = `Audio: ${activeSound ? "On" : "Off"}`;
    audioToggleBtn.classList.toggle("active", activeSound);
  }

  function populateDropdowns() {
    modeSelectEl.innerHTML = modes.getAll()
      .map(m => `<option value="${m.id}">${m.name}</option>`)
      .join("");
    modeSelectEl.value = uiState.modeId;

    boardStyleSelectEl.innerHTML = Object.values(graphics.BOARD_STYLES)
      .map(s => `<option value="${s.id}">${s.name}</option>`)
      .join("");
    boardStyleSelectEl.value = uiState.boardStyle;

    pieceStyleSelectEl.innerHTML = Object.values(graphics.PIECE_STYLES)
      .map(s => `<option value="${s.id}">${s.name}</option>`)
      .join("");
    pieceStyleSelectEl.value = uiState.pieceStyle;

    syncAudioUI();
    graphics.applyBoardStyle(uiState.boardStyle);
  }

  function createModeContext() {
    return {
      get showMoves() { return uiState.showMoves; },
      get showDanger() { return uiState.showDanger; },
      get practiceMode() { return uiState.practiceMode; },
      get elapsedSeconds() { return uiState.elapsedSeconds; },
      playSound(type) {
        audio.play(type);
      },
      startTimer,
      stopTimer,
      setStatus,
      onSpawned(items, { baseDelayMs = 110, staggerMs = 95, skipAudio = false } = {}) {
        if (items && items.length > 0) {
          animations.markSpawned(items, {
            baseDelayMs,
            staggerMs,
            animationsEnabled: uiState.animationsOn,
            skipAudio
          });
        }
      },
      onEnemyMoveSlide({ pieceId, fromRow, fromCol, toRow, toCol }) {
        animations.markSlide(pieceId, toRow, toCol, fromRow, fromCol);
      },
      onCaptureFx({ row, col, capturedKey, scoreText, isFriendlyLoss, lungeFrom, lungePieceId }) {
        if (lungeFrom && lungePieceId !== undefined) {
          animations.markSlide(lungePieceId, row, col, lungeFrom.row, lungeFrom.col);
        }
        animations.spawnCaptureFx({
          row,
          col,
          capturedKey,
          pieceStyle: uiState.pieceStyle,
          scoreText,
          isFriendlyLoss,
          animationsEnabled: uiState.animationsOn
        });
      },
      onCascadeFx({ isKnightBlast, origin, controlledSquares, items }) {
        const excludeKeys = new Set((items || []).map(i => `${i.row},${i.col}`));
        let blastDelay = 0;
        if (isKnightBlast) {
          blastDelay = animations.spawnKnightBlastRing({
            origin,
            excludeKeys,
            animationsEnabled: uiState.animationsOn
          });
        } else if (controlledSquares && controlledSquares.length > 0) {
          blastDelay = animations.spawnControlledWave({
            origin,
            controlledSquares,
            excludeKeys,
            animationsEnabled: uiState.animationsOn
          });
        }
        const cascadeDelay = animations.spawnCascadeCaptures({
          items,
          pieceStyle: uiState.pieceStyle,
          animationsEnabled: uiState.animationsOn
        });
        return Math.max(blastDelay, cascadeDelay);
      },
      onPromoteFx({ row, col }) {
        animations.spawnPromoteFx({
          row,
          col,
          animationsEnabled: uiState.animationsOn
        });
      }
    };
  }

  function updateStatsDisplay() {
    const mode = activeMode();
    const st = uiState.modeState;
    if (!mode || !st) return;

    const stats = mode.getStatsDisplay(st, uiState.elapsedSeconds, uiState.practiceMode, {
      showMoves: uiState.showMoves,
      showDanger: uiState.showDanger
    });
    document.getElementById("scoreVal").textContent = stats.scoreText;
    document.getElementById("effVal").textContent = stats.effText;
    document.getElementById("timeVal").textContent = utils.formatTime(uiState.elapsedSeconds);
    document.getElementById("capturesVal").textContent = stats.capturesText;
    document.getElementById("knightsVal").textContent = stats.knightsText;

    const badge = mode.getBadgeInfo(st, uiState.practiceMode);
    phaseBadgeEl.textContent = badge.text;
    phaseBadgeEl.className = `badge phase ${badge.tone || ""}`.trim();

    if (uiState.practiceMode) {
      multBadgeEl.textContent = "No Timer";
      multBadgeEl.className = "badge mult practice";
    } else {
      multBadgeEl.textContent = stats.multText;
      multBadgeEl.className = `badge mult ${stats.multPenalized ? "penalized" : ""}`.trim();
    }
  }

  function renderPoolStrip() {
    const mode = activeMode();
    const st = uiState.modeState;
    const poolInfo = mode.getPoolDisplay(st);

    if (!poolInfo.visible) {
      poolStripEl.style.visibility = "hidden";
      poolTagsEl.innerHTML = "";
      return;
    }

    poolStripEl.style.visibility = "visible";
    poolTagsEl.innerHTML = poolInfo.items
      .map(item => `<span class="pool-tag ${item.unlocked ? "" : "locked"}">${item.label}</span>`)
      .join("");
  }

  function buildArrowPath(fromR, fromC, toR, toC, color, opacity = 0.84) {
    const x1 = fromC * 100 + 50;
    const y1 = fromR * 100 + 50;
    const x2 = toC * 100 + 50;
    const y2 = toR * 100 + 50;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return "";
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;

    const sx = x1 + ux * 16;
    const sy = y1 + uy * 16;
    const tx = x2 - ux * 10;
    const ty = y2 - uy * 10;
    const bx = tx - ux * 28;
    const by = ty - uy * 28;
    const sw = 7;
    const hw = 18;

    const pts = [
      [sx + px * sw, sy + py * sw],
      [bx + px * sw, by + py * sw],
      [bx + px * hw, by + py * hw],
      [tx, ty],
      [bx - px * hw, by - py * hw],
      [bx - px * sw, by - py * sw],
      [sx - px * sw, sy - py * sw]
    ];
    const d = pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ") + " Z";
    return `<path d="${d}" fill="${color}" opacity="${opacity}" />`;
  }

  function renderAnnotations() {
    boardEl.querySelectorAll(".square").forEach(sq => {
      const key = `${sq.dataset.row},${sq.dataset.col}`;
      let hl = sq.querySelector(".mark-highlight");
      const color = uiState.practiceMode ? uiState.highlights.get(key) : null;
      if (color) {
        if (!hl) {
          hl = document.createElement("div");
          hl.className = "mark-highlight";
          sq.appendChild(hl);
        }
        hl.style.background = HIGHLIGHT_BG[color] || HIGHLIGHT_BG["#f59e0b"];
      } else if (hl) {
        hl.remove();
      }
    });

    if (!uiState.practiceMode) {
      annotationLayerEl.innerHTML = "";
    } else {
      let svg = uiState.arrows
        .map(a => buildArrowPath(a.fromR, a.fromC, a.toR, a.toC, a.color))
        .join("");
      if (
        arrowDrag &&
        utils.inBounds(arrowDrag.curRow, arrowDrag.curCol) &&
        (arrowDrag.curRow !== arrowDrag.startRow || arrowDrag.curCol !== arrowDrag.startCol)
      ) {
        svg += buildArrowPath(
          arrowDrag.startRow,
          arrowDrag.startCol,
          arrowDrag.curRow,
          arrowDrag.curCol,
          arrowDrag.color,
          0.55
        );
      }
      annotationLayerEl.innerHTML = svg;
    }

    clearMarksBtn.disabled = !uiState.practiceMode || (uiState.arrows.length === 0 && uiState.highlights.size === 0);
  }

  function render() {
    const mode = activeMode();
    const st = uiState.modeState;
    if (!mode || !st) return;

    updateStatsDisplay();
    renderPoolStrip();
    syncAudioUI();

    movesToggleBtn.textContent = `Moves: ${uiState.showMoves ? "On" : "Off"}`;
    movesToggleBtn.classList.toggle("active", uiState.showMoves);

    dangerToggleBtn.textContent = `Danger: ${uiState.showDanger ? "On" : "Off"}`;
    dangerToggleBtn.classList.toggle("danger-active", uiState.showDanger);

    practiceToggleBtn.textContent = `Practice: ${uiState.practiceMode ? "On" : "Off"}`;
    practiceToggleBtn.classList.toggle("practice-active", uiState.practiceMode);

    animToggleBtn.textContent = uiState.animationsOn ? "On" : "Off";
    animToggleBtn.classList.toggle("active", uiState.animationsOn);

    footerNoteEl.innerHTML = `${mode.footerHint} · Keys: <kbd>M</kbd> Moves <kbd>V</kbd> Danger <kbd>P</kbd> Practice <kbd>A</kbd> Audio <kbd>R</kbd> Restart`;

    const danger = mode.getDangerSet(st);
    const blinkingSquares = mode.getBlinkingSquares ? mode.getBlinkingSquares(st) : new Set();
    const friendlyList = st.friendly || [];
    const enemyList = st.enemies || [];

    const selectedPiece = friendlyList.find(f => f.id === uiState.selectedId) || null;
    const legalMoves = selectedPiece && !uiState.launching && !st.gameOver
      ? mode.getLegalMoves(st, selectedPiece)
      : [];
    const legalMap = new Map(legalMoves.map(m => [`${m.row},${m.col}`, m]));

    boardEl.innerHTML = "";
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = document.createElement("div");
        const isLight = (r + c) % 2 === 0;
        sq.className = `square ${isLight ? "light" : "dark"}`;
        sq.dataset.row = r;
        sq.dataset.col = c;

        if (c === 0) {
          const rankEl = document.createElement("span");
          rankEl.className = "coord-rank";
          rankEl.textContent = String(8 - r);
          sq.appendChild(rankEl);
        }
        if (r === 7) {
          const fileEl = document.createElement("span");
          fileEl.className = "coord-file";
          fileEl.textContent = "abcdefgh"[c];
          sq.appendChild(fileEl);
        }

        const key = `${r},${c}`;
        if (uiState.showDanger && danger.has(key)) sq.classList.add("danger-zone");

        if (blinkingSquares.has(key) && !st.gameOver) {
          const blink = document.createElement("div");
          blink.className = `pawn-blink-outline ${uiState.animationsOn ? "" : "static"}`.trim();
          sq.appendChild(blink);
        }

        const enemy = enemyList.find(e => e.row === r && e.col === c) || null;
        if (enemy && enemy.type === "K") sq.classList.add("king-finale-square");

        const friendly = friendlyList.find(f => f.row === r && f.col === c) || null;
        if (friendly && friendly.id === uiState.selectedId && !st.gameOver) {
          sq.classList.add("selected");
        }

        if (uiState.showMoves && uiState.selectedId && !st.gameOver && !uiState.launching && legalMap.has(key)) {
          if (enemy) sq.classList.add("capture-target");
          else sq.classList.add("move-target");
        }

        if (friendly) {
          const piece = document.createElement("div");
          piece.className = `piece friendly ${friendly.type === "N" ? "knight" : "pawn"}`;
          piece.innerHTML = graphics.getPieceSvg(`W${friendly.type}`, uiState.pieceStyle);
          const anim = animations.consumePieceAnim(friendly.id, r, c, uiState.animationsOn);
          if (anim.spawn) {
            piece.classList.add("piece-spawn");
            if (anim.spawn.delayMs) piece.style.animationDelay = `${anim.spawn.delayMs}ms`;
          }
          piece.addEventListener("pointerdown", (e) => onFriendlyPointerDown(e, friendly.id));
          sq.appendChild(piece);
        } else if (enemy) {
          const piece = document.createElement("div");
          piece.className = "piece";
          piece.innerHTML = graphics.getPieceSvg(`B${enemy.type}`, uiState.pieceStyle);
          const anim = animations.consumePieceAnim(enemy.id, r, c, uiState.animationsOn);
          if (anim.lunge) {
            sq.classList.add("fx-lunge-cell");
            piece.classList.add("piece-lunge");
            piece.style.setProperty("--row-diff", String(anim.lunge.rowDiff));
            piece.style.setProperty("--col-diff", String(anim.lunge.colDiff));
          } else if (anim.spawn) {
            piece.classList.add("piece-spawn");
            if (anim.spawn.delayMs) piece.style.animationDelay = `${anim.spawn.delayMs}ms`;
          }
          sq.appendChild(piece);
        }

        sq.addEventListener("click", () => {
          if (uiState.launching || st.gameOver) return;
          if (friendly) return;
          if (uiState.selectedId && legalMap.has(key)) {
            attemptMove(uiState.selectedId, r, c);
          } else if (uiState.selectedId !== null) {
            uiState.selectedId = null;
            render();
          }
        });

        boardEl.appendChild(sq);
      }
    }

    animations.flushPieceAnims();
    renderAnnotations();
  }

  function attemptMove(pieceId, targetRow, targetCol) {
    if (uiState.launching || uiState.modeState?.gameOver) return;
    const mode = activeMode();
    const ctx = createModeContext();
    uiState.selectedId = null;
    mode.executeMove(uiState.modeState, pieceId, targetRow, targetCol, ctx);
    render();
  }

  function updateSelectionVisuals() {
    const mode = activeMode();
    const st = uiState.modeState;
    const friendlyList = st.friendly || [];
    const enemyList = st.enemies || [];
    const selectedPiece = friendlyList.find(f => f.id === uiState.selectedId) || null;
    const legalSet = new Set(
      (selectedPiece && !uiState.launching && !st.gameOver ? mode.getLegalMoves(st, selectedPiece) : [])
        .map(m => `${m.row},${m.col}`)
    );

    boardEl.querySelectorAll(".square").forEach(sq => {
      const r = Number(sq.dataset.row);
      const c = Number(sq.dataset.col);
      const key = `${r},${c}`;
      const friendly = friendlyList.find(f => f.row === r && f.col === c);
      const enemy = enemyList.find(e => e.row === r && e.col === c);

      sq.classList.toggle("selected", Boolean(friendly && friendly.id === uiState.selectedId && !st.gameOver));
      sq.classList.remove("move-target", "capture-target");
      if (uiState.showMoves && uiState.selectedId && !st.gameOver && !uiState.launching && legalSet.has(key)) {
        sq.classList.add(enemy ? "capture-target" : "move-target");
      }
    });
  }

  function onFriendlyPointerDown(e, pieceId) {
    if (e.button !== 0) return;
    if (uiState.launching || uiState.modeState?.gameOver) return;
    const piece = (uiState.modeState.friendly || []).find(f => f.id === pieceId);
    if (!piece) return;
    e.preventDefault();
    e.stopPropagation();

    const wasSelectedBeforeDown = uiState.selectedId === pieceId;
    uiState.selectedId = pieceId;
    updateSelectionVisuals();

    dragState = {
      pieceId,
      pieceType: piece.type,
      startX: e.clientX,
      startY: e.clientY,
      wasSelectedBeforeDown,
      moved: false,
      ghost: null
    };

    window.addEventListener("pointermove", onFriendlyPointerMove);
    window.addEventListener("pointerup", onFriendlyPointerUp);
    window.addEventListener("pointercancel", onFriendlyPointerUp);
  }

  function createDragGhost(type, x, y) {
    const ghost = document.createElement("div");
    ghost.className = "piece dragging";
    ghost.innerHTML = graphics.getPieceSvg(`W${type}`, uiState.pieceStyle);
    ghost.style.left = `${x}px`;
    ghost.style.top = `${y}px`;
    document.body.appendChild(ghost);
    return ghost;
  }

  function onFriendlyPointerMove(e) {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) > 8) {
      dragState.moved = true;
      dragState.ghost = createDragGhost(dragState.pieceType, e.clientX, e.clientY);
      const piece = (uiState.modeState.friendly || []).find(f => f.id === dragState.pieceId);
      if (piece) {
        const el = boardEl.querySelector(
          `.square[data-row="${piece.row}"][data-col="${piece.col}"] .piece.friendly`
        );
        if (el) el.style.opacity = "0.25";
      }
    }
    if (dragState.ghost) {
      dragState.ghost.style.left = `${e.clientX}px`;
      dragState.ghost.style.top = `${e.clientY}px`;
    }
  }

  function onFriendlyPointerUp(e) {
    if (!dragState) return;
    const { pieceId, ghost, moved, wasSelectedBeforeDown } = dragState;
    if (ghost) ghost.remove();
    dragState = null;

    window.removeEventListener("pointermove", onFriendlyPointerMove);
    window.removeEventListener("pointerup", onFriendlyPointerUp);
    window.removeEventListener("pointercancel", onFriendlyPointerUp);

    if (!moved) {
      uiState.selectedId = wasSelectedBeforeDown ? null : pieceId;
      render();
      return;
    }

    const rect = boardEl.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
    const piece = (uiState.modeState.friendly || []).find(f => f.id === pieceId);
    uiState.selectedId = null;

    if (piece && utils.inBounds(row, col) && !(row === piece.row && col === piece.col)) {
      const mode = activeMode();
      const legal = mode.getLegalMoves(uiState.modeState, piece).some(m => m.row === row && m.col === col);
      if (legal) {
        attemptMove(pieceId, row, col);
        return;
      }
    }
    render();
  }

  function cancelFriendlyDrag() {
    if (!dragState) return;
    if (dragState.ghost) dragState.ghost.remove();
    dragState = null;
    window.removeEventListener("pointermove", onFriendlyPointerMove);
    window.removeEventListener("pointerup", onFriendlyPointerUp);
    window.removeEventListener("pointercancel", onFriendlyPointerUp);
  }

  function getSquareFromPoint(clientX, clientY) {
    const rect = boardEl.getBoundingClientRect();
    if (
      clientX < rect.left || clientX > rect.right ||
      clientY < rect.top || clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return { row, col };
  }

  function getAnnotationColor(e) {
    if (e.shiftKey) return "#22c55e";
    if (e.altKey) return "#ef4444";
    if (e.ctrlKey || e.metaKey) return "#38bdf8";
    return "#f59e0b";
  }

  boardEl.addEventListener("contextmenu", (e) => {
    if (uiState.practiceMode) e.preventDefault();
  });

  boardEl.addEventListener("pointerdown", (e) => {
    if (!uiState.practiceMode || e.button !== 2) return;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;
    e.preventDefault();
    arrowDrag = {
      startRow: sq.row,
      startCol: sq.col,
      curRow: sq.row,
      curCol: sq.col,
      color: getAnnotationColor(e)
    };
    window.addEventListener("pointermove", onArrowPointerMove);
    window.addEventListener("pointerup", onArrowPointerUp);
    window.addEventListener("pointercancel", cancelArrowDrag);
  });

  function onArrowPointerMove(e) {
    if (!arrowDrag) return;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    arrowDrag.curRow = sq ? sq.row : -1;
    arrowDrag.curCol = sq ? sq.col : -1;
    renderAnnotations();
  }

  function cancelArrowDrag() {
    if (!arrowDrag) return;
    arrowDrag = null;
    window.removeEventListener("pointermove", onArrowPointerMove);
    window.removeEventListener("pointerup", onArrowPointerUp);
    window.removeEventListener("pointercancel", cancelArrowDrag);
    renderAnnotations();
  }

  function onArrowPointerUp(e) {
    if (!arrowDrag || e.button !== 2) return;
    const { startRow, startCol, color } = arrowDrag;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    arrowDrag = null;
    window.removeEventListener("pointermove", onArrowPointerMove);
    window.removeEventListener("pointerup", onArrowPointerUp);
    window.removeEventListener("pointercancel", cancelArrowDrag);

    if (sq) {
      if (sq.row === startRow && sq.col === startCol) {
        const key = `${startRow},${startCol}`;
        if (uiState.highlights.get(key) === color) {
          uiState.highlights.delete(key);
        } else {
          uiState.highlights.set(key, color);
        }
      } else {
        const idx = uiState.arrows.findIndex(
          a => a.fromR === startRow && a.fromC === startCol && a.toR === sq.row && a.toC === sq.col && a.color === color
        );
        if (idx >= 0) {
          uiState.arrows.splice(idx, 1);
        } else {
          uiState.arrows = uiState.arrows.filter(
            a => !(a.fromR === startRow && a.fromC === startCol && a.toR === sq.row && a.toC === sq.col)
          );
          uiState.arrows.push({ fromR: startRow, fromC: startCol, toR: sq.row, toC: sq.col, color });
        }
      }
    }
    renderAnnotations();
  }

  function clearMarks() {
    uiState.highlights.clear();
    uiState.arrows = [];
    renderAnnotations();
  }

  function clearLaunchGate() {
    uiState.waitingForGesture = false;
    launchGateEl.hidden = true;
    window.removeEventListener("pointerdown", handleFirstGesture, true);
    window.removeEventListener("keydown", handleFirstGesture, true);
  }

  function startModeRun({ isInitialLaunch = false, keepPractice = uiState.practiceMode } = {}) {
    clearLaunchGate();
    stopTimer();
    cancelFriendlyDrag();
    cancelArrowDrag();
    animations.cancelAll();

    const mode = activeMode();
    uiState.modeState = mode.createInitialState();
    uiState.selectedId = null;
    uiState.elapsedSeconds = 0;
    uiState.practiceMode = keepPractice;
    uiState.highlights.clear();
    uiState.arrows = [];

    if (!mode.prepareLaunch) {
      uiState.launching = false;
      setStatus(mode.readyStatus || `${mode.name} mode selected.`);
      render();
      return;
    }

    const plan = mode.prepareLaunch(uiState.modeState, createModeContext());
    if (!plan || plan.immediate) {
      uiState.launching = false;
      setStatus(plan?.statusText || mode.readyStatus || "", plan?.statusTone || "");
      render();
      return;
    }

    uiState.launching = true;
    animations.scheduleLaunch({
      isInitialLaunch,
      animationsEnabled: uiState.animationsOn,
      onEmpty: () => {
        setStatus(uiState.practiceMode ? "Practice Mode: Entering arena..." : "Preparing board...", uiState.practiceMode ? "practice" : "");
        render();
      },
      onKnightSpawn: ({ animate }) => {
        const spawnItems = plan.spawnKnight();
        animations.markSpawned(spawnItems, {
          baseDelayMs: 0,
          staggerMs: 0,
          animationsEnabled: animate,
          skipAudio: !animate
        });
        setStatus(
          uiState.practiceMode ? "Practice Mode: Knight ready..." : "Knight deployed...",
          uiState.practiceMode ? "practice" : ""
        );
        render();
      },
      onEnemiesSpawn: ({ animate }) => {
        const spawnItems = plan.spawnInitialEnemies();
        animations.markSpawned(spawnItems, {
          baseDelayMs: 0,
          staggerMs: 75,
          animationsEnabled: animate,
          skipAudio: !animate
        });
      },
      onComplete: () => {
        uiState.launching = false;
        if (uiState.practiceMode) {
          setStatus("Practice: Timer off · Right-click highlight · Right-drag arrow.", "practice");
        } else {
          setStatus(plan.readyStatus || "Capture pawns to unlock pieces. Reach 100 pts for the King!");
        }
        render();
      }
    });
  }

  function handleFirstGesture(e) {
    if (!uiState.waitingForGesture) return;
    if (e.type === "keydown" && (e.ctrlKey || e.metaKey || e.altKey || ["Shift", "Control", "Alt", "Meta"].includes(e.key))) {
      return;
    }
    if (
      e.type === "pointerdown" &&
      (e.target.closest("#audioToggle") || e.target.closest("#settingsBtn") || e.target.closest("#settingsMenu") || e.target.closest("#modeSelect"))
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    audio.unlockFromGesture();
    startModeRun({ isInitialLaunch: true, keepPractice: false });
  }

  function toggleMoves() {
    uiState.showMoves = !uiState.showMoves;
    saveSettings();
    const mode = activeMode();
    if (mode?.onAssistToggle) {
      mode.onAssistToggle(uiState.modeState, "moves", uiState.showMoves, uiState.practiceMode);
    }
    render();
  }

  function toggleDanger() {
    uiState.showDanger = !uiState.showDanger;
    saveSettings();
    const mode = activeMode();
    if (mode?.onAssistToggle) {
      mode.onAssistToggle(uiState.modeState, "danger", uiState.showDanger, uiState.practiceMode);
    }
    render();
  }

  function togglePractice() {
    if (uiState.waitingForGesture) return;
    if (!uiState.practiceMode) {
      uiState.practiceMode = true;
      stopTimer();
      setStatus("Practice: Timer off · Right-click highlight · Right-drag arrow.", "practice");
      render();
    } else {
      startModeRun({ isInitialLaunch: false, keepPractice: false });
    }
  }

  function toggleAudio() {
    if (!uiState.soundOn || uiState.volume === 0) {
      uiState.soundOn = true;
      if (uiState.volume === 0) uiState.volume = 50;
      audio.unlockFromGesture();
    } else {
      uiState.soundOn = false;
    }
    saveSettings();
    syncAudioUI();

    if (uiState.waitingForGesture && (!uiState.soundOn || uiState.volume === 0)) {
      startModeRun({ isInitialLaunch: true, keepPractice: false });
    }
  }

  function setSettingsOpen(open) {
    settingsMenuEl.hidden = !open;
    settingsBtn.setAttribute("aria-expanded", String(open));
  }

  settingsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setSettingsOpen(settingsMenuEl.hidden);
  });

  settingsMenuEl.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  document.addEventListener("click", () => {
    if (!settingsMenuEl.hidden) setSettingsOpen(false);
  });

  modeSelectEl.addEventListener("change", () => {
    audio.unlockFromGesture();
    uiState.modeId = modeSelectEl.value;
    startModeRun({ isInitialLaunch: true, keepPractice: uiState.practiceMode });
  });

  volumeSliderEl.addEventListener("input", () => {
    uiState.volume = Number(volumeSliderEl.value);
    uiState.soundOn = uiState.volume > 0;
    if (uiState.soundOn) audio.unlockFromGesture();
    saveSettings();
    syncAudioUI();
  });

  animToggleBtn.addEventListener("click", () => {
    uiState.animationsOn = !uiState.animationsOn;
    saveSettings();
    if (!uiState.animationsOn && uiState.launching && !uiState.waitingForGesture) {
      startModeRun({ isInitialLaunch: false, keepPractice: uiState.practiceMode });
      return;
    }
    render();
  });

  boardStyleSelectEl.addEventListener("change", () => {
    uiState.boardStyle = boardStyleSelectEl.value;
    graphics.applyBoardStyle(uiState.boardStyle);
    saveSettings();
  });

  pieceStyleSelectEl.addEventListener("change", () => {
    uiState.pieceStyle = pieceStyleSelectEl.value;
    saveSettings();
    render();
  });

  movesToggleBtn.addEventListener("click", toggleMoves);
  dangerToggleBtn.addEventListener("click", toggleDanger);
  practiceToggleBtn.addEventListener("click", togglePractice);
  audioToggleBtn.addEventListener("click", toggleAudio);
  restartBtn.addEventListener("click", () => {
    audio.unlockFromGesture();
    startModeRun({ isInitialLaunch: false });
  });
  clearMarksBtn.addEventListener("click", clearMarks);

  window.addEventListener("keydown", (e) => {
    if (uiState.waitingForGesture) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT") return;

    const k = e.key.toLowerCase();
    if (k === "r") {
      audio.unlockFromGesture();
      startModeRun({ isInitialLaunch: false });
    }
    if (k === "m") toggleMoves();
    if (k === "v") toggleDanger();
    if (k === "p") togglePractice();
    if (k === "a") toggleAudio();
    if (k === "c" && uiState.practiceMode) clearMarks();
    if (k === "escape") {
      cancelArrowDrag();
      setSettingsOpen(false);
    }
  });

  async function initApp() {
    animations.init(fxLayerEl);
    populateDropdowns();

    uiState.modeState = activeMode().createInitialState();
    uiState.launching = true;
    setStatus("Preparing board...");
    render();

    const soundActive = uiState.soundOn && uiState.volume > 0;
    const canAutoplay = !soundActive || (await audio.tryAutoUnlock());

    if (canAutoplay) {
      startModeRun({ isInitialLaunch: true, keepPractice: false });
    } else {
      uiState.waitingForGesture = true;
      launchGateEl.hidden = false;
      setStatus("Click board or press any key to start with audio.");
      window.addEventListener("pointerdown", handleFirstGesture, true);
      window.addEventListener("keydown", handleFirstGesture, true);
    }
  }

  initApp();
})();
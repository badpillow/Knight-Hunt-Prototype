(() => {
  "use strict";

  const KH = window.KnightHunt;
  const { utils, modes, coreMechanics } = KH;
  const {
    PIECE_NAMES,
    KNIGHT_OFFSETS,
    inBounds,
    formatTime,
    shuffle,
    doesPieceAttackSquare,
    getPieceControlledSquares,
    getDangerSet
  } = utils;

  const STORAGE_KEY = "knight_hunt_save_v2";
  const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const RECAPTURE_ORDER = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };
  const PHASE_LIMITS = { 1: 5, 2: 6, 3: 7, 4: 8 };

  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
    catch { return {}; }
  })();

  function getSpawnSoundForType(type) {
    if (type === "P") return "spawnP";
    if (type === "B") return "spawnB";
    if (type === "R") return "spawnR";
    if (type === "Q") return "spawnQ";
    if (type === "N") return "spawnBN";
    if (type === "K") return "kingArrive";
    return "spawn";
  }

  function getCaptureSoundForType(type) {
    if (type === "B" || type === "R") return "captureBR";
    if (type === "Q" || type === "N") return "captureQN";
    return "capture";
  }

  function createInitialState() {
    return {
      friendly: [],
      enemies: [],
      score: 0,
      bestScore: saved.bestScore || 0,
      captures: 0,
      wins: saved.wins || 0,
      capturedTypes: { P: 0, N: 0, B: 0, R: 0, Q: 0 },
      poolStage: 1,
      recoveryTimers: [],
      kingActive: false,
      gameOver: false,
      usedMoves: false,
      usedDanger: false,
      hasMovedInRun: false,
      nextId: 1
    };
  }

  function saveProgress(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        bestScore: st.bestScore,
        wins: st.wins
      }));
    } catch {
      // Ignore storage errors
    }
  }

  function getActiveMovePenalty(st, showMoves) {
    return st.hasMovedInRun ? st.usedMoves : showMoves;
  }

  function getActiveDangerPenalty(st, showDanger) {
    return st.hasMovedInRun ? st.usedDanger : showDanger;
  }

  function getScoreDivisor(st, showMoves, showDanger) {
    return (getActiveMovePenalty(st, showMoves) ? 2 : 1) * (getActiveDangerPenalty(st, showDanger) ? 2 : 1);
  }

  function getFinalScore(st, showMoves, showDanger) {
    return Math.round((st.score / getScoreDivisor(st, showMoves, showDanger)) * 100) / 100;
  }

  function getPoolStageForCaptures(captures) {
    if (captures < 5) return 1;
    if (captures < 15) return 2;
    if (captures < 30) return 3;
    return 4;
  }

  function getPhasePieceLimit(st) {
    return PHASE_LIMITS[st.poolStage] || 8;
  }

  function checkPoolStageAdvancement(st) {
    const newStage = getPoolStageForCaptures(st.captures);
    if (newStage > st.poolStage) {
      st.poolStage = newStage;
      return true;
    }
    return false;
  }

  function getSpawnTable(st) {
    if (st.poolStage === 1) return [{ type: "P", weight: 100 }];
    if (st.poolStage === 2) {
      return [
        { type: "P", weight: 70 },
        { type: "B", weight: 30 }
      ];
    }
    if (st.poolStage === 3) {
      return [
        { type: "P", weight: 50 },
        { type: "B", weight: 30 },
        { type: "R", weight: 20 }
      ];
    }
    return [
      { type: "P", weight: 45 },
      { type: "B", weight: 25 },
      { type: "R", weight: 20 },
      { type: "Q", weight: 10 }
    ];
  }

  function getUnlockedPool(st) {
    return getSpawnTable(st).map(entry => entry.type);
  }

  function pickWeightedPoolType(st, pool) {
    const table = getSpawnTable(st).filter(entry => pool.includes(entry.type));
    if (table.length === 0) return "P";
    const total = table.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = Math.random() * total;
    for (const entry of table) {
      roll -= entry.weight;
      if (roll <= 0) return entry.type;
    }
    return table[0].type;
  }

  function isOccupied(st, row, col, ignoreEnemyId = null) {
    if (st.friendly.some(f => f && f.row === row && f.col === col)) return true;
    return st.enemies.some(e => e && e.id !== ignoreEnemyId && e.row === row && e.col === col);
  }

  function getFriendlyAt(st, row, col) {
    return st.friendly.find(f => f.row === row && f.col === col) || null;
  }

  function getEnemyAt(st, row, col) {
    return st.enemies.find(e => e.row === row && e.col === col) || null;
  }

  function getProtectorsOf(st, row, col, enemies = st.enemies) {
    return enemies.filter(e => doesPieceAttackSquare(e.type, e.row, e.col, row, col, enemies));
  }

  function createsMutualProtection(type, r, c, enemies) {
    for (const other of enemies) {
      const otherProtectsCandidate = doesPieceAttackSquare(other.type, other.row, other.col, r, c, enemies);
      const candidateProtectsOther = doesPieceAttackSquare(type, r, c, other.row, other.col, enemies);
      if (otherProtectsCandidate && candidateProtectsOther) return true;
    }
    return false;
  }

  function isInsideEnemyKnightZone(row, col, enemies) {
    return enemies.some(e => {
      if (e.type !== "N") return false;
      return getPieceControlledSquares({ type: "N", row: e.row, col: e.col }, enemies).some(
        sq => sq.row === row && sq.col === col
      );
    });
  }

  function hasTwoSafeMovesForKnight(knight, enemiesList, friendlyList) {
    const danger0 = getDangerSet(enemiesList);
    const s0Key = `${knight.row},${knight.col}`;

    for (const [dr1, dc1] of KNIGHT_OFFSETS) {
      const r1 = knight.row + dr1;
      const c1 = knight.col + dc1;
      if (!inBounds(r1, c1)) continue;
      if (friendlyList.some(f => f.id !== knight.id && f.row === r1 && f.col === c1)) continue;

      const s1Key = `${r1},${c1}`;
      if (s1Key === s0Key) continue;
      if (danger0.has(s1Key)) continue;

      const capturedOn1 = enemiesList.find(e => e.row === r1 && e.col === c1);
      if (capturedOn1 && capturedOn1.type === "K") return true;

      const enemiesAfter1 = capturedOn1
        ? enemiesList.filter(e => e.id !== capturedOn1.id)
        : enemiesList;
      const danger1 = getDangerSet(enemiesAfter1);

      for (const [dr2, dc2] of KNIGHT_OFFSETS) {
        const r2 = r1 + dr2;
        const c2 = c1 + dc2;
        if (!inBounds(r2, c2)) continue;
        if (friendlyList.some(f => f.id !== knight.id && f.row === r2 && f.col === c2)) continue;

        const s2Key = `${r2},${c2}`;
        if (s2Key === s0Key || s2Key === s1Key) continue;
        if (danger1.has(s2Key)) continue;

        return true;
      }
    }
    return false;
  }

  function knightsHaveTwoSafeMoves(enemiesList, friendlyList) {
    const knights = friendlyList.filter(f => f.type === "N");
    if (knights.length === 0) return true;
    return knights.some(k => hasTwoSafeMovesForKnight(k, enemiesList, friendlyList));
  }

  function buildWeightedOrder(st, preferredPool) {
    const remaining = [...new Set(preferredPool)].filter(t => t !== "N");
    const ordered = [];
    while (remaining.length > 0) {
      const picked = remaining.length === 1 ? remaining[0] : pickWeightedPoolType(st, remaining);
      ordered.push(picked);
      const idx = remaining.indexOf(picked);
      if (idx >= 0) remaining.splice(idx, 1);
      else break;
    }
    return ordered.length > 0 ? ordered : ["P"];
  }

  function spawnSafeEnemy(st, preferredPool, { allowProtectors = false, minProtectors = 0 } = {}) {
    const candidates = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (!isOccupied(st, r, c)) candidates.push({ row: r, col: c });
      }
    }
    if (candidates.length === 0) return null;

    const danger = getDangerSet(st.enemies);
    const halfControlled = coreMechanics.isBoardHalfControlled(st.enemies, danger);

    let typesToTry;
    if (halfControlled) {
      typesToTry = ["P"];
    } else {
      const first = preferredPool[0] && preferredPool[0] !== "N" ? preferredPool[0] : null;
      const rest = buildWeightedOrder(st, preferredPool.filter(t => t !== first));
      typesToTry = first ? [first, ...rest] : rest;
    }

    const shuffledSquares = shuffle(candidates);

    function canPlacePieceOnSquare(type, sq) {
      if (halfControlled && (type === "Q" || type === "B" || type === "R")) {
        return false;
      }
      if (type === "Q") {
        return coreMechanics.canSpawnQueenAt({
          row: sq.row,
          col: sq.col,
          enemies: st.enemies,
          danger
        });
      }
      return true;
    }

    for (const type of typesToTry) {
      for (const sq of shuffledSquares) {
        if (!canPlacePieceOnSquare(type, sq)) continue;
        const protectors = getProtectorsOf(st, sq.row, sq.col);
        if (minProtectors > 0 && protectors.length < minProtectors) continue;
        if (!allowProtectors && protectors.length > 0 && Math.random() < 0.65) continue;
        if (isInsideEnemyKnightZone(sq.row, sq.col, st.enemies)) continue;
        if (createsMutualProtection(type, sq.row, sq.col, st.enemies)) continue;

        const candidate = { id: st.nextId, type, row: sq.row, col: sq.col, ageCaptures: 0 };
        const testEnemies = [...st.enemies, candidate];
        if (!knightsHaveTwoSafeMoves(testEnemies, st.friendly)) continue;

        st.nextId += 1;
        st.enemies.push(candidate);
        return candidate;
      }
    }

    // Fallback pass 1 (strictly preserves Queen & 50%-board-control rules)
    for (const type of typesToTry) {
      for (const sq of shuffledSquares) {
        if (!canPlacePieceOnSquare(type, sq)) continue;
        const candidate = { id: st.nextId, type, row: sq.row, col: sq.col, ageCaptures: 0 };
        if (!knightsHaveTwoSafeMoves([...st.enemies, candidate], st.friendly)) continue;

        st.nextId += 1;
        st.enemies.push(candidate);
        return candidate;
      }
    }

    // Emergency fallback (falls back to Pawn if Queen/50% conditions aren't met)
    const sq = shuffledSquares[0];
    const emergencyType = !halfControlled && typesToTry[0] !== "Q" ? (typesToTry[0] || "P") : "P";
    const fallbackEnemy = { id: st.nextId++, type: emergencyType, row: sq.row, col: sq.col, ageCaptures: 0 };
    st.enemies.push(fallbackEnemy);
    return fallbackEnemy;
  }

  // Distinct Black Knight spawn #1: replaces an eligible aged pawn (ignores movement-blocking spawn checks)
  function spawnEscalatedBlackKnightOnPawn(st, eligiblePawn) {
    eligiblePawn.id = st.nextId++;
    eligiblePawn.type = "N";
    eligiblePawn.ageCaptures = 0;
    return eligiblePawn;
  }

  // Distinct Black Knight spawn #2: when King spawns with 0 Black Knights present, replaces a random existing piece
  function spawnKingFinaleBlackKnightReplacement(st) {
    if (st.enemies.some(e => e.type === "N")) return null;
    const nonKingEnemies = st.enemies.filter(e => e.type !== "K");
    if (nonKingEnemies.length === 0) return null;

    const king = st.enemies.find(e => e.type === "K");
    let pool = nonKingEnemies;
    if (king) {
      const safeToReplace = nonKingEnemies.filter(candidate => {
        const simulated = st.enemies.map(e => (e.id === candidate.id ? { ...e, type: "N" } : e));
        return getProtectorsOf(st, king.row, king.col, simulated).length >= 2;
      });
      if (safeToReplace.length > 0) pool = safeToReplace;
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    chosen.id = st.nextId++;
    chosen.type = "N";
    chosen.ageCaptures = 0;
    return chosen;
  }

  function spawnWhitePawnForQueen(st) {
    const danger = getDangerSet(st.enemies);
    const candidates = [];
    for (let r = 6; r >= 2; r--) {
      for (let c = 0; c < 8; c++) {
        if (!isOccupied(st, r, c)) candidates.push({ row: r, col: c });
      }
    }
    const safeCandidates = candidates.filter(sq => !danger.has(`${sq.row},${sq.col}`));
    const pool = safeCandidates.length > 0 ? safeCandidates : candidates;
    if (pool.length === 0) return null;

    const validPool = pool.filter(sq => {
      const testFriendly = [...st.friendly, { id: -1, type: "P", row: sq.row, col: sq.col }];
      return knightsHaveTwoSafeMoves(st.enemies, testFriendly);
    });
    const finalPool = validPool.length > 0 ? validPool : pool;
    const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];
    const pawn = { id: st.nextId++, type: "P", row: chosen.row, col: chosen.col };
    st.friendly.push(pawn);
    return pawn;
  }

  function spawnKingFinale(st, ctx, { allowGuardAdditions = true, baseDelayMs = 60 } = {}) {
    st.kingActive = true;
    const phaseLimit = getPhasePieceLimit(st);
    let kingSpawned = null;
    const extraGuardSpawns = [];

    const emptySquares = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (!isOccupied(st, r, c)) emptySquares.push({ row: r, col: c });
      }
    }

    const outsideKnightZones = emptySquares.filter(sq => !isInsideEnemyKnightZone(sq.row, sq.col, st.enemies));
    const kingCandidates = outsideKnightZones.length > 0 ? outsideKnightZones : emptySquares;

    for (const sq of shuffle(kingCandidates)) {
      const protectors = getProtectorsOf(st, sq.row, sq.col);
      if (protectors.length >= 2 && !createsMutualProtection("K", sq.row, sq.col, st.enemies)) {
        const kingCandidate = { id: st.nextId, type: "K", row: sq.row, col: sq.col, ageCaptures: 0 };
        if (knightsHaveTwoSafeMoves([...st.enemies, kingCandidate], st.friendly)) {
          st.nextId += 1;
          st.enemies.push(kingCandidate);
          kingSpawned = kingCandidate;
          break;
        }
      }
    }

    if (!kingSpawned && allowGuardAdditions) {
      const guardPool = coreMechanics.isBoardHalfControlled(st.enemies) ? ["P"] : ["P", "B", "R"];
      for (const sq of shuffle(kingCandidates)) {
        if (createsMutualProtection("K", sq.row, sq.col, st.enemies)) continue;
        const needed = Math.max(0, 2 - getProtectorsOf(st, sq.row, sq.col).length);
        if (st.enemies.length + needed + 1 > phaseLimit) continue;

        const added = [];
        for (let i = 0; i < needed; i++) {
          let placed = false;
          for (let r = 0; r < 8 && !placed; r++) {
            for (let c = 0; c < 8 && !placed; c++) {
              if (isOccupied(st, r, c) || (r === sq.row && c === sq.col)) continue;
              if (isInsideEnemyKnightZone(r, c, st.enemies)) continue;
              if (added.some(a => a.row === r && a.col === c)) continue;
              const activeGuardPool = coreMechanics.isBoardHalfControlled([...st.enemies, ...added]) ? ["P"] : guardPool;
              for (const t of shuffle(activeGuardPool)) {
                const candidate = { id: st.nextId++, type: t, row: r, col: c, ageCaptures: 0 };
                const nextEnemies = [...st.enemies, ...added, candidate];
                if (
                  doesPieceAttackSquare(t, r, c, sq.row, sq.col, nextEnemies) &&
                  !doesPieceAttackSquare("K", sq.row, sq.col, r, c, nextEnemies) &&
                  !createsMutualProtection(t, r, c, [...st.enemies, ...added]) &&
                  knightsHaveTwoSafeMoves(nextEnemies, st.friendly)
                ) {
                  added.push(candidate);
                  placed = true;
                  break;
                }
              }
            }
          }
        }
        const combined = [...st.enemies, ...added];
        const kingCandidate = { id: st.nextId, type: "K", row: sq.row, col: sq.col, ageCaptures: 0 };
        if (
          getProtectorsOf(st, sq.row, sq.col, combined).length >= 2 &&
          !createsMutualProtection("K", sq.row, sq.col, combined) &&
          knightsHaveTwoSafeMoves([...combined, kingCandidate], st.friendly)
        ) {
          st.nextId += 1;
          st.enemies = [...combined, kingCandidate];
          extraGuardSpawns.push(...added);
          kingSpawned = kingCandidate;
          break;
        }
      }
    }

    if (!kingSpawned) {
      const safeFallback =
        kingCandidates.find(sq =>
          !createsMutualProtection("K", sq.row, sq.col, st.enemies) &&
          knightsHaveTwoSafeMoves([...st.enemies, { id: -1, type: "K", row: sq.row, col: sq.col }], st.friendly)
        ) ||
        emptySquares.find(sq =>
          knightsHaveTwoSafeMoves([...st.enemies, { id: -1, type: "K", row: sq.row, col: sq.col }], st.friendly)
        ) ||
        kingCandidates.find(sq => !createsMutualProtection("K", sq.row, sq.col, st.enemies)) ||
        emptySquares[0];

      if (safeFallback) {
        kingSpawned = { id: st.nextId++, type: "K", row: safeFallback.row, col: safeFallback.col, ageCaptures: 0 };
        st.enemies.push(kingSpawned);
      }
    }

    const kingAndGuardItems = [
      ...extraGuardSpawns.map(g => ({ id: g.id, soundType: getSpawnSoundForType(g.type) })),
      ...(kingSpawned ? [{ id: kingSpawned.id, soundType: "kingArrive" }] : [])
    ];
    ctx.onSpawned(kingAndGuardItems, { baseDelayMs, staggerMs: 70 });

    const replacedKnight = spawnKingFinaleBlackKnightReplacement(st);
    if (replacedKnight) {
      ctx.onSpawned(
        [{ id: replacedKnight.id, soundType: "spawnBN" }],
        { baseDelayMs: baseDelayMs + 460, staggerMs: 0 }
      );
      ctx.setStatus("Black King & Black Knight arrived! Capture the King to win.", "win");
    } else {
      ctx.setStatus("The Black King has arrived! Capture the King to win.", "win");
    }
  }

  function spawnOneFromPool(st) {
    if (st.enemies.length >= getPhasePieceLimit(st)) return null;
    if (coreMechanics.isBoardHalfControlled(st.enemies)) {
      return spawnSafeEnemy(st, ["P"], { allowProtectors: true });
    }
    const pool = getUnlockedPool(st);
    const chosen = pickWeightedPoolType(st, pool);
    return spawnSafeEnemy(st, [chosen, ...pool], { allowProtectors: true });
  }

  function prepareLaunch(st) {
    return {
      immediate: false,
      readyStatus: "Capture pawns to unlock pieces. Reach 100 pts for the King!",
      spawnKnight() {
        const knight = { id: st.nextId++, type: "N", row: 4, col: 4 };
        st.friendly = [knight];
        return [{ id: knight.id, soundType: "spawn" }];
      },
      spawnInitialEnemies() {
        const items = [];
        for (let i = 0; i < 5; i++) {
          const spawned = spawnSafeEnemy(st, ["P"], { allowProtectors: true });
          if (spawned) {
            items.push({ id: spawned.id, soundType: getSpawnSoundForType(spawned.type) });
          }
        }
        return items;
      }
    };
  }

  function getLegalMoves(st, piece) {
    if (!piece) return [];
    const moves = [];
    if (piece.type === "N") {
      for (const [dr, dc] of KNIGHT_OFFSETS) {
        const r = piece.row + dr;
        const c = piece.col + dc;
        if (!inBounds(r, c)) continue;
        if (!getFriendlyAt(st, r, c)) moves.push({ row: r, col: c });
      }
      return moves;
    }

    const fwdR = piece.row - 1;
    if (inBounds(fwdR, piece.col) && !isOccupied(st, fwdR, piece.col)) {
      moves.push({ row: fwdR, col: piece.col });
    }
    for (const dc of [-1, 1]) {
      const c = piece.col + dc;
      if (inBounds(fwdR, c) && getEnemyAt(st, fwdR, c)) {
        moves.push({ row: fwdR, col: c });
      }
    }
    return moves;
  }

  function selectThreatenedWhitePiece(st, danger, movedPieceId) {
    const candidates = st.friendly.length > 1
      ? st.friendly.filter(f => danger.has(`${f.row},${f.col}`))
      : st.friendly.filter(f => f.id === movedPieceId && danger.has(`${f.row},${f.col}`));

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const prioA = a.type === "N" ? 0 : 1;
      const prioB = b.type === "N" ? 0 : 1;
      if (prioA !== prioB) return prioA - prioB;
      if (a.id === movedPieceId && b.id !== movedPieceId) return -1;
      if (b.id === movedPieceId && a.id !== movedPieceId) return 1;
      return 0;
    });

    return candidates[0];
  }

  function applyPawnMoveEnemyResponse(st, movedPiece, movedType, excludeEnemyIds, ctx) {
    if (movedType !== "P" || st.gameOver) return null;
    const pawnStillAlive = st.friendly.find(f => f.id === movedPiece.id && f.type === "P") || null;
    const moveRes = coreMechanics.moveEnemyToThreatenAfterPawnMove({
      enemies: st.enemies,
      friendly: st.friendly,
      pawn: pawnStillAlive,
      excludeEnemyIds
    });
    if (moveRes) {
      ctx.onEnemyMoveSlide({
        pieceId: moveRes.enemy.id,
        fromRow: moveRes.fromRow,
        fromCol: moveRes.fromCol,
        toRow: moveRes.toRow,
        toCol: moveRes.toCol
      });
    }
    return moveRes;
  }

  function executeMove(st, pieceId, targetRow, targetCol, ctx) {
    if (st.gameOver) return;
    const piece = st.friendly.find(f => f.id === pieceId);
    if (!piece) return;

    const legal = getLegalMoves(st, piece).some(m => m.row === targetRow && m.col === targetCol);
    if (!legal) return;

    if (!ctx.practiceMode) {
      st.hasMovedInRun = true;
      if (ctx.showMoves) st.usedMoves = true;
      if (ctx.showDanger) st.usedDanger = true;
      ctx.startTimer();
    }

    let recoveryReady = false;
    if (st.recoveryTimers.length > 0) {
      const nextTimers = [];
      for (const t of st.recoveryTimers) {
        const dec = t - 1;
        if (dec <= 0) recoveryReady = true;
        else nextTimers.push(dec);
      }
      st.recoveryTimers = nextTimers;
    }

    const enemiesBeforeCapture = st.enemies.map(e => ({ ...e }));
    const capturedEnemy = getEnemyAt(st, targetRow, targetCol);
    const knightsBeforeCapture = st.enemies.filter(e => e.type === "N").length;
    const movedType = piece.type;
    let capturedPts = 0;

    piece.row = targetRow;
    piece.col = targetCol;

    if (capturedEnemy) {
      st.enemies = st.enemies.filter(e => e.id !== capturedEnemy.id);
      st.captures += 1;
      if (capturedEnemy.type in st.capturedTypes) {
        st.capturedTypes[capturedEnemy.type] += 1;
      }
      capturedPts = PIECE_VALUES[capturedEnemy.type] ?? 0;
      st.score += capturedPts;

      ctx.onCaptureFx({
        row: targetRow,
        col: targetCol,
        capturedKey: `B${capturedEnemy.type}`,
        scoreText: capturedEnemy.type === "K" ? "WIN!" : `+${capturedPts}`,
        isFriendlyLoss: false
      });
    }

    const capturedKing = Boolean(capturedEnemy && capturedEnemy.type === "K");
    const dangerAfterMove = getDangerSet(st.enemies);

    let promoted = false;
    if (movedType === "P" && targetRow === 0 && !dangerAfterMove.has(`${targetRow},${targetCol}`)) {
      piece.type = "N";
      promoted = true;
      ctx.onPromoteFx({ row: targetRow, col: targetCol });
    }

    let victim = selectThreatenedWhitePiece(st, dangerAfterMove, piece.id);
    if (capturedKing && (!victim || victim.id !== piece.id) && st.friendly.filter(f => f.type === "N").length >= 1) {
      victim = null;
    }

    let capturer = null;
    let capturerName = null;
    if (victim) {
      const attackers = st.enemies
        .filter(e => doesPieceAttackSquare(e.type, e.row, e.col, victim.row, victim.col, st.enemies))
        .sort((a, b) => (RECAPTURE_ORDER[a.type] || 50) - (RECAPTURE_ORDER[b.type] || 50));
      capturer = attackers[0] || null;
      const lungeFrom = capturer ? { row: capturer.row, col: capturer.col } : null;

      if (capturer) {
        capturer.row = victim.row;
        capturer.col = victim.col;
        capturerName = PIECE_NAMES[capturer.type];
      } else {
        capturerName = "enemy fire";
      }

      st.friendly = st.friendly.filter(f => f.id !== victim.id);
      ctx.onCaptureFx({
        row: victim.row,
        col: victim.col,
        capturedKey: `W${victim.type}`,
        scoreText: null,
        isFriendlyLoss: true,
        lungeFrom,
        lungePieceId: capturer?.id
      });
    }

    if (!promoted && movedType === "P" && targetRow === 0 && st.friendly.some(f => f.id === piece.id)) {
      piece.type = "N";
      promoted = true;
      ctx.onPromoteFx({ row: targetRow, col: targetCol });
    }

    const remainingKnights = st.friendly.filter(f => f.type === "N").length;
    const divisor = getScoreDivisor(st, ctx.showMoves, ctx.showDanger);
    const finalScore = getFinalScore(st, ctx.showMoves, ctx.showDanger);

    if (capturedKing) {
      st.gameOver = true;
      ctx.stopTimer();
      if (!ctx.practiceMode && finalScore > st.bestScore) {
        st.bestScore = finalScore;
      }

      const scoreStr = divisor > 1 ? `${finalScore} (${st.score}÷${divisor})` : `${st.score}`;
      if (remainingKnights === 0) {
        if (!ctx.practiceMode) saveProgress(st);
        ctx.playSound("gameover");
        const endExtra = ctx.practiceMode
          ? `Practice · Score: ${scoreStr}`
          : `Final: ${scoreStr} · Eff: ${getStatsDisplay(st, ctx.elapsedSeconds, false, ctx).effText}`;
        ctx.setStatus(`Captured by ${capturerName} after taking the King! ${endExtra} · Press R.`, "gameover");
      } else {
        if (!ctx.practiceMode) {
          st.wins += 1;
          saveProgress(st);
        }
        ctx.playSound("win");
        const recapNote = victim ? ` (lost ${PIECE_NAMES[victim.type]} to ${capturerName})` : "";
        if (ctx.practiceMode) {
          ctx.setStatus(`Victory (Practice)${recapNote}! Score: ${scoreStr} · Press R.`, "win");
        } else {
          const eff = getStatsDisplay(st, ctx.elapsedSeconds, false, ctx).effText;
          ctx.setStatus(`Victory in ${formatTime(ctx.elapsedSeconds)}${recapNote}! Score: ${scoreStr} · Eff: ${eff}`, "win");
        }
      }
      return;
    }

    if (remainingKnights === 0) {
      st.gameOver = true;
      ctx.stopTimer();
      if (!ctx.practiceMode && finalScore > st.bestScore) {
        st.bestScore = finalScore;
        saveProgress(st);
      }
      ctx.playSound("gameover");
      const scoreStr = divisor > 1 ? `${finalScore} (${st.score}÷${divisor})` : `${st.score}`;
      const endExtra = ctx.practiceMode
        ? `Practice · Score: ${scoreStr}`
        : `Final: ${scoreStr} · Eff: ${getStatsDisplay(st, ctx.elapsedSeconds, false, ctx).effText}`;
      ctx.setStatus(`Captured by ${capturerName}! ${endExtra} · Press R.`, "gameover");
      return;
    }

    if (capturedEnemy) {
      const stageBeforeDirect = st.poolStage;

      const cascade = coreMechanics.collectPostCaptureCascade({
        capturedEnemy,
        enemiesBeforeCapture,
        currentEnemies: st.enemies,
        excludeEnemyId: capturer?.id || null
      });

      const cascadeIds = new Set(cascade.cascadeCaptured.map(c => c.enemy.id));
      let cascadePts = 0;
      const cascadeFxItems = [];

      if (cascade.cascadeCaptured.length > 0) {
        st.enemies = st.enemies.filter(e => !cascadeIds.has(e.id));
        for (const item of cascade.cascadeCaptured) {
          const e = item.enemy;
          const pts = Math.abs(PIECE_VALUES[e.type] ?? 0);
          cascadePts += pts;
          st.score += pts;
          st.captures += 1;
          if (e.type in st.capturedTypes) {
            st.capturedTypes[e.type] += 1;
          }
          cascadeFxItems.push({
            row: e.row,
            col: e.col,
            dist: item.dist,
            capturedKey: `B${e.type}`,
            scoreText: `+${pts}`,
            soundType: getCaptureSoundForType(e.type)
          });
        }
      }

      const maxCascadeDelay = ctx.onCascadeFx({
        isKnightBlast: cascade.isKnightBlast,
        origin: cascade.origin,
        controlledSquares: cascade.controlledSquares,
        items: cascadeFxItems
      });

      checkPoolStageAdvancement(st);
      const phaseChanged = st.poolStage > stageBeforeDirect;
      const phaseLimit = getPhasePieceLimit(st);
      const updatedFinalScore = getFinalScore(st, ctx.showMoves, ctx.showDanger);

      if (!ctx.practiceMode && updatedFinalScore > st.bestScore) {
        st.bestScore = updatedFinalScore;
        saveProgress(st);
      }

      let escalatedKnight = null;
      const blackKnightCaptured = capturedEnemy.type === "N" || cascade.cascadeCaptured.some(c => c.enemy.type === "N");
      const knightsRemainingNow = st.enemies.filter(e => e.type === "N").length;

      if (knightsBeforeCapture >= 2 && knightsRemainingNow >= 2) {
        for (const e of st.enemies) {
          if (e.type === "P") e.ageCaptures = 0;
        }
      } else if (knightsBeforeCapture >= 2 && blackKnightCaptured) {
        for (const e of st.enemies) {
          if (e.type === "P") e.ageCaptures = 0;
        }
      } else {
        const eligiblePawns = st.enemies.filter(e => e.type === "P" && e.ageCaptures >= 10);
        if (knightsRemainingNow < 2 && eligiblePawns.length > 0) {
          for (const pawn of shuffle(eligiblePawns)) {
            if (Math.random() < 0.05) {
              escalatedKnight = spawnEscalatedBlackKnightOnPawn(st, pawn);
              break;
            }
          }
        }
        for (const e of st.enemies) {
          if (e.type === "P" && e.id !== escalatedKnight?.id) {
            e.ageCaptures += 1;
          }
        }
        if (st.enemies.filter(e => e.type === "N").length >= 2) {
          for (const e of st.enemies) {
            if (e.type === "P") e.ageCaptures = 0;
          }
        }
      }

      let extraMsg = "";
      const spawnedItems = [];

      if (capturedEnemy.type === "Q") {
        const pawn = spawnWhitePawnForQueen(st);
        if (pawn) {
          spawnedItems.push({ id: pawn.id, soundType: "spawnP" });
          extraMsg += " · White Pawn spawned!";
        }
      }
      if (promoted) extraMsg += " · Promoted to 2nd Knight!";
      if (victim) extraMsg += ` · Recaptured by ${capturerName}!`;
      if (cascade.cascadeCaptured.length > 0) {
        extraMsg += cascade.isKnightBlast
          ? ` · Shockwave cleared ${cascade.cascadeCaptured.length}!`
          : ` · Cleared ${cascade.cascadeCaptured.length} protected pawn${cascade.cascadeCaptured.length > 1 ? "s" : ""}!`;
      }
      if (escalatedKnight) extraMsg += " · Aged Pawn became a Black Knight!";

      const excludeForPawnResponse = new Set(capturer ? [capturer.id] : []);
      const pawnMoveResp = applyPawnMoveEnemyResponse(st, piece, movedType, excludeForPawnResponse, ctx);
      if (pawnMoveResp) {
        extraMsg += pawnMoveResp.targetType === "knight"
          ? ` · ${PIECE_NAMES[pawnMoveResp.enemy.type]} attacks Knight!`
          : ` · ${PIECE_NAMES[pawnMoveResp.enemy.type]} blocks Pawn!`;
      }

      const spawnBaseDelay = maxCascadeDelay > 0 ? maxCascadeDelay + 170 : 120;
      const kingTriggered = !st.kingActive && st.score >= 100;

      if (kingTriggered) {
        ctx.playSound(promoted ? "promote" : getCaptureSoundForType(capturedEnemy.type));

        const cascadeReplenishCount = Math.min(
          cascade.cascadeCaptured.length,
          Math.max(0, (phaseLimit - 1) - st.enemies.length)
        );
        for (let i = 0; i < cascadeReplenishCount; i++) {
          const spawned = spawnOneFromPool(st);
          if (spawned) {
            spawnedItems.push({ id: spawned.id, soundType: getSpawnSoundForType(spawned.type) });
          }
        }
        if (spawnedItems.length > 0) {
          ctx.onSpawned(spawnedItems, { baseDelayMs: spawnBaseDelay, staggerMs: 90 });
        }
        spawnKingFinale(st, ctx, {
          allowGuardAdditions: true,
          baseDelayMs: spawnBaseDelay + spawnedItems.length * 90
        });
        return;
      }

      if (victim) {
        const cascadeReplenishCount = Math.min(
          cascade.cascadeCaptured.length,
          Math.max(0, phaseLimit - st.enemies.length)
        );
        for (let i = 0; i < cascadeReplenishCount; i++) {
          const spawned = spawnOneFromPool(st);
          if (spawned) {
            spawnedItems.push({ id: spawned.id, soundType: getSpawnSoundForType(spawned.type) });
          }
        }
        if (st.enemies.length < phaseLimit) {
          st.recoveryTimers.push(5);
        }
        if (escalatedKnight) {
          spawnedItems.push({ id: escalatedKnight.id, soundType: "spawnBN" });
        }
      } else if (escalatedKnight) {
        spawnedItems.push({ id: escalatedKnight.id, soundType: "spawnBN" });
        const cascadeReplenishCount = Math.min(
          cascade.cascadeCaptured.length,
          Math.max(0, phaseLimit - st.enemies.length)
        );
        for (let i = 0; i < cascadeReplenishCount; i++) {
          const spawned = spawnOneFromPool(st);
          if (spawned) {
            spawnedItems.push({ id: spawned.id, soundType: getSpawnSoundForType(spawned.type) });
          }
        }
        if (recoveryReady && st.enemies.length < phaseLimit) {
          st.recoveryTimers.push(1);
        }
      } else {
        const directDesired = phaseChanged ? 2 : 1;
        const totalDesired = directDesired + cascade.cascadeCaptured.length;
        const allowedCount = Math.max(0, phaseLimit - st.enemies.length);
        const spawnCount = Math.min(totalDesired, allowedCount);

        for (let i = 0; i < spawnCount; i++) {
          const spawned = spawnOneFromPool(st);
          if (spawned) {
            spawnedItems.push({ id: spawned.id, soundType: getSpawnSoundForType(spawned.type) });
          }
        }
        if (recoveryReady && st.enemies.length < phaseLimit) {
          const recovered = spawnOneFromPool(st);
          if (recovered) {
            spawnedItems.push({ id: recovered.id, soundType: getSpawnSoundForType(recovered.type) });
          }
          if (st.enemies.length < phaseLimit && st.recoveryTimers.length === 0) {
            st.recoveryTimers.push(5);
          }
        }
      }

      ctx.playSound(promoted ? "promote" : getCaptureSoundForType(capturedEnemy.type));
      if (spawnedItems.length > 0) {
        ctx.onSpawned(spawnedItems, { baseDelayMs: spawnBaseDelay, staggerMs: 90 });
      }

      if (blackKnightCaptured && knightsBeforeCapture >= 2) {
        extraMsg += " · Knight cycle reset!";
      }
      ctx.setStatus(`Captured ${PIECE_NAMES[capturedEnemy.type]} (+${capturedPts + cascadePts})${extraMsg}`);
      return;
    }

    const excludeForPawnResponse = new Set(capturer ? [capturer.id] : []);
    const pawnMoveResp = applyPawnMoveEnemyResponse(st, piece, movedType, excludeForPawnResponse, ctx);

    const phaseLimit = getPhasePieceLimit(st);
    const recoveryItems = [];
    if (recoveryReady && !victim && st.enemies.length < phaseLimit) {
      const recovered = spawnOneFromPool(st);
      if (recovered) {
        recoveryItems.push({ id: recovered.id, soundType: getSpawnSoundForType(recovered.type) });
      }
      if (st.enemies.length < phaseLimit && st.recoveryTimers.length === 0) {
        st.recoveryTimers.push(5);
      }
    } else if (recoveryReady && victim && st.enemies.length < phaseLimit) {
      st.recoveryTimers.push(1);
    }

    if (victim && st.enemies.length < phaseLimit && st.recoveryTimers.length === 0) {
      st.recoveryTimers.push(5);
    }

    ctx.playSound(promoted ? "promote" : victim ? "capture" : "move");
    if (recoveryItems.length > 0) {
      ctx.onSpawned(recoveryItems, { baseDelayMs: 110, staggerMs: 90 });
    }

    if (victim) {
      const lostName = PIECE_NAMES[victim.type];
      ctx.setStatus(
        victim.type === "N"
          ? `${lostName} captured by ${capturerName}! ${remainingKnights} Knight left.`
          : `${lostName} captured by ${capturerName}!`
      );
    } else if (pawnMoveResp) {
      const enemyName = PIECE_NAMES[pawnMoveResp.enemy.type];
      const baseNote = promoted ? "Pawn promoted! " : "";
      ctx.setStatus(
        pawnMoveResp.targetType === "knight"
          ? `${baseNote}${enemyName} moved to attack your Knight!`
          : `${baseNote}${enemyName} moved to guard in front of your Pawn.`
      );
    } else if (promoted) {
      ctx.setStatus("Pawn promoted to 2nd Knight! Extra life active.");
    } else if (recoveryItems.length > 0) {
      ctx.setStatus("5 moves elapsed · Reinforcements arrived.");
    }
  }

  function onAssistToggle(st, assistName, isOn, practiceMode) {
    if (!st || st.gameOver || practiceMode || !st.hasMovedInRun) return;
    if (assistName === "moves" && isOn) st.usedMoves = true;
    if (assistName === "danger" && isOn) st.usedDanger = true;
  }

  function getStatsDisplay(st, elapsedSeconds, practiceMode, assists = {}) {
    const curShowMoves = assists.showMoves !== undefined ? assists.showMoves : st.usedMoves;
    const curShowDanger = assists.showDanger !== undefined ? assists.showDanger : st.usedDanger;

    const divisor = getScoreDivisor(st, curShowMoves, curShowDanger);
    const finalScore = getFinalScore(st, curShowMoves, curShowDanger);
    const eff = practiceMode
      ? "—"
      : ((finalScore / Math.max(1, elapsedSeconds)) * 100).toFixed(1);

    return {
      scoreText: st.gameOver ? String(finalScore) : String(st.score),
      effText: eff,
      capturesText: String(st.captures),
      knightsText: String(st.friendly.filter(f => f.type === "N").length),
      multText: divisor > 1 ? `Score ÷${divisor}` : "Score ×1",
      multPenalized: divisor > 1
    };
  }

  modes.register({
    id: "hunt",
    name: "Hunt",
    footerHint: "P+1 · N/B+3 · R+5 · Q+9 · K Win@100 (+0)",
    createInitialState,
    prepareLaunch,
    getLegalMoves,
    executeMove,
    onAssistToggle,
    getDangerSet(st) {
      return getDangerSet(st.enemies || []);
    },
    getBlinkingSquares(st) {
      const set = new Set();
      const enemies = st.enemies || [];
      if (enemies.filter(e => e.type === "N").length >= 2) return set;
      for (const e of enemies) {
        if (e.type === "P" && e.ageCaptures >= 10) {
          set.add(`${e.row},${e.col}`);
        }
      }
      return set;
    },
    getPoolDisplay(st) {
      const unlocked = new Set(getUnlockedPool(st));
      return {
        visible: true,
        items: ["P", "B", "R", "Q"].map(t => ({
          key: t,
          label: PIECE_NAMES[t],
          unlocked: unlocked.has(t)
        }))
      };
    },
    getBadgeInfo(st, practiceMode) {
      if (practiceMode) return { text: "Practice", tone: "practice" };
      if (st.kingActive) return { text: "King Finale", tone: "finale" };
      return { text: `Hunt · ${Math.min(st.score, 100)}/100`, tone: "" };
    },
    getStatsDisplay
  });
})();
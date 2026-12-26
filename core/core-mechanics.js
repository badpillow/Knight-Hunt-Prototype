(() => {
  "use strict";

  const KH = (window.KnightHunt = window.KnightHunt || {});
  const {
    KNIGHT_OFFSETS,
    KING_OFFSETS,
    BISHOP_DIRS,
    ROOK_DIRS,
    QUEEN_DIRS,
    inBounds,
    shuffle,
    doesPieceAttackSquare,
    getPieceControlledSquares,
    getDangerSet
  } = KH.utils;

  function isBoardHalfControlled(enemies, danger = null) {
    const dangerSet = danger || getDangerSet(enemies);
    return dangerSet.size >= 32;
  }

  // Core Queen spawn check for all modes:
  // 1) < 50% of the board is controlled by enemy pieces
  // 2) Queen's square itself is uncontrolled
  // 3) At least 2 squares 1 Knight move away from Queen are uncontrolled
  // 4) At least 1 square 2 Knight moves away from Queen (via an uncontrolled 1-move square)
  //    is uncontrolled by both existing enemies and the newly spawned Queen
  function canSpawnQueenAt({ row, col, enemies, danger = null }) {
    const dangerBefore = danger || getDangerSet(enemies);
    if (dangerBefore.size >= 32) return false;
    if (dangerBefore.has(`${row},${col}`)) return false;

    const ring1 = [];
    for (const [dr1, dc1] of KNIGHT_OFFSETS) {
      const r1 = row + dr1;
      const c1 = col + dc1;
      if (!inBounds(r1, c1)) continue;
      if (!dangerBefore.has(`${r1},${c1}`)) {
        ring1.push({ row: r1, col: c1 });
      }
    }
    if (ring1.length < 2) return false;

    const queenCandidate = { id: -1, type: "Q", row, col };
    const dangerWithQueen = getDangerSet([...enemies, queenCandidate]);

    const seenRing2 = new Set();
    for (const sq1 of ring1) {
      for (const [dr2, dc2] of KNIGHT_OFFSETS) {
        const r2 = sq1.row + dr2;
        const c2 = sq1.col + dc2;
        if (!inBounds(r2, c2)) continue;
        if (r2 === row && c2 === col) continue;
        const key2 = `${r2},${c2}`;
        if (seenRing2.has(key2)) continue;
        seenRing2.add(key2);
        if (!dangerWithQueen.has(key2)) {
          return true;
        }
      }
    }

    return false;
  }

  function collectPostCaptureCascade({
    capturedEnemy,
    enemiesBeforeCapture,
    currentEnemies,
    excludeEnemyId = null
  }) {
    const origin = { row: capturedEnemy.row, col: capturedEnemy.col };
    const controlledSquares = getPieceControlledSquares(capturedEnemy, enemiesBeforeCapture);
    const isKnightBlast = capturedEnemy.type === "N";

    const byId = new Map();

    if (isKnightBlast) {
      for (const enemy of currentEnemies) {
        if (enemy.id === excludeEnemyId) continue;
        if (enemy.type === "P" || enemy.type === "K") continue;
        const dist = Math.max(Math.abs(enemy.row - origin.row), Math.abs(enemy.col - origin.col));
        byId.set(enemy.id, { enemy, dist, reason: "knightRing" });
      }
    }

    for (const enemy of currentEnemies) {
      if (enemy.id === excludeEnemyId) continue;
      if (enemy.type !== "P") continue;
      if (doesPieceAttackSquare(capturedEnemy.type, origin.row, origin.col, enemy.row, enemy.col, enemiesBeforeCapture)) {
        const dist = Math.max(Math.abs(enemy.row - origin.row), Math.abs(enemy.col - origin.col));
        if (!byId.has(enemy.id)) {
          byId.set(enemy.id, { enemy, dist, reason: "protectedPawn" });
        }
      }
    }

    const cascadeCaptured = Array.from(byId.values()).sort((a, b) => a.dist - b.dist);

    return {
      isKnightBlast,
      origin,
      controlledSquares,
      cascadeCaptured
    };
  }

  function getEnemyLegalMoves(enemy, enemies, friendly) {
    const moves = [];
    const isFree = (r, c) =>
      inBounds(r, c) &&
      !enemies.some(e => e.row === r && e.col === c) &&
      !friendly.some(f => f.row === r && f.col === c);

    if (enemy.type === "P") {
      const r = enemy.row + 1;
      const c = enemy.col;
      if (isFree(r, c)) moves.push({ row: r, col: c });
      return moves;
    }

    if (enemy.type === "N") {
      for (const [dr, dc] of KNIGHT_OFFSETS) {
        const r = enemy.row + dr;
        const c = enemy.col + dc;
        if (isFree(r, c)) moves.push({ row: r, col: c });
      }
      return moves;
    }

    if (enemy.type === "K") {
      for (const [dr, dc] of KING_OFFSETS) {
        const r = enemy.row + dr;
        const c = enemy.col + dc;
        if (isFree(r, c)) moves.push({ row: r, col: c });
      }
      return moves;
    }

    const dirs = enemy.type === "B" ? BISHOP_DIRS : enemy.type === "R" ? ROOK_DIRS : QUEEN_DIRS;
    for (const [sr, sc] of dirs) {
      let r = enemy.row + sr;
      let c = enemy.col + sc;
      while (inBounds(r, c)) {
        if (!isFree(r, c)) break;
        moves.push({ row: r, col: c });
        r += sr;
        c += sc;
      }
    }
    return moves;
  }

  function moveEnemyToThreatenAfterPawnMove({ enemies, friendly, pawn, excludeEnemyIds = new Set() }) {
    const nonKingMovers = shuffle(enemies.filter(e => e.type !== "K" && !excludeEnemyIds.has(e.id)));
    const kingMovers = shuffle(enemies.filter(e => e.type === "K" && !excludeEnemyIds.has(e.id)));
    const moverGroups = [nonKingMovers, kingMovers];

    const whiteKnights = friendly.filter(f => f.type === "N");

    function findBestMoveForTargets(movers, targets) {
      if (targets.length === 0) return null;

      const freshCandidates = [];
      const fallbackCandidates = [];

      for (const enemy of movers) {
        const alreadyAttacksTarget = targets.some(t =>
          doesPieceAttackSquare(enemy.type, enemy.row, enemy.col, t.row, t.col, enemies)
        );
        const legalMoves = shuffle(getEnemyLegalMoves(enemy, enemies, friendly));
        for (const sq of legalMoves) {
          const simEnemies = enemies.map(o => (o.id === enemy.id ? { ...o, row: sq.row, col: sq.col } : o));
          const hitsTarget = targets.some(t =>
            doesPieceAttackSquare(enemy.type, sq.row, sq.col, t.row, t.col, simEnemies)
          );
          if (hitsTarget) {
            const option = { enemy, fromRow: enemy.row, fromCol: enemy.col, toRow: sq.row, toCol: sq.col };
            if (!alreadyAttacksTarget) freshCandidates.push(option);
            else fallbackCandidates.push(option);
          }
        }
      }

      if (freshCandidates.length > 0) {
        return freshCandidates[Math.floor(Math.random() * freshCandidates.length)];
      }
      if (fallbackCandidates.length > 0) {
        return fallbackCandidates[Math.floor(Math.random() * fallbackCandidates.length)];
      }
      return null;
    }

    for (const group of moverGroups) {
      const choice = findBestMoveForTargets(group, whiteKnights);
      if (choice) {
        choice.enemy.row = choice.toRow;
        choice.enemy.col = choice.toCol;
        return { ...choice, targetType: "knight" };
      }
    }

    if (pawn && pawn.row - 1 >= 0) {
      const frontTarget = [{ row: pawn.row - 1, col: pawn.col }];
      for (const group of moverGroups) {
        const choice = findBestMoveForTargets(group, frontTarget);
        if (choice) {
          choice.enemy.row = choice.toRow;
          choice.enemy.col = choice.toCol;
          return { ...choice, targetType: "pawnFront" };
        }
      }
    }

    return null;
  }

  KH.coreMechanics = {
    isBoardHalfControlled,
    canSpawnQueenAt,
    collectPostCaptureCascade,
    moveEnemyToThreatenAfterPawnMove
  };
})();
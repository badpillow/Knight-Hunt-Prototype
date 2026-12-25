(() => {
  "use strict";

  const KH = (window.KnightHunt = window.KnightHunt || {});

  const PIECE_NAMES = {
    P: "Pawn",
    N: "Knight",
    B: "Bishop",
    R: "Rook",
    Q: "Queen",
    K: "King"
  };

  const KNIGHT_OFFSETS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2],  [1, 2],  [2, -1],  [2, 1]
  ];

  const KING_OFFSETS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1]
  ];

  const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK_DIRS   = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const QUEEN_DIRS  = [...BISHOP_DIRS, ...ROOK_DIRS];

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function formatTime(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function doesPieceAttackSquare(type, fromR, fromC, targetR, targetC, enemies) {
    if (fromR === targetR && fromC === targetC) return false;
    const dr = targetR - fromR;
    const dc = targetC - fromC;

    if (type === "P") return dr === 1 && Math.abs(dc) === 1;
    if (type === "N") return KNIGHT_OFFSETS.some(([or, oc]) => or === dr && oc === dc);
    if (type === "K") return KING_OFFSETS.some(([or, oc]) => or === dr && oc === dc);

    const dirs = type === "B" ? BISHOP_DIRS : type === "R" ? ROOK_DIRS : QUEEN_DIRS;
    for (const [sr, sc] of dirs) {
      let r = fromR + sr;
      let c = fromC + sc;
      while (inBounds(r, c)) {
        if (r === targetR && c === targetC) return true;
        if (enemies.some(e => e.row === r && e.col === c)) break;
        r += sr;
        c += sc;
      }
    }
    return false;
  }

  function getPieceControlledSquares(enemy, enemies) {
    const sqs = [];
    if (enemy.type === "P") {
      for (const dc of [-1, 1]) {
        const r = enemy.row + 1;
        const c = enemy.col + dc;
        if (inBounds(r, c)) sqs.push({ row: r, col: c });
      }
      return sqs;
    }
    if (enemy.type === "N") {
      for (const [dr, dc] of KNIGHT_OFFSETS) {
        const r = enemy.row + dr;
        const c = enemy.col + dc;
        if (inBounds(r, c)) sqs.push({ row: r, col: c });
      }
      return sqs;
    }
    if (enemy.type === "K") {
      for (const [dr, dc] of KING_OFFSETS) {
        const r = enemy.row + dr;
        const c = enemy.col + dc;
        if (inBounds(r, c)) sqs.push({ row: r, col: c });
      }
      return sqs;
    }
    const dirs = enemy.type === "B" ? BISHOP_DIRS : enemy.type === "R" ? ROOK_DIRS : QUEEN_DIRS;
    for (const [sr, sc] of dirs) {
      let r = enemy.row + sr;
      let c = enemy.col + sc;
      while (inBounds(r, c)) {
        sqs.push({ row: r, col: c });
        if (enemies.some(e => e.row === r && e.col === c)) break;
        r += sr;
        c += sc;
      }
    }
    return sqs;
  }

  function getDangerSet(enemies) {
    const set = new Set();
    for (const e of enemies) {
      for (const sq of getPieceControlledSquares(e, enemies)) {
        set.add(`${sq.row},${sq.col}`);
      }
    }
    return set;
  }

  KH.utils = {
    PIECE_NAMES,
    KNIGHT_OFFSETS,
    KING_OFFSETS,
    BISHOP_DIRS,
    ROOK_DIRS,
    QUEEN_DIRS,
    inBounds,
    formatTime,
    shuffle,
    doesPieceAttackSquare,
    getPieceControlledSquares,
    getDangerSet
  };
})();
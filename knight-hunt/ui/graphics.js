(() => {
  "use strict";

  const KH = (window.KnightHunt = window.KnightHunt || {});

  const BOARD_STYLES = {
    classic: { id: "classic", name: "Classic Green", light: "#eeeed2", dark: "#769656" },
    wood:    { id: "wood",    name: "Walnut Wood",   light: "#edd6b0", dark: "#b88762" },
    slate:   { id: "slate",   name: "Slate Blue",    light: "#dee3e6", dark: "#73899e" },
    obsidian:{ id: "obsidian",name: "Obsidian",      light: "#6d7885", dark: "#3a424d" }
  };

  const PIECE_STYLES = {
    classic: {
      id: "classic",
      name: "Classic",
      white: { fill: "#ffffff", stroke: "#1b1f1c", detail: "#1b1f1c" },
      black: { fill: "#1f2421", stroke: "#000000", detail: "#eef3ef", kingStroke: "#f0c44d" }
    },
    ivory: {
      id: "ivory",
      name: "Ivory & Ebony",
      white: { fill: "#f7eed7", stroke: "#4a3525", detail: "#4a3525" },
      black: { fill: "#2a1d17", stroke: "#120c09", detail: "#e0b85c", kingStroke: "#f0c44d" }
    },
    neon: {
      id: "neon",
      name: "Neon",
      white: { fill: "#38bdf8", stroke: "#082f49", detail: "#082f49" },
      black: { fill: "#f43f5e", stroke: "#310812", detail: "#ffe4e6", kingStroke: "#fde047" }
    },
    minimal: {
      id: "minimal",
      name: "Minimal",
      white: { fill: "#f8fafc", stroke: "#18181b", detail: "#18181b" },
      black: { fill: "#18181b", stroke: "#09090b", detail: "#f8fafc", kingStroke: "#f0c44d" }
    }
  };

  function applyBoardStyle(styleId) {
    const theme = BOARD_STYLES[styleId] || BOARD_STYLES.classic;
    document.documentElement.style.setProperty("--light-sq", theme.light);
    document.documentElement.style.setProperty("--dark-sq", theme.dark);
  }

  function renderMinimalSvg(pieceKey, pal) {
    const side = pieceKey[0];
    const type = pieceKey[1];
    const p = side === "W" ? pal.white : pal.black;
    const stroke = side === "B" && type === "K" ? p.kingStroke : p.stroke;

    switch (type) {
      case "P":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">
            <circle cx="22.5" cy="14" r="5.5"/>
            <path d="M13 38h19l-3.5-15h-12z"/>
          </g>
        </svg>`;
      case "N":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">
            <path d="M13 38h21V24c0-8-5-14-12-16l-2 3-5 1-4 8 5 3 4-2c-1 5-7 7-7 17z"/>
            <circle cx="17.5" cy="17" r="1.4" fill="${p.detail}" stroke="none"/>
          </g>
        </svg>`;
      case "B":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">
            <circle cx="22.5" cy="8.5" r="2.5"/>
            <path d="M22.5 11.5c-6 5-7.5 12-4.5 18.5h9c3-6.5 1.5-13.5-4.5-18.5z"/>
            <rect x="13" y="33" width="19" height="5" rx="2"/>
          </g>
        </svg>`;
      case "R":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">
            <path d="M11 10h5v4h4v-4h5v4h4v-4h5v8H11z"/>
            <rect x="14" y="18" width="17" height="14"/>
            <rect x="11" y="32" width="23" height="6" rx="1.5"/>
          </g>
        </svg>`;
      case "Q":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">
            <path d="M8 15l7 11 7.5-14L30 26l7-11-3 18H11z"/>
            <rect x="11" y="33" width="23" height="5" rx="1.5"/>
            <circle cx="8" cy="13" r="2"/><circle cx="22.5" cy="10" r="2"/><circle cx="37" cy="13" r="2"/>
          </g>
        </svg>`;
      case "K":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">
            <path d="M22.5 7v8M18.5 10.5h8" stroke="${stroke}" stroke-linecap="round"/>
            <path d="M12 20c0-4 5-6 10.5-2 5.5-4 10.5-2 10.5 2 0 5-3.5 11-3.5 11h-14S12 25 12 20z"/>
            <rect x="12" y="33" width="21" height="5" rx="1.5"/>
          </g>
        </svg>`;
      default:
        return "";
    }
  }

  function renderStauntonSvg(pieceKey, pal) {
    const side = pieceKey[0];
    const type = pieceKey[1];
    const p = side === "W" ? pal.white : pal.black;
    const stroke = side === "B" && type === "K" ? p.kingStroke : p.stroke;

    switch (type) {
      case "N":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/>
            <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/>
            <circle cx="15" cy="15.5" r="1.25" fill="${p.detail}" stroke="none"/>
          </g>
        </svg>`;
      case "P":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03C15.41 27.09 11 31.58 11 39.5H34c0-7.92-4.41-12.41-7.41-13.47C28.06 24.84 29 23.03 29 21c0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="${p.fill}" stroke="${stroke}" stroke-width="1.6"/>
        </svg>`;
      case "B":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/>
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>
            <circle cx="22.5" cy="8" r="2.5"/>
            <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke="${p.detail}"/>
          </g>
        </svg>`;
      case "R":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z"/>
            <path d="M14 29.5v-13h17v13H14z"/>
            <path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z"/>
          </g>
        </svg>`;
      case "Q":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="6" cy="12" r="2"/><circle cx="14" cy="9" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="31" cy="9" r="2"/><circle cx="39" cy="12" r="2"/>
            <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5-7.5 11-3.5-14.5-4 13.5-3-13.5-3.5 14.5-7.5-11L9 26z"/>
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>
          </g>
        </svg>`;
      case "K":
        return `<svg viewBox="0 0 45 45" width="100%" height="100%">
          <g fill="${p.fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22.5 11.63V6M20 8h5" stroke="${stroke}"/>
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>
            <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4v3.5-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10.5 5 10.5v7z"/>
          </g>
        </svg>`;
      default:
        return "";
    }
  }

  function getPieceSvg(pieceKey, styleId) {
    const pal = PIECE_STYLES[styleId] || PIECE_STYLES.classic;
    if (pal.id === "minimal") return renderMinimalSvg(pieceKey, pal);
    return renderStauntonSvg(pieceKey, pal);
  }

  KH.graphics = {
    BOARD_STYLES,
    PIECE_STYLES,
    applyBoardStyle,
    getPieceSvg
  };
})();
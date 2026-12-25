(() => {
  "use strict";

  const { modes } = window.KnightHunt;

  modes.register({
    id: "vanguard",
    name: "Vanguard",
    footerHint: "Vanguard mode (in development)",
    readyStatus: "Vanguard mode coming soon! Switch to Hunt in the mode menu to play.",
    createInitialState() {
      return {
        friendly: [],
        enemies: [],
        gameOver: false
      };
    },
    prepareLaunch() {
      return {
        immediate: true,
        statusText: "Vanguard mode coming soon! Switch to Hunt in the mode menu to play."
      };
    },
    getLegalMoves() {
      return [];
    },
    executeMove() {},
    getDangerSet() {
      return new Set();
    },
    getPoolDisplay() {
      return { visible: false, items: [] };
    },
    getBadgeInfo(_st, practiceMode) {
      return practiceMode
        ? { text: "Practice", tone: "practice" }
        : { text: "Vanguard", tone: "" };
    },
    getStatsDisplay(_st, _sec, practiceMode) {
      return {
        scoreText: "0",
        effText: practiceMode ? "—" : "0.0",
        capturesText: "0",
        knightsText: "0",
        multText: "Score ×1",
        multPenalized: false
      };
    }
  });
})();
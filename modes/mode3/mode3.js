(() => {
  "use strict";

  const { modes } = window.KnightHunt;

  modes.register({
    id: "mode3",
    name: "Mode 3",
    footerHint: "Mode 3 (in development)",
    readyStatus: "Mode 3 coming soon! Switch to Hunt in the mode menu to play.",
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
        statusText: "Mode 3 coming soon! Switch to Hunt in the mode menu to play."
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
        : { text: "Mode 3", tone: "" };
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
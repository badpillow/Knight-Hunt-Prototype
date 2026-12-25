(() => {
  "use strict";

  const KH = (window.KnightHunt = window.KnightHunt || {});

  const modeOrder = [];
  const modeMap = new Map();

  function register(modeDef) {
    if (!modeDef || !modeDef.id) return;
    if (!modeMap.has(modeDef.id)) {
      modeOrder.push(modeDef.id);
    }
    modeMap.set(modeDef.id, modeDef);
  }

  function get(id) {
    return modeMap.get(id) || null;
  }

  function getAll() {
    return modeOrder.map(id => modeMap.get(id));
  }

  KH.modes = {
    register,
    get,
    getAll
  };
})();
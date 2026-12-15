// Сохранения игрока и таблица рекордов (готово к подключению онлайн-бэкенда)
window.StorageAPI = (() => {
  const KEY = 'dead_zone_survivors_v1';

  const DEFAULT_DATA = {
    playerName: 'Выживший',
    gold: 250,
    unlockedEchelon: 1,
    meta: {
      hp: 0, regen: 0, dmg: 0, speed: 0, cd: 0, pickup: 0, proj: 0, aegis: 0, rerolls: 0
    },
    leaderboard: [
      { name: 'Макс_Про', hero: '🔫', echelon: 3, score: 185400 },
      { name: 'Лена_Лук', hero: '🏹', echelon: 2, score: 124900 },
      { name: 'Гром99', hero: '🔨', echelon: 1, score: 86200 }
    ]
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        meta: { ...DEFAULT_DATA.meta, ...(parsed.meta || {}) },
        leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard : structuredClone(DEFAULT_DATA.leaderboard)
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }

  let state = load();

  return {
    get() { return state; },
    setPlayerName(name) {
      state.playerName = (name || '').trim().slice(0, 16) || 'Выживший';
      save(state);
    },
    addGold(amount) {
      state.gold = Math.max(0, Math.floor(state.gold + amount));
      save(state);
    },
    spendGold(amount) {
      if (state.gold < amount) return false;
      state.gold -= amount;
      save(state);
      return true;
    },
    buyMeta(id, cost) {
      if (!this.spendGold(cost)) return false;
      state.meta[id] = (state.meta[id] || 0) + 1;
      save(state);
      return true;
    },
    unlockEchelon(num) {
      if (num > state.unlockedEchelon) {
        state.unlockedEchelon = Math.min(6, num);
        save(state);
      }
    },
    addScore(entry) {
      state.leaderboard.push(entry);
      state.leaderboard.sort((a, b) => b.score - a.score);
      state.leaderboard = state.leaderboard.slice(0, 12);
      save(state);
    }
  };
})();

// Мягкий встроенный синтезатор звуков на Web Audio API (без внешних файлов)
window.SoundFX = (() => {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, endFreq, dur, type = 'sine', gainVal = 0.08) {
    const c = ensureCtx();
    if (!c) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), c.currentTime + dur);
    }
    g.gain.setValueAtTime(gainVal, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + dur);
  }

  return {
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
    click() { tone(520, 680, 0.06, 'triangle', 0.06); },
    shoot() { tone(360, 140, 0.07, 'triangle', 0.045); },
    bow() { tone(440, 260, 0.08, 'sine', 0.05); },
    hammer() { tone(130, 55, 0.14, 'sawtooth', 0.06); },
    hit() { tone(190, 90, 0.05, 'triangle', 0.03); },
    xp() { tone(660, 880, 0.06, 'sine', 0.035); },
    coin() { tone(920, 1320, 0.09, 'sine', 0.05); },
    heal() { tone(480, 760, 0.16, 'sine', 0.07); },
    magnet() { tone(340, 960, 0.25, 'triangle', 0.07); },
    levelUp() {
      tone(440, 440, 0.12, 'triangle', 0.08);
      setTimeout(() => tone(554, 554, 0.12, 'triangle', 0.08), 80);
      setTimeout(() => tone(659, 659, 0.2, 'triangle', 0.09), 160);
    },
    hurt() { tone(160, 75, 0.14, 'sawtooth', 0.07); },
    bossAlert() {
      tone(180, 120, 0.28, 'sawtooth', 0.08);
      setTimeout(() => tone(150, 95, 0.35, 'sawtooth', 0.08), 220);
    },
    victory() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, f, 0.22, 'triangle', 0.08), i * 110);
      });
    }
  };
})();

// Высококачественный 2D-рендерер арены, персонажей, зомби, боссов и эффектов (0 эмодзи)
window.GameRenderer = (() => {
  let tilePatternNormal = null;
  let tilePatternBoss = null;

  function createTilePattern(ctx, isBoss) {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 160;
    const g = c.getContext('2d');

    g.fillStyle = isBoss ? '#332934' : '#4a3e38';
    g.fillRect(0, 0, 160, 160);

    // Плиты с лёгкой вариацией оттенка
    const tones = isBoss
      ? ['#382d3a', '#312733', '#3d303f', '#2e2430']
      : ['#52453e', '#483c36', '#574941', '#443832'];

    for (let gx = 0; gx < 2; gx++) {
      for (let gy = 0; gy < 2; gy++) {
        g.fillStyle = tones[(gx * 2 + gy) % tones.length];
        g.fillRect(gx * 80 + 2, gy * 80 + 2, 76, 76);
        // Лёгкий верхний блик плиты
        g.fillStyle = 'rgba(255, 228, 185, 0.05)';
        g.fillRect(gx * 80 + 2, gy * 80 + 2, 76, 3);
        // Тёмный шов
        g.strokeStyle = 'rgba(18, 13, 12, 0.35)';
        g.lineWidth = 2;
        g.strokeRect(gx * 80 + 1, gy * 80 + 1, 78, 78);
      }
    }
    // Декоративная крошка/трещинки
    g.fillStyle = 'rgba(255, 215, 165, 0.04)';
    for (let i = 0; i < 36; i++) {
      g.fillRect((i * 47) % 156, (i * 73) % 156, 3, 2);
    }
    return ctx.createPattern(c, 'repeat');
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function drawHero(ctx, G) {
    const p = G.player;
    const walk = Math.hypot(p.vx, p.vy) > 5 ? Math.sin(G.time * 13) * 3.5 : 0;
    const flash = p.invuln > 0 && Math.floor(G.time * 20) % 2 === 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Мягкая тень на земле
    ctx.fillStyle = 'rgba(12, 8, 8, 0.42)';
    ctx.beginPath(); ctx.ellipse(2, 16, 18, 9, 0, 0, Math.PI * 2); ctx.fill();

    // Кольцо под ногами героя (как в топ-даун экшенах)
    ctx.strokeStyle = G.hero.color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 14, 20, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.rotate(p.facing);

    // Ноги (анимация шага)
    ctx.fillStyle = '#242228';
    ctx.beginPath(); ctx.ellipse(walk, -7, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-walk, 7, 6, 4, 0, 0, Math.PI * 2); ctx.fill();

    // Торс / куртка
    const isBig = G.hero.id === 'bruiser';
    ctx.fillStyle = flash ? '#ffffff' : G.hero.coatColor;
    ctx.beginPath();
    ctx.ellipse(-1, 0, isBig ? 14 : 11, isBig ? 18 : 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Оружие и руки
    if (G.hero.id === 'archer') {
      // Лук
      ctx.strokeStyle = '#9be8b4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(8, 0, 16, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#e6f5ec';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(15, -14); ctx.lineTo(15, 14);
      ctx.stroke();
      // Стрела
      ctx.strokeStyle = '#f5d27a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(26, 0); ctx.stroke();
    } else if (G.hero.id === 'gunner') {
      // Руки вперёд + пистолет
      ctx.fillStyle = '#e8c4a6';
      ctx.beginPath(); ctx.arc(12, 4, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#303846';
      ctx.fillRect(12, 1, 15, 5);
      ctx.fillStyle = '#7db7f0';
      ctx.fillRect(14, 2, 10, 2);
    } else {
      // Силач: тяжёлая кувалда
      ctx.strokeStyle = '#b57a4a';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(4, 12); ctx.lineTo(24, -10); ctx.stroke();
      ctx.save();
      ctx.translate(24, -10);
      ctx.rotate(-0.7);
      ctx.fillStyle = '#5c6470';
      ctx.fillRect(-7, -10, 14, 20);
      ctx.strokeStyle = '#e8945a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-7, -10, 14, 20);
      ctx.restore();
    }

    // Голова и волосы
    ctx.fillStyle = flash ? '#ffffff' : '#f0cbb0';
    ctx.beginPath(); ctx.arc(0, 0, isBig ? 10 : 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = G.hero.id === 'archer' ? '#4a2e22' : G.hero.id === 'gunner' ? '#262329' : '#3a2b24';
    ctx.beginPath(); ctx.arc(-2.5, 0, isBig ? 9.5 : 8, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();

    ctx.restore();

    // Полоска HP над героем
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(p.x - 24, p.y - 32, 48, 5);
    ctx.fillStyle = '#6ad17e';
    ctx.fillRect(p.x - 24, p.y - 32, 48 * clamp(p.hp / p.maxHp, 0, 1), 5);
  }

  function drawZombie(ctx, e, p, time) {
    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    const wobble = Math.sin(time * 9 + e.x * 0.05) * 0.16;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Тень
    ctx.fillStyle = 'rgba(10, 8, 8, 0.36)';
    ctx.beginPath(); ctx.ellipse(2, e.r * 0.72, e.r * 0.95, e.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();

    if (e.type === 'miniboss') {
      ctx.rotate(e.style === 'spin' ? e.spinAngle : ang);
      // Аура мини-босса
      ctx.strokeStyle = 'rgba(242, 200, 121, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, e.r + 6, 0, Math.PI * 2); ctx.stroke();

      // Тело мини-босса
      const grad = ctx.createRadialGradient(-6, -6, 4, 0, 0, e.r);
      grad.addColorStop(0, '#ff8e7a');
      grad.addColorStop(0.5, e.color);
      grad.addColorStop(1, '#261414');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, Math.PI * 2); ctx.fill();

      // Шипы / бронепластины
      ctx.fillStyle = e.style === 'spin' ? '#4a1212' : '#96a89c';
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (e.r - 2), Math.sin(a) * (e.r - 2), 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Светящиеся глаза
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.arc(10, -8, 4, 0, Math.PI * 2); ctx.arc(10, 8, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Полоска HP мини-босса
      const bw = 58;
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 14, bw, 6);
      ctx.fillStyle = '#e85d54'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 14, bw * clamp(e.hp / e.maxHp, 0, 1), 6);
      return;
    }

    ctx.rotate(ang + wobble);

    // Вытянутые руки зомби
    ctx.strokeStyle = e.stun > 0 ? '#9cd8ff' : '#7b9972';
    ctx.lineWidth = e.type === 'brute' ? 6 : 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -e.r * 0.65); ctx.lineTo(e.r + 7, -e.r * 0.45);
    ctx.moveTo(2, e.r * 0.65); ctx.lineTo(e.r + 7, e.r * 0.45);
    ctx.stroke();

    // Плечи / рваная одежда
    ctx.fillStyle = e.stun > 0 ? '#7bbce0' : (e.type === 'brute' ? '#3d4740' : e.type === 'runner' ? '#5c4b3c' : '#4a4a52');
    ctx.beginPath(); ctx.ellipse(-2, 0, e.r * 0.72, e.r * 0.95, 0, 0, Math.PI * 2); ctx.fill();

    // Голова зомби
    ctx.fillStyle = e.stun > 0 ? '#b8e6ff' : e.color;
    ctx.beginPath(); ctx.arc(2, 0, e.r * 0.56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Светящиеся глаза у плевунов и толстяков
    if (e.type === 'spitter' || e.type === 'brute') {
      ctx.fillStyle = e.type === 'spitter' ? '#c8ff5c' : '#ff7b5c';
      ctx.beginPath();
      ctx.arc(e.r * 0.45, -3, 2, 0, Math.PI * 2);
      ctx.arc(e.r * 0.45, 3, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBoss(ctx, b, p, time) {
    const ang = Math.atan2(p.y - b.y, p.x - b.x);
    ctx.save();
    ctx.translate(b.x, b.y);

    // Огненная аура шторма или тёмная аура
    const pulse = Math.sin(time * 8) * 5;
    ctx.fillStyle = b.stormPhase > 0 ? 'rgba(255, 118, 66, 0.32)' : 'rgba(130, 28, 28, 0.28)';
    ctx.beginPath(); ctx.arc(0, 0, b.r + 16 + pulse, 0, Math.PI * 2); ctx.fill();

    ctx.rotate(b.stormPhase > 0 ? time * 5 : ang);

    // Мощные плечи Тирана
    ctx.fillStyle = '#3b181b';
    ctx.beginPath(); ctx.ellipse(-4, 0, b.r * 0.85, b.r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e5b869'; ctx.lineWidth = 3; ctx.stroke();

    // Когтистые руки
    ctx.strokeStyle = '#732626';
    ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, -b.r * 0.7); ctx.lineTo(b.r + 14, -b.r * 0.4);
    ctx.moveTo(6, b.r * 0.7); ctx.lineTo(b.r + 14, b.r * 0.4);
    ctx.stroke();

    // Голова и рога
    ctx.fillStyle = b.stormPhase > 0 ? '#ff7d54' : '#7a2323';
    ctx.beginPath(); ctx.arc(4, 0, b.r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.arc(16, -9, 4.5, 0, Math.PI * 2); ctx.arc(16, 9, 4.5, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  function drawPickup(ctx, pk, time) {
    ctx.save();
    ctx.translate(pk.x, pk.y);

    if (pk.type === 'xp') {
      // Светящийся гранёный кристалл опыта
      ctx.fillStyle = 'rgba(92, 184, 255, 0.28)';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#66c2ff';
      ctx.beginPath();
      ctx.moveTo(0, -7); ctx.lineTo(5, 0); ctx.lineTo(0, 7); ctx.lineTo(-5, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d9f2ff';
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(2, 0); ctx.lineTo(0, 2); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill();
    } else if (pk.type === 'gold') {
      ctx.fillStyle = '#f2c45a';
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff2bd'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (pk.type === 'food') {
      // Аптечка / еда для HP
      ctx.fillStyle = 'rgba(110, 224, 130, 0.25)';
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9534f';
      ctx.fillRect(-10, -8, 20, 16);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(-10, -8, 20, 16);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-2, -5, 4, 10);
      ctx.fillRect(-5, -2, 10, 4);
    } else if (pk.type === 'magnet' || pk.type === 'chest' || pk.type === 'case') {
      const bob = Math.sin(time * 5) * 3;
      const glow = pk.type === 'case' ? 'rgba(103, 196, 255, 0.32)' : 'rgba(242, 200, 121, 0.28)';
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();

      if (pk.type === 'magnet') {
        ctx.strokeStyle = '#e0524c'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, bob, 10, Math.PI, 0, false); ctx.stroke();
        ctx.fillStyle = '#dce4f0';
        ctx.fillRect(-13, bob, 6, 7); ctx.fillRect(7, bob, 6, 7);
      } else if (pk.type === 'chest') {
        ctx.fillStyle = '#8c5d32';
        ctx.fillRect(-14, -10 + bob, 28, 20);
        ctx.strokeStyle = '#f2c879'; ctx.lineWidth = 2.5;
        ctx.strokeRect(-14, -10 + bob, 28, 20);
        ctx.fillStyle = '#f2c879';
        ctx.fillRect(-3, -2 + bob, 6, 6);
      } else {
        ctx.fillStyle = '#264d80';
        ctx.fillRect(-15, -11 + bob, 30, 22);
        ctx.strokeStyle = '#7cc8ff'; ctx.lineWidth = 2.5;
        ctx.strokeRect(-15, -11 + bob, 30, 22);
        ctx.fillStyle = '#a8e6ff';
        ctx.beginPath(); ctx.moveTo(0, -6 + bob); ctx.lineTo(5, bob); ctx.lineTo(0, 6 + bob); ctx.lineTo(-5, bob); ctx.closePath(); ctx.fill();
      }

      // Яркий ! над важным лутом
      ctx.fillStyle = '#ffe066';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -24 + bob);
    }

    ctx.restore();
  }

  function renderWorld(ctx, canvas, G, getSkillParams) {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!G) return;

    if (!tilePatternNormal) tilePatternNormal = createTilePattern(ctx, false);
    if (!tilePatternBoss) tilePatternBoss = createTilePattern(ctx, true);

    const p = G.player;
    const sx = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 2 : 0;
    const sy = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 2 : 0;
    const camX = p.x - w / 2 + sx;
    const camY = p.y - h / 2 + sy;

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. Текстурированная плитка арены
    ctx.fillStyle = G.inBossArena ? tilePatternBoss : tilePatternNormal;
    ctx.fillRect(0, 0, G.arena.size, G.arena.size);

    // Центральный проспект с ковровым/дорожным бордюром
    if (!G.inBossArena) {
      const c = G.arena.size / 2;
      ctx.fillStyle = 'rgba(130, 64, 54, 0.34)';
      ctx.fillRect(c - 105, 36, 210, G.arena.size - 72);
      ctx.fillRect(36, c - 105, G.arena.size - 72, 210);
      ctx.strokeStyle = 'rgba(229, 184, 105, 0.38)';
      ctx.lineWidth = 3;
      ctx.strokeRect(c - 105, 36, 210, G.arena.size - 72);
      ctx.strokeRect(36, c - 105, G.arena.size - 72, 210);
    }

    // Граница арены
    ctx.strokeStyle = '#d9a966';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, G.arena.size - 10, G.arena.size - 10);

    // Клумбы с зеленью и кустами
    G.arena.beds.forEach(b => {
      ctx.fillStyle = '#3f4f34';
      ctx.beginPath(); ctx.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 16); ctx.fill();
      ctx.strokeStyle = '#9c8a72'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#536e42';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.arc(b.x + k * 34, b.y, 15, 0, Math.PI * 2); ctx.fill();
      }
    });

    // Круги призыва мини-боссов
    G.minibossTriggers.forEach(mb => {
      if (mb.circle && !mb.summoned) {
        const c = mb.circle;
        ctx.save();
        ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(242, 200, 121, 0.14)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = '#f2c879'; ctx.stroke();
        if (c.charge > 0) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * c.charge) / c.need);
          ctx.lineWidth = 7; ctx.strokeStyle = '#75e894'; ctx.stroke();
        }
        ctx.restore();
      }
    });

    // Зоны (огонь, ударные волны, молнии)
    G.zones.forEach(z => {
      const a = clamp(z.life / z.maxLife, 0, 1);
      if (z.type === 'fire') {
        const grad = ctx.createRadialGradient(z.x, z.y, 6, z.x, z.y, z.r);
        grad.addColorStop(0, `rgba(255, 215, 95, ${0.48 * a})`);
        grad.addColorStop(0.55, `rgba(235, 105, 42, ${0.38 * a})`);
        grad.addColorStop(1, 'rgba(235, 80, 30, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.fill();
      } else if (z.type === 'shock' || z.type === 'boom') {
        ctx.strokeStyle = z.color || '#ff9f5a';
        ctx.globalAlpha = a; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (1.15 - a * 0.25), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (z.type === 'chain') {
        ctx.strokeStyle = `rgba(145, 228, 255, ${a})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        z.pts.forEach((pt, i) => i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
      }
    });

    // Авиаудары
    G.meteors.forEach(m => {
      const pct = 1 - m.timer / m.maxTimer;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(224, 75, 60, 0.18)'; ctx.fill();
      ctx.strokeStyle = '#ff6b5c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * pct, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 110, 80, 0.35)'; ctx.fill();
    });

    // Деревянные ящики с досками
    G.arena.crates.forEach(c => {
      ctx.fillStyle = 'rgba(10,8,8,0.34)';
      ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + 10, c.r, c.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9e7448';
      ctx.fillRect(c.x - 16, c.y - 16, 32, 32);
      ctx.strokeStyle = '#5c3f22'; ctx.lineWidth = 2.5;
      ctx.strokeRect(c.x - 16, c.y - 16, 32, 32);
      ctx.beginPath();
      ctx.moveTo(c.x - 16, c.y - 16); ctx.lineTo(c.x + 16, c.y + 16);
      ctx.moveTo(c.x + 16, c.y - 16); ctx.lineTo(c.x - 16, c.y + 16);
      ctx.stroke();
    });

    // Лут
    G.pickups.forEach(pk => drawPickup(ctx, pk, G.time));

    // Зомби и босс
    G.enemies.forEach(e => drawZombie(ctx, e, p, G.time));
    if (G.boss) drawBoss(ctx, G.boss, p, G.time);

    // Вращающиеся стальные мачете
    const mach = G.skills.find(s => s.id === 'machete');
    if (mach) {
      const prm = getSkillParams(mach);
      for (let i = 0; i < prm.count; i++) {
        const ang = p.macheteAngle + (Math.PI * 2 * i) / prm.count;
        const mx = p.x + Math.cos(ang) * prm.radius;
        const my = p.y + Math.sin(ang) * prm.radius;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = '#dce6f2';
        ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(14, -4); ctx.lineTo(18, 0); ctx.lineTo(10, 4); ctx.lineTo(-14, 3); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // Боевой квадрокоптер-дрон
    if (G.skills.some(s => s.id === 'drone')) {
      const dx = p.x + Math.cos(p.droneAngle) * 58;
      const dy = p.y + Math.sin(p.droneAngle) * 58;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.strokeStyle = '#9eb2c7'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(10, 10); ctx.moveTo(10, -10); ctx.lineTo(-10, 10); ctx.stroke();
      ctx.strokeStyle = 'rgba(120, 213, 255, 0.8)';
      [[-10,-10],[10,-10],[-10,10],[10,10]].forEach(([rx,ry]) => { ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.stroke(); });
      ctx.fillStyle = '#4f8bd6'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Герой
    drawHero(ctx, G);

    // Снаряды со шлейфами
    G.projectiles.forEach(pr => {
      const ang = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.r * 0.85;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(4, 0, pr.r * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    G.enemyProjectiles.forEach(ep => {
      ctx.fillStyle = 'rgba(255, 120, 70, 0.35)';
      ctx.beginPath(); ctx.arc(ep.x, ep.y, ep.r + 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ep.color;
      ctx.beginPath(); ctx.arc(ep.x, ep.y, ep.r, 0, Math.PI * 2); ctx.fill();
    });

    // Объёмные фонарные столбы (плавно прозрачные, когда герой за ними!)
    G.arena.pillars.forEach(pil => {
      ctx.save();
      ctx.globalAlpha = pil.alpha;
      ctx.fillStyle = 'rgba(18, 12, 10, 0.32)';
      ctx.beginPath();
      ctx.moveTo(pil.x - pil.r * 0.7, pil.y);
      ctx.lineTo(pil.x + pil.r * 0.7, pil.y);
      ctx.lineTo(pil.x + 130, pil.y - 28);
      ctx.lineTo(pil.x + 95, pil.y - 60);
      ctx.closePath(); ctx.fill();

      const grad = ctx.createLinearGradient(pil.x - pil.r, pil.y, pil.x + pil.r, pil.y);
      grad.addColorStop(0, '#665850');
      grad.addColorStop(0.45, '#a89688');
      grad.addColorStop(1, '#4d423c');
      ctx.fillStyle = grad;
      ctx.fillRect(pil.x - pil.r * 0.72, pil.y - pil.h, pil.r * 1.44, pil.h);
      ctx.beginPath(); ctx.arc(pil.x, pil.y, pil.r, 0, Math.PI * 2); ctx.fill();

      // Тёплый фонарь сверху
      const lamp = ctx.createRadialGradient(pil.x, pil.y - pil.h, 4, pil.x, pil.y - pil.h, 64);
      lamp.addColorStop(0, 'rgba(255, 232, 165, 0.55)');
      lamp.addColorStop(0.5, 'rgba(255, 198, 110, 0.16)');
      lamp.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = lamp;
      ctx.beginPath(); ctx.arc(pil.x, pil.y - pil.h, 64, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#fff0bf';
      ctx.beginPath(); ctx.arc(pil.x, pil.y - pil.h, 10, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    // Всплывающие цифры урона
    G.floats.forEach(f => {
      ctx.globalAlpha = clamp(f.life / 0.55, 0, 1);
      ctx.font = `bold ${f.size}px 'Segoe UI', sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;

    ctx.restore();

    // Жёлтые стрелки-подсказки у края экрана
    drawOffscreenArrows(ctx, G, camX, camY, w, h);
  }

  function drawOffscreenArrows(ctx, G, camX, camY, w, h) {
    const targets = [];
    G.pickups.forEach(pk => {
      if (pk.type === 'chest' || pk.type === 'case' || pk.type === 'magnet') targets.push({ x: pk.x, y: pk.y });
    });
    G.minibossTriggers.forEach(mb => {
      if (mb.circle && !mb.summoned) targets.push({ x: mb.circle.x, y: mb.circle.y });
    });
    targets.forEach(t => {
      const sx = t.x - camX, sy = t.y - camY;
      if (sx > 30 && sx < w - 30 && sy > 30 && sy < h - 30) return;
      const ang = Math.atan2(sy - h / 2, sx - w / 2);
      const pad = 54;
      const ex = clamp(w / 2 + Math.cos(ang) * (w / 2 - pad), pad, w - pad);
      const ey = clamp(h / 2 + Math.sin(ang) * (h / 2 - pad), pad, h - pad);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(245, 206, 98, 0.92)';
      ctx.beginPath();
      ctx.moveTo(15, 0); ctx.lineTo(-10, -10); ctx.lineTo(-6, 0); ctx.lineTo(-10, 10);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    });
  }

  return { renderWorld };
})();

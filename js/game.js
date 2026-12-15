// Основной игровой движок DEAD ZONE: SURVIVORS
window.GameEngine = (() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = null;
  const mmCanvas = document.getElementById('minimapCanvas');
  const mmCtx = mmCanvas.getContext('2d');

  const WORLD_SIZE = 2200;
  const BOSS_ARENA_SIZE = 1050;
  const MAX_SKILLS = 6;
  const MAX_ITEMS = 6;

  let rafId = null;
  let lastTime = 0;

  // Ввод
  const keys = {};
  const mouse = { down: false, x: 0, y: 0 };

  // Состояние текущего забега
  let G = null;
  let callbacks = {};

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (G && G.running && !G.paused && e.code === 'Escape') {
      callbacks.onPauseToggle && callbacks.onPauseToggle();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; }
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

  // Поддержка тач-экранов
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches[0]) { mouse.down = true; mouse.x = e.touches[0].clientX; mouse.y = e.touches[0].clientY; }
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches[0]) { mouse.x = e.touches[0].clientX; mouse.y = e.touches[0].clientY; }
  }, { passive: true });
  canvas.addEventListener('touchend', () => { mouse.down = false; });

  function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }

  function buildArena(isBoss) {
    const size = isBoss ? BOSS_ARENA_SIZE : WORLD_SIZE;
    const pillars = [];
    const beds = [];
    const crates = [];

    if (isBoss) {
      const off = 250;
      const c = size / 2;
      [[-off, -off], [off, -off], [-off, off], [off, off]].forEach(([dx, dy]) => {
        pillars.push({ x: c + dx, y: c + dy, r: 28, h: 120, alpha: 1 });
      });
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6;
        crates.push({ x: c + Math.cos(ang) * 380, y: c + Math.sin(ang) * 380, hp: 30, maxHp: 30, r: 20, forceFood: i % 2 === 0 });
      }
    } else {
      // Симметричные фонарные столбы и клумбы на городской площади
      const c = size / 2;
      for (let gx = -2; gx <= 2; gx++) {
        for (let gy = -2; gy <= 2; gy++) {
          if (gx === 0 && gy === 0) continue;
          if ((Math.abs(gx) + Math.abs(gy)) % 2 === 0) {
            pillars.push({ x: c + gx * 360, y: c + gy * 360, r: 24, h: 115, alpha: 1 });
          } else if (Math.abs(gx) <= 1 && Math.abs(gy) <= 1) {
            beds.push({ x: c + gx * 330, y: c + gy * 330, w: 130, h: 48 });
          }
        }
      }
      // Разрушаемые ящики с припасами (аналог кувшинов)
      for (let i = 0; i < 24; i++) {
        const pos = findFreeSpot(size, pillars, 140, c, c, 220);
        crates.push({ x: pos.x, y: pos.y, hp: 25, maxHp: 25, r: 19, forceFood: false });
      }
    }
    return { size, pillars, beds, crates };
  }

  function findFreeSpot(size, pillars, margin, avoidX, avoidY, minAvoid) {
    for (let t = 0; t < 40; t++) {
      const x = rand(margin, size - margin);
      const y = rand(margin, size - margin);
      if (dist(x, y, avoidX, avoidY) < minAvoid) continue;
      if (pillars.some(p => dist(x, y, p.x, p.y) < p.r + 55)) continue;
      return { x, y };
    }
    return { x: size / 2 + 280, y: size / 2 };
  }

  function startRun(heroId, echelonId, cbs) {
    callbacks = cbs || {};
    const hero = window.GAME_DATA.HEROES.find(h => h.id === heroId) || window.GAME_DATA.HEROES[0];
    const echelon = window.GAME_DATA.ECHELONS.find(e => e.id === echelonId) || window.GAME_DATA.ECHELONS[0];
    const meta = window.StorageAPI.get().meta;

    const arena = buildArena(false);
    const cx = arena.size / 2;
    const cy = arena.size / 2;

    const maxHp = Math.round(hero.baseHp + meta.hp * 20);

    G = {
      running: true,
      paused: false,
      ended: false,
      time: 0,
      score: 0,
      goldRun: 0,
      kills: 0,
      hero,
      echelon,
      meta,
      arena,
      inBossArena: false,
      boss: null,
      shake: 0,
      rerolls: 2 + meta.rerolls,
      aegisLeft: meta.aegis,

      player: {
        x: cx, y: cy, r: 18,
        vx: 0, vy: 0, facing: 0,
        hp: maxHp, maxHp,
        regen: hero.baseRegen + meta.regen * 0.4,
        level: 1, xp: 0, xpNeed: 45,
        invuln: 0, slowTimer: 0,
        macheteAngle: 0,
        droneAngle: 0,
        killCounterForLifesteal: 0
      },

      skills: [], // { id, level, cd, evolved, totalDmg, acquiredAt }
      items: [],  // { id, level, acquiredAt }

      enemies: [],
      projectiles: [],
      enemyProjectiles: [],
      zones: [],       // огонь, кислота, взрывы, волны
      pickups: [],     // xp, gold, food, magnet, chest, case
      floats: [],      // всплывающие цифры
      meteors: [],     // авиаудары на 5-6 эшелонах

      spawnTimer: 0.4,
      meteorTimer: 4,
      minibossTriggers: [
        { pct: 0.25, def: window.GAME_DATA.MINIBOSSES[0], spawnedCircle: false, summoned: false, defeated: false, circle: null },
        { pct: 0.52, def: window.GAME_DATA.MINIBOSSES[1], spawnedCircle: false, summoned: false, defeated: false, circle: null },
        { pct: 0.78, def: window.GAME_DATA.MINIBOSSES[2], spawnedCircle: false, summoned: false, defeated: false, circle: null }
      ]
    };

    // Стартовый навык
    addOrUpgradeSkill(hero.startSkill);

    // 1 магнит + 2 сундука с предметами в рандомных местах со старта!
    const magPos = findFreeSpot(arena.size, arena.pillars, 180, cx, cy, 420);
    G.pickups.push({ type: 'magnet', x: magPos.x, y: magPos.y, r: 16 });
    for (let i = 0; i < 2; i++) {
      const chPos = findFreeSpot(arena.size, arena.pillars, 180, cx, cy, 450);
      G.pickups.push({ type: 'chest', x: chPos.x, y: chPos.y, r: 18 });
    }

    callbacks.onDialogue && callbacks.onDialogue('📻', 'РАЦИЯ', 'Держись! Собирай опыт, ищи сундуки на мини-карте и готовься к встрече с Тираном.');
    callbacks.onHudSync && callbacks.onHudSync(G);

    lastTime = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function stopRun() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (G) G.running = false;
  }

  function setPaused(p) {
    if (G) G.paused = p;
  }

  // ===== РАСЧЁТ ХАРАКТЕРИСТИК =====
  function getItemLvl(id) {
    const it = G.items.find(x => x.id === id);
    return it ? it.level : 0;
  }

  function getStats() {
    const m = G.meta;
    const h = G.hero;
    const dmgMult = (1 + m.dmg * 0.08 + getItemLvl('scope') * 0.10);
    const cdMult = Math.max(0.35, h.cdMult * (1 - m.cd * 0.05) * (1 - getItemLvl('energy') * 0.09));
    const speed = h.baseSpeed * (1 + m.speed * 0.06 + getItemLvl('sneakers') * 0.12) * (G.player.slowTimer > 0 ? 0.65 : 1);
    const critChance = Math.min(0.85, h.baseCrit + getItemLvl('scope') * 0.08);
    const armor = Math.min(0.65, h.baseArmor + getItemLvl('vest') * 0.08);
    const bonusProj = h.bonusProj + m.proj + getItemLvl('mag');
    const areaMult = 1 + getItemLvl('bag') * 0.10;
    const pickupRadius = 78 * (1 + m.pickup * 0.18 + getItemLvl('bag') * 0.35);
    const lifesteal = getItemLvl('adrenaline') * 1.5;
    return { dmgMult, cdMult, speed, critChance, armor, bonusProj, areaMult, pickupRadius, lifesteal };
  }

  function getSkillParams(skillObj, nextLvlOffset = 0) {
    const def = window.GAME_DATA.SKILLS[skillObj.id];
    const lvl = skillObj.level + nextLvlOffset;
    const st = getStats();
    let dmg = (def.baseDmg + (lvl - 1) * def.dmgPerLvl) * st.dmgMult;
    let cd = Math.max(0.15, (def.baseCd + (lvl - 1) * def.cdPerLvl) * st.cdMult);
    let count = (def.baseCount || 1) + (def.countAtLvls ? def.countAtLvls.filter(l => lvl >= l).length : 0);
    if (def.tags.includes('proj')) count += st.bonusProj;
    let radius = (def.baseRadius || 0) + (lvl - 1) * (def.radPerLvl || 0);
    if (radius > 0) radius *= st.areaMult;

    if (skillObj.evolved) {
      if (skillObj.id === 'bow') count *= 2;
      if (skillObj.id === 'pistol') count *= 2;
      if (skillObj.id === 'hammer') radius *= 1.5;
      if (skillObj.id === 'molotov') { count += 1; dmg *= 1.9; radius *= 1.25; }
      if (skillObj.id === 'machete') { count += 2; dmg *= 1.45; }
      if (skillObj.id === 'taser') count *= 2;
      if (skillObj.id === 'drone') dmg *= 1.8;
      if (skillObj.id === 'flashbang') { radius *= 1.45; dmg *= 2; }
    }
    return { dmg: Math.round(dmg), cd: Number(cd.toFixed(2)), count, radius: Math.round(radius) };
  }

  function addOrUpgradeSkill(id) {
    const ex = G.skills.find(s => s.id === id);
    if (ex) {
      ex.level++;
    } else if (G.skills.length < MAX_SKILLS) {
      G.skills.push({ id, level: 1, cd: 0.2, evolved: false, totalDmg: 0, acquiredAt: G.time });
    }
    callbacks.onHudSync && callbacks.onHudSync(G);
  }

  function evolveSkill(id) {
    const ex = G.skills.find(s => s.id === id);
    if (ex && !ex.evolved) {
      ex.evolved = true;
      window.SoundFX.levelUp();
      callbacks.onHudSync && callbacks.onHudSync(G);
    }
  }

  function addOrUpgradeItem(id) {
    const ex = G.items.find(it => it.id === id);
    if (ex) {
      ex.level++;
    } else if (G.items.length < MAX_ITEMS) {
      G.items.push({ id, level: 1, acquiredAt: G.time });
    }
    // Пересчёт макс HP и регена при взятии аптечки
    if (id === 'medkit') {
      const bonus = 25;
      G.player.maxHp += bonus;
      G.player.hp = Math.min(G.player.maxHp, G.player.hp + bonus);
      G.player.regen = G.hero.baseRegen + G.meta.regen * 0.4 + getItemLvl('medkit') * 0.8;
    }
    callbacks.onHudSync && callbacks.onHudSync(G);
  }

  // ===== ГЕНЕРАЦИЯ КАРТОЧЕК ВЫБОРА =====
  function getSkillChoices() {
    const pool = [];
    const allIds = Object.keys(window.GAME_DATA.SKILLS);
    allIds.forEach(id => {
      const def = window.GAME_DATA.SKILLS[id];
      const owned = G.skills.find(s => s.id === id);
      if (owned) {
        if (owned.level < def.maxLevel) pool.push({ kind: 'skill', id, owned });
      } else if (G.skills.length < MAX_SKILLS) {
        // Не предлагаем стартовые чужие оружия, если хочется чистоты? Нет, в Терновом троне общие + можно все!
        pool.push({ kind: 'skill', id, owned: null });
      }
    });
    pool.sort(() => Math.random() - 0.5);
    return pool.slice(0, 3);
  }

  function getItemChoices() {
    const pool = [];
    window.GAME_DATA.ITEMS.forEach(def => {
      const owned = G.items.find(it => it.id === def.id);
      if (owned) {
        if (owned.level < def.maxLevel) pool.push({ kind: 'item', id: def.id, owned });
      } else if (G.items.length < MAX_ITEMS) {
        pool.push({ kind: 'item', id: def.id, owned: null });
      }
    });
    pool.sort(() => Math.random() - 0.5);
    return pool.slice(0, 3);
  }

  function getEvoChoices() {
    const pool = G.skills.filter(s => !s.evolved).map(s => ({ kind: 'evo', id: s.id, owned: s }));
    pool.sort(() => Math.random() - 0.5);
    return pool.slice(0, 3);
  }

  // ===== ОСНОВНОЙ ЦИКЛ =====
  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (!G || !G.running) return;
    if (!G.paused && !G.ended) {
      update(dt);
    }
    window.GameRenderer3D.renderWorld(ctx, canvas, G, getSkillParams);
    renderMinimap();
  }

  function update(dt) {
    const p = G.player;
    const st = getStats();
    G.time += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 28);
    if (p.invuln > 0) p.invuln -= dt;
    if (p.slowTimer > 0) p.slowTimer -= dt;

    // Регенерация
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    }

    // Движение игрока
    let mx = 0, my = 0;
    if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) my += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;

    if (mx === 0 && my === 0 && mouse.down) {
      const dx = mouse.x - canvas.width / 2;
      const dy = mouse.y - canvas.height / 2;
      const len = Math.hypot(dx, dy);
      if (len > 14) { mx = dx / len; my = dy / len; }
    } else if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len; my /= len;
    }

    p.vx = mx * st.speed;
    p.vy = my * st.speed;
    p.x = clamp(p.x + p.vx * dt, 36, G.arena.size - 36);
    p.y = clamp(p.y + p.vy * dt, 36, G.arena.size - 36);
    if (mx !== 0 || my !== 0) p.facing = Math.atan2(my, mx);

    // Коллизия со столбами + полупрозрачность, когда герой за столбом!
    G.arena.pillars.forEach(pil => {
      const d = dist(p.x, p.y, pil.x, pil.y);
      const minD = p.r + pil.r;
      if (d < minD && d > 0.01) {
        const push = minD - d;
        p.x += ((p.x - pil.x) / d) * push;
        p.y += ((p.y - pil.y) / d) * push;
      }
      // Если герой выше центра основания столба и рядом по X — делаем столб полупрозрачным
      const behind = Math.abs(p.x - pil.x) < pil.r + 36 && p.y < pil.y + 10 && p.y > pil.y - pil.h - 24;
      const targetAlpha = behind ? 0.35 : 1;
      pil.alpha += (targetAlpha - pil.alpha) * Math.min(1, dt * 10);
    });

    // Переход на финальную арену Тирана
    if (!G.inBossArena && G.time >= G.echelon.durationSec) {
      enterBossArena();
      return;
    }

    // Побочные задания (круги призыва мини-боссов)
    if (!G.inBossArena) {
      const progress = G.time / G.echelon.durationSec;
      G.minibossTriggers.forEach((mb, idx) => {
        if (!mb.spawnedCircle && progress >= mb.pct) {
          mb.spawnedCircle = true;
          const pos = findFreeSpot(G.arena.size, G.arena.pillars, 220, p.x, p.y, 350);
          mb.circle = { x: pos.x, y: pos.y, r: 95, charge: 0, need: 2.5 };
          window.SoundFX.bossAlert();
          callbacks.onDialogue && callbacks.onDialogue(mb.def.icon, 'ПОБОЧНОЕ ЗАДАНИЕ', `На карте появился круг вызова: ${mb.def.name}. Простой в нём, чтобы сразиться за Тактический кейс!`);
          callbacks.onSideQuestUpdate && callbacks.onSideQuestUpdate(G);
        }
        if (mb.circle && !mb.summoned) {
          if (dist(p.x, p.y, mb.circle.x, mb.circle.y) < mb.circle.r) {
            mb.circle.charge += dt;
            if (mb.circle.charge >= mb.circle.need) {
              mb.summoned = true;
              spawnMiniboss(mb, idx);
            }
          } else {
            mb.circle.charge = Math.max(0, mb.circle.charge - dt * 0.5);
          }
        }
      });
    }

    // Спавн обычных зомби
    updateSpawning(dt);

    // Авиаудары (эшелон 5-6)
    if (G.echelon.meteors && !G.inBossArena) {
      G.meteorTimer -= dt;
      if (G.meteorTimer <= 0) {
        G.meteorTimer = rand(3.2, 5.2);
        G.meteors.push({ x: p.x + rand(-220, 220), y: p.y + rand(-220, 220), r: 68, timer: 1.4, maxTimer: 1.4 });
      }
    }
    for (let i = G.meteors.length - 1; i >= 0; i--) {
      const m = G.meteors[i];
      m.timer -= dt;
      if (m.timer <= 0) {
        G.zones.push({ type: 'boom', x: m.x, y: m.y, r: m.r, life: 0.35, maxLife: 0.35 });
        if (dist(p.x, p.y, m.x, m.y) < m.r + p.r) damagePlayer(22 * G.echelon.dmgMult);
        G.meteors.splice(i, 1);
      }
    }

    // Работа способностей
    updateSkills(dt);

    // Снаряды игрока
    updateProjectiles(dt);

    // Снаряды врагов
    updateEnemyProjectiles(dt);

    // Зоны (огонь, кислота, волны)
    updateZones(dt);

    // Враги и босс
    updateEnemies(dt);
    if (G.boss) updateBoss(dt);

    // Подбор лута
    updatePickups(dt, st.pickupRadius);

    // Всплывающие цифры
    for (let i = G.floats.length - 1; i >= 0; i--) {
      const f = G.floats[i];
      f.y -= 34 * dt;
      f.life -= dt;
      if (f.life <= 0) G.floats.splice(i, 1);
    }

    callbacks.onHudTick && callbacks.onHudTick(G);
  }

  function enterBossArena() {
    G.inBossArena = true;
    G.arena = buildArena(true);
    G.enemies = [];
    G.projectiles = [];
    G.enemyProjectiles = [];
    G.zones = [];
    G.pickups = [];
    G.meteors = [];

    const c = G.arena.size / 2;
    G.player.x = c;
    G.player.y = c + 260;

    const bossHp = Math.round(7200 * G.echelon.hpMult);
    G.boss = {
      name: 'ТИРАН',
      x: c, y: c - 220, r: 44,
      hp: bossHp, maxHp: bossHp,
      speed: 108 * G.echelon.spdMult,
      dmg: 28 * G.echelon.dmgMult,
      attackCd: 2.2,
      summonCd: 7,
      stormPhase: 0, // 0 = нет, >0 = активный шторм
      stormAngle: 0,
      stormShotCd: 0,
      thresholds: [0.7, 0.35],
      triggeredThresholds: []
    };

    window.SoundFX.bossAlert();
    callbacks.onDialogue && callbacks.onDialogue('📻', 'РАЦИЯ', 'Это Тиран! Прячься за колоннами, когда он начнёт шторм снарядов!');
    callbacks.onBossStart && callbacks.onBossStart(G);
  }

  function spawnMiniboss(mb, idx) {
    const d = mb.def;
    G.enemies.push({
      x: mb.circle.x, y: mb.circle.y,
      r: d.radius,
      hp: Math.round(d.hp * G.echelon.hpMult),
      maxHp: Math.round(d.hp * G.echelon.hpMult),
      speed: d.speed * G.echelon.spdMult,
      dmg: d.dmg * G.echelon.dmgMult,
      color: d.color,
      type: 'miniboss',
      mbIdx: idx,
      style: d.style,
      icon: d.icon,
      spinAngle: 0,
      actionCd: 2.5,
      slow: 0,
      stun: 0
    });
    window.SoundFX.bossAlert();
  }

  function updateSpawning(dt) {
    if (G.inBossArena) return;
    const progress = G.time / G.echelon.durationSec;
    G.spawnTimer -= dt;
    if (G.spawnTimer > 0) return;

    const maxEnemies = Math.min(115, Math.floor((28 + progress * 70) * G.echelon.spawnMult));
    if (G.enemies.length >= maxEnemies) { G.spawnTimer = 0.3; return; }

    const batch = 2 + Math.floor(progress * 4 * G.echelon.spawnMult);
    G.spawnTimer = Math.max(0.35, 1.35 - progress * 0.75);

    for (let i = 0; i < batch; i++) {
      const ang = rand(0, Math.PI * 2);
      const distSpawn = Math.max(canvas.width, canvas.height) * 0.58 + rand(40, 120);
      const x = clamp(G.player.x + Math.cos(ang) * distSpawn, 40, G.arena.size - 40);
      const y = clamp(G.player.y + Math.sin(ang) * distSpawn, 40, G.arena.size - 40);

      let type = 'walker';
      const r = Math.random();
      if (progress > 0.2 && r < 0.22) type = 'runner';
      else if (progress > 0.4 && r < 0.34) type = 'brute';
      else if (progress > 0.55 && r < 0.42) type = 'spitter';

      const scaleHp = (1 + progress * 2.4) * G.echelon.hpMult;
      const defs = {
        walker:  { r: 15, hp: 32,  speed: 78,  dmg: 9,  color: '#6e8c68' },
        runner:  { r: 13, hp: 22,  speed: 138, dmg: 8,  color: '#9eb35b' },
        brute:   { r: 22, hp: 95,  speed: 58,  dmg: 16, color: '#5b6959' },
        spitter: { r: 15, hp: 42,  speed: 72,  dmg: 11, color: '#78b85a' }
      };
      const d = defs[type];
      G.enemies.push({
        x, y, r: d.r,
        hp: Math.round(d.hp * scaleHp),
        maxHp: Math.round(d.hp * scaleHp),
        speed: d.speed * G.echelon.spdMult,
        dmg: d.dmg * G.echelon.dmgMult,
        color: d.color,
        type,
        actionCd: rand(1.5, 3.2),
        slow: 0,
        stun: 0
      });
    }
  }

  // ===== НАВЫКИ =====
  function findNearestTarget(x, y, maxDist = 750) {
    let best = null, bestD = maxDist;
    const list = G.boss ? [...G.enemies, G.boss] : G.enemies;
    for (const e of list) {
      if (e.hp <= 0) continue;
      const d = dist(x, y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    // Если врагов рядом нет, целимся в ближайший ящик
    if (!best) {
      for (const c of G.arena.crates) {
        const d = dist(x, y, c.x, c.y);
        if (d < 360 && d < bestD) { bestD = d; best = c; }
      }
    }
    return best;
  }

  function updateSkills(dt) {
    const p = G.player;
    p.macheteAngle += dt * (G.skills.some(s => s.id === 'machete' && s.evolved) ? 4.8 : 3.0);
    p.droneAngle += dt * 1.9;

    G.skills.forEach(sk => {
      if (sk.id === 'machete') {
        const prm = getSkillParams(sk);
        for (let i = 0; i < prm.count; i++) {
          const ang = p.macheteAngle + (Math.PI * 2 * i) / prm.count;
          const mx = p.x + Math.cos(ang) * prm.radius;
          const my = p.y + Math.sin(ang) * prm.radius;
          hitArea(mx, my, 22, prm.dmg * dt * 5.2, sk, 0, false);
        }
        return;
      }

      sk.cd -= dt;
      if (sk.cd > 0) return;

      const prm = getSkillParams(sk);
      sk.cd = prm.cd;

      if (sk.id === 'bow' || sk.id === 'pistol') {
        const target = findNearestTarget(p.x, p.y, 700);
        const baseAng = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing;
        const spread = sk.id === 'bow' ? 0.14 : 0.11;
        for (let i = 0; i < prm.count; i++) {
          const offset = (i - (prm.count - 1) / 2) * spread;
          const ang = baseAng + offset;
          G.projectiles.push({
            x: p.x, y: p.y,
            vx: Math.cos(ang) * (sk.id === 'bow' ? 620 : 680),
            vy: Math.sin(ang) * (sk.id === 'bow' ? 620 : 680),
            r: sk.id === 'bow' ? 6 : 5,
            dmg: prm.dmg,
            pierce: sk.id === 'bow' ? (sk.evolved ? 99 : 2) : 0,
            explosive: sk.id === 'pistol' && sk.evolved,
            color: sk.id === 'bow' ? '#8ce8a8' : '#ffd875',
            life: 1.4,
            skill: sk,
            hitSet: new Set()
          });
        }
        sk.id === 'bow' ? window.SoundFX.bow() : window.SoundFX.shoot();
      } else if (sk.id === 'hammer') {
        G.zones.push({ type: 'shock', x: p.x, y: p.y, r: prm.radius, life: 0.28, maxLife: 0.28, color: '#f2b16b' });
        hitArea(p.x, p.y, prm.radius, prm.dmg, sk, 160, sk.evolved);
        if (sk.evolved) {
          setTimeout(() => {
            if (!G || !G.running || G.ended) return;
            G.zones.push({ type: 'shock', x: G.player.x, y: G.player.y, r: prm.radius * 1.1, life: 0.3, maxLife: 0.3, color: '#ff9654' });
            hitArea(G.player.x, G.player.y, prm.radius * 1.1, prm.dmg * 0.8, sk, 180, true);
          }, 220);
        }
        G.shake = Math.max(G.shake, 4);
        window.SoundFX.hammer();
      } else if (sk.id === 'molotov') {
        for (let i = 0; i < prm.count; i++) {
          const target = findNearestTarget(p.x, p.y, 460);
          const tx = target ? target.x + rand(-40, 40) : p.x + rand(-180, 180);
          const ty = target ? target.y + rand(-40, 40) : p.y + rand(-180, 180);
          G.zones.push({ type: 'fire', x: tx, y: ty, r: prm.radius, life: 3.5, maxLife: 3.5, dmg: prm.dmg, tick: 0, skill: sk });
        }
      } else if (sk.id === 'taser') {
        const targets = (G.boss ? [...G.enemies, G.boss] : G.enemies)
          .filter(e => e.hp > 0 && dist(p.x, p.y, e.x, e.y) < 420)
          .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))
          .slice(0, prm.count);
        if (targets.length > 0) {
          const pts = [{ x: p.x, y: p.y }, ...targets.map(t => ({ x: t.x, y: t.y }))];
          G.zones.push({ type: 'chain', pts, life: 0.22, maxLife: 0.22 });
          targets.forEach(t => {
            dealDamage(t, prm.dmg, sk);
            if (sk.evolved && t !== G.boss) t.stun = Math.max(t.stun, 0.7);
          });
          window.SoundFX.shoot();
        }
      } else if (sk.id === 'drone') {
        const dx = p.x + Math.cos(p.droneAngle) * 58;
        const dy = p.y + Math.sin(p.droneAngle) * 58;
        const target = findNearestTarget(dx, dy, 520);
        if (target) {
          const shots = sk.evolved ? 3 : prm.count;
          const baseAng = Math.atan2(target.y - dy, target.x - dx);
          for (let i = 0; i < shots; i++) {
            const ang = baseAng + (i - (shots - 1) / 2) * 0.14;
            G.projectiles.push({
              x: dx, y: dy, vx: Math.cos(ang) * 720, vy: Math.sin(ang) * 720,
              r: 4, dmg: prm.dmg, pierce: 0, color: '#78d5ff', life: 1.0, skill: sk, hitSet: new Set()
            });
          }
        }
      } else if (sk.id === 'flashbang') {
        G.zones.push({ type: 'shock', x: p.x, y: p.y, r: prm.radius, life: 0.35, maxLife: 0.35, color: '#9cd8ff' });
        hitArea(p.x, p.y, prm.radius, prm.dmg, sk, 60, false, sk.evolved ? 1.5 : 0, 2.5);
        window.SoundFX.shoot();
      }
    });
  }

  function dealDamage(target, rawDmg, skillObj) {
    if (!target || target.hp <= 0) return;
    if (target === G.boss && G.boss.stormPhase > 0) return; // неуязвим во время шторма

    const st = getStats();
    const isCrit = Math.random() < st.critChance;
    const dmg = Math.max(1, Math.round(rawDmg * (isCrit ? 2 : 1)));
    target.hp -= dmg;
    if (skillObj) skillObj.totalDmg += dmg;

    if (G.floats.length < 45) {
      G.floats.push({
        x: target.x + rand(-12, 12),
        y: target.y - target.r - 4,
        text: String(dmg),
        color: isCrit ? '#ffe173' : '#e6f0ff',
        size: isCrit ? 16 : 12,
        life: 0.55
      });
    }
  }

  function hitArea(x, y, r, dmg, skillObj, knock = 0, stun = false, freezeSec = 0, slowSec = 0) {
    const list = G.boss ? [...G.enemies, G.boss] : G.enemies;
    list.forEach(e => {
      if (e.hp <= 0) return;
      const d = dist(x, y, e.x, e.y);
      if (d <= r + e.r) {
        dealDamage(e, dmg, skillObj);
        if (e !== G.boss) {
          if (knock > 0 && d > 0.1) {
            e.x += ((e.x - x) / d) * knock * 0.25;
            e.y += ((e.y - y) / d) * knock * 0.25;
          }
          if (stun) e.stun = Math.max(e.stun, 0.45);
          if (freezeSec > 0 && e.type !== 'miniboss') e.stun = Math.max(e.stun, freezeSec);
          if (slowSec > 0) e.slow = Math.max(e.slow, slowSec);
        }
      }
    });
    // Урон по ящикам
    for (let i = G.arena.crates.length - 1; i >= 0; i--) {
      const c = G.arena.crates[i];
      if (dist(x, y, c.x, c.y) <= r + c.r) {
        c.hp -= dmg;
        if (c.hp <= 0) breakCrate(i);
      }
    }
  }

  function breakCrate(idx) {
    const c = G.arena.crates[idx];
    G.arena.crates.splice(idx, 1);
    window.SoundFX.hit();
    const roll = Math.random();
    if (c.forceFood || roll < 0.38) {
      G.pickups.push({ type: 'food', x: c.x, y: c.y, r: 12 });
    } else if (roll < 0.92) {
      G.pickups.push({ type: 'gold', x: c.x, y: c.y, r: 9, val: Math.round(rand(12, 26)) });
    } else {
      G.pickups.push({ type: 'magnet', x: c.x, y: c.y, r: 16 });
    }
  }

  function updateProjectiles(dt) {
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const pr = G.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      // Столбы блокируют пули? Сделаем, что пули игрока летят свободно, а вот вражеские блокируются столбами!
      let remove = pr.life <= 0;

      // Попадание по ящикам
      for (let ci = G.arena.crates.length - 1; ci >= 0; ci--) {
        const c = G.arena.crates[ci];
        if (dist(pr.x, pr.y, c.x, c.y) < pr.r + c.r) {
          c.hp -= pr.dmg;
          if (c.hp <= 0) breakCrate(ci);
          if (pr.pierce <= 0) { remove = true; break; }
        }
      }

      // Попадание по врагам и боссу
      if (!remove) {
        const list = G.boss ? [...G.enemies, G.boss] : G.enemies;
        for (const e of list) {
          if (e.hp <= 0 || pr.hitSet.has(e)) continue;
          if (dist(pr.x, pr.y, e.x, e.y) < pr.r + e.r) {
            pr.hitSet.add(e);
            dealDamage(e, pr.dmg, pr.skill);
            if (pr.explosive) {
              G.zones.push({ type: 'boom', x: pr.x, y: pr.y, r: 48, life: 0.2, maxLife: 0.2 });
              hitArea(pr.x, pr.y, 48, pr.dmg * 0.55, pr.skill);
            }
            if (pr.pierce > 0) {
              pr.pierce--;
            } else {
              remove = true;
              break;
            }
          }
        }
      }

      if (remove) G.projectiles.splice(i, 1);
    }
  }

  function updateEnemyProjectiles(dt) {
    const p = G.player;
    for (let i = G.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = G.enemyProjectiles[i];
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      ep.life -= dt;

      // Колонны-укрытия блокируют снаряды Тирана и плевунов!
      const hitPillar = G.arena.pillars.some(pil => dist(ep.x, ep.y, pil.x, pil.y) < pil.r + ep.r);
      if (hitPillar || ep.life <= 0) {
        G.enemyProjectiles.splice(i, 1);
        continue;
      }
      if (dist(ep.x, ep.y, p.x, p.y) < ep.r + p.r) {
        damagePlayer(ep.dmg);
        G.enemyProjectiles.splice(i, 1);
      }
    }
  }

  function updateZones(dt) {
    for (let i = G.zones.length - 1; i >= 0; i--) {
      const z = G.zones[i];
      z.life -= dt;
      if (z.type === 'fire') {
        z.tick -= dt;
        if (z.tick <= 0) {
          z.tick = 0.35;
          hitArea(z.x, z.y, z.r, z.dmg, z.skill);
        }
      }
      if (z.life <= 0) G.zones.splice(i, 1);
    }
  }

  function updateEnemies(dt) {
    const p = G.player;
    const st = getStats();

    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      if (e.hp <= 0) {
        onEnemyKilled(e, st);
        G.enemies.splice(i, 1);
        continue;
      }

      if (e.stun > 0) { e.stun -= dt; continue; }
      if (e.slow > 0) e.slow -= dt;

      const d = dist(e.x, e.y, p.x, p.y);
      const spd = e.speed * (e.slow > 0 ? 0.5 : 1);
      if (d > 1) {
        e.x += ((p.x - e.x) / d) * spd * dt;
        e.y += ((p.y - e.y) / d) * spd * dt;
      }

      if (e.type === 'miniboss' && e.style === 'spin') {
        e.spinAngle += dt * 7;
      }

      // Плевуны и токсичный мини-босс стреляют
      if (e.type === 'spitter' || (e.type === 'miniboss' && e.style === 'spit')) {
        e.actionCd -= dt;
        if (e.actionCd <= 0 && d < 420) {
          e.actionCd = e.type === 'miniboss' ? 2.2 : 3.4;
          const ang = Math.atan2(p.y - e.y, p.x - e.x);
          const cnt = e.type === 'miniboss' ? 5 : 1;
          for (let k = 0; k < cnt; k++) {
            const a = ang + (k - (cnt - 1) / 2) * 0.25;
            G.enemyProjectiles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 7, dmg: e.dmg * 0.85, color: '#9ee85d', life: 2.5 });
          }
        }
      }

      // Контактный урон игроку
      if (d < e.r + p.r) {
        damagePlayer(e.dmg);
        if (G.echelon.slowOnHit) p.slowTimer = 1.2;
      }
    }
  }

  function onEnemyKilled(e, st) {
    G.kills++;
    const isMb = e.type === 'miniboss';
    G.score += Math.round((isMb ? 4500 : 120) * G.echelon.scoreMult);

    // Лайфстил от Адреналина
    if (st.lifesteal > 0) {
      G.player.killCounterForLifesteal++;
      if (G.player.killCounterForLifesteal >= 5) {
        G.player.killCounterForLifesteal = 0;
        G.player.hp = Math.min(G.player.maxHp, G.player.hp + st.lifesteal);
      }
    }

    if (isMb) {
      const mb = G.minibossTriggers[e.mbIdx];
      if (mb) mb.defeated = true;
      // Падает Тактический кейс (аналог Аганима) + сундук золота
      G.pickups.push({ type: 'case', x: e.x, y: e.y, r: 18 });
      G.pickups.push({ type: 'gold', x: e.x + 24, y: e.y, r: 10, val: 65 });
      callbacks.onSideQuestUpdate && callbacks.onSideQuestUpdate(G);
    } else {
      G.pickups.push({ type: 'xp', x: e.x, y: e.y, r: 7, val: e.type === 'brute' ? 28 : 14 });
      if (Math.random() < 0.16) {
        G.pickups.push({ type: 'gold', x: e.x + 8, y: e.y, r: 8, val: Math.round(rand(4, 10)) });
      }
    }
  }

  function updateBoss(dt) {
    const b = G.boss;
    const p = G.player;

    if (b.hp <= 0) {
      G.score += Math.round(25000 * G.echelon.scoreMult);
      G.goldRun += Math.round(120 * G.echelon.scoreMult);
      endRun(true);
      return;
    }

    // Проверка порогов фазы шторма (70% и 35% HP)
    const hpPct = b.hp / b.maxHp;
    for (const th of b.thresholds) {
      if (hpPct <= th && !b.triggeredThresholds.includes(th)) {
        b.triggeredThresholds.push(th);
        b.stormPhase = 3.6;
        b.stormAngle = 0;
        b.stormShotCd = 0;
        window.SoundFX.bossAlert();
        callbacks.onDialogue && callbacks.onDialogue('💀', 'ТИРАН', 'Укройся за колоннами — начинается шторм снарядов!');
      }
    }

    if (b.stormPhase > 0) {
      b.stormPhase -= dt;
      // Смещается к центру арены и пускает спираль снарядов
      const c = G.arena.size / 2;
      b.x += (c - b.x) * Math.min(1, dt * 3);
      b.y += (c - b.y) * Math.min(1, dt * 3);
      b.stormShotCd -= dt;
      if (b.stormShotCd <= 0) {
        b.stormShotCd = 0.22;
        b.stormAngle += 0.35;
        const rays = 10;
        for (let i = 0; i < rays; i++) {
          const a = b.stormAngle + (Math.PI * 2 * i) / rays;
          G.enemyProjectiles.push({
            x: b.x, y: b.y,
            vx: Math.cos(a) * 280, vy: Math.sin(a) * 280,
            r: 8, dmg: b.dmg * 0.75, color: '#ff8a5c', life: 3.2
          });
        }
      }
      return;
    }

    // Обычное преследование + веер снарядов + призыв зомби
    const d = dist(b.x, b.y, p.x, p.y);
    if (d > 1) {
      b.x += ((p.x - b.x) / d) * b.speed * dt;
      b.y += ((p.y - b.y) / d) * b.speed * dt;
    }
    if (d < b.r + p.r) damagePlayer(b.dmg);

    b.attackCd -= dt;
    if (b.attackCd <= 0) {
      b.attackCd = 2.6;
      const ang = Math.atan2(p.y - b.y, p.x - b.x);
      for (let i = -2; i <= 2; i++) {
        const a = ang + i * 0.22;
        G.enemyProjectiles.push({
          x: b.x, y: b.y, vx: Math.cos(a) * 310, vy: Math.sin(a) * 310,
          r: 8, dmg: b.dmg * 0.75, color: '#ff9c66', life: 3.0
        });
      }
    }

    b.summonCd -= dt;
    if (b.summonCd <= 0 && G.enemies.length < 14) {
      b.summonCd = 7.5;
      for (let i = 0; i < 4; i++) {
        const a = rand(0, Math.PI * 2);
        G.enemies.push({
          x: b.x + Math.cos(a) * 90, y: b.y + Math.sin(a) * 90,
          r: 14, hp: 55 * G.echelon.hpMult, maxHp: 55 * G.echelon.hpMult,
          speed: 105, dmg: 12 * G.echelon.dmgMult, color: '#78966e', type: 'walker', slow: 0, stun: 0
        });
      }
    }
  }

  function damagePlayer(rawDmg) {
    const p = G.player;
    if (p.invuln > 0 || G.ended) return;
    const st = getStats();
    const dmg = Math.max(1, Math.round(rawDmg * (1 - st.armor)));
    p.hp -= dmg;
    p.invuln = 0.45;
    G.shake = Math.max(G.shake, 6);
    window.SoundFX.hurt();

    G.floats.push({ x: p.x, y: p.y - 24, text: `-${dmg}`, color: '#ff6b63', size: 15, life: 0.65 });

    if (p.hp <= 0) {
      if (G.aegisLeft > 0) {
        G.aegisLeft--;
        p.hp = Math.round(p.maxHp * 0.75);
        p.invuln = 2.0;
        G.zones.push({ type: 'shock', x: p.x, y: p.y, r: 220, life: 0.45, maxLife: 0.45, color: '#ffe07d' });
        hitArea(p.x, p.y, 220, 120, null, 280, true);
        callbacks.onDialogue && callbacks.onDialogue('🛡️', 'ВТОРОЙ ШАНС', 'Ты выстоял! Зомби отброшены.');
      } else {
        p.hp = 0;
        endRun(false);
      }
    }
  }

  function updatePickups(dt, pickupR) {
    const p = G.player;
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const pk = G.pickups[i];
      const d = dist(pk.x, pk.y, p.x, p.y);

      // Магнитное притяжение (ТОЛЬКО xp и gold — сундуки и кейсы не притягиваются!)
      if (pk.type === 'xp' || pk.type === 'gold') {
        if (pk.magnetized || d < pickupR) {
          const pullSpd = pk.magnetized ? 680 : 380;
          if (d > 1) {
            pk.x += ((p.x - pk.x) / d) * pullSpd * dt;
            pk.y += ((p.y - pk.y) / d) * pullSpd * dt;
          }
        }
      }

      if (d < p.r + pk.r + 6) {
        if (pk.type === 'xp') {
          window.SoundFX.xp();
          p.xp += pk.val;
          G.score += 15;
          if (p.xp >= p.xpNeed) {
            p.xp -= p.xpNeed;
            p.level++;
            p.xpNeed = Math.round(p.xpNeed * 1.24 + 18);
            window.SoundFX.levelUp();
            callbacks.onLevelUp && callbacks.onLevelUp(G);
          }
        } else if (pk.type === 'gold') {
          window.SoundFX.coin();
          G.goldRun += pk.val;
          G.score += pk.val * 10;
        } else if (pk.type === 'food') {
          window.SoundFX.heal();
          const heal = Math.round(p.maxHp * 0.35);
          p.hp = Math.min(p.maxHp, p.hp + heal);
          G.floats.push({ x: p.x, y: p.y - 26, text: `+${heal} HP`, color: '#78e88f', size: 15, life: 0.8 });
        } else if (pk.type === 'magnet') {
          window.SoundFX.magnet();
          G.pickups.forEach(other => {
            if (other.type === 'xp' || other.type === 'gold') other.magnetized = true;
          });
        } else if (pk.type === 'chest') {
          window.SoundFX.levelUp();
          callbacks.onOpenChest && callbacks.onOpenChest(G);
        } else if (pk.type === 'case') {
          window.SoundFX.levelUp();
          callbacks.onOpenCase && callbacks.onOpenCase(G);
        }
        G.pickups.splice(i, 1);
      }
    }
  }

  function endRun(victory) {
    G.ended = true;
    G.paused = true;
    window.StorageAPI.addGold(G.goldRun);
    if (victory) {
      window.SoundFX.victory();
      window.StorageAPI.unlockEchelon(G.echelon.id + 1);
    }
    window.StorageAPI.addScore({
      name: window.StorageAPI.get().playerName,
      hero: G.hero.icon,
      echelon: G.echelon.id,
      score: G.score
    });
    callbacks.onRunEnd && callbacks.onRunEnd(G, victory);
  }

  // ===== РЕНДЕР (ТЁПЛЫЙ ПРИЯТНЫЙ СВЕТ «ЗОЛОТОГО ВЕЧЕРА») =====
  function render() {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!G) return;
    const p = G.player;
    const sx = G.shake > 0 ? rand(-G.shake, G.shake) : 0;
    const sy = G.shake > 0 ? rand(-G.shake, G.shake) : 0;
    const camX = p.x - w / 2 + sx;
    const camY = p.y - h / 2 + sy;

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. Фон арены (тёплая каменная/городская плитка, приятная для глаз)
    ctx.fillStyle = G.inBossArena ? '#362d36' : '#3d3531';
    ctx.fillRect(0, 0, G.arena.size, G.arena.size);

    // Плиточная сетка
    ctx.strokeStyle = G.inBossArena ? 'rgba(255, 220, 185, 0.07)' : 'rgba(255, 224, 180, 0.08)';
    ctx.lineWidth = 1;
    const tile = 80;
    const startX = Math.max(0, Math.floor(camX / tile) * tile);
    const startY = Math.max(0, Math.floor(camY / tile) * tile);
    const endX = Math.min(G.arena.size, camX + w + tile);
    const endY = Math.min(G.arena.size, camY + h + tile);
    ctx.beginPath();
    for (let x = startX; x <= endX; x += tile) { ctx.moveTo(x, startY); ctx.lineTo(x, endY); }
    for (let y = startY; y <= endY; y += tile) { ctx.moveTo(startX, y); ctx.lineTo(endX, y); }
    ctx.stroke();

    // Тёплый центральный проспект
    if (!G.inBossArena) {
      const c = G.arena.size / 2;
      ctx.fillStyle = 'rgba(138, 72, 62, 0.28)';
      ctx.fillRect(c - 110, 40, 220, G.arena.size - 80);
      ctx.fillRect(40, c - 110, G.arena.size - 80, 220);
    }

    // Граница арены
    ctx.strokeStyle = '#d9a966';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, G.arena.size - 8, G.arena.size - 8);

    // Клумбы
    G.arena.beds.forEach(b => {
      ctx.fillStyle = '#4e5d41';
      ctx.beginPath();
      ctx.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 16);
      ctx.fill();
      ctx.strokeStyle = '#8a7a64';
      ctx.lineWidth = 3;
      ctx.stroke();
    });

    // Круги призыва мини-боссов
    G.minibossTriggers.forEach(mb => {
      if (mb.circle && !mb.summoned) {
        const c = mb.circle;
        ctx.save();
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(242, 200, 121, 0.12)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#f2c879';
        ctx.stroke();
        if (c.charge > 0) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * c.charge) / c.need);
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#75e894';
          ctx.stroke();
        }
        ctx.restore();
      }
    });

    // Зоны (огонь, волны, молнии)
    G.zones.forEach(z => {
      const a = clamp(z.life / z.maxLife, 0, 1);
      if (z.type === 'fire') {
        ctx.fillStyle = `rgba(235, 118, 52, ${0.32 * a})`;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.fill();
      } else if (z.type === 'shock' || z.type === 'boom') {
        ctx.strokeStyle = z.color || '#ff9f5a';
        ctx.globalAlpha = a;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (1.15 - a * 0.25), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (z.type === 'chain') {
        ctx.strokeStyle = `rgba(135, 220, 255, ${a})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        z.pts.forEach((pt, i) => i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
      }
    });

    // Предупреждения авиаударов
    G.meteors.forEach(m => {
      const pct = 1 - m.timer / m.maxTimer;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(224, 75, 60, 0.18)'; ctx.fill();
      ctx.strokeStyle = '#ff6b5c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * pct, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 110, 80, 0.35)'; ctx.fill();
    });

    // Ящики
    G.arena.crates.forEach(c => {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + 8, c.r, c.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9c7448';
      ctx.fillRect(c.x - 15, c.y - 15, 30, 30);
      ctx.strokeStyle = '#5c4124';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x - 15, c.y - 15, 30, 30);
    });

    // Лут на земле
    G.pickups.forEach(pk => {
      if (pk.type === 'xp') {
        ctx.fillStyle = '#5cb8ff';
        ctx.beginPath(); ctx.arc(pk.x, pk.y, 5, 0, Math.PI * 2); ctx.fill();
      } else if (pk.type === 'gold') {
        ctx.fillStyle = '#f5ca64';
        ctx.beginPath(); ctx.arc(pk.x, pk.y, 6, 0, Math.PI * 2); ctx.fill();
      } else if (pk.type === 'food') {
        ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🧀', pk.x, pk.y);
      } else if (pk.type === 'magnet' || pk.type === 'chest' || pk.type === 'case') {
        const icon = pk.type === 'magnet' ? '🧲' : pk.type === 'chest' ? '📦' : '💼';
        ctx.fillStyle = 'rgba(242, 200, 121, 0.22)';
        ctx.beginPath(); ctx.arc(pk.x, pk.y, 24, 0, Math.PI * 2); ctx.fill();
        ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(icon, pk.x, pk.y);
        // Восклицательный знак ! над важным предметом
        const bob = Math.sin(G.time * 6) * 4;
        ctx.fillStyle = '#ffe066';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('!', pk.x, pk.y - 26 + bob);
      }
    });

    // Враги
    G.enemies.forEach(e => {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath(); ctx.ellipse(e.x + 3, e.y + e.r * 0.7, e.r * 0.9, e.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = e.stun > 0 ? '#8ac7e8' : e.color;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = e.type === 'miniboss' ? '#f2c879' : 'rgba(0,0,0,0.4)';
      ctx.lineWidth = e.type === 'miniboss' ? 3 : 2;
      ctx.stroke();

      if (e.type === 'miniboss') {
        ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(e.icon, e.x, e.y);
        // Полоска HP мини-босса
        const bw = 54;
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 12, bw, 6);
        ctx.fillStyle = '#e85d54'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 12, bw * clamp(e.hp / e.maxHp, 0, 1), 6);
      }
    });

    // Финальный босс Тиран
    if (G.boss) {
      const b = G.boss;
      ctx.fillStyle = b.stormPhase > 0 ? 'rgba(255, 130, 80, 0.35)' : 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = b.stormPhase > 0 ? '#ff7d54' : '#732929';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f2c879'; ctx.lineWidth = 4; ctx.stroke();
      ctx.font = '38px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('💀', b.x, b.y);
    }

    // Вращающиеся мачете и дрон
    const mach = G.skills.find(s => s.id === 'machete');
    if (mach) {
      const prm = getSkillParams(mach);
      ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < prm.count; i++) {
        const ang = p.macheteAngle + (Math.PI * 2 * i) / prm.count;
        ctx.fillText('🔪', p.x + Math.cos(ang) * prm.radius, p.y + Math.sin(ang) * prm.radius);
      }
    }
    if (G.skills.some(s => s.id === 'drone')) {
      ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🛸', p.x + Math.cos(p.droneAngle) * 58, p.y + Math.sin(p.droneAngle) * 58);
    }

    // Игрок
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 16, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.invuln > 0 && Math.floor(G.time * 20) % 2 === 0 ? '#ffffff' : G.hero.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(G.hero.icon, p.x, p.y + 1);

    // Полоска HP над героем
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(p.x - 24, p.y - 30, 48, 5);
    ctx.fillStyle = '#6ad17e'; ctx.fillRect(p.x - 24, p.y - 30, 48 * clamp(p.hp / p.maxHp, 0, 1), 5);

    // Снаряды
    G.projectiles.forEach(pr => {
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2); ctx.fill();
    });
    G.enemyProjectiles.forEach(ep => {
      ctx.fillStyle = ep.color;
      ctx.beginPath(); ctx.arc(ep.x, ep.y, ep.r, 0, Math.PI * 2); ctx.fill();
    });

    // Высокие столбы (рисуются поверх героя и плавно становятся полупрозрачными!)
    G.arena.pillars.forEach(pil => {
      ctx.save();
      ctx.globalAlpha = pil.alpha;
      // Длинная мягкая вечерняя тень
      ctx.fillStyle = 'rgba(18, 12, 10, 0.28)';
      ctx.beginPath();
      ctx.moveTo(pil.x - pil.r * 0.7, pil.y);
      ctx.lineTo(pil.x + pil.r * 0.7, pil.y);
      ctx.lineTo(pil.x + 125, pil.y - 30);
      ctx.lineTo(pil.x + 95, pil.y - 60);
      ctx.closePath();
      ctx.fill();

      // Тело столба
      const grad = ctx.createLinearGradient(pil.x - pil.r, pil.y, pil.x + pil.r, pil.y);
      grad.addColorStop(0, '#6e6058');
      grad.addColorStop(0.5, '#9c8b7f');
      grad.addColorStop(1, '#544943');
      ctx.fillStyle = grad;
      ctx.fillRect(pil.x - pil.r * 0.75, pil.y - pil.h, pil.r * 1.5, pil.h);
      ctx.beginPath(); ctx.arc(pil.x, pil.y, pil.r, 0, Math.PI * 2); ctx.fill();

      // Тёплый фонарь сверху
      ctx.fillStyle = 'rgba(255, 212, 130, 0.22)';
      ctx.beginPath(); ctx.arc(pil.x, pil.y - pil.h, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe5a3';
      ctx.beginPath(); ctx.arc(pil.x, pil.y - pil.h, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    // Всплывающие цифры урона
    G.floats.forEach(f => {
      ctx.globalAlpha = clamp(f.life / 0.55, 0, 1);
      ctx.font = `bold ${f.size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;

    ctx.restore();

    // Жёлтые стрелки-подсказки у края экрана к важному луту и кругам мини-боссов!
    drawOffscreenArrows(camX, camY, w, h);
  }

  function drawOffscreenArrows(camX, camY, w, h) {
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
      ctx.fillStyle = 'rgba(245, 206, 98, 0.88)';
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(-10, -10); ctx.lineTo(-6, 0); ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  // ===== КРУГЛАЯ МИНИ-КАРТА (ТОЛЬКО ГЕРОЙ, ГЕОМЕТРИЯ, МАГНИТ, СУНДУКИ, МИНИ-БОСС) =====
  function renderMinimap() {
    const s = mmCanvas.width;
    const half = s / 2;
    mmCtx.clearRect(0, 0, s, s);
    if (!G) return;

    const p = G.player;
    const scale = 0.085;

    mmCtx.save();
    mmCtx.beginPath();
    mmCtx.arc(half, half, half, 0, Math.PI * 2);
    mmCtx.clip();

    // Фон
    mmCtx.fillStyle = '#242024';
    mmCtx.fillRect(0, 0, s, s);

    // Арена
    const ax = half + (0 - p.x) * scale;
    const ay = half + (0 - p.y) * scale;
    const as = G.arena.size * scale;
    mmCtx.fillStyle = '#4f433d';
    mmCtx.fillRect(ax, ay, as, as);
    mmCtx.strokeStyle = '#c99b59';
    mmCtx.lineWidth = 2;
    mmCtx.strokeRect(ax, ay, as, as);

    // Столбы
    mmCtx.fillStyle = '#8f8075';
    G.arena.pillars.forEach(pil => {
      const mx = half + (pil.x - p.x) * scale;
      const my = half + (pil.y - p.y) * scale;
      mmCtx.beginPath(); mmCtx.arc(mx, my, 2.5, 0, Math.PI * 2); mmCtx.fill();
    });

    // Герой в центре
    mmCtx.fillStyle = G.hero.color;
    mmCtx.beginPath(); mmCtx.arc(half, half, 5, 0, Math.PI * 2); mmCtx.fill();
    mmCtx.strokeStyle = '#fff'; mmCtx.lineWidth = 1.5; mmCtx.stroke();

    mmCtx.restore();

    // Важные иконки (прилипают к краю круга, если далеко!)
    function drawPin(wx, wy, icon) {
      let dx = (wx - p.x) * scale;
      let dy = (wy - p.y) * scale;
      const d = Math.hypot(dx, dy);
      const maxR = half - 12;
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      mmCtx.font = '15px sans-serif';
      mmCtx.textAlign = 'center';
      mmCtx.textBaseline = 'middle';
      mmCtx.fillText(icon, half + dx, half + dy);
    }

    G.pickups.forEach(pk => {
      if (pk.type === 'magnet') drawPin(pk.x, pk.y, '🧲');
      else if (pk.type === 'chest') drawPin(pk.x, pk.y, '📦');
      else if (pk.type === 'case') drawPin(pk.x, pk.y, '💼');
    });
    G.minibossTriggers.forEach(mb => {
      if (mb.circle && !mb.summoned) drawPin(mb.circle.x, mb.circle.y, '☠️');
    });
  }

  return {
    startRun, stopRun, setPaused,
    getState: () => G,
    getSkillParams,
    getSkillChoices,
    getItemChoices,
    getEvoChoices,
    addOrUpgradeSkill,
    addOrUpgradeItem,
    evolveSkill
  };
})();

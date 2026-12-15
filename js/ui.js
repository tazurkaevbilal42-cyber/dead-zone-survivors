// Управление экранами, HUD, карточками выбора, тултипами и рекордами (с артами и SVG-иконками)
(() => {
  const $ = (id) => document.getElementById(id);
  const ico = (name, size = 26) => window.Icons.svg(name, size);

  let selectedHeroId = 'archer';
  let selectedEchelonId = 1;
  let currentChoiceMode = null;
  let currentChoices = [];
  let dialogueTimer = null;

  // ===== НАВИГАЦИЯ ПО ЭКРАНАМ =====
  function showScreen(name) {
    ['screenStart', 'screenHero', 'screenPrep'].forEach(id => $(id).classList.add('hidden'));
    $('hud').classList.add('hidden');
    $('btnPauseTop').classList.add('hidden');
    $('lowHpVignette').classList.add('hidden');
    $('modalChoice').classList.add('hidden');
    $('modalPause').classList.add('hidden');
    $('modalSummary').classList.add('hidden');

    if (name === 'start') {
      $('screenStart').classList.remove('hidden');
      renderLeaderboard();
    } else if (name === 'hero') {
      $('screenHero').classList.remove('hidden');
      renderHeroCards();
    } else if (name === 'prep') {
      $('screenPrep').classList.remove('hidden');
      renderPrepScreen();
    } else if (name === 'game') {
      $('hud').classList.remove('hidden');
      $('btnPauseTop').classList.remove('hidden');
    }
  }

  // ===== ТАБЛИЦА РЕКОРДОВ =====
  function renderLeaderboard() {
    const data = window.StorageAPI.get();
    $('playerNameInput').value = data.playerName;
    const box = $('leaderboardList');
    box.innerHTML = '';
    data.leaderboard.forEach((row, i) => {
      const iconKey = ['bow', 'pistol', 'hammer'].includes(row.hero) ? row.hero : 'bow';
      const div = document.createElement('div');
      div.className = 'lb-row';
      div.innerHTML = `<span class="lb-name">${i + 1}. ${ico(iconKey, 16)} <b>${row.name}</b> <small>(Эш.${row.echelon})</small></span><span class="lb-score">${row.score.toLocaleString('ru-RU')}</span>`;
      box.appendChild(div);
    });
  }

  // ===== ТУЛТИПЫ =====
  function attachTooltip(el, title, text) {
    el.addEventListener('mouseenter', (e) => {
      const tt = $('tooltip');
      tt.innerHTML = `<strong>${title}</strong>${text}`;
      tt.classList.remove('hidden');
      moveTooltip(e);
    });
    el.addEventListener('mousemove', moveTooltip);
    el.addEventListener('mouseleave', () => $('tooltip').classList.add('hidden'));
  }

  function moveTooltip(e) {
    const tt = $('tooltip');
    tt.style.left = Math.min(window.innerWidth - 280, e.clientX + 16) + 'px';
    tt.style.top = Math.min(window.innerHeight - 120, e.clientY + 14) + 'px';
  }

  // ===== ВЫБОР ГЕРОЯ (ПОЛНОРАЗМЕРНЫЕ АРТЫ) =====
  function renderHeroCards() {
    const grid = $('heroCards');
    grid.innerHTML = '';
    window.GAME_DATA.HEROES.forEach(h => {
      const sk = window.GAME_DATA.SKILLS[h.startSkill];
      const card = document.createElement('div');
      card.className = 'hero-card' + (h.id === selectedHeroId ? ' selected' : '');
      card.innerHTML = `
        <img class="hero-card-bg" src="${h.portrait}" alt="${h.name}" />
        <div class="hero-card-grad"></div>
        <div class="hero-name">${h.name}</div>
        <div class="hero-role">${h.role}</div>
        <div class="hero-stats-mini">
          <span>HP ${h.baseHp}</span>
          <span>СКР ${h.baseSpeed}</span>
          <span>КРИТ ${Math.round(h.baseCrit * 100)}%</span>
        </div>
        <div class="hero-skill-label">СТАРТОВАЯ СПОСОБНОСТЬ</div>
        <div class="hero-icons-row">
          <div class="hero-passive-icon">${ico(h.passive.icon, 20)}</div>
          <div class="hero-skill-icon">${ico(sk.icon, 28)}</div>
        </div>
      `;
      attachTooltip(card.querySelector('.hero-passive-icon'), h.passive.name, h.passive.desc);
      attachTooltip(card.querySelector('.hero-skill-icon'), sk.name, sk.desc);
      card.addEventListener('click', () => {
        window.SoundFX.click();
        selectedHeroId = h.id;
        renderHeroCards();
      });
      grid.appendChild(card);
    });
  }

  // ===== УЛУЧШЕНИЯ И СЛОЖНОСТЬ =====
  function renderPrepScreen() {
    const save = window.StorageAPI.get();
    $('prepGoldValue').innerHTML = `${save.gold.toLocaleString('ru-RU')} ${ico('coin', 20)}`;

    const metaGrid = $('metaGrid');
    metaGrid.innerHTML = '';
    window.GAME_DATA.META_UPGRADES.forEach(u => {
      const lvl = save.meta[u.id] || 0;
      const isMax = lvl >= u.max;
      const cost = u.baseCost + lvl * u.costStep;
      const curVal = Number((lvl * u.perLvl).toFixed(1));
      const nextVal = Number(((lvl + 1) * u.perLvl).toFixed(1));

      const card = document.createElement('div');
      card.className = 'meta-card';
      let pips = '';
      for (let i = 0; i < u.max; i++) pips += `<span class="meta-pip ${i < lvl ? 'filled' : ''}"></span>`;

      card.innerHTML = `
        <div class="meta-name">${u.name}</div>
        <div class="meta-pips">${pips}</div>
        <div class="meta-val">${isMax ? `+${curVal}${u.unit}` : `${curVal} → ${nextVal}${u.unit}`}</div>
        ${isMax ? `<div class="meta-max">МАКС.</div>` : `
          <div class="meta-cost">${cost}</div>
          <button class="meta-buy-btn" ${save.gold < cost ? 'disabled' : ''}>КУПИТЬ</button>
        `}
      `;
      const btn = card.querySelector('.meta-buy-btn');
      if (btn) {
        btn.addEventListener('click', () => {
          if (window.StorageAPI.buyMeta(u.id, cost)) {
            window.SoundFX.coin();
            renderPrepScreen();
          }
        });
      }
      metaGrid.appendChild(card);
    });

    const echList = $('echelonList');
    echList.innerHTML = '';
    window.GAME_DATA.ECHELONS.forEach(e => {
      const locked = e.id > save.unlockedEchelon;
      if (selectedEchelonId > save.unlockedEchelon) selectedEchelonId = save.unlockedEchelon;
      const card = document.createElement('div');
      card.className = 'echelon-card' + (e.id === selectedEchelonId ? ' selected' : '') + (locked ? ' locked' : '');
      card.innerHTML = `
        <div class="ech-num"><small style="font-size:8px">ЭШ.</small>${e.id}</div>
        <div class="ech-info">
          <h4>${e.name} ${locked ? '(Закрыто)' : ''}</h4>
          <p>${e.desc}</p>
        </div>
      `;
      if (!locked) {
        card.addEventListener('click', () => {
          window.SoundFX.click();
          selectedEchelonId = e.id;
          renderPrepScreen();
        });
      }
      echList.appendChild(card);
    });
  }

  // ===== HUD И ДИАЛОГИ =====
  function showDialogue(iconKey, speaker, text) {
    const k = window.Icons.svg(iconKey, 32) ? iconKey : 'radio';
    $('dialoguePortrait').innerHTML = ico(k, 32);
    $('dialogueSpeaker').textContent = speaker;
    $('dialogueText').textContent = text;
    $('dialogueBanner').classList.remove('hidden');
    clearTimeout(dialogueTimer);
    dialogueTimer = setTimeout(() => $('dialogueBanner').classList.add('hidden'), 5000);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function syncHudSlots(G) {
    $('hudHeroPortrait').innerHTML = `<img src="${G.hero.portrait}" alt="${G.hero.name}" />`;
    $('hudPassiveSlot').innerHTML = ico(G.hero.passive.icon, 16);
    $('hudPassiveSlot').title = `${G.hero.passive.name}: ${G.hero.passive.desc}`;
    $('hudEchelonBadge').textContent = `ЭШЕЛОН ${G.echelon.id}`;

    const skBox = $('hudSkillSlots');
    skBox.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const sk = G.skills[i];
      const div = document.createElement('div');
      div.className = 'skill-slot' + (sk && sk.evolved ? ' evolved' : '');
      if (sk) {
        const def = window.GAME_DATA.SKILLS[sk.id];
        div.innerHTML = `
          ${ico(def.icon, 28)}
          <div class="cd-overlay hidden" data-sk="${sk.id}"></div>
          <span class="lvl-badge">${sk.level}</span>
          ${sk.evolved ? '<span class="evo-gem">★</span>' : ''}
        `;
      }
      skBox.appendChild(div);
    }

    const itBox = $('hudItemSlots');
    itBox.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const it = G.items[i];
      const div = document.createElement('div');
      div.className = 'item-slot';
      if (it) {
        const def = window.GAME_DATA.ITEMS.find(x => x.id === it.id);
        div.innerHTML = `${ico(def.icon, 16)}<span class="item-lvl">${it.level}</span>`;
      }
      itBox.appendChild(div);
    }
  }

  function updateSideQuests(G) {
    const active = G.minibossTriggers.filter(m => m.spawnedCircle);
    const box = $('sideQuestBox');
    if (active.length === 0) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const list = $('sideQuestList');
    list.innerHTML = '';
    active.forEach(m => {
      const row = document.createElement('div');
      row.className = 'sq-item' + (m.defeated ? ' done' : '');
      row.innerHTML = `<span style="display:flex;align-items:center;gap:5px">${ico(m.def.icon, 16)} ${m.def.name}</span><span>${m.defeated ? 'ГОТОВО' : ico('caseIcon', 16)}</span>`;
      list.appendChild(row);
    });
  }

  function tickHud(G) {
    const p = G.player;
    $('hudScore').textContent = G.score.toLocaleString('ru-RU');
    $('hudGold').textContent = `${G.goldRun}`;

    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    $('hudHpFill').style.width = hpPct + '%';
    $('hudHpText').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    $('hudRegenText').textContent = `+${p.regen.toFixed(1)}`;
    $('lowHpVignette').classList.toggle('hidden', hpPct > 30);

    $('hudLevel').textContent = p.level;
    const xpPct = Math.min(1, p.xp / p.xpNeed);
    $('hudXpCircle').style.strokeDashoffset = 170 * (1 - xpPct);

    G.skills.forEach(sk => {
      const ov = document.querySelector(`.cd-overlay[data-sk="${sk.id}"]`);
      if (!ov) return;
      if (sk.cd > 0.15 && sk.id !== 'machete') {
        ov.classList.remove('hidden');
        ov.textContent = sk.cd.toFixed(1);
      } else {
        ov.classList.add('hidden');
      }
    });

    if (G.inBossArena && G.boss) {
      $('hudTimelineWrap').classList.add('hidden');
      $('hudBossBarWrap').classList.remove('hidden');
      $('hudBossName').textContent = G.boss.name;
      $('hudBossHpFill').style.width = Math.max(0, (G.boss.hp / G.boss.maxHp) * 100) + '%';
      $('hudBossHpText').textContent = `${Math.max(0, Math.ceil(G.boss.hp)).toLocaleString('ru-RU')} / ${G.boss.maxHp.toLocaleString('ru-RU')}`;
    } else {
      $('hudTimelineWrap').classList.remove('hidden');
      $('hudBossBarWrap').classList.add('hidden');
      $('hudTimer').textContent = formatTime(G.time);
      const pct = Math.min(100, (G.time / G.echelon.durationSec) * 100);
      $('hudTimelineFill').style.width = pct + '%';
      G.minibossTriggers.forEach((mb, idx) => {
        const mark = document.querySelector(`.timeline-mark[data-idx="${idx}"]`);
        if (mark) mark.innerHTML = mb.spawnedCircle ? ico(mb.def.icon, 14) : '?';
      });
    }
  }

  // ===== МОДАЛКА ВЫБОРА =====
  function openChoiceModal(mode, G) {
    currentChoiceMode = mode;
    if (mode === 'skill') currentChoices = window.GameEngine.getSkillChoices();
    else if (mode === 'item') currentChoices = window.GameEngine.getItemChoices();
    else if (mode === 'evo') currentChoices = window.GameEngine.getEvoChoices();

    if (currentChoices.length === 0) {
      G.goldRun += 50;
      G.player.hp = Math.min(G.player.maxHp, G.player.hp + 35);
      return;
    }

    window.GameEngine.setPaused(true);
    $('choiceHeader').textContent =
      mode === 'skill' ? 'ПОВЫШЕНИЕ УРОВНЯ' :
      mode === 'item' ? 'НАЙДЕН СУНДУК С ПРЕДМЕТОМ' :
      'ТАКТИЧЕСКИЙ КЕЙС — СУПЕР-УЛУЧШЕНИЕ';

    renderChoiceCards(G);
    $('modalChoice').classList.remove('hidden');
  }

  function renderChoiceCards(G) {
    const wrap = $('choiceCards');
    wrap.innerHTML = '';

    currentChoices.forEach((ch, idx) => {
      const card = document.createElement('div');
      card.className = 'choice-card' + (ch.kind === 'item' ? ' item-card' : ch.kind === 'evo' ? ' evo-card' : '');

      if (ch.kind === 'skill') {
        const def = window.GAME_DATA.SKILLS[ch.id];
        const isNew = !ch.owned;
        const cur = isNew ? null : window.GameEngine.getSkillParams(ch.owned, 0);
        const nxt = isNew ? window.GameEngine.getSkillParams({ id: ch.id, level: 1, evolved: false }, 0) : window.GameEngine.getSkillParams(ch.owned, 1);
        const nextLvl = isNew ? 1 : ch.owned.level + 1;
        const badge = isNew ? 'НОВОЕ' : (nextLvl >= def.maxLevel ? 'МАКС. УРОВЕНЬ' : `${nextLvl} УРОВЕНЬ`);

        card.innerHTML = `
          <div class="card-hotkey">${idx + 1}</div>
          <div class="card-type-tag">НАВЫК</div>
          <div class="card-icon">${ico(def.icon, 40)}</div>
          <div class="card-title">${def.name}</div>
          <div class="card-stats">
            Урон: ${isNew ? nxt.dmg : `${cur.dmg} → <span class="stat-up">${nxt.dmg}</span>`}<br/>
            ${def.baseCd > 0.2 ? `Перезарядка: ${isNew ? nxt.cd + 's' : `${cur.cd}s → <span class="stat-up">${nxt.cd}s</span>`}<br/>` : ''}
            ${nxt.count > 1 ? `Снаряды: ${isNew ? nxt.count : `${cur.count} → <span class="stat-up">${nxt.count}</span>`}` : ''}
          </div>
          <div class="card-desc">${def.desc}</div>
          <div class="card-badge">${badge}</div>
          <button class="card-btn">${isNew ? 'ПОЛУЧИТЬ' : 'УЛУЧШИТЬ'}</button>
        `;
      } else if (ch.kind === 'item') {
        const def = window.GAME_DATA.ITEMS.find(x => x.id === ch.id);
        const nextLvl = ch.owned ? ch.owned.level + 1 : 1;
        const synIcons = G.skills
          .filter(s => window.GAME_DATA.SKILLS[s.id].tags.some(t => def.synergyTags.includes(t)))
          .map(s => ico(window.GAME_DATA.SKILLS[s.id].icon, 20)).join('');

        card.innerHTML = `
          <div class="card-hotkey">${idx + 1}</div>
          <div class="card-type-tag">ПРЕДМЕТ</div>
          <div class="card-icon">${ico(def.icon, 40)}</div>
          <div class="card-title">${def.name}</div>
          <div class="card-stats"><span class="stat-up">${def.statText(nextLvl)}</span></div>
          <div class="card-desc">${def.desc}</div>
          ${synIcons ? `<div class="card-synergy">Усиливает навыки:<div class="card-synergy-icons">${synIcons}</div></div>` : ''}
          <div class="card-badge">${ch.owned ? `${nextLvl} УРОВЕНЬ` : 'НОВОЕ'}</div>
          <button class="card-btn">ВЫБРАТЬ</button>
        `;
      } else if (ch.kind === 'evo') {
        const def = window.GAME_DATA.SKILLS[ch.id];
        card.innerHTML = `
          <div class="card-hotkey">${idx + 1}</div>
          <div class="card-type-tag">МОДИФИКАЦИЯ</div>
          <div class="card-icon">${ico(def.icon, 40)}</div>
          <div class="card-title">${def.evoName}</div>
          <div class="card-stats">Усиление для: <b>${def.name}</b></div>
          <div class="card-desc"><span class="stat-up">${def.evoDesc}</span></div>
          <button class="card-btn">УСИЛИТЬ</button>
        `;
      }

      card.addEventListener('click', () => pickChoice(idx));
      wrap.appendChild(card);
    });

    const btnR = $('btnReroll');
    btnR.textContent = `ЗАМЕНА (ОСТАЛОСЬ: ${G.rerolls})`;
    btnR.disabled = G.rerolls <= 0;
  }

  function pickChoice(idx) {
    const ch = currentChoices[idx];
    if (!ch) return;
    window.SoundFX.click();
    if (ch.kind === 'skill') window.GameEngine.addOrUpgradeSkill(ch.id);
    else if (ch.kind === 'item') window.GameEngine.addOrUpgradeItem(ch.id);
    else if (ch.kind === 'evo') window.GameEngine.evolveSkill(ch.id);

    $('modalChoice').classList.add('hidden');
    window.GameEngine.setPaused(false);
  }

  window.addEventListener('keydown', (e) => {
    if ($('modalChoice').classList.contains('hidden')) return;
    if (e.key === '1') pickChoice(0);
    if (e.key === '2') pickChoice(1);
    if (e.key === '3') pickChoice(2);
  });

  // ===== ИТОГИ ЗАБЕГА =====
  function showSummary(G, victory) {
    $('summaryTitle').textContent = victory ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ...';
    $('summaryHeroBadge').innerHTML = `<img src="${G.hero.portrait}" alt="${G.hero.name}" />`;
    $('summaryScore').textContent = G.score.toLocaleString('ru-RU');
    $('summaryEchelon').textContent = `ЭШЕЛОН ${G.echelon.id}`;
    $('summaryTime').textContent = formatTime(G.time);
    $('summaryLevel').textContent = G.player.level;
    $('summaryGoldRun').textContent = `${G.goldRun}`;
    $('summaryGoldTotal').textContent = `${window.StorageAPI.get().gold.toLocaleString('ru-RU')}`;

    const skList = $('summarySkillsList');
    skList.innerHTML = '';
    G.skills.forEach(sk => {
      const def = window.GAME_DATA.SKILLS[sk.id];
      const ownedSec = Math.max(1, G.time - sk.acquiredAt);
      const dps = (sk.totalDmg / ownedSec).toFixed(1);
      const row = document.createElement('div');
      row.className = 'sum-row';
      row.innerHTML = `
        <span style="display:flex;align-items:center;gap:6px">${ico(def.icon, 18)} ${def.name}</span>
        <span>${sk.level}</span>
        <span>${sk.totalDmg.toLocaleString('ru-RU')}</span>
        <span>${formatTime(ownedSec)}</span>
        <span>${dps}</span>
      `;
      skList.appendChild(row);
    });

    const itList = $('summaryItemsList');
    itList.innerHTML = '';
    G.items.forEach(it => {
      const def = window.GAME_DATA.ITEMS.find(x => x.id === it.id);
      const ownedSec = Math.max(1, G.time - it.acquiredAt);
      const row = document.createElement('div');
      row.className = 'sum-row item-row';
      row.innerHTML = `<span style="display:flex;align-items:center;gap:6px">${ico(def.icon, 18)} ${def.name}</span><span>${it.level}</span><span>${formatTime(ownedSec)}</span>`;
      itList.appendChild(row);
    });

    $('modalSummary').classList.remove('hidden');
  }

  // ===== ЗАПУСК ЗАБЕГА =====
  function launchRun() {
    window.StorageAPI.setPlayerName($('playerNameInput').value);
    showScreen('game');
    $('sideQuestBox').classList.add('hidden');
    $('hudBossBarWrap').classList.add('hidden');
    $('hudTimelineWrap').classList.remove('hidden');

    window.GameEngine.startRun(selectedHeroId, selectedEchelonId, {
      onDialogue: showDialogue,
      onHudSync: syncHudSlots,
      onHudTick: tickHud,
      onSideQuestUpdate: updateSideQuests,
      onLevelUp: (G) => openChoiceModal('skill', G),
      onOpenChest: (G) => openChoiceModal('item', G),
      onOpenCase: (G) => openChoiceModal('evo', G),
      onBossStart: (G) => syncHudSlots(G),
      onRunEnd: showSummary,
      onPauseToggle: togglePause
    });
  }

  function togglePause() {
    const modal = $('modalPause');
    const isOpen = !modal.classList.contains('hidden');
    if (isOpen) {
      modal.classList.add('hidden');
      window.GameEngine.setPaused(false);
    } else if ($('modalChoice').classList.contains('hidden') && $('modalSummary').classList.contains('hidden')) {
      modal.classList.remove('hidden');
      window.GameEngine.setPaused(true);
    }
  }

  $('btnPlay').addEventListener('click', () => {
    window.SoundFX.click();
    window.StorageAPI.setPlayerName($('playerNameInput').value);
    showScreen('hero');
  });
  $('btnHeroBack').addEventListener('click', () => { window.SoundFX.click(); showScreen('start'); });
  $('btnHeroNext').addEventListener('click', () => { window.SoundFX.click(); showScreen('prep'); });
  $('btnPrepBack').addEventListener('click', () => { window.SoundFX.click(); showScreen('hero'); });
  $('btnStartRun').addEventListener('click', () => { window.SoundFX.click(); launchRun(); });

  $('btnReroll').addEventListener('click', () => {
    const G = window.GameEngine.getState();
    if (!G || G.rerolls <= 0) return;
    G.rerolls--;
    window.SoundFX.click();
    openChoiceModal(currentChoiceMode, G);
  });

  $('btnSkipDialogue').addEventListener('click', () => $('dialogueBanner').classList.add('hidden'));
  $('btnMute').addEventListener('click', () => {
    const m = window.SoundFX.toggleMute();
    $('btnMute').textContent = m ? '🔇' : '🔊';
  });
  $('btnPauseTop').addEventListener('click', togglePause);
  $('btnResume').addEventListener('click', togglePause);
  $('btnQuitRun').addEventListener('click', () => {
    window.GameEngine.stopRun();
    showScreen('start');
  });

  $('btnSumHero').addEventListener('click', () => { window.GameEngine.stopRun(); showScreen('hero'); });
  $('btnSumPrep').addEventListener('click', () => { window.GameEngine.stopRun(); showScreen('prep'); });
  $('btnSumAgain').addEventListener('click', () => { window.GameEngine.stopRun(); launchRun(); });

  showScreen('start');
})();

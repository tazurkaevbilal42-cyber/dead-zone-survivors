// Оптимизированный 3D-рендерер на Three.js (WebGL) — общие геометрии/материалы, пулы объектов, высокий FPS
window.GameRenderer3D = (() => {
  const SCALE = 0.05;
  let renderer, scene, camera;
  let overlayCanvas, octx;
  let initialized = false;

  let arenaGroup = null;
  let builtForBoss = null;
  let pillarMeshes = [];
  let crateMeshes = new Map();
  let heroGroup = null;
  let heroBuiltFor = null;

  let enemyMeshes = new Map();
  let bossMesh = null;
  let pickupMeshes = new Map();
  let circleMeshes = new Map();

  // Общие геометрии и материалы (создаются 1 раз — ноль утечек GPU!)
  let SH = null;

  // Пулы для динамических эффектов (ноль new THREE.Mesh в каждом кадре!)
  const projPool = [];
  const eProjPool = [];
  const zonePool = [];
  const bladePool = [];
  let droneMesh = null;
  let chainLines = [];

  let floorTexNormal = null, floorTexBoss = null;
  const glbCache = {};
  const activeMixers = new Set();

  function initShared() {
    if (SH) return;
    SH = {
      // Ящики
      crateGeo: new THREE.BoxGeometry(1.4, 1.4, 1.4),
      crateMat: new THREE.MeshStandardMaterial({ color: 0xa3784c, roughness: 0.85 }),
      // Зомби (общие геометрии)
      zLegGeo: new THREE.BoxGeometry(0.24, 0.65, 0.24),
      zTorsoGeo: new THREE.BoxGeometry(0.76, 0.92, 0.44),
      zHeadGeo: new THREE.SphereGeometry(0.33, 7, 7),
      zArmGeo: new THREE.BoxGeometry(0.18, 0.18, 0.72),
      zCloth: {
        walker: new THREE.MeshStandardMaterial({ color: 0x45454f, roughness: 0.9 }),
        runner: new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.9 }),
        brute:  new THREE.MeshStandardMaterial({ color: 0x38423c, roughness: 0.9 }),
        spitter: new THREE.MeshStandardMaterial({ color: 0x3e4d3a, roughness: 0.9 })
      },
      zSkin: {
        walker: new THREE.MeshStandardMaterial({ color: 0x6e8c68, roughness: 0.85 }),
        runner: new THREE.MeshStandardMaterial({ color: 0x9eb35b, roughness: 0.85 }),
        brute:  new THREE.MeshStandardMaterial({ color: 0x5b6959, roughness: 0.85 }),
        spitter: new THREE.MeshStandardMaterial({ color: 0x78b85a, roughness: 0.85 })
      },
      // Лут
      xpGeo: new THREE.OctahedronGeometry(0.34, 0),
      xpMat: new THREE.MeshBasicMaterial({ color: 0x5cc2ff }),
      goldGeo: new THREE.CylinderGeometry(0.36, 0.36, 0.12, 8),
      goldMat: new THREE.MeshBasicMaterial({ color: 0xf5ca5c }),
      foodGeo: new THREE.BoxGeometry(0.9, 0.55, 0.7),
      foodMat: new THREE.MeshStandardMaterial({ color: 0xd9534f }),
      magGeo: new THREE.TorusGeometry(0.55, 0.18, 6, 12, Math.PI),
      magMat: new THREE.MeshBasicMaterial({ color: 0xe04f48 }),
      chestGeo: new THREE.BoxGeometry(1.35, 0.9, 0.95),
      chestMat: new THREE.MeshStandardMaterial({ color: 0xc99244, roughness: 0.6 }),
      caseMat: new THREE.MeshStandardMaterial({ color: 0x2f70c7, emissive: 0x16386b }),
      // Снаряды и зоны
      projGeo: new THREE.BoxGeometry(0.2, 0.14, 1.15),
      projMat: new THREE.MeshBasicMaterial({ color: 0xffe07d }),
      eProjGeo: new THREE.SphereGeometry(0.38, 6, 6),
      eProjMat: new THREE.MeshBasicMaterial({ color: 0xff8a5c }),
      zoneGeo: new THREE.CircleGeometry(1, 18),
      fireMat: new THREE.MeshBasicMaterial({ color: 0xff6e2b, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
      shockMat: new THREE.MeshBasicMaterial({ color: 0x9cd8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
      bladeGeo: new THREE.BoxGeometry(1.35, 0.08, 0.28),
      bladeMat: new THREE.MeshBasicMaterial({ color: 0xdce6f2 }),
      chainMat: new THREE.LineBasicMaterial({ color: 0x8fe0ff })
    };
  }

  function makeFloorTexture(isBoss) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = isBoss ? '#3b2e3d' : '#5e4b40';
    g.fillRect(0, 0, 256, 256);
    const tones = isBoss
      ? ['#433447', '#3a2d3d', '#49384d', '#362939']
      : ['#695548', '#5e4c41', '#705b4d', '#57463c'];
    for (let x = 0; x < 2; x++) {
      for (let y = 0; y < 2; y++) {
        g.fillStyle = tones[(x * 2 + y) % tones.length];
        g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
        g.strokeStyle = 'rgba(22, 15, 12, 0.42)';
        g.lineWidth = 4;
        g.strokeRect(x * 128 + 2, y * 128 + 2, 124, 124);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(isBoss ? 14 : 30, isBoss ? 14 : 30);
    return tex;
  }

  function preloadModels() {
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) return;
    const loader = new THREE.GLTFLoader();
    ['archer', 'gunner', 'bruiser', 'zombie', 'boss'].forEach(key => {
      loader.load(`assets/models/${key}.glb`, (gltf) => {
        gltf.scene.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });
        glbCache[key] = gltf;
        if (heroBuiltFor === key) heroBuiltFor = null;
      }, undefined, () => {});
    });
  }

  function cloneGLB(key, targetHeight) {
    const gltf = glbCache[key];
    if (!gltf) return null;
    const root = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
      ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const h = Math.max(0.1, box.max.y - box.min.y);
    const sc = targetHeight / h;
    root.scale.setScalar(sc);
    root.position.y = -box.min.y * sc;
    let mixer = null;
    if (gltf.animations && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(root);
      const runClip = gltf.animations.find(a => /run|walk/i.test(a.name)) || gltf.animations[0];
      mixer.clipAction(runClip).play();
      activeMixers.add(mixer);
    }
    return { root, mixer };
  }

  function init(canvas) {
    if (initialized || typeof THREE === 'undefined') return;
    initialized = true;
    initShared();

    // Оптимизация: отключаем тяжёлый antialias и ограничиваем pixelRatio для плавных 60 FPS на любом ПК
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x211b1f);
    scene.fog = new THREE.FogExp2(0x261f22, 0.0075);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 180);

    const hemi = new THREE.HemisphereLight(0xffdfba, 0x3b2f38, 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffc98b, 1.45);
    sun.position.set(30, 50, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 512;
    sun.shadow.mapSize.height = 512;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 120;
    const d = 36;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    scene.add(sun);
    scene.userData.sun = sun;

    floorTexNormal = makeFloorTexture(false);
    floorTexBoss = makeFloorTexture(true);
    preloadModels();

    overlayCanvas = document.getElementById('overlayCanvas');
    if (overlayCanvas) {
      octx = overlayCanvas.getContext('2d');
      overlayCanvas.width = window.innerWidth;
      overlayCanvas.height = window.innerHeight;
    }

    window.addEventListener('resize', () => {
      if (!renderer) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (overlayCanvas) {
        overlayCanvas.width = window.innerWidth;
        overlayCanvas.height = window.innerHeight;
      }
    });
  }

  function to3D(x, y) { return { x: x * SCALE, z: y * SCALE }; }

  function buildArena3D(G) {
    if (arenaGroup) scene.remove(arenaGroup);
    arenaGroup = new THREE.Group();
    pillarMeshes = [];
    crateMeshes.clear();
    builtForBoss = G.inBossArena;

    const size3D = G.arena.size * SCALE;
    const half = size3D / 2;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(size3D, size3D),
      new THREE.MeshStandardMaterial({ map: G.inBossArena ? floorTexBoss : floorTexNormal, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(half, 0, half);
    floor.receiveShadow = true;
    arenaGroup.add(floor);

    if (!G.inBossArena) {
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x7a3d35, roughness: 0.9 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.08, size3D - 3), roadMat);
      r1.position.set(half, 0.04, half); r1.receiveShadow = true;
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(size3D - 3, 0.08, 10.5), roadMat);
      r2.position.set(half, 0.04, half); r2.receiveShadow = true;
      arenaGroup.add(r1, r2);
    }

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8c7768, roughness: 0.8 });
    [
      [half, 1.3, 0, size3D, 2.6, 1.4],
      [half, 1.3, size3D, size3D, 2.6, 1.4],
      [0, 1.3, half, 1.4, 2.6, size3D],
      [size3D, 1.3, half, 1.4, 2.6, size3D]
    ].forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z);
      arenaGroup.add(m);
    });

    const borderMat = new THREE.MeshStandardMaterial({ color: 0x998773, roughness: 0.85 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x547341, roughness: 0.9 });
    G.arena.beds.forEach(b => {
      const pos = to3D(b.x, b.y);
      const base = new THREE.Mesh(new THREE.BoxGeometry(b.w * SCALE, 0.45, b.h * SCALE), borderMat);
      base.position.set(pos.x, 0.22, pos.z);
      const bush = new THREE.Mesh(new THREE.BoxGeometry(b.w * SCALE - 0.5, 0.7, b.h * SCALE - 0.5), bushMat);
      bush.position.set(pos.x, 0.55, pos.z);
      arenaGroup.add(base, bush);
    });

    G.arena.pillars.forEach(pil => {
      const pos = to3D(pil.x, pil.y);
      const grp = new THREE.Group();
      grp.position.set(pos.x, 0, pos.z);
      const mat = new THREE.MeshStandardMaterial({ color: 0x9e8c7e, roughness: 0.75, transparent: true, opacity: 1 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(pil.r * SCALE * 0.8, pil.r * SCALE * 0.95, 6.4, 8), mat);
      shaft.position.y = 3.2; shaft.castShadow = true;
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4a1, transparent: true, opacity: 1 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), lampMat);
      lamp.position.y = 6.9;
      grp.add(shaft, lamp);
      arenaGroup.add(grp);
      pillarMeshes.push({ pil, mat, lampMat });
    });

    scene.add(arenaGroup);
  }

  function buildHero3D(hero) {
    if (heroGroup) scene.remove(heroGroup);
    heroGroup = new THREE.Group();
    heroBuiltFor = hero.id;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 20),
      new THREE.MeshBasicMaterial({ color: hero.color, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;

    const glb = cloneGLB(hero.id, hero.id === 'bruiser' ? 2.9 : 2.4);
    if (glb) {
      heroGroup.add(glb.root, ring);
      heroGroup.userData = { mixer: glb.mixer };
      scene.add(heroGroup);
      return;
    }

    const s = hero.id === 'bruiser' ? 1.22 : 1.0;
    const coatMat = new THREE.MeshStandardMaterial({ color: hero.coatColor, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c9ad, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2a2730, roughness: 0.8 });

    const legL = new THREE.Mesh(SH.zLegGeo, pantsMat); legL.position.set(-0.22 * s, 0.35, 0);
    const legR = new THREE.Mesh(SH.zLegGeo, pantsMat); legR.position.set(0.22 * s, 0.35, 0);
    const torso = new THREE.Mesh(SH.zTorsoGeo, coatMat); torso.scale.setScalar(s); torso.position.y = 1.15 * s; torso.castShadow = true;
    const head = new THREE.Mesh(SH.zHeadGeo, skinMat); head.scale.setScalar(s); head.position.y = 1.85 * s; head.castShadow = true;

    heroGroup.add(legL, legR, torso, head, ring);
    heroGroup.userData = { legL, legR };
    scene.add(heroGroup);
  }

  function createEnemyMesh(e) {
    const grp = new THREE.Group();
    if (e.type === 'miniboss') {
      const r3 = e.r * SCALE;
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(r3, 0), new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.6 }));
      body.position.y = r3; body.castShadow = true;
      grp.add(body);
      return grp;
    }

    if (glbCache.zombie) {
      const s = e.type === 'brute' ? 2.8 : e.type === 'runner' ? 2.0 : 2.3;
      const glb = cloneGLB('zombie', s);
      if (glb) { grp.add(glb.root); grp.userData = { mixer: glb.mixer }; return grp; }
    }

    const s = e.type === 'brute' ? 1.35 : e.type === 'runner' ? 0.88 : 1.0;
    const cloth = SH.zCloth[e.type] || SH.zCloth.walker;
    const skin = SH.zSkin[e.type] || SH.zSkin.walker;

    const torso = new THREE.Mesh(SH.zTorsoGeo, cloth); torso.position.y = 1.08;
    const head = new THREE.Mesh(SH.zHeadGeo, skin); head.position.y = 1.76;
    const armL = new THREE.Mesh(SH.zArmGeo, skin); armL.position.set(-0.44, 1.3, 0.38);
    const armR = new THREE.Mesh(SH.zArmGeo, skin); armR.position.set(0.44, 1.3, 0.38);
    grp.add(torso, head, armL, armR);
    grp.scale.setScalar(s);
    return grp;
  }

  function renderWorld(ctx2d, canvas, G, getSkillParams) {
    init(canvas);
    if (!initialized || !G) return;

    if (builtForBoss !== G.inBossArena || !arenaGroup) buildArena3D(G);
    if (heroBuiltFor !== G.hero.id || !heroGroup) buildHero3D(G.hero);

    const p = G.player;
    const p3 = to3D(p.x, p.y);

    heroGroup.position.set(p3.x, 0, p3.z);
    heroGroup.rotation.y = -p.facing + Math.PI / 2;
    const moving = Math.hypot(p.vx, p.vy) > 5;
    if (heroGroup.userData.legL) {
      const swing = moving ? Math.sin(G.time * 14) * 0.55 : 0;
      heroGroup.userData.legL.rotation.x = swing;
      heroGroup.userData.legR.rotation.x = -swing;
    }
    activeMixers.forEach(m => m.update(0.016));

    const shakeX = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 0.08 : 0;
    const shakeZ = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 0.08 : 0;
    camera.position.set(p3.x + shakeX, 34, p3.z + 11 + shakeZ);
    camera.lookAt(p3.x, 0.5, p3.z);

    const sun = scene.userData.sun;
    if (sun) {
      sun.position.set(p3.x + 24, 44, p3.z + 18);
      sun.target.position.set(p3.x, 0, p3.z);
      sun.target.updateMatrixWorld();
    }

    pillarMeshes.forEach(pm => { pm.mat.opacity = pm.pil.alpha; pm.lampMat.opacity = pm.pil.alpha; });

    syncCrates(G);
    syncEnemies(G);
    syncBoss(G);
    syncPickups(G);
    syncFXPooled(G, getSkillParams);
    syncCircles(G);

    renderer.render(scene, camera);
    renderOverlay(G);
  }

  function syncCrates(G) {
    const alive = new Set(G.arena.crates);
    for (const [c, m] of crateMeshes.entries()) {
      if (!alive.has(c)) { scene.remove(m); crateMeshes.delete(c); }
    }
    G.arena.crates.forEach(c => {
      if (!crateMeshes.has(c)) {
        const m = new THREE.Mesh(SH.crateGeo, SH.crateMat);
        const pos = to3D(c.x, c.y);
        m.position.set(pos.x, 0.7, pos.z);
        scene.add(m);
        crateMeshes.set(c, m);
      }
    });
  }

  function syncEnemies(G) {
    const alive = new Set(G.enemies);
    for (const [e, m] of enemyMeshes.entries()) {
      if (!alive.has(e)) { scene.remove(m); enemyMeshes.delete(e); }
    }
    G.enemies.forEach(e => {
      let grp = enemyMeshes.get(e);
      if (!grp) { grp = createEnemyMesh(e); scene.add(grp); enemyMeshes.set(e, grp); }
      const pos = to3D(e.x, e.y);
      grp.position.set(pos.x, 0, pos.z);
      const ang = Math.atan2(G.player.y - e.y, G.player.x - e.x);
      grp.rotation.y = e.type === 'miniboss' && e.style === 'spin' ? e.spinAngle : (-ang + Math.PI / 2);
    });
  }

  function syncBoss(G) {
    if (!G.boss) {
      if (bossMesh) { scene.remove(bossMesh); bossMesh = null; }
      return;
    }
    if (!bossMesh) {
      bossMesh = new THREE.Group();
      const glb = cloneGLB('boss', 5.2);
      if (glb) {
        bossMesh.add(glb.root);
      } else {
        const body = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), new THREE.MeshStandardMaterial({ color: 0x7a2224 }));
        body.position.y = 2.4; body.castShadow = true;
        bossMesh.add(body);
      }
      scene.add(bossMesh);
    }
    const bpos = to3D(G.boss.x, G.boss.y);
    bossMesh.position.set(bpos.x, G.boss.stormPhase > 0 ? 1.8 : 0, bpos.z);
    bossMesh.rotation.y = G.boss.stormPhase > 0 ? G.time * 4 : (-Math.atan2(G.player.y - G.boss.y, G.player.x - G.boss.x) + Math.PI / 2);
  }

  function syncPickups(G) {
    const alive = new Set(G.pickups);
    for (const [pk, m] of pickupMeshes.entries()) {
      if (!alive.has(pk)) { scene.remove(m); pickupMeshes.delete(pk); }
    }
    G.pickups.forEach(pk => {
      let m = pickupMeshes.get(pk);
      if (!m) {
        if (pk.type === 'xp') m = new THREE.Mesh(SH.xpGeo, SH.xpMat);
        else if (pk.type === 'gold') m = new THREE.Mesh(SH.goldGeo, SH.goldMat);
        else if (pk.type === 'food') m = new THREE.Mesh(SH.foodGeo, SH.foodMat);
        else if (pk.type === 'magnet') m = new THREE.Mesh(SH.magGeo, SH.magMat);
        else if (pk.type === 'chest') m = new THREE.Mesh(SH.chestGeo, SH.chestMat);
        else m = new THREE.Mesh(SH.chestGeo, SH.caseMat);
        scene.add(m);
        pickupMeshes.set(pk, m);
      }
      const pos = to3D(pk.x, pk.y);
      m.position.set(pos.x, 0.55, pos.z);
      m.rotation.y = G.time * 2;
    });
  }

  function getPooled(pool, geo, mat, idx) {
    while (pool.length <= idx) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      scene.add(m);
      pool.push(m);
    }
    const m = pool[idx];
    m.visible = true;
    return m;
  }

  function syncFXPooled(G, getSkillParams) {
    const p = G.player;

    // 1. Мачете (пул)
    const mach = G.skills.find(s => s.id === 'machete');
    let bIdx = 0;
    if (mach) {
      const prm = getSkillParams(mach);
      for (let i = 0; i < prm.count; i++) {
        const ang = p.macheteAngle + (Math.PI * 2 * i) / prm.count;
        const pos = to3D(p.x + Math.cos(ang) * prm.radius, p.y + Math.sin(ang) * prm.radius);
        const m = getPooled(bladePool, SH.bladeGeo, SH.bladeMat, bIdx++);
        m.position.set(pos.x, 1.15, pos.z);
        m.rotation.y = -ang;
      }
    }
    for (let i = bIdx; i < bladePool.length; i++) bladePool[i].visible = false;

    // 2. Дрон
    if (G.skills.some(s => s.id === 'drone')) {
      if (!droneMesh) {
        droneMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0x78d5ff }));
        scene.add(droneMesh);
      }
      droneMesh.visible = true;
      const pos = to3D(p.x + Math.cos(p.droneAngle) * 58, p.y + Math.sin(p.droneAngle) * 58);
      droneMesh.position.set(pos.x, 2.4, pos.z);
    } else if (droneMesh) droneMesh.visible = false;

    // 3. Снаряды игрока (пул)
    G.projectiles.forEach((pr, i) => {
      const m = getPooled(projPool, SH.projGeo, SH.projMat, i);
      const pos = to3D(pr.x, pr.y);
      m.position.set(pos.x, 1.2, pos.z);
      m.rotation.y = -Math.atan2(pr.vy, pr.vx) + Math.PI / 2;
    });
    for (let i = G.projectiles.length; i < projPool.length; i++) projPool[i].visible = false;

    // 4. Снаряды врагов (пул)
    G.enemyProjectiles.forEach((ep, i) => {
      const m = getPooled(eProjPool, SH.eProjGeo, SH.eProjMat, i);
      const pos = to3D(ep.x, ep.y);
      m.position.set(pos.x, 1.2, pos.z);
    });
    for (let i = G.enemyProjectiles.length; i < eProjPool.length; i++) eProjPool[i].visible = false;

    // 5. Зоны (пул)
    let zIdx = 0;
    chainLines.forEach(l => scene.remove(l));
    chainLines = [];
    G.zones.forEach(z => {
      if (z.type === 'fire' || z.type === 'shock' || z.type === 'boom') {
        const m = getPooled(zonePool, SH.zoneGeo, z.type === 'fire' ? SH.fireMat : SH.shockMat, zIdx++);
        m.material = z.type === 'fire' ? SH.fireMat : SH.shockMat;
        const pos = to3D(z.x, z.y);
        m.rotation.x = -Math.PI / 2;
        m.position.set(pos.x, 0.14, pos.z);
        m.scale.setScalar(z.r * SCALE);
      } else if (z.type === 'chain' && z.pts && z.pts.length >= 2) {
        const pts3 = z.pts.map(pt => { const p3 = to3D(pt.x, pt.y); return new THREE.Vector3(p3.x, 1.35, p3.z); });
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts3), SH.chainMat);
        scene.add(line); chainLines.push(line);
      }
    });
    for (let i = zIdx; i < zonePool.length; i++) zonePool[i].visible = false;
  }

  function syncCircles(G) {
    G.minibossTriggers.forEach((mb, idx) => {
      const active = mb.circle && !mb.summoned;
      let m = circleMeshes.get(idx);
      if (active && !m) {
        m = new THREE.Mesh(
          new THREE.RingGeometry(mb.circle.r * SCALE - 0.28, mb.circle.r * SCALE, 28),
          new THREE.MeshBasicMaterial({ color: 0xf2c879, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        m.rotation.x = -Math.PI / 2;
        const pos = to3D(mb.circle.x, mb.circle.y);
        m.position.set(pos.x, 0.12, pos.z);
        scene.add(m); circleMeshes.set(idx, m);
      } else if (!active && m) {
        scene.remove(m); circleMeshes.delete(idx);
      }
    });
  }

  function projectToScreen(wx, wy, height = 1.6) {
    const pos = to3D(wx, wy);
    const v = new THREE.Vector3(pos.x, height, pos.z);
    v.project(camera);
    return { x: (v.x * 0.5 + 0.5) * overlayCanvas.width, y: (-v.y * 0.5 + 0.5) * overlayCanvas.height, behind: v.z > 1 };
  }

  function renderOverlay(G) {
    if (!octx) return;
    const w = overlayCanvas.width, h = overlayCanvas.height;
    octx.clearRect(0, 0, w, h);

    G.enemies.forEach(e => {
      if (e.type !== 'miniboss') return;
      const sp = projectToScreen(e.x, e.y, 3.8);
      if (sp.behind) return;
      octx.fillStyle = 'rgba(0,0,0,0.7)'; octx.fillRect(sp.x - 32, sp.y, 64, 6);
      octx.fillStyle = '#e85d54'; octx.fillRect(sp.x - 32, sp.y, 64 * Math.max(0, e.hp / e.maxHp), 6);
    });

    G.floats.forEach(f => {
      const sp = projectToScreen(f.x, f.y, 2.2);
      if (sp.behind) return;
      octx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.55));
      octx.font = `bold ${f.size}px 'Segoe UI', sans-serif`;
      octx.textAlign = 'center';
      octx.fillStyle = f.color;
      octx.fillText(f.text, sp.x, sp.y);
    });
    octx.globalAlpha = 1;

    const targets = [];
    G.pickups.forEach(pk => { if (pk.type === 'chest' || pk.type === 'case' || pk.type === 'magnet') targets.push({ x: pk.x, y: pk.y }); });
    G.minibossTriggers.forEach(mb => { if (mb.circle && !mb.summoned) targets.push({ x: mb.circle.x, y: mb.circle.y }); });

    targets.forEach(t => {
      const sp = projectToScreen(t.x, t.y, 2.5);
      if (!sp.behind && sp.x > 30 && sp.x < w - 30 && sp.y > 30 && sp.y < h - 30) {
        octx.fillStyle = '#ffe066'; octx.font = 'bold 22px sans-serif'; octx.textAlign = 'center';
        octx.fillText('!', sp.x, sp.y);
        return;
      }
      const ang = Math.atan2(sp.y - h / 2, sp.x - w / 2) + (sp.behind ? Math.PI : 0);
      const pad = 54;
      const ex = Math.max(pad, Math.min(w - pad, w / 2 + Math.cos(ang) * (w / 2 - pad)));
      const ey = Math.max(pad, Math.min(h - pad, h / 2 + Math.sin(ang) * (h / 2 - pad)));
      octx.save(); octx.translate(ex, ey); octx.rotate(ang);
      octx.fillStyle = 'rgba(245, 206, 98, 0.92)';
      octx.beginPath(); octx.moveTo(15, 0); octx.lineTo(-10, -10); octx.lineTo(-6, 0); octx.lineTo(-10, 10); octx.closePath(); octx.fill();
      octx.restore();
    });
  }

  return { renderWorld };
})();

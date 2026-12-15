// Полноценный 3D-рендерер на Three.js (WebGL) — изометрическая камера, закатный свет, 3D-герои, 3D-зомби, боссы и эффекты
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
  let fxMeshes = [];
  let circleMeshes = new Map();

  let floorTexNormal = null, floorTexBoss = null;

  // Загруженные внешние 3D-модели (.glb) из assets/models/
  const glbCache = {};
  const activeMixers = new Set();

  function preloadModels() {
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) return;
    const loader = new THREE.GLTFLoader();
    ['archer', 'gunner', 'bruiser', 'zombie', 'boss'].forEach(key => {
      loader.load(
        `assets/models/${key}.glb`,
        (gltf) => {
          gltf.scene.traverse(obj => {
            if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; }
          });
          glbCache[key] = gltf;
          // Если герой уже создан из примитивов — пересоберём с настоящей 3D-моделью
          if (heroBuiltFor === key) { heroBuiltFor = null; }
        },
        undefined,
        () => { /* файла ещё нет — спокойно используем запасную модель */ }
      );
    });
  }

  function cloneGLB(key, targetHeight) {
    const gltf = glbCache[key];
    if (!gltf) return null;
    const root = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
      ? THREE.SkeletonUtils.clone(gltf.scene)
      : gltf.scene.clone(true);

    // Авто-масштабирование под нужную высоту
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

  function makeFloorTexture(isBoss) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = isBoss ? '#3b2e3d' : '#5e4b40';
    g.fillRect(0, 0, 512, 512);

    const tones = isBoss
      ? ['#433447', '#3a2d3d', '#49384d', '#362939']
      : ['#695548', '#5e4c41', '#705b4d', '#57463c'];

    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        g.fillStyle = tones[(x * 3 + y) % tones.length];
        g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
        g.fillStyle = 'rgba(255, 228, 185, 0.06)';
        g.fillRect(x * 128 + 3, y * 128 + 3, 122, 5);
        g.strokeStyle = 'rgba(22, 15, 12, 0.42)';
        g.lineWidth = 4;
        g.strokeRect(x * 128 + 2, y * 128 + 2, 124, 124);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(isBoss ? 10 : 22, isBoss ? 10 : 22);
    tex.anisotropy = 8;
    return tex;
  }

  function init(canvas) {
    if (initialized || typeof THREE === 'undefined') return;
    initialized = true;

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x211b1f);
    scene.fog = new THREE.FogExp2(0x261f22, 0.008);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 260);

    const hemi = new THREE.HemisphereLight(0xffdfba, 0x3b2f38, 0.88);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffc98b, 1.55);
    sun.position.set(35, 58, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 160;
    const d = 48;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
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

  // ===== 3D-АРЕНА =====
  function buildArena3D(G) {
    if (arenaGroup) scene.remove(arenaGroup);
    arenaGroup = new THREE.Group();
    pillarMeshes = [];
    crateMeshes.clear();
    builtForBoss = G.inBossArena;

    const size3D = G.arena.size * SCALE;
    const half = size3D / 2;

    const floorMat = new THREE.MeshStandardMaterial({
      map: G.inBossArena ? floorTexBoss : floorTexNormal,
      roughness: 0.88,
      metalness: 0.08
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(size3D, size3D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(half, 0, half);
    floor.receiveShadow = true;
    arenaGroup.add(floor);

    if (!G.inBossArena) {
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x7a3d35, roughness: 0.85 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.08, size3D - 3), roadMat);
      r1.position.set(half, 0.04, half); r1.receiveShadow = true;
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(size3D - 3, 0.08, 10.5), roadMat);
      r2.position.set(half, 0.04, half); r2.receiveShadow = true;
      arenaGroup.add(r1, r2);
    }

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8c7768, roughness: 0.75 });
    const wallH = 2.6, wallT = 1.4;
    [
      [half, wallH / 2, 0, size3D, wallH, wallT],
      [half, wallH / 2, size3D, size3D, wallH, wallT],
      [0, wallH / 2, half, wallT, wallH, size3D],
      [size3D, wallH / 2, half, wallT, wallH, size3D]
    ].forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      arenaGroup.add(m);
    });

    const borderMat = new THREE.MeshStandardMaterial({ color: 0x998773, roughness: 0.8 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4b633c, roughness: 0.9 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x5c7d47, roughness: 0.85 });
    G.arena.beds.forEach(b => {
      const pos = to3D(b.x, b.y);
      const bw = b.w * SCALE, bd = b.h * SCALE;
      const base = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.45, bd), borderMat);
      base.position.set(pos.x, 0.22, pos.z);
      base.castShadow = true; base.receiveShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.35, 0.5, bd - 0.35), grassMat);
      top.position.set(pos.x, 0.25, pos.z);
      arenaGroup.add(base, top);

      for (let k = -1; k <= 1; k++) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), bushMat);
        bush.position.set(pos.x + k * 1.6, 0.8, pos.z);
        bush.castShadow = true;
        arenaGroup.add(bush);
      }
    });

    G.arena.pillars.forEach(pil => {
      const pos = to3D(pil.x, pil.y);
      const grp = new THREE.Group();
      grp.position.set(pos.x, 0, pos.z);

      const mat = new THREE.MeshStandardMaterial({ color: 0x9e8c7e, roughness: 0.7, transparent: true, opacity: 1 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(pil.r * SCALE * 1.15, pil.r * SCALE * 1.3, 0.9, 10), mat);
      base.position.y = 0.45; base.castShadow = true; base.receiveShadow = true;

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(pil.r * SCALE * 0.78, pil.r * SCALE * 0.88, 6.2, 12), mat);
      shaft.position.y = 3.5; shaft.castShadow = true; shaft.receiveShadow = true;

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(pil.r * SCALE * 1.15, pil.r * SCALE * 0.85, 0.7, 10), mat);
      cap.position.y = 6.7; cap.castShadow = true;

      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4a1, transparent: true, opacity: 1 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), lampMat);
      lamp.position.y = 7.45;

      grp.add(base, shaft, cap, lamp);
      arenaGroup.add(grp);
      pillarMeshes.push({ pil, mat, lampMat });
    });

    scene.add(arenaGroup);
  }

  // ===== 3D-ГЕРОЙ =====
  function buildHero3D(hero) {
    if (heroGroup) scene.remove(heroGroup);
    heroGroup = new THREE.Group();
    heroBuiltFor = hero.id;

    // Если пользователь положил настоящую 3D-модель в assets/models/<hero>.glb — используем её!
    const glb = cloneGLB(hero.id, hero.id === 'bruiser' ? 2.9 : 2.4);
    if (glb) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.05, 28),
        new THREE.MeshBasicMaterial({ color: hero.color, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
      heroGroup.add(glb.root, ring);
      heroGroup.userData = { mixer: glb.mixer };
      scene.add(heroGroup);
      return;
    }

    const isBig = hero.id === 'bruiser';
    const s = isBig ? 1.22 : 1.0;

    const coatMat = new THREE.MeshStandardMaterial({ color: hero.coatColor, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c9ad, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2a2730, roughness: 0.8 });
    const hairColor = hero.id === 'archer' ? 0x523224 : hero.id === 'gunner' ? 0x242229 : 0x3b2b22;
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.75 });

    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.18 * s, 0.55, 4, 8), pantsMat);
    legL.position.set(-0.24 * s, 0.45, 0); legL.castShadow = true;
    const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.18 * s, 0.55, 4, 8), pantsMat);
    legR.position.set(0.24 * s, 0.45, 0); legR.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.88 * s, 1.05 * s, 0.52 * s), coatMat);
    torso.position.y = 1.28 * s; torso.castShadow = true;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36 * s, 14, 14), skinMat);
    head.position.y = 2.08 * s; head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.38 * s, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hair.position.set(0, 2.12 * s, -0.04);

    const weapon = new THREE.Group();
    weapon.position.set(0.55 * s, 1.25 * s, 0.45);
    if (hero.id === 'archer') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 18, Math.PI * 1.1), new THREE.MeshStandardMaterial({ color: 0x7be09e, metalness: 0.4 }));
      bow.rotation.y = Math.PI / 2; bow.rotation.z = -Math.PI * 0.55;
      weapon.add(bow);
    } else if (hero.id === 'gunner') {
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.72), new THREE.MeshStandardMaterial({ color: 0x3a4659, metalness: 0.7, roughness: 0.3 }));
      gun.position.z = 0.25;
      weapon.add(gun);
    } else {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x9e6b43 }));
      handle.rotation.x = Math.PI * 0.35;
      const headH = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.75), new THREE.MeshStandardMaterial({ color: 0x626b78, metalness: 0.65, roughness: 0.35 }));
      headH.position.set(0, 0.4, 0.65);
      weapon.add(handle, headH);
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 28),
      new THREE.MeshBasicMaterial({ color: hero.color, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;

    heroGroup.add(legL, legR, torso, head, hair, weapon, ring);
    heroGroup.userData = { legL, legR, weapon };
    scene.add(heroGroup);
  }

  // ===== 3D-ЗОМБИ И МИНИ-БОССЫ =====
  function createEnemyMesh(e) {
    const grp = new THREE.Group();
    const r3 = e.r * SCALE;

    if (e.type === 'miniboss') {
      const bodyMat = new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.55, metalness: 0.2 });
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(r3 * 1.05, r3 * 1.25, 28),
        new THREE.MeshBasicMaterial({ color: 0xf2c879, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
      );
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.08;
      grp.add(aura);

      if (e.style === 'spin') {
        const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(r3, 1), bodyMat);
        ball.position.y = r3; ball.castShadow = true;
        grp.add(ball);
        const spikeMat = new THREE.MeshStandardMaterial({ color: 0x451111, roughness: 0.4 });
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 6), spikeMat);
          sp.position.set(Math.cos(a) * r3, r3, Math.sin(a) * r3);
          sp.rotation.z = -Math.cos(a) * 1.2;
          sp.rotation.x = Math.sin(a) * 1.2;
          grp.add(sp);
        }
      } else if (e.style === 'charge') {
        const torso = new THREE.Mesh(new THREE.BoxGeometry(r3 * 1.5, r3 * 1.6, r3 * 1.0), bodyMat);
        torso.position.y = r3 * 1.1; torso.castShadow = true;
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(r3 * 0.55, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3b473e, metalness: 0.5 }));
        helmet.position.y = r3 * 2.15; helmet.castShadow = true;
        grp.add(torso, helmet);
      } else {
        const body = new THREE.Mesh(new THREE.DodecahedronGeometry(r3 * 0.95, 1), bodyMat);
        body.position.y = r3 * 1.1; body.castShadow = true;
        const pustuleMat = new THREE.MeshBasicMaterial({ color: 0xc8ff5c });
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), pustuleMat);
          p.position.set(Math.cos(a) * r3 * 0.75, r3 * 1.3, Math.sin(a) * r3 * 0.75);
          grp.add(p);
        }
        grp.add(body);
      }
      return grp;
    }

    // Если загружен assets/models/zombie.glb — используем настоящую 3D-модель зомби!
    if (e.type !== 'miniboss' && glbCache.zombie) {
      const s = e.type === 'brute' ? 2.8 : e.type === 'runner' ? 2.0 : 2.3;
      const glb = cloneGLB('zombie', s);
      if (glb) {
        grp.add(glb.root);
        grp.userData = { mixer: glb.mixer };
        return grp;
      }
    }

    // Обычные 3D-зомби (ноги, торс, голова, вытянутые вперёд руки!)
    const skinMat = new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.8 });
    const clothCol = e.type === 'brute' ? 0x38423c : e.type === 'runner' ? 0x5c4738 : 0x45454f;
    const clothMat = new THREE.MeshStandardMaterial({ color: clothCol, roughness: 0.85 });

    const s = e.type === 'brute' ? 1.35 : e.type === 'runner' ? 0.88 : 1.0;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.65 * s, 0.24 * s), clothMat);
    legL.position.set(-0.2 * s, 0.34 * s, 0); legL.castShadow = true;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.65 * s, 0.24 * s), clothMat);
    legR.position.set(0.2 * s, 0.34 * s, 0); legR.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76 * s, 0.92 * s, 0.44 * s), clothMat);
    torso.position.y = 1.08 * s; torso.castShadow = true;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.33 * s, 10, 10), skinMat);
    head.position.y = 1.76 * s; head.castShadow = true;

    // Вытянутые руки вперёд (+Z)
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.18 * s, 0.72 * s), skinMat);
    armL.position.set(-0.44 * s, 1.3 * s, 0.38 * s); armL.castShadow = true;
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.18 * s, 0.72 * s), skinMat);
    armR.position.set(0.44 * s, 1.3 * s, 0.38 * s); armR.castShadow = true;

    grp.add(legL, legR, torso, head, armL, armR);

    if (e.type === 'spitter' || e.type === 'brute') {
      const eyeMat = new THREE.MeshBasicMaterial({ color: e.type === 'spitter' ? 0xc8ff5c : 0xff6b54 });
      const eL = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 6, 6), eyeMat);
      eL.position.set(-0.12 * s, 1.8 * s, 0.28 * s);
      const eR = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 6, 6), eyeMat);
      eR.position.set(0.12 * s, 1.8 * s, 0.28 * s);
      grp.add(eL, eR);
    }

    grp.userData = { legL, legR, phase: Math.random() * 10 };
    return grp;
  }

  // ===== ГЛАВНЫЙ ЦИКЛ 3D-РЕНДЕРА =====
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
      sun.position.set(p3.x + 28, 48, p3.z + 22);
      sun.target.position.set(p3.x, 0, p3.z);
      sun.target.updateMatrixWorld();
    }

    pillarMeshes.forEach(pm => {
      pm.mat.opacity = pm.pil.alpha;
      pm.lampMat.opacity = pm.pil.alpha;
    });

    syncCrates(G);
    syncEnemies(G);
    syncBoss(G);
    syncPickups(G);
    syncFX(G, getSkillParams);
    syncCircles(G);

    renderer.render(scene, camera);
    renderOverlay(G);
  }

  function syncCrates(G) {
    const alive = new Set(G.arena.crates);
    for (const [c, m] of crateMeshes.entries()) {
      if (!alive.has(c)) { scene.remove(m); crateMeshes.delete(c); }
    }
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xa3784c, roughness: 0.85 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x573c22, roughness: 0.9 });
    G.arena.crates.forEach(c => {
      if (!crateMeshes.has(c)) {
        const grp = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), crateMat);
        box.position.y = 0.7; box.castShadow = true; box.receiveShadow = true;
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.22, 1.46), bandMat);
        band.position.y = 0.7;
        grp.add(box, band);
        const pos = to3D(c.x, c.y);
        grp.position.set(pos.x, 0, pos.z);
        scene.add(grp);
        crateMeshes.set(c, grp);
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
      if (!grp) {
        grp = createEnemyMesh(e);
        scene.add(grp);
        enemyMeshes.set(e, grp);
      }
      const pos = to3D(e.x, e.y);
      grp.position.set(pos.x, 0, pos.z);
      const ang = Math.atan2(G.player.y - e.y, G.player.x - e.x);
      grp.rotation.y = e.type === 'miniboss' && e.style === 'spin' ? e.spinAngle : (-ang + Math.PI / 2);

      if (grp.userData.legL && e.stun <= 0) {
        const sw = Math.sin(G.time * 10 + grp.userData.phase) * 0.5;
        grp.userData.legL.rotation.x = sw;
        grp.userData.legR.rotation.x = -sw;
      }
    });
  }

  function syncBoss(G) {
    if (!G.boss) {
      if (bossMesh) { scene.remove(bossMesh); bossMesh = null; }
      return;
    }
    if (!bossMesh) {
      bossMesh = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6e1f22, roughness: 0.5, metalness: 0.2 });
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x332429, roughness: 0.4, metalness: 0.5 });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 1.8), armorMat);
      torso.position.y = 2.4; torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 14), bodyMat);
      head.position.y = 4.4; head.castShadow = true;

      // Рога
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xe5b869, metalness: 0.4 });
      const hL = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.3, 6), hornMat);
      hL.position.set(-0.75, 5.1, 0); hL.rotation.z = 0.45;
      const hR = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.3, 6), hornMat);
      hR.position.set(0.75, 5.1, 0); hR.rotation.z = -0.45;

      // Горящие глаза
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      const eL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), eyeMat);
      eL.position.set(-0.32, 4.5, 0.8);
      const eR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), eyeMat);
      eR.position.set(0.32, 4.5, 0.8);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.6, 3.2, 32),
        new THREE.MeshBasicMaterial({ color: 0xff7b54, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1;

      bossMesh.add(torso, head, hL, hR, eL, eR, ring);
      scene.add(bossMesh);
    }
    const bpos = to3D(G.boss.x, G.boss.y);
    const hoverY = G.boss.stormPhase > 0 ? 1.8 + Math.sin(G.time * 8) * 0.35 : 0;
    bossMesh.position.set(bpos.x, hoverY, bpos.z);
    if (G.boss.stormPhase > 0) {
      bossMesh.rotation.y += 0.08;
    } else {
      const ang = Math.atan2(G.player.y - G.boss.y, G.player.x - G.boss.x);
      bossMesh.rotation.y = -ang + Math.PI / 2;
    }
  }

  function syncPickups(G) {
    const alive = new Set(G.pickups);
    for (const [pk, m] of pickupMeshes.entries()) {
      if (!alive.has(pk)) { scene.remove(m); pickupMeshes.delete(pk); }
    }
    G.pickups.forEach(pk => {
      let m = pickupMeshes.get(pk);
      if (!m) {
        if (pk.type === 'xp') {
          m = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshStandardMaterial({ color: 0x5cc2ff, emissive: 0x1c6fa8 }));
        } else if (pk.type === 'gold') {
          m = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xf5ca5c, metalness: 0.75, roughness: 0.25 }));
        } else if (pk.type === 'food') {
          const grp = new THREE.Group();
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.6, 0.72), new THREE.MeshStandardMaterial({ color: 0xd9534f }));
          const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff }));
          const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.64, 0.18), new THREE.MeshBasicMaterial({ color: 0xffffff }));
          grp.add(box, c1, c2);
          m = grp;
        } else if (pk.type === 'magnet') {
          m = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.18, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe04f48, emissive: 0x551111 }));
        } else if (pk.type === 'chest') {
          const grp = new THREE.Group();
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.9, 0.95), new THREE.MeshStandardMaterial({ color: 0x8f5b2d, roughness: 0.7 }));
          const trim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 1.02), new THREE.MeshStandardMaterial({ color: 0xf2c879, metalness: 0.6 }));
          grp.add(box, trim);
          m = grp;
        } else {
          const grp = new THREE.Group();
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.9, 0.95), new THREE.MeshStandardMaterial({ color: 0x265494, emissive: 0x16386b }));
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0x9ce3ff }));
          gem.position.y = 0.75;
          grp.add(box, gem);
          m = grp;
        }
        m.castShadow = true;
        scene.add(m);
        pickupMeshes.set(pk, m);
      }
      const pos = to3D(pk.x, pk.y);
      m.position.set(pos.x, 0.55 + Math.sin(G.time * 4 + pk.x) * 0.16, pos.z);
      m.rotation.y = G.time * 2;
    });
  }

  // ===== 3D-ЭФФЕКТЫ НАВЫКОВ, СНАРЯДОВ, ДРОНА, МАЧЕТЕ, МОЛНИЙ И ОГНЯ =====
  function syncFX(G, getSkillParams) {
    fxMeshes.forEach(m => scene.remove(m));
    fxMeshes = [];

    const p = G.player;

    // 1. Вращающиеся 3D-мачете
    const mach = G.skills.find(s => s.id === 'machete');
    if (mach) {
      const prm = getSkillParams(mach);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdce6f2, metalness: 0.85, roughness: 0.2 });
      for (let i = 0; i < prm.count; i++) {
        const ang = p.macheteAngle + (Math.PI * 2 * i) / prm.count;
        const pos = to3D(p.x + Math.cos(ang) * prm.radius, p.y + Math.sin(ang) * prm.radius);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.28), bladeMat);
        blade.position.set(pos.x, 1.15, pos.z);
        blade.rotation.y = -ang;
        scene.add(blade); fxMeshes.push(blade);
      }
    }

    // 2. Боевой 3D-дрон
    if (G.skills.some(s => s.id === 'drone')) {
      const pos = to3D(p.x + Math.cos(p.droneAngle) * 58, p.y + Math.sin(p.droneAngle) * 58);
      const dGrp = new THREE.Group();
      dGrp.position.set(pos.x, 2.5 + Math.sin(G.time * 6) * 0.2, pos.z);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), new THREE.MeshStandardMaterial({ color: 0x4f8bd6, metalness: 0.6 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 6, 16), new THREE.MeshBasicMaterial({ color: 0x78d5ff }));
      ring.rotation.x = Math.PI / 2;
      dGrp.add(core, ring);
      scene.add(dGrp); fxMeshes.push(dGrp);
    }

    // 3. Снаряды игрока (вытянутые светящиеся трассеры)
    G.projectiles.forEach(pr => {
      const pos = to3D(pr.x, pr.y);
      const ang = Math.atan2(pr.vy, pr.vx);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.15), new THREE.MeshBasicMaterial({ color: pr.color }));
      m.position.set(pos.x, 1.25, pos.z);
      m.rotation.y = -ang + Math.PI / 2;
      scene.add(m); fxMeshes.push(m);
    });

    // 4. Снаряды врагов и Тирана
    G.enemyProjectiles.forEach(ep => {
      const pos = to3D(ep.x, ep.y);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), new THREE.MeshBasicMaterial({ color: ep.color }));
      m.position.set(pos.x, 1.2, pos.z);
      scene.add(m); fxMeshes.push(m);
    });

    // 5. Зоны: огонь, ударные волны, цепная молния
    G.zones.forEach(z => {
      const a = Math.max(0, Math.min(1, z.life / z.maxLife));
      if (z.type === 'fire') {
        const pos = to3D(z.x, z.y);
        const m = new THREE.Mesh(
          new THREE.CircleGeometry(z.r * SCALE, 24),
          new THREE.MeshBasicMaterial({ color: 0xff6e2b, transparent: true, opacity: 0.42 * a, side: THREE.DoubleSide })
        );
        m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.12, pos.z);
        scene.add(m); fxMeshes.push(m);
      } else if (z.type === 'shock' || z.type === 'boom') {
        const pos = to3D(z.x, z.y);
        const rNow = z.r * SCALE * (1.15 - a * 0.25);
        const m = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.1, rNow - 0.55), rNow, 28),
          new THREE.MeshBasicMaterial({ color: z.color || 0xffa85c, transparent: true, opacity: 0.8 * a, side: THREE.DoubleSide })
        );
        m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.22, pos.z);
        scene.add(m); fxMeshes.push(m);
      } else if (z.type === 'chain' && z.pts && z.pts.length >= 2) {
        const pts3 = z.pts.map(pt => {
          const p3 = to3D(pt.x, pt.y);
          return new THREE.Vector3(p3.x, 1.35, p3.z);
        });
        const geo = new THREE.BufferGeometry().setFromPoints(pts3);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: a }));
        scene.add(line); fxMeshes.push(line);
      }
    });

    // 6. Авиаудары (эшелон 5-6)
    G.meteors.forEach(m => {
      const pos = to3D(m.x, m.y);
      const pct = 1 - m.timer / m.maxTimer;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(m.r * SCALE - 0.2, m.r * SCALE, 24),
        new THREE.MeshBasicMaterial({ color: 0xff5a4a, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.14, pos.z);
      const rock = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff8844 }));
      rock.position.set(pos.x, (1 - pct) * 24, pos.z);
      scene.add(ring, rock); fxMeshes.push(ring, rock);
    });
  }

  function syncCircles(G) {
    G.minibossTriggers.forEach((mb, idx) => {
      const active = mb.circle && !mb.summoned;
      let m = circleMeshes.get(idx);
      if (active && !m) {
        m = new THREE.Mesh(
          new THREE.RingGeometry(mb.circle.r * SCALE - 0.28, mb.circle.r * SCALE, 36),
          new THREE.MeshBasicMaterial({ color: 0xf2c879, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        m.rotation.x = -Math.PI / 2;
        const pos = to3D(mb.circle.x, mb.circle.y);
        m.position.set(pos.x, 0.12, pos.z);
        scene.add(m);
        circleMeshes.set(idx, m);
      } else if (!active && m) {
        scene.remove(m);
        circleMeshes.delete(idx);
      }
    });
  }

  function projectToScreen(wx, wy, height = 1.6) {
    const pos = to3D(wx, wy);
    const v = new THREE.Vector3(pos.x, height, pos.z);
    v.project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * overlayCanvas.width,
      y: (-v.y * 0.5 + 0.5) * overlayCanvas.height,
      behind: v.z > 1
    };
  }

  function renderOverlay(G) {
    if (!octx) return;
    const w = overlayCanvas.width, h = overlayCanvas.height;
    octx.clearRect(0, 0, w, h);

    // Полоски HP над мини-боссами
    G.enemies.forEach(e => {
      if (e.type !== 'miniboss') return;
      const sp = projectToScreen(e.x, e.y, 3.8);
      if (sp.behind) return;
      const bw = 64;
      octx.fillStyle = 'rgba(0,0,0,0.7)'; octx.fillRect(sp.x - bw / 2, sp.y, bw, 6);
      octx.fillStyle = '#e85d54'; octx.fillRect(sp.x - bw / 2, sp.y, bw * Math.max(0, e.hp / e.maxHp), 6);
    });

    // Всплывающие цифры урона
    G.floats.forEach(f => {
      const sp = projectToScreen(f.x, f.y, 2.2);
      if (sp.behind) return;
      octx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.55));
      octx.font = `bold ${f.size}px 'Segoe UI', sans-serif`;
      octx.textAlign = 'center';
      octx.strokeStyle = 'rgba(0,0,0,0.75)';
      octx.lineWidth = 3;
      octx.strokeText(f.text, sp.x, sp.y);
      octx.fillStyle = f.color;
      octx.fillText(f.text, sp.x, sp.y);
    });
    octx.globalAlpha = 1;

    // Восклицательный знак ! и жёлтые стрелки-подсказки
    const targets = [];
    G.pickups.forEach(pk => {
      if (pk.type === 'chest' || pk.type === 'case' || pk.type === 'magnet') targets.push({ x: pk.x, y: pk.y });
    });
    G.minibossTriggers.forEach(mb => {
      if (mb.circle && !mb.summoned) targets.push({ x: mb.circle.x, y: mb.circle.y });
    });

    targets.forEach(t => {
      const sp = projectToScreen(t.x, t.y, 2.5);
      if (!sp.behind && sp.x > 30 && sp.x < w - 30 && sp.y > 30 && sp.y < h - 30) {
        octx.fillStyle = '#ffe066';
        octx.font = 'bold 22px sans-serif';
        octx.textAlign = 'center';
        octx.fillText('!', sp.x, sp.y);
        return;
      }
      const ang = Math.atan2(sp.y - h / 2, sp.x - w / 2) + (sp.behind ? Math.PI : 0);
      const pad = 54;
      const ex = Math.max(pad, Math.min(w - pad, w / 2 + Math.cos(ang) * (w / 2 - pad)));
      const ey = Math.max(pad, Math.min(h - pad, h / 2 + Math.sin(ang) * (h / 2 - pad)));
      octx.save();
      octx.translate(ex, ey);
      octx.rotate(ang);
      octx.fillStyle = 'rgba(245, 206, 98, 0.92)';
      octx.beginPath();
      octx.moveTo(15, 0); octx.lineTo(-10, -10); octx.lineTo(-6, 0); octx.lineTo(-10, 10);
      octx.closePath(); octx.fill();
      octx.restore();
    });
  }

  return { renderWorld };
})();

// Real-time 3D inspection for the Supplies detail panel (Three.js).
// Models are built from shapes in code (no downloaded art, no licence questions).
// Three.js loads only the first time a 3D item is opened. One renderer is reused.
// It draws only while something moves: the short arrival turn, or while the user drags.
// Without WebGL, or for items with no 3D model, the drawn SVG stays (inventory-ui.js).
// window.SG3D = { has(key), show(stage, key) -> Promise<boolean> }
(function () {
  const KEYS = ["water", "can", "first-aid", "flashlight", "battery", "rope", "crowbar"];
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let libs = null; // Promise of { THREE, RoomEnvironment, RoundedBoxGeometry }
  let ctx = null; // renderer, scene, camera, lights
  let current = null; // { key, group, stage }
  let anim = 0;

  function webglOk() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (_) {
      return false;
    }
  }

  function load() {
    if (!libs) {
      libs = Promise.all([
        import("three"),
        import("/vendor/three-addons/environments/RoomEnvironment.js"),
        import("/vendor/three-addons/geometries/RoundedBoxGeometry.js"),
      ]).then(([THREE, env, rb]) => ({ THREE, RoomEnvironment: env.RoomEnvironment, RoundedBoxGeometry: rb.RoundedBoxGeometry }));
    }
    return libs;
  }

  function setup(L) {
    const { THREE } = L;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "inv-3d";
    renderer.domElement.setAttribute("aria-hidden", "true");

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new L.RoomEnvironment(), 0.04).texture; // soft studio reflections
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0.55, 5.2);
    camera.lookAt(0, 0.05, 0);

    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-2.5, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
    const rim = new THREE.DirectionalLight(0x5dffb4, 1.6);
    rim.position.set(3, 1.5, -3);
    scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0x223322, 0.35));

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.38 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.0;
    ground.receiveShadow = true;
    scene.add(ground);

    const pivot = new THREE.Group();
    scene.add(pivot);
    return { L, THREE, renderer, scene, camera, rim, pivot, rotY: -0.5, rotX: 0.12, velY: 0, dragging: false };
  }

  // ---------- Models (about 2 units tall, resting on y = -1) ----------
  function build(key) {
    const { THREE, RoundedBoxGeometry } = ctx.L;
    const g = new THREE.Group();
    const std = (color, rough, metal, extra) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    const add = (geo, mat, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    const V = (x, y) => new THREE.Vector2(x, y);

    if (key === "water") {
      const profile = [V(0, -1), V(0.42, -1), V(0.47, -0.92), V(0.47, -0.2), V(0.43, -0.12), V(0.47, -0.04), V(0.47, 0.42), V(0.3, 0.66), V(0.17, 0.78), V(0.17, 0.86), V(0, 0.86)];
      add(new THREE.LatheGeometry(profile, 48), new THREE.MeshPhysicalMaterial({ color: 0xcfefff, roughness: 0.06, transmission: 0.92, thickness: 0.6, ior: 1.45, transparent: true, opacity: 0.55 }));
      const water = profile.slice(0, 7).map((p) => V(Math.max(0, p.x - 0.03), p.y + 0.02));
      water.push(V(0, 0.42));
      add(new THREE.LatheGeometry(water, 40), new THREE.MeshPhysicalMaterial({ color: 0x3aa8f0, roughness: 0.1, transmission: 0.6, thickness: 1, transparent: true, opacity: 0.6 }));
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 32), std(0x1d6fd6, 0.4, 0), 0, 0.96, 0);
      add(new THREE.CylinderGeometry(0.48, 0.48, 0.42, 48, 1, true), std(0xf4fbff, 0.5, 0, { side: THREE.DoubleSide }), 0, -0.52, 0);
      add(new THREE.CylinderGeometry(0.485, 0.485, 0.08, 48, 1, true), std(0x2a8fd6, 0.5, 0, { side: THREE.DoubleSide }), 0, -0.5, 0);
    } else if (key === "can") {
      const metal = std(0xd8dde1, 0.28, 1);
      add(new THREE.CylinderGeometry(0.62, 0.62, 1.7, 56), metal, 0, -0.15, 0);
      add(new THREE.CylinderGeometry(0.625, 0.625, 1.12, 56, 1, true), std(0xc8231a, 0.45, 0.1, { side: THREE.DoubleSide }), 0, -0.15, 0);
      add(new THREE.CylinderGeometry(0.628, 0.628, 0.18, 56, 1, true), std(0xfff1d0, 0.6, 0, { side: THREE.DoubleSide }), 0, -0.15, 0);
      const rimGeo = new THREE.TorusGeometry(0.6, 0.035, 12, 56);
      [0.7, -1.0].forEach((y) => { const r = add(rimGeo, metal, 0, y, 0); r.rotation.x = Math.PI / 2; });
      for (let i = 0; i < 3; i++) { const r = add(new THREE.TorusGeometry(0.61, 0.012, 8, 56), metal, 0, -0.85 + i * 0.05, 0); r.rotation.x = Math.PI / 2; }
    } else if (key === "first-aid") {
      add(new RoundedBoxGeometry(1.9, 1.3, 0.75, 5, 0.14), std(0xd3261c, 0.42, 0.05), 0, -0.35, 0);
      add(new RoundedBoxGeometry(1.92, 0.08, 0.77, 2, 0.03), std(0x7a0d09, 0.5, 0), 0, 0.08, 0);
      const white = std(0xffffff, 0.35, 0);
      add(new THREE.BoxGeometry(0.62, 0.2, 0.04), white, 0, -0.4, 0.39);
      add(new THREE.BoxGeometry(0.2, 0.62, 0.04), white, 0, -0.4, 0.39);
      const handle = add(new THREE.TorusGeometry(0.32, 0.06, 12, 32, Math.PI), std(0x222629, 0.5, 0.3), 0, 0.32, 0);
      handle.rotation.y = 0;
      [-0.62, 0.62].forEach((x) => add(new THREE.BoxGeometry(0.18, 0.12, 0.06), std(0xc9ced2, 0.25, 1), x, 0.12, 0.38));
    } else if (key === "flashlight") {
      const body = new THREE.Group();
      const add2 = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; body.add(m); return m; };
      add2(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 40), std(0x2b3035, 0.55, 0.4), -0.3);
      for (let i = 0; i < 6; i++) { const r = add2(new THREE.TorusGeometry(0.225, 0.02, 8, 40), std(0x15181a, 0.7, 0.2), -0.85 + i * 0.12); r.rotation.x = Math.PI / 2; }
      add2(new THREE.CylinderGeometry(0.36, 0.23, 0.5, 40), std(0xbfc6cc, 0.22, 1), 0.75);
      add2(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 40), std(0xfff3b0, 0.1, 0, { emissive: 0xffe16b, emissiveIntensity: 2.2 }), 1.01);
      add2(new THREE.BoxGeometry(0.1, 0.16, 0.08), std(0xe9661b, 0.5, 0), 0.25).position.z = 0.22;
      add2(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 40), std(0x15181a, 0.6, 0.3), -1.12);
      body.rotation.z = -Math.PI / 2;
      body.position.y = -0.62;
      g.add(body);
      const beam = new THREE.PointLight(0xffe7a0, 2.5, 3);
      beam.position.set(1.3, -0.62, 0);
      g.add(beam);
    } else if (key === "battery") {
      add(new THREE.CylinderGeometry(0.42, 0.42, 1.7, 48), std(0x1b1e21, 0.4, 0.5), 0, -0.15, 0);
      add(new THREE.CylinderGeometry(0.425, 0.425, 0.55, 48, 1, true), std(0xd9902e, 0.3, 0.9, { side: THREE.DoubleSide }), 0, 0.42, 0);
      add(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 24), std(0xe6eaed, 0.2, 1), 0, 0.76, 0);
      add(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 40), std(0xa7b0b8, 0.25, 1), 0, -1.0, 0);
    } else if (key === "crowbar") {
      // A painted steel bar: a long shaft, the hooked claw at one end, the flat chisel at the other.
      const paint = std(0xc0251b, 0.45, 0.35);
      const steel = std(0xb9c0c6, 0.3, 1);
      const pts = [new THREE.Vector3(-1.4, -0.92, 0), new THREE.Vector3(0.9, -0.92, 0), new THREE.Vector3(1.25, -0.86, 0), new THREE.Vector3(1.45, -0.62, 0), new THREE.Vector3(1.38, -0.4, 0), new THREE.Vector3(1.18, -0.36, 0)];
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.07, 14, false), paint);
      const chisel = add(new THREE.BoxGeometry(0.28, 0.05, 0.16), steel, -1.52, -0.94, 0);
      chisel.rotation.z = 0.18;
      const claw = add(new THREE.BoxGeometry(0.06, 0.16, 0.18), steel, 1.17, -0.33, 0);
      claw.rotation.z = 0.5;
      g.rotation.z = 0.12;
    } else if (key === "rope") {
      const pts = [];
      for (let i = 0; i <= 260; i++) {
        const t = i / 260;
        const a = t * Math.PI * 2 * 4.2;
        const r = 0.25 + t * 0.7;
        pts.push(new THREE.Vector3(Math.cos(a) * r, -0.86 + Math.sin(t * Math.PI * 9) * 0.03, Math.sin(a) * r));
      }
      pts.push(new THREE.Vector3(1.25, -0.9, 0.35), new THREE.Vector3(1.45, -0.94, 0.75));
      const tube = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.07, 10, false), std(0x8f6530, 0.9, 0));
      tube.receiveShadow = true;
      g.scale.setScalar(0.95);
    }
    return g;
  }

  function dispose(group) {
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  // ---------- Drawing (only while something moves) ----------
  function draw() {
    const { renderer, scene, camera, pivot } = ctx;
    pivot.rotation.y = ctx.rotY;
    pivot.rotation.x = ctx.rotX;
    renderer.render(scene, camera);
  }

  function run(step) {
    cancelAnimationFrame(anim);
    const loop = (t) => {
      if (!current || !current.stage.isConnected) return;
      const more = step(t);
      draw();
      if (more) anim = requestAnimationFrame(loop);
    };
    anim = requestAnimationFrame(loop);
  }

  // Arrival: the object drops onto the stand, bounces once and turns to face you.
  function arrive() {
    if (reduced()) { ctx.pivot.position.y = 0; ctx.rotY = -0.5; draw(); return; }
    const start = performance.now();
    const dur = 1100;
    run((t) => {
      const p = Math.min(1, (t - start) / dur);
      const back = 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2); // ease-out-back
      ctx.pivot.position.y = (1 - back) * 1.3;
      ctx.rotY = -0.5 - (1 - (1 - Math.pow(1 - p, 3))) * Math.PI * 1.25;
      return p < 1;
    });
  }

  // Drag to turn; it keeps spinning briefly and slows to a stop.
  function attachDrag(stage) {
    let lastX = 0, lastY = 0, lastT = 0;
    stage.addEventListener("pointerdown", (e) => {
      if (!stage.classList.contains("has-3d")) return;
      ctx.dragging = true;
      lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
      ctx.velY = 0;
      stage.setPointerCapture(e.pointerId);
      cancelAnimationFrame(anim);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!ctx.dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      ctx.rotY += dx * 0.012;
      ctx.rotX = Math.max(-0.5, Math.min(0.7, ctx.rotX + dy * 0.008));
      ctx.velY = (dx * 0.012) / Math.max(1, now - lastT) * 16;
      lastX = e.clientX; lastY = e.clientY; lastT = now;
      draw();
    });
    const end = () => {
      if (!ctx.dragging) return;
      ctx.dragging = false;
      if (reduced()) return;
      run(() => { ctx.rotY += ctx.velY; ctx.velY *= 0.92; return Math.abs(ctx.velY) > 0.0008; });
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    // Keyboard: arrow keys turn the object.
    stage.addEventListener("keydown", (e) => {
      if (!stage.classList.contains("has-3d") || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      ctx.rotY += e.key === "ArrowLeft" ? -0.35 : 0.35;
      draw();
    });
  }

  function fit(stage) {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    ctx.renderer.setSize(w, h, false);
    ctx.camera.aspect = w / h;
    ctx.camera.updateProjectionMatrix();
  }

  // itemId: a different item (even with the same model) plays the arrival again.
  async function show(stage, key, itemId) {
    if (!KEYS.includes(key) || !webglOk()) return false;
    let L;
    try { L = await load(); } catch (_) { return false; }
    if (!stage.isConnected) return false;
    if (!ctx) {
      try { ctx = setup(L); } catch (_) { return false; }
    }
    if (!current || current.key !== key) {
      if (current) { ctx.pivot.remove(current.group); dispose(current.group); }
      current = { key, group: build(key), stage };
      ctx.pivot.add(current.group);
      ctx.rotY = -0.5;
      ctx.rotX = 0.12;
      current.isNew = true;
    }
    if (current.itemId !== itemId) { current.itemId = itemId; current.isNew = true; ctx.rotY = -0.5; ctx.rotX = key === "rope" ? 0.55 : 0.12; } // rope: seen from above
    current.stage = stage;
    ctx.rim.color.set(document.body.classList.contains("theme-outbreak") ? 0x5dffb4 : 0xffb35c);
    stage.prepend(ctx.renderer.domElement);
    if (!stage.dataset.drag) { stage.dataset.drag = "1"; attachDrag(stage); }
    stage.tabIndex = 0;
    stage.setAttribute("aria-label", "3D view. Drag, or use the left and right arrow keys, to turn it.");
    stage.classList.add("has-3d");
    fit(stage);
    if (current.isNew) { current.isNew = false; arrive(); } else draw();
    return true;
  }

  window.addEventListener("resize", () => { if (ctx && current && current.stage.isConnected) { fit(current.stage); draw(); } });
  window.SG3D = { has: (key) => KEYS.includes(key), show };
})();

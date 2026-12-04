// Real-time 3D inspection for the Supplies detail panel (Three.js).
// Models are built from shapes in code (no downloaded art, no licence questions).
// Three.js loads only the first time a 3D item is opened. One renderer is reused.
// It draws only while something moves: the short arrival turn, or while the user drags.
// Without WebGL, or for items with no 3D model, the drawn SVG stays (inventory-ui.js).
// window.SG3D = { has(key), show(stage, key, itemId) -> Promise<boolean> }
(function () {
  // Models come from the registry in item3d-models.js.
  const REG = window.SG3DModels;
  const hasModel = (key) => !!(REG && REG.get(key));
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

  // ---------- Models (registry in item3d-models.js) ----------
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
    REG.get(key).build({ THREE, RoundedBoxGeometry, g, std, add, V });
    return g;
  }

  // Starting tilt toward the camera for a model (some read better from above).
  const viewRotX = (key) => { const v = REG.get(key).view; return v && typeof v.rotX === "number" ? v.rotX : 0.12; };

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
    if (!hasModel(key) || !webglOk()) return false;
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
      ctx.rotX = viewRotX(key);
      current.isNew = true;
    }
    if (current.itemId !== itemId) { current.itemId = itemId; current.isNew = true; ctx.rotY = -0.5; ctx.rotX = viewRotX(key); }
    current.stage = stage;
    ctx.rim.color.set(document.body.classList.contains("theme-outbreak") ? 0x5dffb4 : 0xffb35c);
    stage.prepend(ctx.renderer.domElement);
    if (!stage.dataset.drag) { stage.dataset.drag = "1"; attachDrag(stage); }
    stage.tabIndex = 0;
    stage.setAttribute("aria-label", "3D view. Drag, or use the left and right arrow keys, to turn it.");
    stage.classList.add("has-3d");
    stage.dataset.model = key; // which model is showing (used by tests and styling)
    fit(stage);
    if (current.isNew) { current.isNew = false; arrive(); } else draw();
    return true;
  }

  window.addEventListener("resize", () => { if (ctx && current && current.stage.isConnected) { fit(current.stage); draw(); } });
  window.SG3D = { has: hasModel, show };
})();

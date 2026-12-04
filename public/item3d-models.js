// 3D model registry for the Supplies inspect view (rendered by item3d.js with Three.js).
// Each model is built from shapes in code, about 2 units tall/wide, resting on y = -1,
// and lit by the shared studio lights, so every item matches in scale, angle and light.
//
// Which model an item gets is decided by item-art.js from the item's real name, with a
// fallback per category (Food -> ration pack, Drinking water -> bottle, Medical supplies ->
// first-aid kit, Tools and equipment -> wrench, Other resources -> crate). Categories
// without a 3D model keep their drawn picture.
//
// Adding a model: register("key", { build(h) { ... }, view: { rotX } }) here, and a name
// rule plus a drawing for the same key in item-art.js.
// h = { THREE, RoundedBoxGeometry, g (the group to fill), std(color, rough, metal, extra),
//       add(geometry, material, x, y, z) -> mesh, V(x, y) -> Vector2 }
(function () {
  const MODELS = {};
  function register(key, spec) {
    if (!key || !spec || typeof spec.build !== "function") throw new Error("bad 3D model: " + key);
    MODELS[key] = spec;
  }
  window.SG3DModels = {
    register,
    get: (key) => (Object.prototype.hasOwnProperty.call(MODELS, key) ? MODELS[key] : null),
    keys: () => Object.keys(MODELS),
  };

  // ---------------- Water, food, medical ----------------
  register("water", {
    build({ THREE, std, add, V }) {
      const profile = [V(0, -1), V(0.42, -1), V(0.47, -0.92), V(0.47, -0.2), V(0.43, -0.12), V(0.47, -0.04), V(0.47, 0.42), V(0.3, 0.66), V(0.17, 0.78), V(0.17, 0.86), V(0, 0.86)];
      add(new THREE.LatheGeometry(profile, 48), new THREE.MeshPhysicalMaterial({ color: 0xcfefff, roughness: 0.06, transmission: 0.92, thickness: 0.6, ior: 1.45, transparent: true, opacity: 0.55 }));
      const water = profile.slice(0, 7).map((p) => V(Math.max(0, p.x - 0.03), p.y + 0.02));
      water.push(V(0, 0.42));
      add(new THREE.LatheGeometry(water, 40), new THREE.MeshPhysicalMaterial({ color: 0x3aa8f0, roughness: 0.1, transmission: 0.6, thickness: 1, transparent: true, opacity: 0.6 }));
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 32), std(0x1d6fd6, 0.4, 0), 0, 0.96, 0);
      add(new THREE.CylinderGeometry(0.48, 0.48, 0.42, 48, 1, true), std(0xf4fbff, 0.5, 0, { side: THREE.DoubleSide }), 0, -0.52, 0);
      add(new THREE.CylinderGeometry(0.485, 0.485, 0.08, 48, 1, true), std(0x2a8fd6, 0.5, 0, { side: THREE.DoubleSide }), 0, -0.5, 0);
    },
  });

  register("can", {
    build({ THREE, std, add }) {
      const metal = std(0xd8dde1, 0.28, 1);
      add(new THREE.CylinderGeometry(0.62, 0.62, 1.7, 56), metal, 0, -0.15, 0);
      add(new THREE.CylinderGeometry(0.625, 0.625, 1.12, 56, 1, true), std(0xc8231a, 0.45, 0.1, { side: THREE.DoubleSide }), 0, -0.15, 0);
      add(new THREE.CylinderGeometry(0.628, 0.628, 0.18, 56, 1, true), std(0xfff1d0, 0.6, 0, { side: THREE.DoubleSide }), 0, -0.15, 0);
      const rimGeo = new THREE.TorusGeometry(0.6, 0.035, 12, 56);
      [0.7, -1.0].forEach((y) => { const r = add(rimGeo, metal, 0, y, 0); r.rotation.x = Math.PI / 2; });
      for (let i = 0; i < 3; i++) { const r = add(new THREE.TorusGeometry(0.61, 0.012, 8, 56), metal, 0, -0.85 + i * 0.05, 0); r.rotation.x = Math.PI / 2; }
    },
  });

  // Military-style ration packet: a flat olive pouch with a sealed top and a label.
  register("ration", {
    build({ THREE, RoundedBoxGeometry, std, add }) {
      const pouch = add(new RoundedBoxGeometry(1.5, 1.7, 0.2, 4, 0.08), std(0x56662f, 0.65, 0.1), 0, -0.12, 0);
      pouch.rotation.x = -0.12;
      const seal = add(new THREE.BoxGeometry(1.52, 0.16, 0.22), std(0x3e4a1f, 0.7, 0.1), 0, 0.68, -0.1);
      seal.rotation.x = -0.12;
      const label = add(new THREE.BoxGeometry(1.0, 0.55, 0.01), std(0xe8dcb2, 0.8, 0), 0, -0.05, 0.11);
      label.rotation.x = -0.12;
      const ink = std(0x2c3618, 0.8, 0);
      [0.08, -0.06, -0.18].forEach((y, i) => { const b = add(new THREE.BoxGeometry(i ? 0.6 : 0.8, 0.06, 0.012), ink, 0, y, 0.118); b.rotation.x = -0.12; });
      const notch = add(new THREE.BoxGeometry(0.12, 0.05, 0.24), std(0x1d2410, 0.7, 0), 0.62, 0.5, -0.07);
      notch.rotation.x = -0.12;
    },
  });

  // Bag of chips: a puffed glossy foil bag with crimped seals and a round label.
  register("chips", {
    build({ THREE, RoundedBoxGeometry, std, add }) {
        // A puffed rectangular pouch: big rounded corners make the edges bulge like a filled bag.
      add(new RoundedBoxGeometry(1.34, 1.6, 0.46, 6, 0.22), std(0xf2b705, 0.25, 0.35), 0, -0.08, 0);
      const crimp = std(0xd99a00, 0.35, 0.4);
      [0.72, -0.88].forEach((y) => {
        const c = add(new THREE.BoxGeometry(1.3, 0.14, 0.1), crimp, 0, y, 0);
        for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.03, 0.15, 0.11), std(0xa87400, 0.5, 0.3), -0.6 + i * 0.15, y, 0);
        c.castShadow = true;
      });
      const label = add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 40), std(0xd3261c, 0.4, 0.1), 0, -0.05, 0.235);
      label.rotation.x = Math.PI / 2;
      const chip = add(new THREE.SphereGeometry(0.2, 20, 12), std(0xf6d27a, 0.6, 0), 0, -0.05, 0.26);
      chip.scale.set(1, 0.75, 0.15);
    },
  });

  // Granola bar: a wrapped bar with crimped ends and a cream label.
  register("granola", {
    build({ THREE, RoundedBoxGeometry, std, add }) {
      add(new RoundedBoxGeometry(1.8, 0.5, 0.32, 4, 0.08), std(0x3f7d3a, 0.35, 0.25), 0, -0.72, 0);
      const crimp = std(0x2f5e2b, 0.5, 0.25);
      [-0.96, 0.96].forEach((x) => add(new THREE.BoxGeometry(0.14, 0.54, 0.34), crimp, x, -0.72, 0));
      add(new THREE.BoxGeometry(0.8, 0.36, 0.012), std(0xf1e2b8, 0.7, 0), 0, -0.72, 0.165);
      const oat = std(0xb07a3c, 0.9, 0);
      [[-0.25, -0.66], [-0.05, -0.78], [0.18, -0.68], [0.3, -0.8], [-0.32, -0.82]].forEach(([x, y]) => add(new THREE.SphereGeometry(0.045, 10, 8), oat, x, y, 0.175));
    },
  });

  // Cookies: one lying flat, one standing behind it, both with chocolate chips.
  register("cookie", {
    build({ THREE, std, g }) {
      const dough = std(0xc8894a, 0.85, 0);
      const chip = std(0x3b2414, 0.6, 0);
      const cookie = (x, y, z, rx) => {
        const c = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.2, 48), dough);
        disc.castShadow = true;
        c.add(disc);
        [[0.3, 0.2], [-0.25, 0.35], [-0.38, -0.2], [0.15, -0.4], [0.45, -0.15], [-0.05, 0.02]].forEach(([a, b]) => {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), chip);
          s.position.set(a, 0.1, b);
          s.castShadow = true;
          c.add(s);
        });
        c.position.set(x, y, z);
        c.rotation.x = rx;
        g.add(c);
      };
      cookie(0.25, -0.9, 0.25, 0);
      cookie(-0.3, -0.3, -0.35, Math.PI / 2 - 0.35);
    },
  });

  register("first-aid", {
    build({ THREE, RoundedBoxGeometry, std, add }) {
      add(new RoundedBoxGeometry(1.9, 1.3, 0.75, 5, 0.14), std(0xd3261c, 0.42, 0.05), 0, -0.35, 0);
      add(new RoundedBoxGeometry(1.92, 0.08, 0.77, 2, 0.03), std(0x7a0d09, 0.5, 0), 0, 0.08, 0);
      const white = std(0xffffff, 0.35, 0);
      add(new THREE.BoxGeometry(0.62, 0.2, 0.04), white, 0, -0.4, 0.39);
      add(new THREE.BoxGeometry(0.2, 0.62, 0.04), white, 0, -0.4, 0.39);
      add(new THREE.TorusGeometry(0.32, 0.06, 12, 32, Math.PI), std(0x222629, 0.5, 0.3), 0, 0.32, 0);
      [-0.62, 0.62].forEach((x) => add(new THREE.BoxGeometry(0.18, 0.12, 0.06), std(0xc9ced2, 0.25, 1), x, 0.12, 0.38));
    },
  });

  // ---------------- Equipment ----------------
  register("flashlight", {
    build({ THREE, std, g }) {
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
    },
  });

  register("battery", {
    build({ THREE, std, add }) {
      add(new THREE.CylinderGeometry(0.42, 0.42, 1.7, 48), std(0x1b1e21, 0.4, 0.5), 0, -0.15, 0);
      add(new THREE.CylinderGeometry(0.425, 0.425, 0.55, 48, 1, true), std(0xd9902e, 0.3, 0.9, { side: THREE.DoubleSide }), 0, 0.42, 0);
      add(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 24), std(0xe6eaed, 0.2, 1), 0, 0.76, 0);
      add(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 40), std(0xa7b0b8, 0.25, 1), 0, -1.0, 0);
    },
  });

  register("rope", {
    view: { rotX: 0.55 }, // seen from above, so the coils show
    build({ THREE, std, add, g }) {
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
    },
  });

  // A painted steel bar: a long shaft, the hooked claw at one end, the flat chisel at the other.
  register("crowbar", {
    build({ THREE, std, add, g }) {
      const paint = std(0xc0251b, 0.45, 0.35);
      const steel = std(0xb9c0c6, 0.3, 1);
      const pts = [new THREE.Vector3(-1.4, -0.92, 0), new THREE.Vector3(0.9, -0.92, 0), new THREE.Vector3(1.25, -0.86, 0), new THREE.Vector3(1.45, -0.62, 0), new THREE.Vector3(1.38, -0.4, 0), new THREE.Vector3(1.18, -0.36, 0)];
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.07, 14, false), paint);
      const chisel = add(new THREE.BoxGeometry(0.28, 0.05, 0.16), steel, -1.52, -0.94, 0);
      chisel.rotation.z = 0.18;
      const claw = add(new THREE.BoxGeometry(0.06, 0.16, 0.18), steel, 1.17, -0.33, 0);
      claw.rotation.z = 0.5;
      g.rotation.z = 0.12;
    },
  });

  // Generic handgun, shown as a display object only (no brand, no detail beyond the shape).
  register("gun", {
    build({ THREE, RoundedBoxGeometry, std, add, g }) {
      const steel = std(0x2a2e33, 0.32, 0.85);
      const polymer = std(0x1a1d20, 0.65, 0.1);
      add(new RoundedBoxGeometry(1.9, 0.36, 0.3, 3, 0.05), steel, 0.15, 0.22, 0);
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.025, 0.3, 0.31), std(0x15181a, 0.6, 0.5), -0.62 + i * 0.07, 0.22, 0);
      add(new RoundedBoxGeometry(1.5, 0.2, 0.28, 3, 0.04), polymer, 0.05, -0.02, 0);
      const grip = add(new RoundedBoxGeometry(0.46, 1.0, 0.3, 3, 0.08), polymer, -0.55, -0.45, 0);
      grip.rotation.z = -0.28;
      const guard = add(new THREE.TorusGeometry(0.18, 0.035, 8, 24, Math.PI), polymer, 0.08, -0.12, 0);
      guard.rotation.z = Math.PI;
      const trigger = add(new THREE.BoxGeometry(0.05, 0.17, 0.06), std(0x3a3f44, 0.4, 0.8), 0.04, -0.15, 0);
      trigger.rotation.z = 0.3;
      const muzzle = add(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 20), std(0x050607, 0.9, 0), 1.11, 0.24, 0);
      muzzle.rotation.z = Math.PI / 2;
      add(new THREE.BoxGeometry(0.06, 0.06, 0.08), steel, 1.0, 0.43, 0);
      add(new THREE.BoxGeometry(0.1, 0.06, 0.2), steel, -0.7, 0.43, 0);
      g.position.y = -0.1;
    },
  });

  // Fixed-blade knife lying across the stand.
  register("knife", {
    build({ THREE, RoundedBoxGeometry, std, add, g }) {
      const shape = new THREE.Shape();
      shape.moveTo(0, -0.12);
      shape.lineTo(1.35, -0.12);
      shape.quadraticCurveTo(1.72, -0.08, 1.86, 0.14);
      shape.lineTo(0, 0.17);
      shape.lineTo(0, -0.12);
      const blade = add(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2 }), std(0xd6dbdf, 0.16, 1), -0.25, 0, -0.02);
      blade.castShadow = true;
      add(new THREE.BoxGeometry(0.08, 0.44, 0.2), std(0x8d959c, 0.3, 1), -0.27, 0.02, 0);
      add(new RoundedBoxGeometry(0.95, 0.26, 0.18, 3, 0.07), std(0x2a1a10, 0.6, 0), -0.78, 0.02, 0);
      [-0.95, -0.6].forEach((x) => { const pin = add(new THREE.CylinderGeometry(0.03, 0.03, 0.19, 12), std(0xc9ced2, 0.25, 1), x, 0.02, 0); pin.rotation.x = Math.PI / 2; });
      g.position.set(-0.25, -0.62, 0);
      g.rotation.z = 0.18;
    },
  });

  // Claw hammer: wooden handle with a rubber grip, steel head with face and claw.
  register("hammer", {
    build({ THREE, std, add, g }) {
      const steel = std(0xaab2b8, 0.28, 1);
      add(new THREE.CylinderGeometry(0.07, 0.085, 2.0, 20), std(0x9a6a35, 0.7, 0), 0, 0, 0);
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 20), std(0x1c1f22, 0.8, 0), 0, -0.68, 0);
      add(new THREE.BoxGeometry(0.7, 0.24, 0.24), steel, 0.05, 1.0, 0);
      const face = add(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 24), steel, 0.48, 1.0, 0);
      face.rotation.z = Math.PI / 2;
      [-0.06, 0.06].forEach((z) => { const c = add(new THREE.BoxGeometry(0.48, 0.07, 0.07), steel, -0.48, 1.08, z); c.rotation.z = 0.45; });
      g.rotation.z = -0.95;
      g.position.set(0.1, -0.3, 0);
      g.scale.setScalar(0.85);
    },
  });

  // Metal pole: a long steel pipe with grip tape and open ends.
  register("pole", {
    build({ THREE, std, add, g }) {
      const steel = std(0x9aa3aa, 0.34, 1);
      add(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 24, 1, true), std(0x9aa3aa, 0.34, 1, { side: THREE.DoubleSide }), 0, 0, 0);
      add(new THREE.CylinderGeometry(0.086, 0.086, 0.5, 24), std(0x1c1f22, 0.85, 0), 0, -0.9, 0);
      [1.35, -1.35].forEach((y) => { const r = add(new THREE.TorusGeometry(0.08, 0.012, 8, 24), steel, 0, y, 0); r.rotation.x = Math.PI / 2; });
      add(new THREE.CylinderGeometry(0.083, 0.083, 0.2, 24), std(0x8a5a2b, 0.9, 0.3), 0, 0.55, 0); // a patch of rust
      g.rotation.z = 1.05;
      g.position.y = -0.35;
    },
  });

  // ---------------- Category fallbacks ----------------
  // Tools and equipment without their own model: an adjustable-style wrench.
  register("tool", {
    build({ THREE, RoundedBoxGeometry, std, add, g }) {
      const steel = std(0xb3bbc1, 0.26, 1);
      add(new RoundedBoxGeometry(0.24, 1.7, 0.1, 3, 0.04), steel, 0, 0, 0);
      const jaw = add(new THREE.TorusGeometry(0.3, 0.1, 12, 28, Math.PI * 1.5), steel, 0, 1.05, 0);
      jaw.rotation.z = -Math.PI * 0.25;
      add(new THREE.TorusGeometry(0.2, 0.07, 12, 24), steel, 0, -0.95, 0);
      g.rotation.z = -0.7;
      g.position.set(0.1, -0.35, 0);
      g.scale.setScalar(0.85);
    },
  });

  // Other resources without their own model: a wooden supply crate.
  register("crate", {
    build({ THREE, RoundedBoxGeometry, std, add }) {
      add(new RoundedBoxGeometry(1.6, 1.15, 1.15, 3, 0.04), std(0xa8743d, 0.8, 0), 0, -0.42, 0);
      const plank = std(0x6e4a20, 0.85, 0);
      [-0.1, -0.74].forEach((y) => add(new THREE.BoxGeometry(1.64, 0.08, 1.19), plank, 0, y, 0));
      [-0.76, 0.76].forEach((x) => add(new THREE.BoxGeometry(0.1, 1.17, 1.19), plank, x, -0.42, 0));
    },
  });
})();

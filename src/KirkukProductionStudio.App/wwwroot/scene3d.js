// High-Performance 60fps Offline Three.js PBR Digital Twin (Instanced Hardware + Procedural PBR Maps)
// Covers Upstream (Kirkuk Baba Dome, Wellbore, API 6A Choke) -> Midstream (Flowline/Manifold, API 12J 3-Stage,
// Heater-Treater/Desalter, Water Hydrocyclone, Gas Scrubber/Compressor/TEG, API 650 Tank & LACT).
class StudioScene3D {
  constructor(canvas, onSelectUnit) {
    this.canvas = canvas;
    this.onSelectUnit = onSelectUnit;
    this.running = false;
    this.rafId = 0;
    this.lastFrameMs = 0;
    this.speed = 0.5;
    this.simTime = 0;
    this.snapshot = null;
    this.selectedUnit = "wellheadChoke";
    this.onCrewAnchors = null;
    this.sandfaceZoom = false;
    this.activePreset = "full";

    const { THREE, OrbitControls, GLTFLoader } = window.THREE_BUNDLE;
    this.THREE = THREE;
    this.gltfLoader = GLTFLoader ? new GLTFLoader() : null;
    this._modelPromises = [];
    this._modelsReady = false;
    this._modelErrors = [];

    // Pre-allocated scratch math objects (zero heap allocations per animation frame)
    this._dummy = new THREE.Object3D();
    this._vecA = new THREE.Vector3();
    this._vecB = new THREE.Vector3();
    this._colA = new THREE.Color();
    this._colGas = new THREE.Color(0x38bdf8);
    this._colAmber = new THREE.Color(0xf59e0b);
    this._colGold = new THREE.Color(0xfacc15);
    this._colOk = new THREE.Color(0x10b981);
    this._colWarn = new THREE.Color(0xef4444);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();

    // Cache both Dark & Daylight industrial IBL environment maps once on boot
    this.envDark = window.StudioPbrAssets.createIndustrialEnvMap(THREE, this.renderer, false);
    this.envLight = window.StudioPbrAssets.createIndustrialEnvMap(THREE, this.renderer, true);

    this.camera = new THREE.PerspectiveCamera(41, 16 / 9, 0.25, 220);
    this.camera.position.set(-5.5, 12.8, 44.8);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 68;
    this.controls.target.set(-3.2, 1.3, -0.8);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };
    this.clickableMeshes = [];
    this.unitGroups = {};
    this.unitRings = {};
    this.camTween = null;

    this.dynamic = {
      chokeWheel: null,
      chokeStem: null,
      chokeStemBaseZ: 0,
      chokeTargetAngle: 0,
      chokeCurrentAngle: 0,
      chokeTargetOpenFrac: 0.5,
      chokeCurrentOpenFrac: 0.5,
      whpNeedle: null,
      whpTargetNeedleZ: 0,
      whpCurrentNeedleZ: 0,
      sepNeedles: [null, null, null],
      sepNeedleAngles: [0, 0, 0],
      treaterNeedle: null,
      treaterNeedleAngle: 0,
      gasNeedle: null,
      gasNeedleAngle: 0,
      compNeedle: null,
      compNeedleAngle: 0,
      lactNeedle: null,
      lactNeedleAngle: 0,
      compFans: [],
      sepLayers: [],
      sepBubblesInst: null,
      sepBubblesData: [],
      tankOilMesh: null,
      tankMeniscusMesh: null,
      tankHeight: 4.3,
      whGroup: null,
      whBaseX: -14.2,
      nucHalo: null,
      rbRing: null,
      drawdownCone: null,
      shockRing: null,
      shockAge: -1,
      poreInst: null,
      poreData: [],
      poreGasInst: null,
      poreGasData: [],
      tubingInst: null,
      tubingData: [],
      slugInst: null,
      slugData: [],
      sightSpools: [],
      steamInst: null,
      steamData: [],
      steamOrigin: new THREE.Vector3(8.35, 4.34, 0.95),
      flareCore: null,
      flareOuter: null,
      flareLight: null,
      flareOrigin: new THREE.Vector3(8.5, 11.28, -7.8)
    };

    this.buildLights();
    this.buildMaterials();
    this.buildPlant();
    this.applyTheme(document.documentElement.getAttribute("data-theme") || "dark");

    this.canvas.addEventListener("pointerdown", e => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener("pointerup", e => this.handlePointerUp(e));
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  buildLights() {
    const T = this.THREE;
    this.hemi = new T.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    this.scene.add(this.hemi);

    this.sun = new T.DirectionalLight(0xfff4de, 2.15);
    this.sun.position.set(16, 28, 20);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -24;
    this.sun.shadow.camera.right = 24;
    this.sun.shadow.camera.top = 14;
    this.sun.shadow.camera.bottom = -14;
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 76;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);

    this.fill = new T.DirectionalLight(0x60a5fa, 0.55);
    this.fill.position.set(-20, 12, -16);
    this.scene.add(this.fill);
  }

  buildMaterials() {
    const T = this.THREE;
    const A = window.StudioPbrAssets;
    this.tex = {
      steel: A.createStainlessMaps(T),
      concreteDark: A.createConcreteMaps(T, false),
      concreteLight: A.createConcreteMaps(T, true),
      gravelDark: A.createGravelPadMaps(T, false),
      gravelLight: A.createGravelPadMaps(T, true),
      desertDark: A.createDesertGroundMaps(T, false),
      desertLight: A.createDesertGroundMaps(T, true),
      limestone: A.createLimestoneMaps(T),
      hazard: A.createHazardStripeMap(T),
      contact: A.createContactShadowMap(T)
    };

    this.mat = {
      concrete: new T.MeshStandardMaterial({
        map: this.tex.concreteDark.map,
        bumpMap: this.tex.concreteDark.bumpMap,
        bumpScale: 0.04,
        roughness: 0.88,
        metalness: 0.06
      }),
      gravelPad: new T.MeshStandardMaterial({
        map: this.tex.gravelDark.map,
        bumpMap: this.tex.gravelDark.bumpMap,
        bumpScale: 0.08,
        roughness: 0.94,
        metalness: 0.04
      }),
      desertGround: new T.MeshStandardMaterial({
        map: this.tex.desertDark.map,
        roughness: 0.97,
        metalness: 0.02
      }),
      plinth: new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.82, metalness: 0.12 }),
      hazardCurb: new T.MeshStandardMaterial({ map: this.tex.hazard, roughness: 0.55, metalness: 0.15 }),
      skidSteel: new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.44, metalness: 0.78 }),
      paintedSlate: new T.MeshPhysicalMaterial({
        color: 0x335574,
        normalMap: this.tex.steel.normalMap,
        normalScale: new T.Vector2(0.18, 0.18),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.30,
        metalness: 0.58,
        clearcoat: 0.48,
        clearcoatRoughness: 0.22
      }),
      stainless: new T.MeshStandardMaterial({
        color: 0xd8e0e8,
        normalMap: this.tex.steel.normalMap,
        normalScale: new T.Vector2(0.32, 0.32),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.24,
        metalness: 0.92
      }),
      pipeSteel: new T.MeshStandardMaterial({
        color: 0x6b7c93,
        normalMap: this.tex.steel.normalMap,
        normalScale: new THREE_SAFE_VEC2(T, 0.22, 0.22),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.30,
        metalness: 0.84
      }),
      amberBrass: new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 }),
      valveRed: new T.MeshPhysicalMaterial({
        color: 0xdc2626,
        normalMap: this.tex.steel.normalMap,
        normalScale: new T.Vector2(0.12, 0.12),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.28,
        metalness: 0.52,
        clearcoat: 0.52,
        clearcoatRoughness: 0.18
      }),
      copper: new T.MeshStandardMaterial({ color: 0xb45309, roughness: 0.26, metalness: 0.84 }),
      glassCut: new T.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.20,
        roughness: 0.05,
        metalness: 0.08,
        clearcoat: 0.95,
        depthWrite: false
      }),
      oil: new T.MeshPhysicalMaterial({
        color: 0x92400e,
        emissive: 0x2e1202,
        emissiveIntensity: 0.14,
        roughness: 0.12,
        metalness: 0.06,
        clearcoat: 0.92,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.80
      }),
      oilMeniscus: new T.MeshPhysicalMaterial({
        color: 0xc26114,
        emissive: 0x3b1804,
        emissiveIntensity: 0.18,
        roughness: 0.06,
        metalness: 0.10,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04
      }),
      foam: new T.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.38, metalness: 0.04, transparent: true, opacity: 0.82 }),
      water: new T.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.18,
        roughness: 0.08,
        metalness: 0.06,
        clearcoat: 0.88,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.88
      }),
      gasMist: new T.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.12, depthWrite: false }),
      sepBackSteel: new T.MeshPhysicalMaterial({
        color: 0x223344,
        normalMap: this.tex.steel.normalMap,
        normalScale: new T.Vector2(0.16, 0.16),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.42,
        metalness: 0.68,
        clearcoat: 0.22,
        side: T.DoubleSide
      }),
      demisterMesh: new T.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.28,
        metalness: 0.90
      }),
      limestoneSide: new T.MeshStandardMaterial({
        map: this.tex.limestone.map,
        bumpMap: this.tex.limestone.bumpMap,
        bumpScale: 0.09,
        roughness: 0.92,
        metalness: 0.04
      }),
      limestoneTop: new T.MeshStandardMaterial({
        map: this.tex.limestone.topMap,
        roughness: 0.94,
        metalness: 0.03
      }),
      earthDeep: new T.MeshStandardMaterial({ color: 0x201913, roughness: 0.95, metalness: 0.03 }),
      burnerGlow: new T.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 1.6, roughness: 0.25 }),
      ceramic: new T.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.16, metalness: 0.08 }),
      dialWhp: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 2000, majorSteps: 4, unit: "PSI", tag: "WHP", warnFrac: 0.72, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      dialSep1: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 600, majorSteps: 6, unit: "PSIA", tag: "HP SEP", warnFrac: 0.75, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      dialSep2: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 250, majorSteps: 5, unit: "PSIA", tag: "MP SEP", warnFrac: 0.75, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      dialSep3: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 100, majorSteps: 5, unit: "PSIA", tag: "LP SEP", warnFrac: 0.75, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      dialTreater: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 100, majorSteps: 5, unit: "PSIA", tag: "TREAT", warnFrac: 0.75, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      dialGas: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 200, majorSteps: 4, unit: "PSIA", tag: "SCRUB", warnFrac: 0.75, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      dialComp: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 1500, majorSteps: 5, unit: "PSIA", tag: "COMP", warnFrac: 0.76, redFrac: 0.90 }), roughness: 0.28, metalness: 0.04 }),
      dialLact: new T.MeshStandardMaterial({ map: A.createGaugeDialMap(T, { maxVal: 1000, majorSteps: 5, unit: "PSI", tag: "LACT", warnFrac: 0.75, redFrac: 0.88 }), roughness: 0.28, metalness: 0.04 }),
      pipeOil: new T.MeshPhysicalMaterial({
        color: 0xa15318,
        normalMap: this.tex.steel.normalMap,
        normalScale: new THREE_SAFE_VEC2(T, 0.18, 0.18),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.30,
        metalness: 0.65,
        clearcoat: 0.32
      }),
      pipeGas: new T.MeshPhysicalMaterial({
        color: 0xeab308,
        normalMap: this.tex.steel.normalMap,
        normalScale: new THREE_SAFE_VEC2(T, 0.18, 0.18),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.30,
        metalness: 0.52,
        clearcoat: 0.30
      }),
      pipeWater: new T.MeshPhysicalMaterial({
        color: 0x0d9488,
        normalMap: this.tex.steel.normalMap,
        normalScale: new THREE_SAFE_VEC2(T, 0.18, 0.18),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.30,
        metalness: 0.52,
        clearcoat: 0.30
      }),
      pipeRelief: new T.MeshPhysicalMaterial({
        color: 0xdc2626,
        normalMap: this.tex.steel.normalMap,
        normalScale: new THREE_SAFE_VEC2(T, 0.18, 0.18),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.30,
        metalness: 0.50,
        clearcoat: 0.35
      }),
      safetyYellow: new T.MeshPhysicalMaterial({
        color: 0xf59e0b,
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: 0.32,
        metalness: 0.32,
        clearcoat: 0.35
      }),
      gaugeNeedle: new T.MeshStandardMaterial({ color: 0xef4444, roughness: 0.24, metalness: 0.15 })
    };

    this.glbMatMap = {
      Mat_ApiSlate: this.mat.paintedSlate,
      Mat_Stainless: this.mat.stainless,
      Mat_PipeOil: this.mat.pipeOil,
      Mat_PipeGas: this.mat.pipeGas,
      Mat_PipeWater: this.mat.pipeWater,
      Mat_PipeRelief: this.mat.pipeRelief,
      Mat_ValveRed: this.mat.valveRed,
      Mat_Brass: this.mat.amberBrass,
      Mat_DarkSteel: this.mat.skidSteel,
      Mat_Concrete: this.mat.plinth,
      Mat_SafetyYellow: this.mat.safetyYellow,
      Mat_GaugeDial: this.mat.dialWhp,
      Mat_GaugeNeedle: this.mat.gaugeNeedle,
      Mat_Copper: this.mat.copper,
      Mat_SepBack: this.mat.sepBackSteel,
      Mat_DemisterMesh: this.mat.demisterMesh,
      Mat_Burner: this.mat.burnerGlow
    };
  }

  _prepGlbInstance(root, unitId) {
    root.traverse(obj => {
      if (obj.isMesh) {
        const mName = obj.material?.name;
        if (mName && this.glbMatMap[mName]) {
          obj.material = this.glbMatMap[mName];
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (unitId) {
          obj.userData.unitId = unitId;
          this.clickableMeshes.push(obj);
        }
      }
    });
  }

  loadGlbAsset(relUrl, unitId, parentGroup, onLoaded = null) {
    if (!this.gltfLoader) {
      const err = new Error("GLTFLoader missing from THREE_BUNDLE");
      this._modelErrors.push(err.message);
      return Promise.reject(err);
    }
    const p = new Promise((resolve, reject) => {
      this.gltfLoader.load(
        relUrl,
        gltf => {
          const root = gltf.scene;
          this._prepGlbInstance(root, unitId);
          parentGroup.add(root);
          if (onLoaded) onLoaded(root);
          resolve(root);
        },
        undefined,
        err => {
          const msg = `GLB load failed (${relUrl}): ${err?.message || err}`;
          this._modelErrors.push(msg);
          window.__QA_LAST_ERR = msg;
          reject(err);
        }
      );
    });
    this._modelPromises.push(p);
    return p;
  }

  loadGlbMulti(relUrl, unitId, placements, onInstance = null) {
    if (!this.gltfLoader) {
      const err = new Error("GLTFLoader missing from THREE_BUNDLE");
      this._modelErrors.push(err.message);
      return Promise.reject(err);
    }
    const p = new Promise((resolve, reject) => {
      this.gltfLoader.load(
        relUrl,
        gltf => {
          const instances = placements.map((pl, idx) => {
            const inst = idx === 0 ? gltf.scene : gltf.scene.clone(true);
            if (pl.scale != null) inst.scale.setScalar(pl.scale);
            if (pl.pos) inst.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
            this._prepGlbInstance(inst, unitId);
            pl.parent.add(inst);
            return inst;
          });
          if (onInstance) instances.forEach((inst, idx) => onInstance(inst, idx));
          resolve(true);
        },
        undefined,
        err => {
          const msg = `GLB load failed (${relUrl}): ${err?.message || err}`;
          this._modelErrors.push(msg);
          window.__QA_LAST_ERR = msg;
          reject(err);
        }
      );
    });
    this._modelPromises.push(p);
    return p;
  }

  finalizeModelTracking() {
    Promise.allSettled(this._modelPromises).then(() => {
      this._modelsReady = true;
      if (this.scene && this.camera) this.renderer?.render(this.scene, this.camera);
    });
  }

  areModelsReady() {
    return this._modelsReady;
  }

  getDebugState() {
    return {
      modelsReady: this._modelsReady,
      modelErrors: this._modelErrors.slice(),
      xmasTreeLoaded: Boolean(this.dynamic.chokeWheel && this.dynamic.chokeStem && this.dynamic.whpNeedle),
      plantModelsLoaded: Boolean(
        this.dynamic.chokeWheel &&
        this.dynamic.sepNeedles[0] &&
        this.dynamic.sepNeedles[1] &&
        this.dynamic.sepNeedles[2] &&
        this.dynamic.treaterNeedle &&
        this.dynamic.gasNeedle &&
        this.dynamic.compNeedle &&
        this.dynamic.lactNeedle &&
        this.dynamic.compFans.length >= 2 &&
        this.dynamic.flareOuter
      ),
      activePreset: this.activePreset,
      camPos: this.camera ? this.camera.position.toArray().map(v => Number(v.toFixed(2))) : null,
      chokeWheelRotZ: this.dynamic.chokeWheel ? Number(this.dynamic.chokeWheel.rotation.z.toFixed(4)) : null,
      chokeStemPosZ: this.dynamic.chokeStem ? Number(this.dynamic.chokeStem.position.z.toFixed(4)) : null,
      chokeStemBaseZ: Number((this.dynamic.chokeStemBaseZ || 0).toFixed(4)),
      whpNeedleRotZ: this.dynamic.whpNeedle ? Number(this.dynamic.whpNeedle.rotation.z.toFixed(4)) : null,
      sep1NeedleRotZ: this.dynamic.sepNeedles[0] ? Number(this.dynamic.sepNeedles[0].rotation.z.toFixed(4)) : null,
      sep2NeedleRotZ: this.dynamic.sepNeedles[1] ? Number(this.dynamic.sepNeedles[1].rotation.z.toFixed(4)) : null,
      sep3NeedleRotZ: this.dynamic.sepNeedles[2] ? Number(this.dynamic.sepNeedles[2].rotation.z.toFixed(4)) : null,
      treaterNeedleRotZ: this.dynamic.treaterNeedle ? Number(this.dynamic.treaterNeedle.rotation.z.toFixed(4)) : null,
      gasNeedleRotZ: this.dynamic.gasNeedle ? Number(this.dynamic.gasNeedle.rotation.z.toFixed(4)) : null,
      compNeedleRotZ: this.dynamic.compNeedle ? Number(this.dynamic.compNeedle.rotation.z.toFixed(4)) : null,
      lactNeedleRotZ: this.dynamic.lactNeedle ? Number(this.dynamic.lactNeedle.rotation.z.toFixed(4)) : null
    };
  }

  addSightFlowSpool(parentGroup, x, y, z, rotY = 0, radius = 0.145, len = 0.56) {
    const T = this.THREE;
    const grp = new T.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;

    const glass = new T.Mesh(new T.CylinderGeometry(radius, radius, len, 16, 1, true), this.mat.glassCut);
    glass.rotation.z = Math.PI / 2;
    grp.add(glass);

    [-len * 0.5, len * 0.5].forEach(fx => {
      const fl = new T.Mesh(new T.CylinderGeometry(radius * 1.48, radius * 1.48, 0.06, 14), this.mat.stainless);
      fl.rotation.z = Math.PI / 2;
      fl.position.x = fx;
      fl.castShadow = true;
      grp.add(fl);
    });

    const coreMat = new T.MeshPhysicalMaterial({
      color: 0xa15318,
      emissive: 0x3b1e08,
      emissiveIntensity: 0.2,
      roughness: 0.18,
      metalness: 0.06,
      transparent: true,
      opacity: 0.85
    });
    const fluidCore = new T.Mesh(new T.CylinderGeometry(radius * 0.72, radius * 0.72, len * 0.96, 14), coreMat);
    fluidCore.rotation.z = Math.PI / 2;
    grp.add(fluidCore);

    parentGroup.add(grp);
    this.dynamic.sightSpools.push({ fluidCore, coreMat, baseRadius: radius * 0.72 });
    return grp;
  }

  addContactShadow(x, z, w, d) {
    const T = this.THREE;
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({ map: this.tex.contact, transparent: true, opacity: 0.55, depthWrite: false })
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, 0.015, z);
    this.scene.add(plane);
  }

  registerUnit(unitId, group, ringPos, radius = 2.0) {
    const T = this.THREE;
    this.unitGroups[unitId] = group;
    group.traverse(obj => {
      if (obj.isMesh) {
        obj.userData.unitId = unitId;
        this.clickableMeshes.push(obj);
      }
    });
    const ringGeo = new T.RingGeometry(radius, radius + 0.15, 48);
    const ringMat = new T.MeshBasicMaterial({ color: 0xf59e0b, side: T.DoubleSide, transparent: true, opacity: 0.0 });
    const ring = new T.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ringPos.x, ringPos.y + 0.04, ringPos.z);
    this.scene.add(ring);
    this.unitRings[unitId] = ring;
  }

  addPipePath(points, radius = 0.11, mat = null, flangeTransforms = null) {
    const T = this.THREE;
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(p[0], p[1], p[2])), false, "catmullrom", 0.06);
    const mesh = new T.Mesh(
      new T.TubeGeometry(curve, Math.max(14, points.length * 9), radius, 12, false),
      mat || this.mat.pipeSteel
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    if (flangeTransforms) {
      [points[0], points[points.length - 1]].forEach((pt, idx) => {
        const nextPt = idx === 0 ? points[1] : points[points.length - 2];
        flangeTransforms.push({ pt, nextPt, r: radius });
      });
    }
    return curve;
  }

  // API 12J Torispherical Separator with Internal Diverter, Weir Baffle, Demister Pad & Plinth Saddles
  createConformingFluidMesh(xLen, material, xCenter = 0) {
    const T = this.THREE;
    const geo = new T.BoxGeometry(xLen, 1, 1, 10, 6, 1);
    const pos = geo.attributes.position;
    const orig = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      orig[i * 3] = pos.getX(i);
      orig[i * 3 + 1] = pos.getY(i) + 0.5; // normalized [0..1]
      orig[i * 3 + 2] = pos.getZ(i) > 0 ? 1 : -1;
    }
    geo.userData.orig = orig;
    const mesh = new T.Mesh(geo, material);
    mesh.position.x = xCenter;
    return mesh;
  }

  deformConformingBand(mesh, rInner, yBot, yTop, wavePhase, waveAmp) {
    if (!mesh) return;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const orig = geo.userData.orig;
    if (!orig) return;
    const rLim = rInner * 0.975;
    const safeTop = Math.max(yBot + 0.025, yTop);
    for (let i = 0; i < pos.count; i++) {
      const ox = orig[i * 3];
      const uY = orig[i * 3 + 1];
      const signZ = orig[i * 3 + 2];
      const ripple = waveAmp > 0 ? Math.sin(ox * 4.2 - wavePhase) * waveAmp * uY : 0;
      const wy = Math.max(-rLim, Math.min(rLim, yBot + uY * (safeTop - yBot) + ripple));
      const halfZ = Math.sqrt(Math.max(0.004, rInner * rInner - wy * wy));
      pos.setXYZ(i, ox, wy, signZ * halfZ);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  deformWeirOverflowBand(mesh, rInner, yOilTop, weirCrestY, ySumpTop, wavePhase, isShutIn) {
    if (!mesh) return;
    const head = yOilTop - weirCrestY;
    if (isShutIn || head <= 0.008) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const orig = geo.userData.orig;
    if (!orig) return;
    const rLim = rInner * 0.975;
    let maxAbsX = 0.01;
    for (let i = 0; i < pos.count; i++) maxAbsX = Math.max(maxAbsX, Math.abs(orig[i * 3]));
    const crestThick = Math.min(0.11, Math.max(0.032, head));
    for (let i = 0; i < pos.count; i++) {
      const ox = orig[i * 3];
      const uY = orig[i * 3 + 1];
      const signZ = orig[i * 3 + 2];
      const uX = (ox + maxAbsX) / (2 * maxAbsX);
      let yBotLocal;
      let yTopLocal;
      if (uX <= 0.28) {
        const uApproach = uX / 0.28;
        yBotLocal = weirCrestY - 0.005;
        yTopLocal = weirCrestY + crestThick * (1.0 - 0.22 * uApproach);
      } else {
        const tDrop = (uX - 0.28) / 0.72;
        const dropSpan = Math.max(0.04, weirCrestY - (ySumpTop - 0.015));
        const yMid = weirCrestY - tDrop * tDrop * dropSpan;
        const thick = crestThick * (0.78 - 0.32 * tDrop);
        yBotLocal = yMid - thick * 0.45;
        yTopLocal = yMid + thick * 0.55;
      }
      const ripple = Math.sin(ox * 8.0 - wavePhase * 1.4) * 0.006 * uY;
      const wy = Math.max(-rLim, Math.min(rLim, yBotLocal + uY * Math.max(0.016, yTopLocal - yBotLocal) + ripple));
      const halfZ = Math.sqrt(Math.max(0.004, rInner * rInner - wy * wy));
      pos.setXYZ(i, ox, wy, signZ * halfZ);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  buildPlant() {
    const T = this.THREE;
    const flangeList = [];
    const sleeperList = [];
    const bollardList = [];
    const ladderRungs = [];

    // =========================================================================
    // 0. KIRKUK GRADED GRAVEL WELLPAD, VIEWING TRENCH CUTOUT & TERRAIN SKIRT
    // =========================================================================
    this.tex.desertDark.map.repeat.set(0.075, 0.075);
    this.tex.desertLight.map.repeat.set(0.075, 0.075);
    const desertShape = new T.Shape();
    desertShape.moveTo(-130, -110);
    desertShape.lineTo(130, -110);
    desertShape.lineTo(130, 110);
    desertShape.lineTo(-130, 110);
    desertShape.closePath();

    // Cut viewing-trench window (world x in [-19.2 .. -9.2], world z in [-3.4 .. +10.8] -> shapeY = -z in [-10.8 .. +3.4])
    const pitHole = new T.Path();
    pitHole.moveTo(-19.2, -10.8);
    pitHole.lineTo(-9.2, -10.8);
    pitHole.lineTo(-9.2, 3.4);
    pitHole.lineTo(-19.2, 3.4);
    pitHole.closePath();
    desertShape.holes.push(pitHole);

    const desertFloor = new T.Mesh(new T.ShapeGeometry(desertShape), this.mat.desertGround);
    desertFloor.rotation.x = -Math.PI / 2;
    desertFloor.position.set(0.0, -0.44, 0.0);
    desertFloor.receiveShadow = true;
    this.scene.add(desertFloor);

    // Sunken viewing trench base floor & sloped front viewing apron (world z = +2.4 .. +10.8)
    const pitFloor = new T.Mesh(new T.PlaneGeometry(10.4, 14.4), this.mat.earthDeep);
    pitFloor.rotation.x = -Math.PI / 2;
    pitFloor.position.set(-14.2, -6.55, 3.7);
    pitFloor.receiveShadow = true;
    this.scene.add(pitFloor);

    const pitSlopeFront = new T.Mesh(new T.BoxGeometry(10.2, 0.30, 8.6), this.mat.concrete);
    pitSlopeFront.position.set(-14.2, -3.55, 6.95);
    pitSlopeFront.rotation.x = -0.78;
    pitSlopeFront.receiveShadow = true;
    this.scene.add(pitSlopeFront);

    [-19.25, -9.15].forEach(px => {
      const sideLiner = new T.Mesh(new T.BoxGeometry(0.24, 6.2, 14.3), this.mat.concrete);
      sideLiner.position.set(px, -3.5, 3.7);
      sideLiner.receiveShadow = true;
      this.scene.add(sideLiner);
    });

    // Main graded compacted gravel pad (x = -10.4 .. +22.2, z = -11.7 .. +9.3)
    const gravelMain = new T.Mesh(new T.BoxGeometry(32.6, 0.28, 21.0), this.mat.gravelPad);
    gravelMain.position.set(5.9, -0.14, -1.2);
    gravelMain.receiveShadow = true;
    this.scene.add(gravelMain);
    this.padMesh = gravelMain;

    // Rear wellhead gravel apron wrapping cleanly behind geological cutaway trench (x = -18.2 .. -10.4, z = -11.7 .. -3.25)
    const gravelWellApron = new T.Mesh(new T.BoxGeometry(7.8, 0.28, 8.45), this.mat.gravelPad);
    gravelWellApron.position.set(-14.3, -0.14, -7.475);
    gravelWellApron.receiveShadow = true;
    this.scene.add(gravelWellApron);

    // Sloped gravel batter embankments blending pad cleanly down to Kirkuk terrain
    const addBatter = (x, z, w, d, tiltX, tiltZ) => {
      const sk = new T.Mesh(new T.BoxGeometry(w, 0.22, d), this.mat.gravelPad);
      sk.position.set(x, -0.22, z);
      sk.rotation.set(tiltX, 0, tiltZ);
      sk.receiveShadow = true;
      this.scene.add(sk);
    };
    addBatter(5.9, 9.56, 33.0, 0.85, 0.48, 0);
    addBatter(2.0, -11.96, 40.6, 0.85, -0.48, 0);
    addBatter(22.46, -1.2, 0.85, 21.4, 0, -0.48);
    addBatter(-18.46, -7.475, 0.85, 8.9, 0, 0.48);

    // Raised concrete containment kerbs around process pad & hazard access strips
    const kerbSpecs = [
      [5.9, 0.08, 9.22, 32.4, 0.16, 0.22],
      [2.0, 0.08, -11.62, 40.2, 0.16, 0.22],
      [22.10, 0.08, -1.2, 0.22, 0.16, 20.9],
      [-10.30, 0.08, 4.7, 0.22, 0.16, 9.2]
    ];
    kerbSpecs.forEach(k => {
      const m = new T.Mesh(new T.BoxGeometry(k[3], k[4], k[5]), this.mat.concrete);
      m.position.set(k[0], k[1], k[2]);
      m.receiveShadow = true;
      m.castShadow = true;
      this.scene.add(m);
    });

    const hazardApron = new T.Mesh(new T.BoxGeometry(6.2, 0.05, 0.24), this.mat.hazardCurb);
    hazardApron.position.set(-7.1, 0.025, 9.0);
    this.scene.add(hazardApron);

    this.gridHelper = new T.GridHelper(90, 90, 0x38bdf8, 0x1e293b);
    this.gridHelper.position.y = -0.43;
    this.gridHelper.material.opacity = 0.05;
    this.gridHelper.material.transparent = true;
    this.scene.add(this.gridHelper);

    // =========================================================================
    // 1. UPSTREAM: KIRKUK BABA DOME CUTAWAY TRENCH, p(r) CONE, rb BANK & WELLBORE
    // =========================================================================
    const wx = -14.2;
    const resGroup = new T.Group();

    const payMats = [
      this.mat.limestoneSide,
      this.mat.limestoneSide,
      this.mat.limestoneTop,
      this.mat.earthDeep,
      this.mat.limestoneSide,
      this.mat.limestoneSide
    ];
    const payBlock = new T.Mesh(new T.BoxGeometry(7.6, 5.8, 5.6), payMats);
    payBlock.position.set(wx, -2.9, -0.4);
    payBlock.receiveShadow = true;
    resGroup.add(payBlock);

    const baseRock = new T.Mesh(new T.BoxGeometry(7.6, 1.3, 5.6), this.mat.earthDeep);
    baseRock.position.set(wx, -6.45, -0.4);
    resGroup.add(baseRock);

    // Shored concrete cellar trench retaining kerbs & overburden collar framing the geological cutaway
    [-18.08, -10.32].forEach(txWall => {
      const wall = new T.Mesh(new T.BoxGeometry(0.24, 0.56, 5.8), this.mat.concrete);
      wall.position.set(txWall, -0.02, -0.4);
      wall.castShadow = true;
      wall.receiveShadow = true;
      resGroup.add(wall);
    });
    const backTrenchWall = new T.Mesh(new T.BoxGeometry(7.96, 0.42, 0.28), this.mat.concrete);
    backTrenchWall.position.set(wx, 0.04, -3.22);
    backTrenchWall.receiveShadow = true;
    resGroup.add(backTrenchWall);

    // Expanding Two-Phase Gas-Liberation Bank Halo (r_b) around perforations
    const haloGeo = new T.CylinderGeometry(1, 1, 2.35, 36, 1, true);
    const haloMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, side: T.DoubleSide, depthWrite: false });
    const halo = new T.Mesh(haloGeo, haloMat);
    halo.position.set(wx, -4.45, 2.35);
    resGroup.add(halo);
    this.dynamic.nucHalo = halo;

    // Bright r_b perimeter boundary ring on payzone front/top face
    const rbRingGeo = new T.RingGeometry(0.95, 1.04, 48);
    const rbRingMat = new T.MeshBasicMaterial({ color: 0xfacc15, side: T.DoubleSide, transparent: true, opacity: 0.0 });
    const rbRing = new T.Mesh(rbRingGeo, rbRingMat);
    rbRing.rotation.x = -Math.PI / 2;
    rbRing.position.set(wx, -3.26, 2.35);
    resGroup.add(rbRing);
    this.dynamic.rbRing = rbRing;

    // Live 3D Radial p(r) Pressure Drawdown Cone (Lathe cone around wellbore throat)
    const conePts = [];
    for (let i = 0; i <= 14; i++) {
      const rFrac = i / 14;
      const rad = 0.42 + rFrac * 3.15;
      const yDip = -1.0 + Math.pow(rFrac, 0.55) * 1.0; // scale.y drives depth dynamically
      conePts.push(new T.Vector2(rad, yDip));
    }
    const coneGeo = new T.LatheGeometry(conePts, 36);
    const coneMat = new T.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.36 });
    const drawdownCone = new T.Mesh(coneGeo, coneMat);
    drawdownCone.position.set(wx, -1.6, 2.35);
    resGroup.add(drawdownCone);
    this.dynamic.drawdownCone = drawdownCone;

    // 1st-Bubble Nucleation Shockwave Ring at Sandface
    const shockMat = new T.MeshBasicMaterial({ color: 0xfde047, side: T.DoubleSide, transparent: true, opacity: 0.0 });
    const shockRing = new T.Mesh(new T.RingGeometry(0.85, 1.02, 48), shockMat);
    shockRing.position.set(wx, -4.45, 2.52);
    resGroup.add(shockRing);
    this.dynamic.shockRing = shockRing;

    // InstancedMesh 1: Radial Pore Oil Inflow Particles (28 droplets, 1 draw call)
    const sphere8 = new T.SphereGeometry(0.085, 8, 8);
    const poreInst = new T.InstancedMesh(sphere8, new T.MeshBasicMaterial({ color: 0xffffff }), 28);
    poreInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 28; i++) {
      this.dynamic.poreData.push({ angle: (i / 28) * Math.PI * 2, y: -5.3 + (i % 7) * 0.28, prog: (i * 0.13) % 1 });
      poreInst.setColorAt(i, this._colAmber);
    }
    resGroup.add(poreInst);
    this.dynamic.poreInst = poreInst;

    // InstancedMesh 2: Rock Pore Gas Micro-Bubbles evolving inside r_b bank (26 bubbles, 1 draw call)
    const poreGasInst = new T.InstancedMesh(sphere8, new T.MeshBasicMaterial({ color: 0x67e8f9 }), 26);
    poreGasInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 26; i++) {
      this.dynamic.poreGasData.push({
        angle: (i * 2.39996) % (Math.PI * 2),
        radFrac: 0.12 + ((i * 0.37) % 0.84),
        y: -5.35 + ((i * 0.29) % 1.9),
        phase: i * 0.7
      });
    }
    resGroup.add(poreGasInst);
    this.dynamic.poreGasInst = poreGasInst;

    this.scene.add(resGroup);
    this.registerUnit("reservoir", resGroup, new T.Vector3(wx, 0.0, 0.5), 3.6);

    // Production Casing, Cement Sheath, Packers, Perforations & Cutaway Tubing
    const wellGroup = new T.Group();
    const casing = new T.Mesh(new T.CylinderGeometry(0.58, 0.58, 6.2, 20, 1, true, Math.PI * 0.35, Math.PI * 1.3), this.mat.skidSteel);
    casing.position.set(wx, -3.1, 2.35);
    wellGroup.add(casing);

    const packer = new T.Mesh(new T.CylinderGeometry(0.56, 0.56, 0.36, 18), this.mat.amberBrass);
    packer.position.set(wx, -3.1, 2.35);
    wellGroup.add(packer);

    const tubingGlass = new T.Mesh(new T.CylinderGeometry(0.33, 0.33, 6.3, 20, 1, true), this.mat.glassCut);
    tubingGlass.position.set(wx, -3.1, 2.35);
    wellGroup.add(tubingGlass);

    const oilCore = new T.Mesh(
      new T.CylinderGeometry(0.27, 0.27, 6.2, 16),
      new T.MeshStandardMaterial({ color: 0x78350f, transparent: true, opacity: 0.45, roughness: 0.2 })
    );
    oilCore.position.set(wx, -3.1, 2.35);
    wellGroup.add(oilCore);

    // InstancedMesh 3: Rising Bubbles / Tracers inside Wellbore Tubing (24 items, 1 draw call)
    const tubingInst = new T.InstancedMesh(new T.SphereGeometry(0.095, 10, 10), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 }), 24);
    tubingInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 24; i++) {
      this.dynamic.tubingData.push({
        prog: i / 24,
        xOff: Math.sin(i * 2.3) * 0.13,
        zOff: Math.cos(i * 1.9) * 0.13,
        isHero: i === 0
      });
      tubingInst.setColorAt(i, this._colGas);
    }
    wellGroup.add(tubingInst);
    this.dynamic.tubingInst = tubingInst;

    // InstancedMesh 3b: Bullet-Domed Taylor Gas Slugs rising inside Tubing (8 slugs, 1 draw call)
    const slugInst = new T.InstancedMesh(new T.SphereGeometry(0.155, 12, 10), new T.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.14, transparent: true, opacity: 0.90 }), 8);
    slugInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 8; i++) {
      this.dynamic.slugData.push({ prog: i / 8, xOff: (i % 2 === 0 ? 1 : -1) * 0.025 });
    }
    wellGroup.add(slugInst);
    this.dynamic.slugInst = slugInst;

    this.scene.add(wellGroup);
    this.registerUnit("wellbore", wellGroup, new T.Vector3(wx, 0.0, 2.35), 1.35);

    // =========================================================================
    // 2. API 6A CHRISTMAS TREE & ROTATING CHOKE HANDWHEEL (Blender 5.3 GLB)
    // =========================================================================
    const whGroup = new T.Group();
    const treeMount = new T.Group();
    treeMount.position.set(wx, 0, 2.35);
    whGroup.add(treeMount);
    this.loadGlbAsset("models/xmas_tree.glb", "wellheadChoke", treeMount, root => {
      this.dynamic.chokeWheel = root.getObjectByName("Choke_Handwheel") || null;
      this.dynamic.chokeStem = root.getObjectByName("Choke_Stem") || null;
      this.dynamic.chokeStemBaseZ = this.dynamic.chokeStem ? this.dynamic.chokeStem.position.z : 0;
      this.dynamic.whpNeedle = root.getObjectByName("Gauge_Needle_WHP") || null;
    });

    this.scene.add(whGroup);
    this.dynamic.whGroup = whGroup;
    this.dynamic.whBaseX = 0;
    this.registerUnit("wellheadChoke", whGroup, new T.Vector3(wx + 0.5, 0.0, 2.35), 1.85);

    // =========================================================================
    // 3. FLOWLINE, CONCRETE SLEEPERS, SIGHT-FLOW SPOOLS & PRODUCTION MANIFOLD
    // =========================================================================
    const manGroup = new T.Group();
    this.addPipePath(
      [[wx + 1.78, 2.1, 2.35], [-11.2, 2.1, 2.35], [-10.3, 0.72, 2.0], [-7.6, 0.72, 1.4]],
      0.125,
      this.mat.pipeOil,
      flangeList
    );
    this.addSightFlowSpool(manGroup, -8.9, 0.72, 1.69, -0.21, 0.145, 0.56);

    const manSkid = new T.Mesh(new T.BoxGeometry(2.7, 0.24, 1.9), this.mat.skidSteel);
    manSkid.position.set(-7.2, 0.12, 1.1);
    manSkid.castShadow = true;
    manGroup.add(manSkid);
    this.addContactShadow(-7.2, 1.1, 3.4, 2.5);

    const header = new T.Mesh(new T.CylinderGeometry(0.20, 0.20, 2.3, 18), this.mat.stainless);
    header.rotation.z = Math.PI / 2;
    header.position.set(-7.2, 0.72, 1.4);
    header.castShadow = true;
    manGroup.add(header);

    for (let v = 0; v < 3; v++) {
      const vt = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.68, 12), this.mat.valveRed);
      vt.position.set(-7.9 + v * 0.7, 1.1, 1.4);
      manGroup.add(vt);
      const act = new T.Mesh(new T.CylinderGeometry(0.18, 0.16, 0.14, 14), this.mat.amberBrass);
      act.position.set(-7.9 + v * 0.7, 1.48, 1.4);
      manGroup.add(act);
    }
    this.scene.add(manGroup);
    this.registerUnit("flowlineManifold", manGroup, new T.Vector3(-7.2, 0.0, 1.1), 1.95);

    this.addPipePath(
      [[-6.0, 0.72, 1.4], [-5.45, 0.72, 0.90], [-5.08, 1.74, 0.4]],
      0.13,
      this.mat.pipeOil,
      flangeList
    );
    this.addSightFlowSpool(manGroup, -5.55, 0.72, 1.10, 0.58, 0.15, 0.52);

    // Pipe-rack sleepers under surface flowlines & headers + safety bollards around key skids
    [
      [-9.8, 0.34, 1.90, 0.32, 0.68, 1.0],
      [-5.5, 0.34, 1.05, 0.32, 0.68, 1.0],
      [-1.2, 0.22, 4.70, 0.28, 0.44, 0.9],
      [2.6,  0.22, 4.70, 0.28, 0.44, 0.9],
      [5.2,  0.54, 0.65, 0.28, 1.08, 0.9],
      [9.9,  0.34, -0.35, 0.28, 0.68, 0.9],
      [19.2, 0.30, 0.20, 0.28, 0.60, 0.9],
      [8.6,  0.30, -4.90, 0.28, 0.60, 0.9],
      [3.8,  0.48, -7.80, 0.28, 0.96, 0.9]
    ].forEach(sl => sleeperList.push({ x: sl[0], y: sl[1], z: sl[2], sx: sl[3], sy: sl[4], sz: sl[5] }));

    [
      [-18.08, 1.4, 0.26], [-18.08, -1.6, 0.26], [-10.32, 1.4, 0.26], [-10.32, -1.6, 0.26],
      [-8.7, 2.3, 0], [-5.7, 2.3, 0],
      [-4.6, 2.5, 0], [4.6, 2.5, 0],
      [5.3, 6.2, 0], [9.4, 6.2, 0],
      [15.4, 1.6, 0], [18.9, 1.6, 0], [18.9, -1.2, 0],
      [5.5, -6.2, 0], [10.8, -6.2, 0]
    ].forEach(b => bollardList.push({ x: b[0], z: b[1], y: b[2] }));

    // =========================================================================
    // 4. API 12J 3-STAGE SEPARATOR TRAIN (Blender GLB + Conforming Live Fluids)
    // =========================================================================
    const sepGroup = new T.Group();
    const sepSpecs = [
      { x: -3.2, scale: 1.000, r: 0.940, len: 2.60, y: 1.62 },
      { x:  0.1, scale: 0.915, r: 0.860, len: 2.38, y: 1.50 },
      { x:  3.2, scale: 0.835, r: 0.785, len: 2.17, y: 1.39 }
    ];

    const sepPlinth = new T.Mesh(new T.BoxGeometry(9.2, 0.22, 2.5), this.mat.concrete);
    sepPlinth.position.set(0.0, 0.11, 0.4);
    sepPlinth.receiveShadow = true;
    sepGroup.add(sepPlinth);
    this.addContactShadow(0.0, 0.4, 9.8, 3.2);

    // Rear service catwalk & handrail behind separator train so front cutaway windows stay 100% unobstructed
    const catwalk = new T.Mesh(new T.BoxGeometry(8.6, 0.08, 0.72), this.mat.skidSteel);
    catwalk.position.set(0.0, 0.96, -1.04);
    catwalk.castShadow = true;
    sepGroup.add(catwalk);

    for (let lx = -4.0; lx <= 4.0; lx += 1.0) {
      ladderRungs.push({ x: lx, y: 1.46, z: -1.36, sx: 0.04, sy: 0.95, sz: 0.04 });
    }
    ladderRungs.push({ x: 0.0, y: 1.92, z: -1.36, sx: 8.2, sy: 0.045, sz: 0.045 });
    ladderRungs.push({ x: 0.0, y: 1.46, z: -1.36, sx: 8.2, sy: 0.035, sz: 0.035 });

    const sepPlacements = sepSpecs.map(sp => ({
      parent: sepGroup,
      pos: [sp.x, sp.y, 0.4],
      scale: sp.scale
    }));
    this.loadGlbMulti("models/separator_stage.glb", "separatorTrain", sepPlacements, (inst, idx) => {
      const ndl = inst.getObjectByName("Gauge_Needle_Sep") || null;
      if (ndl) ndl.name = `Gauge_Needle_Sep${idx + 1}`;
      this.dynamic.sepNeedles[idx] = ndl;
      const dial = inst.getObjectByName("Sep_Gauge_Dial");
      const dialMats = [this.mat.dialSep1, this.mat.dialSep2, this.mat.dialSep3];
      if (dial && dialMats[idx]) dial.material = dialMats[idx];
    });

    sepSpecs.forEach((sp, idx) => {
      // Front armored curved inspection window aligned with Blender cutaway arc
      const glassGeo = new T.CylinderGeometry(sp.r * 1.008, sp.r * 1.008, sp.len * 0.99, 20, 1, true, -Math.PI * 0.43, Math.PI * 0.86);
      glassGeo.rotateZ(Math.PI / 2);
      const frontGlass = new T.Mesh(glassGeo, this.mat.glassCut);
      frontGlass.position.set(sp.x, sp.y, 0.4);
      sepGroup.add(frontGlass);

      const rIn = sp.r * 0.945;
      // Settling section strictly left of solid weir (weir at +0.19*len): [-0.465*len .. +0.180*len]
      const setLen = sp.len * 0.645;
      const setX = sp.x - sp.len * 0.1425;
      // Oil bucket compartment strictly right of weir (zero water right of weir): [+0.200*len .. +0.485*len]
      const sumpLen = sp.len * 0.285;
      const sumpX = sp.x + sp.len * 0.3425;
      // Overflow crest cascading sheet over weir at +0.19*len: [+0.160*len .. +0.265*len]
      const overLen = sp.len * 0.105;
      const overX = sp.x + sp.len * 0.2125;

      const watMesh = this.createConformingFluidMesh(setLen, this.mat.water, setX);
      watMesh.position.set(setX, sp.y, 0.4);
      sepGroup.add(watMesh);

      const oilMesh = this.createConformingFluidMesh(setLen, this.mat.oil, setX);
      oilMesh.position.set(setX, sp.y, 0.4);
      sepGroup.add(oilMesh);

      const oilMeniscus = this.createConformingFluidMesh(setLen * 0.99, this.mat.oilMeniscus, setX);
      oilMeniscus.position.set(setX, sp.y, 0.4);
      sepGroup.add(oilMeniscus);

      const foamMesh = this.createConformingFluidMesh(setLen * 0.96, this.mat.foam, setX);
      foamMesh.position.set(setX, sp.y, 0.4);
      sepGroup.add(foamMesh);

      const overflowMesh = this.createConformingFluidMesh(overLen, this.mat.oil, overX);
      overflowMesh.position.set(overX, sp.y, 0.4);
      sepGroup.add(overflowMesh);

      const sumpMesh = this.createConformingFluidMesh(sumpLen, this.mat.oil, sumpX);
      sumpMesh.position.set(sumpX, sp.y, 0.4);
      sepGroup.add(sumpMesh);

      const sumpMeniscus = this.createConformingFluidMesh(sumpLen * 0.98, this.mat.oilMeniscus, sumpX);
      sumpMeniscus.position.set(sumpX, sp.y, 0.4);
      sepGroup.add(sumpMeniscus);

      const gasMesh = this.createConformingFluidMesh(sp.len * 0.92, this.mat.gasMist, sp.x);
      gasMesh.position.set(sp.x, sp.y, 0.4);
      sepGroup.add(gasMesh);

      const weirCrestY = -0.22 * sp.scale;
      this.dynamic.sepLayers.push({
        watMesh, oilMesh, oilMeniscus, foamMesh, overflowMesh, sumpMesh, sumpMeniscus, gasMesh,
        sp, rIn, weirCrestY, yWatTop: -rIn * 0.5, yOilTop: weirCrestY + 0.05
      });

      if (idx < 2) {
        const nextSp = sepSpecs[idx + 1];
        const oilOutX = sp.x + 1.06 * sp.scale;
        const oilOutY = sp.y - 1.32 * sp.scale;
        const nextInX = nextSp.x - nextSp.len * 0.5 - 0.58 * nextSp.scale;
        const nextInY = nextSp.y + 0.12 * nextSp.scale;
        this.addPipePath(
          [[oilOutX, oilOutY, 0.4], [oilOutX + 0.18, 0.34, 0.4], [nextInX - 0.16, nextInY, 0.4], [nextInX, nextInY, 0.4]],
          0.095,
          this.mat.pipeOil,
          flangeList
        );
      }
    });

    // InstancedMesh 4b: Smooth Spherical Gas Bubbles rising strictly within Oil Phase to Gas-Oil Meniscus (60 items, 1 draw call)
    const sepBubGeo = new T.SphereGeometry(0.032, 12, 12);
    const sepBubInst = new T.InstancedMesh(sepBubGeo, new T.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.10,
      clearcoat: 0.95,
      transparent: true,
      opacity: 0.90
    }), 60);
    sepBubInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 60; i++) {
      this.dynamic.sepBubblesData.push({
        stageIdx: i % 3,
        prog: ((i * 0.173) % 1),
        uX: ((i * 0.37) % 1),
        zFrac: (((i * 0.53) % 1) - 0.5) * 1.10,
        phase: i * 0.91
      });
    }
    sepGroup.add(sepBubInst);
    this.dynamic.sepBubblesInst = sepBubInst;
    this.scene.add(sepGroup);
    this.registerUnit("separatorTrain", sepGroup, new T.Vector3(0.0, 0.0, 0.4), 4.3);

    // =========================================================================
    // 5. GAS SCRUBBER, RECIPROCATING COMPRESSOR, TEG & ELEVATED FLARE STACK (GLBs)
    // =========================================================================
    const gasGroup = new T.Group();
    this.addContactShadow(0.2, -4.9, 9.0, 4.0);

    // Overhead gas pipe rack stanchions
    [-2.4, 0.2, 2.6].forEach(rx => {
      ladderRungs.push({ x: rx, y: 1.5, z: -2.2, sx: 0.14, sy: 3.0, sz: 0.14 });
    });
    ladderRungs.push({ x: 0.1, y: 2.95, z: -2.2, sx: 5.4, sy: 0.12, sz: 0.14 });

    sepSpecs.forEach(sp => {
      this.addPipePath([[sp.x, sp.y + sp.r + 0.38, 0.4], [sp.x, 3.05, -2.2], [-2.4, 2.35, -4.9]], 0.085, this.mat.pipeGas);
    });

    const gasMount = new T.Group();
    gasMount.position.set(0.2, 0.0, -4.9);
    gasGroup.add(gasMount);
    this.loadGlbAsset("models/gas_conditioning.glb", "gasConditioning", gasMount, root => {
      const f1 = root.getObjectByName("Fan_Rotor_1");
      const f2 = root.getObjectByName("Fan_Rotor_2");
      if (f1) this.dynamic.compFans.push(f1);
      if (f2) this.dynamic.compFans.push(f2);
      this.dynamic.gasNeedle = root.getObjectByName("Gauge_Needle_Gas") || null;
      this.dynamic.compNeedle = root.getObjectByName("Gauge_Needle_Comp") || null;
      const gDial = root.getObjectByName("Scrubber_Gauge_Dial");
      if (gDial) gDial.material = this.mat.dialGas;
      const cDial = root.getObjectByName("Comp_Gauge_Dial");
      if (cDial) cDial.material = this.mat.dialComp;
    });

    // Transparent sight jacket over cutaway TEG bubble-cap tray bay
    const tegGlass = new T.Mesh(
      new T.CylinderGeometry(0.555, 0.555, 2.30, 20, 1, true, -Math.PI * 0.35, Math.PI * 0.70),
      this.mat.glassCut
    );
    tegGlass.position.set(2.9, 3.78, -4.9);
    gasGroup.add(tegGlass);

    // Sales Gas Export Header from TEG top (dropped cleanly onto pad sleepers) & Blowdown Header to Flare KO Drum
    this.addPipePath([[2.9, 5.25, -4.9], [6.4, 5.25, -4.9], [6.4, 0.65, -4.9], [10.4, 0.65, -4.9]], 0.105, this.mat.pipeGas, flangeList);
    this.addPipePath([[-2.4, 3.30, -4.9], [-2.4, 3.65, -7.8], [4.4, 3.65, -7.8], [5.02, 1.00, -7.8]], 0.105, this.mat.pipeRelief);

    // Elevated Derrick-Mast Flare Stack + KO Drum + Multi-Layer Feathered Flame & Smoke Wisps at Flare_Tip
    const flareMount = new T.Group();
    flareMount.position.set(8.5, 0.0, -7.8);
    gasGroup.add(flareMount);
    this.addContactShadow(8.5, -7.8, 5.4, 4.6);

    const makeFlameTex = (isCore) => {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 256;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, 128, 256);
      const lobes = isCore ? [[64, 178, 34, 68]] : [[64, 165, 52, 88], [52, 130, 34, 72], [76, 118, 30, 68], [62, 84, 24, 58]];
      lobes.forEach(([lx, ly, rx, ry], li) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        if (isCore) {
          g.addColorStop(0.0, "rgba(255, 255, 240, 1.0)");
          g.addColorStop(0.45, "rgba(254, 240, 138, 0.88)");
          g.addColorStop(0.82, "rgba(251, 146, 60, 0.30)");
          g.addColorStop(1.0, "rgba(249, 115, 22, 0.0)");
        } else {
          const alphaScale = li === 0 ? 0.92 : 0.62;
          g.addColorStop(0.0, `rgba(254, 215, 130, ${alphaScale})`);
          g.addColorStop(0.38, `rgba(249, 115, 22, ${0.78 * alphaScale})`);
          g.addColorStop(0.75, `rgba(220, 38, 38, ${0.32 * alphaScale})`);
          g.addColorStop(1.0, "rgba(180, 30, 10, 0.0)");
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    };

    const flareGroup = new T.Group();
    const flameOuterMat = new T.SpriteMaterial({
      map: makeFlameTex(false),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: T.AdditiveBlending
    });
    const flameOuter = new T.Group();
    const outerMain = new T.Sprite(flameOuterMat);
    outerMain.center.set(0.5, 0.08);
    outerMain.scale.set(1.65, 3.05, 1.0);
    const outerTrail = new T.Sprite(flameOuterMat);
    outerTrail.center.set(0.42, 0.02);
    outerTrail.scale.set(1.25, 2.55, 1.0);
    outerTrail.position.set(0.10, 0.35, 0.0);
    flameOuter.add(outerMain);
    flameOuter.add(outerTrail);

    const flameCoreMat = new T.SpriteMaterial({
      map: makeFlameTex(true),
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: T.AdditiveBlending
    });
    const flameCore = new T.Sprite(flameCoreMat);
    flameCore.center.set(0.5, 0.08);
    flameCore.scale.set(0.88, 1.75, 1.0);
    this.dynamic.flameOuterMat = flameOuterMat;
    this.dynamic.flameCoreMat = flameCoreMat;
    flareGroup.add(flameOuter);
    flareGroup.add(flameCore);
    const flareLight = new T.PointLight(0xff8c24, 2.6, 30, 1.5);

    // Rising subtle heat/smoke wisps above flare tip
    const smokeGeo = new T.SphereGeometry(0.24, 8, 8);
    const smokeMat = new T.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.14, depthWrite: false });
    const flareSmokeInst = new T.InstancedMesh(smokeGeo, smokeMat, 10);
    flareSmokeInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.dynamic.flareSmokeData = [];
    for (let i = 0; i < 10; i++) {
      this.dynamic.flareSmokeData.push({ prog: i / 10, phase: i * 1.47 });
    }
    gasGroup.add(flareSmokeInst);
    this.dynamic.flareSmokeInst = flareSmokeInst;

    this.loadGlbAsset("models/flare_stack.glb", "gasConditioning", flareMount, root => {
      root.updateWorldMatrix(true, true);
      const tip = root.getObjectByName("Flare_Tip");
      const anchor = tip || root;
      const tipPos = new T.Vector3();
      anchor.getWorldPosition(tipPos);
      if (!tip) tipPos.set(8.5, 11.28, -7.8);
      this.dynamic.flareOrigin.copy(tipPos);
      flareGroup.position.copy(tipPos);
      flareLight.position.set(tipPos.x, tipPos.y + 0.85, tipPos.z);
    });
    gasGroup.add(flareGroup);
    gasGroup.add(flareLight);
    this.dynamic.flareGroup = flareGroup;
    this.dynamic.flareOuter = flameOuter;
    this.dynamic.flareCore = flameCore;
    this.dynamic.flareLight = flareLight;

    this.scene.add(gasGroup);
    this.registerUnit("gasConditioning", gasGroup, new T.Vector3(0.2, 0.0, -4.9), 3.8);

    // =========================================================================
    // 6. HEATER-TREATER & ELECTROSTATIC DESALTER (Blender GLB + Stack Steam Shimmer)
    // =========================================================================
    const treatGroup = new T.Group();
    this.addContactShadow(7.4, 0.2, 4.5, 3.6);
    const treatMount = new T.Group();
    treatMount.position.set(7.4, 0.0, 0.2);
    treatGroup.add(treatMount);

    this.loadGlbAsset("models/treater_desalter.glb", "treaterDesalter", treatMount, root => {
      root.updateWorldMatrix(true, true);
      this.dynamic.treaterNeedle = root.getObjectByName("Gauge_Needle_Treater") || null;
      const tDial = root.getObjectByName("Treater_Gauge_Dial");
      if (tDial) tDial.material = this.mat.dialTreater;
      const sTip = root.getObjectByName("Heater_Stack_Tip");
      if (sTip) {
        sTip.getWorldPosition(this.dynamic.steamOrigin);
      }
    });

    // Instanced rising steam / heat-shimmer puffs from Heater-Treater stack
    const steamGeo = new T.SphereGeometry(0.28, 10, 8);
    const steamMat = new T.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.13, depthWrite: false });
    const steamInst = new T.InstancedMesh(steamGeo, steamMat, 14);
    steamInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 14; i++) {
      this.dynamic.steamData.push({ prog: i / 14, phase: i * 1.3 });
    }
    treatGroup.add(steamInst);
    this.dynamic.steamInst = steamInst;

    // Connect Stage 3 Oil Bucket bottom outlet nozzle directly into Heater-Treater feed
    const st3 = sepSpecs[2];
    this.addPipePath(
      [[st3.x + 1.06 * st3.scale, st3.y - 1.32 * st3.scale, 0.4], [4.55, 0.36, 0.4], [5.45, 0.85, 0.68], [5.95, 1.08, 0.95]],
      0.10,
      this.mat.pipeOil,
      flangeList
    );
    this.scene.add(treatGroup);
    this.registerUnit("treaterDesalter", treatGroup, new T.Vector3(7.4, 0.0, 0.2), 2.4);

    // =========================================================================
    // 7. PRODUCED WATER SKIM VESSEL & DE-OILING HYDROCYCLONES (Blender GLB)
    // =========================================================================
    const watGroup = new T.Group();
    this.addContactShadow(7.4, 4.7, 4.0, 2.9);
    const watMount = new T.Group();
    watMount.position.set(7.4, 0.0, 4.7);
    watGroup.add(watMount);
    this.loadGlbAsset("models/water_hydrocyclone.glb", "producedWater", watMount);

    // Connect Stage 1 bottom Water Outlet Nozzle (before weir) to Produced Water Skim Vessel
    const st1 = sepSpecs[0];
    this.addPipePath(
      [[st1.x + 0.04 * st1.scale, st1.y - 1.32 * st1.scale, 0.4], [st1.x + 0.04 * st1.scale, 0.32, 4.7], [5.75, 0.68, 4.7]],
      0.095,
      this.mat.pipeWater
    );
    this.scene.add(watGroup);
    this.registerUnit("producedWater", watGroup, new T.Vector3(7.4, 0.0, 4.7), 2.1);

    // =========================================================================
    // 8. API 650 STORAGE TANK (LIVE LEVEL) & CORIOLIS LACT / VOLUTE PUMP (Blender GLB)
    // =========================================================================
    const expGroup = new T.Group();
    const tankH = 4.3, tankR = 2.0;
    const tx = 13.0, tz = 0.0;
    this.addContactShadow(tx, tz, tankR * 2.7, tankR * 2.7);
    this.addContactShadow(17.18, 0.2, 3.2, 2.4);

    const expMount = new T.Group();
    expMount.position.set(tx, 0.0, tz);
    expGroup.add(expMount);
    this.loadGlbAsset("models/tank_lact_export.glb", "storageLactExport", expMount, root => {
      this.dynamic.lactNeedle = root.getObjectByName("Gauge_Needle_Lact") || null;
      const lDial = root.getObjectByName("LACT_Gauge_Dial");
      if (lDial) lDial.material = this.mat.dialLact;
    });

    // Live tank crude fill + glossy oil meniscus cap + front sight-glass cutaway arc
    const sightGlass = new T.Mesh(
      new T.CylinderGeometry(tankR - 0.01, tankR - 0.01, tankH, 16, 1, true, -Math.PI * 0.10, Math.PI * 0.35),
      this.mat.glassCut
    );
    sightGlass.position.set(tx, tankH / 2, tz);
    expGroup.add(sightGlass);

    const oilFill = new T.Mesh(new T.CylinderGeometry(tankR - 0.08, tankR - 0.08, tankH, 24), this.mat.oil);
    oilFill.position.set(tx, tankH / 2, tz);
    expGroup.add(oilFill);
    this.dynamic.tankOilMesh = oilFill;

    const tankMeniscus = new T.Mesh(new T.CylinderGeometry(tankR - 0.075, tankR - 0.075, 0.055, 24), this.mat.oilMeniscus);
    tankMeniscus.position.set(tx, tankH, tz);
    expGroup.add(tankMeniscus);
    this.dynamic.tankMeniscusMesh = tankMeniscus;

    this.addPipePath([[8.8, 1.28, -0.68], [10.4, 0.75, -0.3], [11.05, 0.75, 0.0]], 0.11, this.mat.pipeOil, flangeList);
    this.addPipePath([[17.63, 1.22, 0.2], [17.63, 0.64, 0.2], [20.6, 0.64, 0.2]], 0.13, this.mat.pipeOil, flangeList);
    this.addSightFlowSpool(expGroup, 19.15, 0.64, 0.2, 0.0, 0.155, 0.56);

    this.scene.add(expGroup);
    this.registerUnit("storageLactExport", expGroup, new T.Vector3(14.8, 0.0, 0.1), 3.3);

    // =========================================================================
    // BATCHED STATIC HARDWARE INSTANCES (Pipe Flanges, Catwalk, Sleepers, Bollards)
    // =========================================================================
    if (flangeList.length > 0) {
      const flGeo = new T.CylinderGeometry(1.55, 1.55, 0.09, 14);
      const flInst = new T.InstancedMesh(flGeo, this.mat.stainless, flangeList.length);
      flangeList.forEach((f, idx) => {
        this._dummy.position.set(f.pt[0], f.pt[1], f.pt[2]);
        this._dummy.rotation.set(0, 0, Math.PI / 2);
        this._dummy.scale.set(f.r, 1, f.r);
        this._dummy.updateMatrix();
        flInst.setMatrixAt(idx, this._dummy.matrix);
      });
      this.scene.add(flInst);
    }

    if (ladderRungs.length > 0) {
      const box1 = new T.BoxGeometry(1, 1, 1);
      const structInst = new T.InstancedMesh(box1, this.mat.amberBrass, ladderRungs.length);
      structInst.castShadow = true;
      ladderRungs.forEach((r, idx) => {
        this._dummy.position.set(r.x, r.y, r.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(r.sx, r.sy, r.sz);
        this._dummy.updateMatrix();
        structInst.setMatrixAt(idx, this._dummy.matrix);
      });
      this.scene.add(structInst);
    }

    if (sleeperList.length > 0) {
      const slGeo = new T.BoxGeometry(1, 1, 1);
      const slInst = new T.InstancedMesh(slGeo, this.mat.concrete, sleeperList.length);
      slInst.castShadow = true;
      slInst.receiveShadow = true;
      sleeperList.forEach((s, idx) => {
        this._dummy.position.set(s.x, s.y, s.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(s.sx, s.sy, s.sz);
        this._dummy.updateMatrix();
        slInst.setMatrixAt(idx, this._dummy.matrix);
      });
      this.scene.add(slInst);
    }

    if (bollardList.length > 0) {
      const bolGeo = new T.CylinderGeometry(0.072, 0.078, 0.88, 10);
      const bolInst = new T.InstancedMesh(bolGeo, this.mat.safetyYellow, bollardList.length);
      bolInst.castShadow = true;
      const capGeo = new T.CylinderGeometry(0.076, 0.076, 0.12, 10);
      const capInst = new T.InstancedMesh(capGeo, this.mat.skidSteel, bollardList.length);
      bollardList.forEach((b, idx) => {
        const by = b.y || 0;
        this._dummy.position.set(b.x, by + 0.44, b.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        bolInst.setMatrixAt(idx, this._dummy.matrix);
        this._dummy.position.set(b.x, by + 0.82, b.z);
        this._dummy.updateMatrix();
        capInst.setMatrixAt(idx, this._dummy.matrix);
      });
      this.scene.add(bolInst);
      this.scene.add(capInst);
    }
    this.finalizeModelTracking();
  }

  triggerFirstBubblePulse() {
    this.dynamic.shockAge = 0;
  }

  setSandfaceZoom(on) {
    this.sandfaceZoom = !!on;
    this.focusCamera(this.sandfaceZoom ? "sandface" : "full");
  }

  applyTheme(theme) {
    const T = this.THREE;
    const isLight = theme === "light";
    const bgHex = isLight ? 0xe5ecf4 : 0x090d14;
    this.scene.background = new T.Color(bgHex);
    this.scene.fog = new T.Fog(bgHex, 38, 108);
    this.scene.environment = isLight ? this.envLight : this.envDark;

    const cMaps = isLight ? this.tex.concreteLight : this.tex.concreteDark;
    this.mat.concrete.map = cMaps.map;
    this.mat.concrete.bumpMap = cMaps.bumpMap;
    this.mat.concrete.needsUpdate = true;

    const gMaps = isLight ? this.tex.gravelLight : this.tex.gravelDark;
    this.mat.gravelPad.map = gMaps.map;
    this.mat.gravelPad.bumpMap = gMaps.bumpMap;
    this.mat.gravelPad.needsUpdate = true;

    const dMaps = isLight ? this.tex.desertLight : this.tex.desertDark;
    this.mat.desertGround.map = dMaps.map;
    this.mat.desertGround.needsUpdate = true;

    this.hemi.intensity = isLight ? 0.96 : 0.72;
    this.sun.intensity = isLight ? 2.35 : 2.10;
    this.gridHelper.visible = true;
    this.gridHelper.material.opacity = isLight ? 0.06 : 0.05;
    if (this.dynamic.flameOuterMat) {
      this.dynamic.flameOuterMat.blending = isLight ? T.NormalBlending : T.AdditiveBlending;
      this.dynamic.flameOuterMat.color.setHex(isLight ? 0xf97316 : 0xffffff);
      this.dynamic.flameOuterMat.opacity = isLight ? 0.88 : 0.82;
      this.dynamic.flameOuterMat.needsUpdate = true;
    }
    if (this.dynamic.flameCoreMat) {
      this.dynamic.flameCoreMat.blending = isLight ? T.NormalBlending : T.AdditiveBlending;
      this.dynamic.flameCoreMat.color.setHex(isLight ? 0xfef08a : 0xfef9c3);
      this.dynamic.flameCoreMat.opacity = isLight ? 0.95 : 0.88;
      this.dynamic.flameCoreMat.needsUpdate = true;
    }
    if (this.scene && this.camera) this.renderer?.render(this.scene, this.camera);
  }

  setSnapshot(snap) {
    const prevBubble = this.snapshot?.pvt?.sandfaceBubbleIntensity ?? 0;
    this.snapshot = snap;
    const open = snap?.inputs?.choke?.openingPct ?? 50;
    this.dynamic.chokeTargetOpenFrac = Math.max(0, Math.min(1, open / 100));
    this.dynamic.chokeTargetAngle = (open / 100) * Math.PI * 5;
    const whpPsi = snap?.nodal?.wellheadPressurePsi ?? 0;
    const whpFrac = Math.max(0, Math.min(1, whpPsi / 2000));
    this.dynamic.whpTargetNeedleZ = (0.5 - whpFrac) * 4.2;
    const currBubble = snap?.pvt?.sandfaceBubbleIntensity ?? 0;
    if (prevBubble <= 0.01 && currBubble > 0.01) {
      this.triggerFirstBubblePulse();
    }
  }

  setSelectedUnit(unitId) {
    this.selectedUnit = unitId;
    Object.entries(this.unitRings).forEach(([k, mesh]) => {
      mesh.material.opacity = k === unitId ? 0.85 : 0.0;
    });
  }

  setSpeed(s) {
    this.speed = s;
  }

  focusCamera(preset) {
    const T = this.THREE;
    this.activePreset = preset || "full";
    const views = {
      full:       { pos: [-3.5, 13.5, 42.5], target: [0.5, 1.8, -0.5] },
      reservoir:  { pos: [-14.2, 4.2, 16.5], target: [-14.2, -1.0, 1.4] },
      sandface:   { pos: [-14.2, -0.5, 9.6], target: [-14.2, -3.8, 2.2] },
      choke:      { pos: [-11.4, 3.0, 7.2],  target: [-13.4, 2.15, 2.35] },
      separators: { pos: [-1.1, 2.5, 8.2],   target: [-0.2, 1.50, 0.4] },
      treater:    { pos: [4.9, 3.1, 4.1],    target: [7.4, 1.4, 0.2] },
      flare:      { pos: [6.2, 7.8, 16.5],   target: [4.2, 5.4, -6.2] },
      export:     { pos: [15.5, 4.6, 11.2],  target: [14.8, 1.9, 0.1] }
    };
    const v = views[preset] || views.full;
    this.camTween = {
      startPos: this.camera.position.clone(),
      endPos: new T.Vector3(...v.pos),
      startTgt: this.controls.target.clone(),
      endTgt: new T.Vector3(...v.target),
      t: 0
    };
  }

  setCamPose(pos, target) {
    this.camTween = null;
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.update();
    if (this.scene && this.camera) this.renderer?.render(this.scene, this.camera);
  }

  handlePointerUp(e) {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 5) return;

    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
    if (hits.length > 0 && hits[0].object.userData.unitId) {
      if (this.onSelectUnit) this.onSelectUnit(hits[0].object.userData.unitId);
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rect.width, rect.height, false);
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.update(0.001);
    this.renderer.render(this.scene, this.camera);
    const tick = now => {
      if (!this.running) return;
      const rawDt = Number.isFinite(now) && Number.isFinite(this.lastFrameMs) ? (now - this.lastFrameMs) / 1000 : 0.016;
      const dtReal = Math.max(0, Math.min(0.05, rawDt));
      this.lastFrameMs = Number.isFinite(now) ? now : performance.now();
      this.update(dtReal);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  projectToScreen(x, y, z) {
    this._vecA.set(x, y, z).project(this.camera);
    if (this._vecA.z > 1) return null;
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (this._vecA.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-this._vecA.y * 0.5 + 0.5) * rect.height
    };
  }

  update(dtReal) {
    dtReal = Number.isFinite(dtReal) ? Math.max(0, Math.min(0.05, dtReal)) : 0.016;
    const safeSpeed = Number.isFinite(this.speed) ? Math.max(0, this.speed) : 0.5;
    const dtSim = dtReal * safeSpeed;
    const wrap01 = v => {
      const r = Number.isFinite(v) ? ((v % 1) + 1) % 1 : 0;
      return Math.min(0.9999, Math.max(0, r));
    };
    this.simTime += dtSim;

    // Smooth camera tween
    if (this.camTween) {
      this.camTween.t = Math.min(1, this.camTween.t + dtReal * 2.6);
      const ease = 1 - Math.pow(1 - this.camTween.t, 3);
      this.camera.position.lerpVectors(this.camTween.startPos, this.camTween.endPos, ease);
      this.controls.target.lerpVectors(this.camTween.startTgt, this.camTween.endTgt, ease);
      if (this.camTween.t >= 1) this.camTween = null;
    }
    this.controls.update();

    // Rotate 3D Choke Handwheel, translate Needle Choke_Stem & deflect WHP Gauge Needle
    const lerpRate = Math.min(1, dtReal * 8);
    this.dynamic.chokeCurrentAngle += (this.dynamic.chokeTargetAngle - this.dynamic.chokeCurrentAngle) * lerpRate;
    this.dynamic.chokeCurrentOpenFrac += (this.dynamic.chokeTargetOpenFrac - this.dynamic.chokeCurrentOpenFrac) * lerpRate;
    this.dynamic.whpCurrentNeedleZ += (this.dynamic.whpTargetNeedleZ - this.dynamic.whpCurrentNeedleZ) * lerpRate;

    if (this.dynamic.chokeWheel) {
      this.dynamic.chokeWheel.rotation.z = this.dynamic.chokeCurrentAngle;
    }
    if (this.dynamic.chokeStem) {
      this.dynamic.chokeStem.position.z = this.dynamic.chokeStemBaseZ + (this.dynamic.chokeCurrentOpenFrac - 0.5) * 0.22;
      this.dynamic.chokeStem.rotation.z = this.dynamic.chokeCurrentAngle;
    }
    if (this.dynamic.whpNeedle) {
      this.dynamic.whpNeedle.rotation.z = this.dynamic.whpCurrentNeedleZ;
    }

    // Spin Gas Compressor Fans
    const compHp = this.snapshot?.midstream?.gasConditioning?.compressorPowerHp ?? 200;
    const fanSpeed = (this.speed > 0 ? 4 + Math.min(10, compHp / 80) : 0);
    for (const f of this.dynamic.compFans) {
      f.rotation.y += dtReal * fanSpeed;
    }

    if (!this.snapshot) return;
    const s = this.snapshot;
    const rawLiquid = s?.nodal?.operatingLiquidBpd;
    const isShutIn = (s?.nodal?.operatingOilStbd ?? 0) <= 0.5;
    const qNorm = isShutIn ? 0.0 : (Number.isFinite(rawLiquid) ? Math.min(1.8, Math.max(0.12, rawLiquid / 700)) : 0.5);
    const bubbleIntensity = isShutIn ? 0.0 : (s.pvt.sandfaceBubbleIntensity ?? 0);
    const boyleScale = s.pvt.sandfaceBubbleRadiusScale ?? 1.0;
    const voidFrac = isShutIn ? 0.0 : (s?.nodal?.wellboreGasVoidFraction ?? 0);
    const slugIntensity = isShutIn ? 0.0 : (s?.nodal?.slugIntensity ?? 0);
    const slugHz = isShutIn ? 0.0 : (s?.nodal?.slugFrequencyHz ?? 0);
    const prPsi = Math.max(1, s.inputs.reservoir.reservoirPressurePsi);
    const pwfPsi = s.nodal.operatingPwfPsi;
    const drawdownFrac = Math.min(1, Math.max(0, (prPsi - pwfPsi) / prPsi));

    // Subtle mechanical hydraulic shudder on API 6A Christmas Tree during Taylor Slug Flow
    if (this.dynamic.whGroup) {
      const vibAmp = (!isShutIn && slugIntensity > 0.18 && this.speed > 0) ? slugIntensity * 0.022 : 0;
      this.dynamic.whGroup.position.x = vibAmp * Math.sin(this.simTime * (16 + slugHz * 14));
      this.dynamic.whGroup.position.y = vibAmp * 0.45 * Math.cos(this.simTime * (22 + slugHz * 11));
    }

    // Radial r_b Gas-Liberation Halo + Perimeter Ring + Drawdown p(r) Cone
    const rbScale = bubbleIntensity > 0.01 ? (0.85 + bubbleIntensity * 2.35) : 0.55;
    if (this.dynamic.nucHalo) {
      this.dynamic.nucHalo.scale.set(rbScale, 1, rbScale);
      this.dynamic.nucHalo.material.color.setHex(bubbleIntensity > 0.01 ? 0x38bdf8 : 0xf59e0b);
      this.dynamic.nucHalo.material.opacity = bubbleIntensity > 0.01 ? (0.14 + 0.16 * bubbleIntensity) : 0.08;
    }
    if (this.dynamic.rbRing) {
      this.dynamic.rbRing.scale.setScalar(rbScale);
      this.dynamic.rbRing.material.opacity = bubbleIntensity > 0.01 ? 0.78 : 0.0;
    }
    if (this.dynamic.drawdownCone) {
      this.dynamic.drawdownCone.scale.y = 0.25 + drawdownFrac * 2.25;
      this.dynamic.drawdownCone.material.color.setHex(bubbleIntensity > 0.01 ? 0xfacc15 : 0x38bdf8);
    }

    // 1st-Bubble Nucleation Shockwave Ring
    if (this.dynamic.shockRing && this.dynamic.shockAge >= 0) {
      this.dynamic.shockAge += dtReal * 1.4;
      if (this.dynamic.shockAge >= 1) {
        this.dynamic.shockAge = -1;
        this.dynamic.shockRing.material.opacity = 0;
      } else {
        const sr = 0.4 + this.dynamic.shockAge * 3.2;
        this.dynamic.shockRing.scale.setScalar(sr);
        this.dynamic.shockRing.material.opacity = 1 - this.dynamic.shockAge;
      }
    }

    // Instanced Radial Pore Inflow Particles (1 draw call)
    if (this.dynamic.poreInst) {
      for (let i = 0; i < this.dynamic.poreData.length; i++) {
        const p = this.dynamic.poreData[i];
        p.prog = wrap01(p.prog + dtSim * 0.28 * qNorm);
        const rad = 3.1 * (1 - p.prog) + 0.4;
        this._dummy.position.set(-14.2 + Math.cos(p.angle) * rad, p.y, 2.35 + Math.sin(p.angle) * rad * 0.45);
        this._dummy.scale.setScalar(1.0);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.dynamic.poreInst.setMatrixAt(i, this._dummy.matrix);
        this.dynamic.poreInst.setColorAt(i, (bubbleIntensity > 0.01 && p.prog > 0.65) ? this._colGas : this._colAmber);
      }
      this.dynamic.poreInst.instanceMatrix.needsUpdate = true;
      if (this.dynamic.poreInst.instanceColor) this.dynamic.poreInst.instanceColor.needsUpdate = true;
    }

    // Instanced Rock Pore Gas Bubbles inside r_b Bank (1 draw call)
    if (this.dynamic.poreGasInst) {
      for (let i = 0; i < this.dynamic.poreGasData.length; i++) {
        const pg = this.dynamic.poreGasData[i];
        const show = bubbleIntensity > 0.01 && pg.radFrac <= (0.25 + bubbleIntensity * 0.85);
        if (show) {
          pg.phase += dtSim * 2.2;
          const rNow = 0.5 + pg.radFrac * (rbScale * 0.92);
          this._dummy.position.set(-14.2 + Math.cos(pg.angle) * rNow, pg.y + Math.sin(pg.phase) * 0.08, 2.35 + Math.sin(pg.angle) * rNow * 0.45);
          this._dummy.scale.setScalar(0.75 + Math.sin(pg.phase) * 0.2);
        } else {
          this._dummy.scale.setScalar(0);
        }
        this._dummy.updateMatrix();
        this.dynamic.poreGasInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.dynamic.poreGasInst.instanceMatrix.needsUpdate = true;
    }

    // Instanced Wellbore Rising Bubbles + Bullet Taylor Slugs (Boyle expansion, 2 draw calls)
    if (this.dynamic.tubingInst) {
      const showAnyGas = !isShutIn && (bubbleIntensity > 0.01 || voidFrac > 0.04);
      for (let i = 0; i < this.dynamic.tubingData.length; i++) {
        const b = this.dynamic.tubingData[i];
        b.prog = wrap01(b.prog + dtSim * (0.24 * qNorm + slugIntensity * 0.12));
        this._dummy.position.set(-14.2 + b.xOff, -5.8 + b.prog * 5.8, 2.35 + b.zOff);
        if (isShutIn) {
          this._dummy.scale.setScalar(0.0);
        } else if (bubbleIntensity > 0.01 || (voidFrac > 0.04 && b.prog > 0.55)) {
          const baseSc = 0.68 + b.prog * Math.min(2.1, boyleScale * 0.72);
          this._dummy.scale.setScalar(b.isHero ? baseSc * 1.45 : baseSc);
          this.dynamic.tubingInst.setColorAt(i, b.isHero ? this._colGold : this._colGas);
        } else {
          this._dummy.scale.setScalar(0.55);
          this.dynamic.tubingInst.setColorAt(i, this._colAmber);
        }
        this._dummy.updateMatrix();
        this.dynamic.tubingInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.dynamic.tubingInst.instanceMatrix.needsUpdate = true;
      if (this.dynamic.tubingInst.instanceColor) this.dynamic.tubingInst.instanceColor.needsUpdate = true;
    }

    if (this.dynamic.slugInst) {
      for (let i = 0; i < this.dynamic.slugData.length; i++) {
        const sl = this.dynamic.slugData[i];
        sl.prog = wrap01(sl.prog + dtSim * Math.max(0.18, slugHz * 0.24));
        const active = !isShutIn && slugIntensity > 0.15 && (sl.prog > (1.0 - Math.min(1.0, voidFrac * 1.25)));
        if (active) {
          this._dummy.position.set(-14.2 + sl.xOff, -5.5 + sl.prog * 5.2, 2.35);
          const radSc = 0.85 + slugIntensity * 0.55;
          const lenSc = 1.45 + slugIntensity * (1.25 + sl.prog * 1.35);
          this._dummy.scale.set(radSc, lenSc, radSc);
        } else {
          this._dummy.position.set(-14.2, -5.5, 2.35);
          this._dummy.scale.setScalar(0);
        }
        this._dummy.updateMatrix();
        this.dynamic.slugInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.dynamic.slugInst.instanceMatrix.needsUpdate = true;
    }

    // Glass Inspection Spools (Industrial Multiphase Visual Cue replacing game beads)
    if (this.dynamic.sightSpools.length > 0) {
      const erWarn = s.midstream.flowline.erosionalRatio;
      const baseCol = erWarn >= 1.0 ? this._colWarn : erWarn >= 0.75 ? this._colAmber : this._colOk;
      this.dynamic.sightSpools.forEach((sp, idx) => {
        if (isShutIn) {
          sp.coreMat.color.setHex(0x475569);
          sp.coreMat.opacity = 0.28;
          sp.coreMat.emissiveIntensity = 0.05;
          sp.fluidCore.scale.set(1, 0.55, 0.55);
        } else {
          const pulse = 0.88 + 0.12 * Math.sin(this.simTime * (4.5 + qNorm * 4.0) + idx * 1.4);
          sp.coreMat.color.copy(idx === 2 ? this._colAmber : baseCol);
          sp.coreMat.opacity = 0.72 + Math.min(0.22, qNorm * 0.12);
          sp.coreMat.emissiveIntensity = 0.16 + 0.18 * pulse;
          sp.fluidCore.scale.set(1, pulse, pulse);
        }
      });
    }

    // Live Rotating Analog Pressure Gauges across WHP, Separators 1/2/3, Treater, Gas Scrubber, Compressor & LACT
    const stagesForGauge = s.midstream?.separatorTrain?.stages || [];
    const sep1InletBase = s.nodal?.separatorInletPsi ?? stagesForGauge[0]?.pressurePsia ?? 400;
    const sep1FlowSurge = Math.max(0, (s.nodal?.downstreamChokePsi ?? sep1InletBase) - sep1InletBase);
    const sepPressures = [
      sep1InletBase + sep1FlowSurge,
      stagesForGauge[1]?.pressurePsia ?? 120,
      stagesForGauge[2]?.pressurePsia ?? 35
    ];
    const sepScales = [600, 250, 100];
    this.dynamic.sepNeedles.forEach((ndl, i) => {
      if (!ndl) return;
      const frac = Math.max(0, Math.min(1, sepPressures[i] / sepScales[i]));
      const target = (0.5 - frac) * 4.2;
      this.dynamic.sepNeedleAngles[i] += (target - this.dynamic.sepNeedleAngles[i]) * lerpRate;
      ndl.rotation.z = this.dynamic.sepNeedleAngles[i];
    });
    if (this.dynamic.treaterNeedle) {
      const treatPsi = stagesForGauge[2]?.pressurePsia ?? 35;
      const tFrac = Math.max(0, Math.min(1, treatPsi / 100));
      this.dynamic.treaterNeedleAngle += ((0.5 - tFrac) * 4.2 - this.dynamic.treaterNeedleAngle) * lerpRate;
      this.dynamic.treaterNeedle.rotation.z = this.dynamic.treaterNeedleAngle;
    }
    if (this.dynamic.gasNeedle) {
      const gSucPsi = s.midstream?.gasConditioning?.suctionPressurePsia ?? 35;
      const gFrac = Math.max(0, Math.min(1, gSucPsi / 200));
      this.dynamic.gasNeedleAngle += ((0.5 - gFrac) * 4.2 - this.dynamic.gasNeedleAngle) * lerpRate;
      this.dynamic.gasNeedle.rotation.z = this.dynamic.gasNeedleAngle;
    }
    if (this.dynamic.compNeedle) {
      const gDisPsi = s.midstream?.gasConditioning?.dischargePressurePsia ?? 1150;
      const cFrac = Math.max(0, Math.min(1, gDisPsi / 1500));
      this.dynamic.compNeedleAngle += ((0.5 - cFrac) * 4.2 - this.dynamic.compNeedleAngle) * lerpRate;
      this.dynamic.compNeedle.rotation.z = this.dynamic.compNeedleAngle;
    }
    if (this.dynamic.lactNeedle) {
      const lFrac = Math.max(0, Math.min(1, (s.midstream?.storageLactExport?.exportPumpHeadPsi ?? 200) / 1000));
      this.dynamic.lactNeedleAngle += ((0.5 - lFrac) * 4.2 - this.dynamic.lactNeedleAngle) * lerpRate;
      this.dynamic.lactNeedle.rotation.z = this.dynamic.lactNeedleAngle;
    }

    // Live Steam / Heat Shimmer rising from Heater-Treater Stack Tip
    if (this.dynamic.steamInst) {
      const heatDuty = isShutIn ? 0 : (s.midstream?.treaterDesalter?.heatDutyMMBtuHr ?? 0.5);
      const dutyFrac = Math.min(1.6, Math.max(0.2, heatDuty / 1.5));
      for (let i = 0; i < this.dynamic.steamData.length; i++) {
        const stP = this.dynamic.steamData[i];
        stP.prog = wrap01(stP.prog + dtSim * (0.35 + dutyFrac * 0.25));
        if (isShutIn || heatDuty <= 0.01) {
          this._dummy.scale.setScalar(0);
        } else {
          const rise = stP.prog * (2.2 + dutyFrac * 0.7);
          const driftX = stP.prog * 0.45 + Math.sin(this.simTime * 2.2 + stP.phase) * 0.16;
          const driftZ = Math.cos(this.simTime * 1.9 + stP.phase) * 0.14;
          this._dummy.position.set(
            this.dynamic.steamOrigin.x + driftX,
            this.dynamic.steamOrigin.y + rise,
            this.dynamic.steamOrigin.z + driftZ
          );
          const puffSc = (0.65 + stP.prog * 1.65) * (1.0 - stP.prog * 0.48) * Math.min(1.2, 0.5 + dutyFrac * 0.4);
          this._dummy.scale.set(puffSc * 1.35, puffSc * 0.85, puffSc * 1.35);
        }
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.dynamic.steamInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.dynamic.steamInst.instanceMatrix.needsUpdate = true;
    }

    // Multi-Layer Soft Animated Flare Flame + Heat/Smoke Wisps scaled by Gas & VRU Rate
    if (this.dynamic.flareOuter && this.dynamic.flareCore) {
      const totalGas = s.midstream?.separatorTrain?.totalGasMscfd ?? 0;
      const vriGas = s.midstream?.storageLactExport?.vaporRecoveryMscfd ?? 0;
      const gasLoad = isShutIn ? 0 : Math.max(0.18, Math.log1p((totalGas + vriGas) / 85));
      const f1 = Math.sin(this.simTime * 14.5);
      const f2 = Math.cos(this.simTime * 23.0);
      const f3 = Math.sin(this.simTime * 8.2);
      const flicker = 0.88 + 0.14 * f1 + 0.08 * f2;
      const hScale = isShutIn ? 0.22 : Math.min(2.15, (0.48 + gasLoad * 0.62) * flicker);
      const wScale = isShutIn ? 0.34 : Math.min(1.65, (0.52 + gasLoad * 0.44) * (0.94 + 0.08 * f2));
      if (this.dynamic.flareOuter) {
        this.dynamic.flareOuter.scale.set(wScale, hScale, wScale);
      }
      if (this.dynamic.flareCore) {
        this.dynamic.flareCore.scale.set(0.88 * wScale, 1.75 * hScale, 1.0);
      }
      if (this.dynamic.flareGroup) {
        this.dynamic.flareGroup.rotation.z = isShutIn ? -0.04 : (-0.12 + 0.07 * f3 + 0.04 * f1);
        this.dynamic.flareGroup.rotation.x = isShutIn ? 0.0 : (0.04 * f2);
      }
      if (this.dynamic.flareLight) {
        this.dynamic.flareLight.intensity = isShutIn ? 0.45 : (1.8 + gasLoad * 2.4) * flicker;
      }
      if (this.dynamic.flareSmokeInst && this.dynamic.flareSmokeData) {
        for (let i = 0; i < this.dynamic.flareSmokeData.length; i++) {
          const sm = this.dynamic.flareSmokeData[i];
          sm.prog = wrap01(sm.prog + dtSim * (0.28 + gasLoad * 0.16));
          if (isShutIn || gasLoad <= 0.05) {
            this._dummy.scale.setScalar(0);
          } else {
            const hTop = 1.8 * hScale;
            const rise = hTop * 0.72 + sm.prog * (1.8 + gasLoad * 0.9);
            const wx = sm.prog * (0.65 + 0.22 * gasLoad) + Math.sin(this.simTime * 2.4 + sm.phase) * 0.15;
            const wz = Math.cos(this.simTime * 1.9 + sm.phase) * 0.14;
            this._dummy.position.set(
              this.dynamic.flareOrigin.x + wx,
              this.dynamic.flareOrigin.y + rise,
              this.dynamic.flareOrigin.z + wz
            );
            const sc = (0.55 + sm.prog * 1.45) * (1.0 - sm.prog * 0.65);
            this._dummy.scale.set(sc * 1.2, sc * 0.8, sc * 1.2);
          }
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.updateMatrix();
          this.dynamic.flareSmokeInst.setMatrixAt(i, this._dummy.matrix);
        }
        this.dynamic.flareSmokeInst.instanceMatrix.needsUpdate = true;
      }
    }

    // Live 3-Stage Conforming Cylindrical Separator Fluids (Water strictly before weir; ONLY top Oil overflows into right Oil Bucket)
    const stages = s.midstream.separatorTrain.stages;
    this.dynamic.sepLayers.forEach((lay, i) => {
      const st = stages[i];
      if (!st) return;
      const rIn = lay.rIn;
      const weirCrestY = lay.weirCrestY;
      const yBottom = -rIn * 0.94;
      const fullSpan = rIn * 1.88;
      // Map stage liquidLevelPct cleanly relative to the physical weir crest (-0.22 * scale)
      const lvlNorm = Math.max(0.15, Math.min(0.85, st.liquidLevelPct / 100));
      const yLiqTop = isShutIn
        ? (weirCrestY - 0.02 * rIn)
        : Math.min(rIn * 0.56, weirCrestY + 0.035 * rIn + lvlNorm * 0.26 * rIn);
      const rawWatShare = st.waterRateBwpd / Math.max(1, st.oilRateStbd + st.waterRateBwpd);
      const watShare = st.waterRateBwpd > 0.1 ? Math.max(0.28, Math.min(0.46, rawWatShare)) : 0.0;
      const maxSafeWaterTop = weirCrestY - 0.08 * rIn;
      const yWatTop = watShare > 0
        ? Math.min(maxSafeWaterTop, yBottom + Math.max(0.14 * rIn, (yLiqTop - yBottom) * watShare))
        : (yBottom + 0.015);
      const foamH = isShutIn ? 0.0 : (0.015 + Math.min(0.035, ((st.vaporMoleFraction ?? st.vaporFraction ?? 0.2)) * 0.05));
      const yOilTop = Math.max(yWatTop + 0.08 * rIn, yLiqTop - foamH);
      const waveAmp = isShutIn ? 0.002 : (0.014 + slugIntensity * 0.018);
      const wPhase = this.simTime * (2.6 + i * 0.7) + i * 1.5;

      lay.yWatTop = yWatTop;
      lay.yOilTop = yOilTop;

      lay.watMesh.visible = watShare > 0;
      if (watShare > 0) this.deformConformingBand(lay.watMesh, rIn, yBottom, yWatTop, wPhase * 0.5, waveAmp * 0.25);
      this.deformConformingBand(lay.oilMesh, rIn, yWatTop, yOilTop, wPhase, waveAmp * 0.65);
      this.deformConformingBand(lay.oilMeniscus, rIn, yOilTop - 0.012, yOilTop + 0.008, wPhase, waveAmp * 0.65);
      this.deformConformingBand(lay.foamMesh, rIn, yOilTop, Math.max(yOilTop + 0.005, yLiqTop), wPhase * 1.2, waveAmp * 0.75);
      lay.foamMesh.visible = !isShutIn && foamH > 0.01;

      // Oil bucket right of weir receives ONLY overflowing top oil (strictly zero water right of weir)
      const ySumpTop = isShutIn
        ? (yBottom + 0.34 * fullSpan)
        : Math.min(weirCrestY - 0.03 * rIn, yBottom + (0.42 + lvlNorm * 0.24) * (weirCrestY - yBottom));
      this.deformWeirOverflowBand(lay.overflowMesh, rIn, yOilTop, weirCrestY, ySumpTop, wPhase, isShutIn);
      this.deformConformingBand(lay.sumpMesh, rIn, yBottom, ySumpTop, wPhase * 0.8, waveAmp * 0.40);
      this.deformConformingBand(lay.sumpMeniscus, rIn, ySumpTop - 0.012, ySumpTop + 0.008, wPhase * 0.8, waveAmp * 0.40);
      this.deformConformingBand(lay.gasMesh, rIn, Math.max(yLiqTop, ySumpTop), rIn * 0.93, 0, 0);
    });

    if (this.dynamic.sepBubblesInst) {
      for (let i = 0; i < this.dynamic.sepBubblesData.length; i++) {
        const sb = this.dynamic.sepBubblesData[i];
        const lay = this.dynamic.sepLayers[sb.stageIdx];
        if (!lay || isShutIn) {
          this._dummy.scale.setScalar(0);
          this._dummy.updateMatrix();
          this.dynamic.sepBubblesInst.setMatrixAt(i, this._dummy.matrix);
          continue;
        }
        sb.prog = wrap01(sb.prog + dtSim * 0.36 * Math.max(0.25, qNorm));
        const { sp, rIn, yWatTop, yOilTop } = lay;
        const oilDepth = yOilTop - yWatTop;
        if (oilDepth <= 0.04) {
          this._dummy.scale.setScalar(0);
        } else {
          // Strictly inside settling section oil phase (left of weir) rising up to gas-oil meniscus only, biased near front cutaway glass so clearly readable
          const bx = (sp.x - sp.len * 0.40) + sb.uX * (sp.len * 0.54) + Math.sin(this.simTime * 2.5 + sb.phase) * 0.015;
          const byLocal = (yWatTop + 0.015) + sb.prog * (oilDepth - 0.025);
          const halfZ = Math.sqrt(Math.max(0.01, rIn * rIn - byLocal * byLocal));
          const frontBand = 0.65 + Math.abs(sb.zFrac) * 0.30;
          const bz = 0.4 + halfZ * Math.min(0.96, frontBand);
          const popScale = Math.sin(sb.prog * Math.PI);
          this._dummy.position.set(bx, sp.y + byLocal, bz);
          this._dummy.scale.setScalar((0.65 + sb.prog * 0.55) * Math.max(0.15, popScale));
        }
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.dynamic.sepBubblesInst.setMatrixAt(i, this._dummy.matrix);
      }
      this.dynamic.sepBubblesInst.instanceMatrix.needsUpdate = true;
    }

    // Storage Tank Crude Level + Glossy Meniscus Cap
    if (this.dynamic.tankOilMesh) {
      const lvl = Math.max(0.10, Math.min(0.95, s.midstream.storageLactExport.tankLevelPct / 100));
      const hNow = this.dynamic.tankHeight * lvl;
      this.dynamic.tankOilMesh.scale.y = lvl;
      this.dynamic.tankOilMesh.position.y = hNow / 2;
      if (this.dynamic.tankMeniscusMesh) {
        this.dynamic.tankMeniscusMesh.position.y = hNow;
      }
    }

    // Push camera position/preset to camera-aware audio engine
    if (window.StudioAudio?.setCameraProximity) {
      window.StudioAudio.setCameraProximity(this.activePreset, this.camera.position, this.controls.target);
    }
  }
}

function THREE_SAFE_VEC2(T, x, y) {
  return new T.Vector2(x, y);
}

window.StudioScene3D = StudioScene3D;

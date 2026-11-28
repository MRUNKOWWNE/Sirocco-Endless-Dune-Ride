import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { ZenSepiaShader } from './zenFilter';
import { DepthOfFieldShader } from './dofFilter';
import {
  PropCache,
  createInitialRiderState,
  stepRiderPhysics,
} from './physics';
import {
  SEGMENT_LENGTH,
  getRidgeHalfWidth,
  getTerrainHeightAt,
  sampleRidge,
  trackToWorld,
} from './spline';
import { getAtmosphereAtDistance, getPerspectiveLabel, getWeatherLabel } from './weather';
import {
  PB_RIBBON_SEGMENTS,
  createArchGroup,
  createBoulderGroup,
  createDustSpriteTexture,
  createFloraGroup,
  createMonolithGroup,
  createMoteGroup,
  createPersonalBestMarkerGroup,
  createRampGroup,
  createRiderModel,
  createSandBumpTexture,
  type PersonalBestMarkerRig,
  type RiderRig,
} from './meshes';
import {
  computePersonalBestMarkerState,
  distanceToTrackS,
  resolvePersonalBestMarkerDistance,
} from './personalBest';
import { computeSandDustEmission } from './dust';
import {
  createWildlifeSystem,
  updateWildlifeSystem,
  type WildlifeSystem,
} from './wildlife';
import {
  createCloudSystem,
  updateCloudSystem,
  type CloudSystemRig,
} from './clouds';
import { WeatherAtmosphereShader } from './weatherFx';
import { addBazaarCurrency, getActiveEquipment } from './bazaar';
import {
  CarveTrailNode,
  TRAIL_MAX_NODES,
  TRAIL_PERSISTENCE_SECONDS,
  TRAIL_SAMPLE_SPACING,
  computeCarveIntensity,
  computePathNormalXZ,
  computeTrailHalfWidth,
  computeTrailOpacity,
  pruneExpiredTrailNodes,
} from './carveTrail';
import {
  getChallengeProgress,
  getDailyChallenge,
  isChallengeMet,
  loadDailyCompletion,
  recordDailyCompletion,
} from './challenges';
import type { DesertAudioEngine } from './audio';
import type {
  DailyChallenge,
  GamePhase,
  HudSnapshot,
  InputState,
  PerspectiveZone,
  RiderState,
  RunSummary,
  TrackProp,
  TrickPopupSnapshot,
  WeatherMode,
} from './types';

interface ChunkRecord {
  index: number;
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  propEntries: Array<{ prop: TrackProp; mesh: THREE.Object3D; baseY: number }>;
}

const SPRAY_COUNT = 110;
const SAND_DUST_COUNT = 220;
const WEATHER_PARTICLE_COUNT = 260;
const STAR_COUNT = 280;

// Pre-allocated scratch objects (zero-GC inside render loop)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _skyTopColor = new THREE.Color();
const _skyMidColor = new THREE.Color();
const _skyHorizonColor = new THREE.Color();
const _sunGlowColor = new THREE.Color();
const _fogTargetColor = new THREE.Color();
const _sunTargetColor = new THREE.Color();
const _hemiSkyTargetColor = new THREE.Color();
const _hemiGroundTargetColor = new THREE.Color();
const _sandTargetColor = new THREE.Color();
const _cliffTargetColor = new THREE.Color();
const _mesaTargetColor = new THREE.Color();
const _trailTrenchTarget = new THREE.Color();
const _trailDeepTarget = new THREE.Color();
const _trailBermTarget = new THREE.Color();
const _sunDir = new THREE.Vector3();

export interface DuneEngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (summary: RunSummary) => void;
}

export class DuneEngine {
  private container: HTMLElement;
  private audio: DesertAudioEngine;
  private callbacks: DuneEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private zenPass: ShaderPass;
  private weatherFxPass: ShaderPass;
  private dofPass: ShaderPass;
  private zenMode = false;
  private zenIntensity = 0;
  private isSoftwareGl: boolean;

  private isPhotoMode = false;
  private photoOrbitYaw = 0;
  private photoOrbitPitch = 0.12;
  private photoDistance = 26;
  private photoFov = 48;
  private photoAperture = 3.8;
  private photoFocalRange = 0.28;
  private photoDofEnabled = true;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunGlowColor: { value: THREE.Color };
    uSunGlowStrength: { value: number };
  };
  private sunDisc: THREE.Mesh;
  private sunMat: THREE.MeshBasicMaterial;
  private starsPoints: THREE.Points;
  private starsMat: THREE.PointsMaterial;

  private sandMat: THREE.MeshStandardMaterial;
  private cliffMat: THREE.MeshStandardMaterial;
  private mesaMat: THREE.MeshStandardMaterial;
  private mesaGroup: THREE.Group;

  private riderRig: RiderRig;
  private pbMarkerRig: PersonalBestMarkerRig;
  private wildlifeSystem: WildlifeSystem;
  private cloudSystem: CloudSystemRig;
  private trailGeo: THREE.BufferGeometry;
  private trailMat: THREE.ShaderMaterial;
  private trailUniforms: {
    uTrenchColor: { value: THREE.Color };
    uDeepCarveColor: { value: THREE.Color };
    uBermColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
  };
  private trailMesh: THREE.Mesh;
  private trailHistory: CarveTrailNode[] = [];

  private sprayGeo: THREE.BufferGeometry;
  private sprayPositions: Float32Array;
  private sprayVelocities: Float32Array;
  private sprayLife: Float32Array;
  private sprayCursor = 0;

  private dustSpriteTex: THREE.CanvasTexture;
  private dustGeo: THREE.BufferGeometry;
  private dustMat: THREE.PointsMaterial;
  private dustPositions: Float32Array;
  private dustVelocities: Float32Array;
  private dustLife: Float32Array;
  private dustCursor = 0;
  private dustAccumulator = 0;
  private pendingDustJump = false;
  private pendingDustLand = false;

  private weatherGeo: THREE.BufferGeometry;
  private weatherPositions: Float32Array;
  private weatherMat: THREE.PointsMaterial;

  private propCache = new PropCache();
  private chunks = new Map<number, ChunkRecord>();
  private riderState: RiderState = createInitialRiderState();

  private phase: GamePhase = 'title';
  private weatherMode: WeatherMode = 'dynamic';
  private input: InputState = {
    left: false,
    right: false,
    jumpHeld: false,
    jumpJustPressed: false,
    tuck: false,
    pointerSteer: 0,
  };

  private camPos = new THREE.Vector3(0, 26, 52);
  private camLook = new THREE.Vector3(0, -3, 18);
  private camFov = 48;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private lastHudPushTime = 0;
  private lastEventSeq = 0;
  private lastTrickSeq = 0;
  private lastZone: PerspectiveZone = 'ridge';
  private lastWeather = 'clear';
  private activeBanner: { text: string; timer: number } | null = null;
  private activeTrickPopup: (TrickPopupSnapshot & { timer: number }) | null = null;
  private bestDistance = 0;
  private bestScore = 0;
  private bestScoreDistance = 0;
  private pbMarkerDistance = 0;
  private pbMarkerCrossed = false;
  private dailyChallenge: DailyChallenge = getDailyChallenge();
  private challengeCompletedThisRun = false;
  private challengeBannerFired = false;
  private smoothedRiderY = 0;
  private smoothedYaw = 0;

  private frameId = 0;
  private timeoutId = 0;
  private lastFrameTime = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    audio: DesertAudioEngine,
    callbacks: DuneEngineCallbacks
  ) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;

    this.bestDistance = Number(localStorage.getItem('sirocco_best_distance') || '0');
    this.bestScore = Number(localStorage.getItem('sirocco_best_score') || '0');
    this.bestScoreDistance = Number(
      localStorage.getItem('sirocco_best_score_distance') || '0'
    );

    // Detect software WebGL from GPU renderer string
    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xeddac1, 0.0052);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 420);

    // Mandatory studio environment map for crisp PBR materials
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Progressive dawn-to-dusk 3-stop atmospheric sky gradient dome with soft solar glow
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x5ca7cb) },
      uMidColor: { value: new THREE.Color(0xc8b8d0) },
      uHorizonColor: { value: new THREE.Color(0xf9ceb0) },
      uSunDir: { value: new THREE.Vector3(-0.38, 0.14, -0.91).normalize() },
      uSunGlowColor: { value: new THREE.Color(0xffe8ca) },
      uSunGlowStrength: { value: 0.42 },
    };
    const skyGeo = new THREE.SphereGeometry(320, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlowColor;
        uniform float uSunGlowStrength;
        varying vec3 vLocalDir;
        void main() {
          float h = clamp((vLocalDir.y + 0.46) / 0.58, 0.0, 1.0);
          vec3 lowBand = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.48, h));
          vec3 skyCol = mix(lowBand, uTopColor, smoothstep(0.38, 1.0, h));

          float sunAlign = max(0.0, dot(normalize(vLocalDir), normalize(uSunDir)));
          float halo = pow(sunAlign, 8.0) * 0.55 + pow(sunAlign, 42.0) * 0.45;
          vec3 col = mix(skyCol, uSunGlowColor, clamp(halo * uSunGlowStrength, 0.0, 0.85));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Sun / Moon disc in upper-left background sky
    const sunGeo = new THREE.CircleGeometry(14, 24);
    this.sunMat = new THREE.MeshBasicMaterial({
      color: 0xfff5dc,
      transparent: true,
      opacity: 0.92,
      fog: false,
      depthWrite: false,
    });
    this.sunDisc = new THREE.Mesh(sunGeo, this.sunMat);
    this.scene.add(this.sunDisc);

    // Starfield points (visible during dusk / starlight weather)
    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 270;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 18;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starsMat = new THREE.PointsMaterial({
      color: 0xf7f2ff,
      size: 1.8,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starsPoints = new THREE.Points(starsGeo, this.starsMat);
    this.scene.add(this.starsPoints);

    // Warm/cool 3-point outdoor desert lighting
    this.hemiLight = new THREE.HemisphereLight(0xb7ebf5, 0xd89b66, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2d6, 1.9);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -38;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 42;
    this.sunLight.shadow.camera.bottom = -42;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Shared terrain PBR materials with procedural sand ripple bump map
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const sandBump = createSandBumpTexture(maxAniso);

    this.sandMat = new THREE.MeshStandardMaterial({
      color: 0xf6ead7,
      roughness: 0.88,
      metalness: 0.02,
      bumpMap: sandBump,
      bumpScale: 0.08,
      flatShading: true,
    });

    this.cliffMat = new THREE.MeshStandardMaterial({
      color: 0x9c7863,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });

    this.mesaMat = new THREE.MeshStandardMaterial({
      color: 0xcbb29c,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });

    // Distant flanking desert mesas & mountains (like the reference screenshot!)
    this.mesaGroup = this.buildDistantMesas();
    this.scene.add(this.mesaGroup);

    // Rider rig
    this.riderRig = createRiderModel();
    const activeEquip = getActiveEquipment();
    if (activeEquip.scarfId === 'scarf-obsidian') {
      this.riderRig.scarfMaterial.color.set(0x2d3238);
      this.riderRig.scarfMaterial.emissive.set(0x1a1e22);
    } else {
      this.riderRig.scarfMaterial.color.set(0xe84a5f);
      this.riderRig.scarfMaterial.emissive.set(0xe84a5f);
    }
    this.scene.add(this.riderRig.root);

    // Ethereal Personal Best visual marker (ground highlight + floating silhouette)
    this.pbMarkerRig = createPersonalBestMarkerGroup();
    this.scene.add(this.pbMarkerRig.root);

    // Procedural desert wildlife (falcons and ground lizards)
    this.wildlifeSystem = createWildlifeSystem();
    this.scene.add(this.wildlifeSystem.group);

    // Procedural horizon cloud formations
    this.cloudSystem = createCloudSystem(this.scene);

    // Procedural sand-carving ribbon (persists ~4.2s, highlights sharp turns)
    this.trailGeo = new THREE.BufferGeometry();
    const trailVerts = new Float32Array(TRAIL_MAX_NODES * 2 * 3);
    const trailUvs = new Float32Array(TRAIL_MAX_NODES * 2 * 2);
    const trailData = new Float32Array(TRAIL_MAX_NODES * 2 * 4);
    const trailIndices: number[] = [];
    for (let i = 0; i < TRAIL_MAX_NODES - 1; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      trailIndices.push(a, c, b, b, c, d);
    }
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(trailVerts, 3));
    this.trailGeo.setAttribute('uv', new THREE.BufferAttribute(trailUvs, 2));
    this.trailGeo.setAttribute('aTrailData', new THREE.BufferAttribute(trailData, 4));
    this.trailGeo.setIndex(trailIndices);

    this.trailUniforms = {
      uTrenchColor: { value: new THREE.Color(0x9b7958) },
      uDeepCarveColor: { value: new THREE.Color(0x6e4b30) },
      uBermColor: { value: new THREE.Color(0xfff4df) },
      uFogColor: { value: new THREE.Color(0xeddac1) },
      uFogDensity: { value: 0.0052 },
    };
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: this.trailUniforms,
      vertexShader: `
        attribute vec4 aTrailData;
        varying vec2 vUv;
        varying vec4 vTrailData;
        varying float vViewDist;
        void main() {
          vUv = uv;
          vTrailData = aTrailData;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewDist = length(mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uTrenchColor;
        uniform vec3 uDeepCarveColor;
        uniform vec3 uBermColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying vec4 vTrailData;
        varying float vViewDist;

        void main() {
          float lifeAlpha = vTrailData.x;
          float carve = vTrailData.y;
          float carveSign = vTrailData.z;
          float activeMask = vTrailData.w;
          if (lifeAlpha <= 0.005 || activeMask <= 0.02) discard;

          float u = vUv.x * 2.0 - 1.0;
          float absU = abs(u);

          // Inner carved trench + dual edge rail texture
          float trenchMask = smoothstep(0.76, 0.14, absU);
          float edgeGroove = exp(-pow((absU - 0.34) / 0.13, 2.0));
          float grain = 0.94 + 0.06 * sin(vUv.y * 4.8 + u * 7.5);

          vec3 col = mix(uTrenchColor, uDeepCarveColor, clamp(carve * 0.85 + edgeGroove * 0.25, 0.0, 1.0));
          col *= grain;

          // Sunlit displaced-sand berm highlight along outer arc of sharp turns
          float outerDir = -sign(carveSign);
          float outerSide = smoothstep(-0.15, 0.65, u * outerDir);
          float bermBand = exp(-pow((absU - 0.68) / 0.16, 2.0));
          float bermHighlight = bermBand * smoothstep(0.14, 0.88, carve) * (0.32 + 0.68 * outerSide);
          col = mix(col, uBermColor, clamp(bermHighlight * 0.92, 0.0, 1.0));

          float shapeAlpha = max(trenchMask * 0.88, bermHighlight * 0.82);
          float outerFeather = smoothstep(1.0, 0.78, absU);
          float finalAlpha = clamp(lifeAlpha * shapeAlpha * outerFeather * activeMask, 0.0, 0.92);
          if (finalAlpha <= 0.005) discard;

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, finalAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
      fog: false,
    });
    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.scene.add(this.trailMesh);

    // Soft radial sprite texture shared by sand dust & carve spray
    this.dustSpriteTex = createDustSpriteTexture();

    // Pooled sand spray particles
    this.sprayPositions = new Float32Array(SPRAY_COUNT * 3);
    this.sprayVelocities = new Float32Array(SPRAY_COUNT * 3);
    this.sprayLife = new Float32Array(SPRAY_COUNT);
    this.sprayGeo = new THREE.BufferGeometry();
    this.sprayGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.sprayPositions, 3)
    );
    const sprayMat = new THREE.PointsMaterial({
      color: 0xf7e6cb,
      map: this.dustSpriteTex,
      size: 0.48,
      transparent: true,
      opacity: 0.78,
      alphaTest: 0.01,
      depthWrite: false,
    });
    const sprayPoints = new THREE.Points(this.sprayGeo, sprayMat);
    sprayPoints.frustumCulled = false;
    this.scene.add(sprayPoints);

    // Pooled trailing sand dust wake (scales with speed, sharp turns, and jumps)
    this.dustPositions = new Float32Array(SAND_DUST_COUNT * 3);
    this.dustVelocities = new Float32Array(SAND_DUST_COUNT * 3);
    this.dustLife = new Float32Array(SAND_DUST_COUNT);
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.dustPositions, 3)
    );
    this.dustMat = new THREE.PointsMaterial({
      color: 0xf6e6cf,
      map: this.dustSpriteTex,
      size: 0.72,
      transparent: true,
      opacity: 0.36,
      alphaTest: 0.01,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    dustPoints.frustumCulled = false;
    this.scene.add(dustPoints);

    // Pooled weather particles (drifting sand / rain streaks)
    this.weatherPositions = new Float32Array(WEATHER_PARTICLE_COUNT * 3);
    for (let i = 0; i < WEATHER_PARTICLE_COUNT; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 70;
      this.weatherPositions[i * 3 + 1] = (Math.random() - 0.2) * 38;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.weatherPositions, 3)
    );
    this.weatherMat = new THREE.PointsMaterial({
      color: 0xf5dfb8,
      size: 0.26,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    weatherPoints.frustumCulled = false;
    this.scene.add(weatherPoints);

    // Post-processing pipeline for optional Zen Mode sepia/desaturated aesthetic
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new OutputPass());
    this.weatherFxPass = new ShaderPass(WeatherAtmosphereShader);
    this.composer.addPass(this.weatherFxPass);
    this.dofPass = new ShaderPass(DepthOfFieldShader);
    this.composer.addPass(this.dofPass);
    this.zenPass = new ShaderPass(ZenSepiaShader);
    this.composer.addPass(this.zenPass);
    this.renderer.domElement.dataset.zenMode = 'false';
    this.renderer.domElement.dataset.zenIntensity = '0.00';

    // Context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Initialize world chunks & starting camera
    this.resetRunState();
    this.syncCameraInstant();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastFrameTime = performance.now();
    this.scheduleNextTick();
  }

  private buildDistantMesas(): THREE.Group {
    const group = new THREE.Group();
    const specs = [
      // Left-side layered low-poly desert peaks & flat-top mesas
      { x: -64, y: -32, z: -26, r: 28, h: 52, segs: 5 },
      { x: -102, y: -36, z: -60, r: 44, h: 72, segs: 6 },
      { x: -54, y: -34, z: 22, r: 24, h: 42, segs: 5 },
      { x: -116, y: -40, z: 8, r: 38, h: 58, segs: 6 },
      // Right-side layered desert mesas
      { x: 66, y: -32, z: -22, r: 30, h: 54, segs: 5 },
      { x: 106, y: -36, z: -52, r: 46, h: 68, segs: 6 },
      { x: 58, y: -35, z: 24, r: 26, h: 44, segs: 5 },
      { x: 120, y: -40, z: 14, r: 36, h: 55, segs: 6 },
    ];

    specs.forEach((sp, idx) => {
      // Flat-topped desert mesa / faceted peak
      const topR = idx % 2 === 0 ? sp.r * 0.28 : 1.5;
      const geo = new THREE.CylinderGeometry(topR, sp.r, sp.h, sp.segs);
      const mesh = new THREE.Mesh(geo, this.mesaMat);
      mesh.position.set(sp.x, sp.y + sp.h * 0.5, sp.z);
      mesh.rotation.y = idx * 0.7;
      group.add(mesh);
    });

    return group;
  }

  public setPhase(nextPhase: GamePhase): void {
    const prev = this.phase;
    this.phase = nextPhase;

    if (nextPhase === 'playing') {
      if (this.isPhotoMode) {
        this.setPhotoMode(false);
      }
      this.audio.setPlaying(true);
      if (prev === 'title' || prev === 'gameover' || this.riderState.crashed) {
        this.resetRunState();
        this.syncCameraInstant();
      }
    } else if (nextPhase === 'photo') {
      this.setPhotoMode(true);
    } else if (nextPhase === 'paused') {
      this.audio.setPlaying(false);
    } else if (nextPhase === 'title') {
      if (this.isPhotoMode) this.setPhotoMode(false);
      this.audio.setPlaying(false);
      this.resetRunState();
      this.syncCameraInstant();
    } else if (nextPhase === 'gameover') {
      if (this.isPhotoMode) this.setPhotoMode(false);
      this.audio.setPlaying(false);
    }
  }

  public setPhotoMode(enabled: boolean): void {
    this.isPhotoMode = enabled;
    if (enabled) {
      this.phase = 'photo';
      this.photoOrbitYaw = 0;
      this.photoOrbitPitch = 0.12;
      this.photoDistance = 26;
      this.photoFov = 48;
      this.photoDofEnabled = true;
      if (this.dofPass) {
        this.dofPass.uniforms.uEnabled.value = 1.0;
        this.dofPass.uniforms.uAperture.value = this.photoAperture;
        this.dofPass.uniforms.uFocalRange.value = this.photoFocalRange;
        this.dofPass.uniforms.uAspect.value = this.camera.aspect;
      }
      this.renderer.domElement.dataset.photoMode = 'true';
    } else {
      this.phase = 'playing';
      if (this.dofPass) {
        this.dofPass.uniforms.uEnabled.value = 0.0;
      }
      this.renderer.domElement.dataset.photoMode = 'false';
      this.syncCameraInstant();
    }
  }

  public isPhoto(): boolean {
    return this.isPhotoMode;
  }

  public setPhotoDof(enabled: boolean, aperture?: number, focalRange?: number): void {
    this.photoDofEnabled = enabled;
    if (aperture !== undefined) this.photoAperture = aperture;
    if (focalRange !== undefined) this.photoFocalRange = focalRange;
    if (this.dofPass) {
      this.dofPass.uniforms.uEnabled.value = enabled ? 1.0 : 0.0;
      this.dofPass.uniforms.uAperture.value = this.photoAperture;
      this.dofPass.uniforms.uFocalRange.value = this.photoFocalRange;
    }
  }

  public getPhotoSettings() {
    return {
      dofEnabled: this.photoDofEnabled,
      aperture: this.photoAperture,
      focalRange: this.photoFocalRange,
      fov: this.photoFov,
      distance: this.photoDistance,
    };
  }

  public setPhotoFov(fov: number): void {
    this.photoFov = fov;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  public adjustPhotoOrbit(deltaYaw: number, deltaPitch: number, deltaDist = 0): void {
    this.photoOrbitYaw += deltaYaw;
    this.photoOrbitPitch = Math.max(-0.4, Math.min(1.2, this.photoOrbitPitch + deltaPitch));
    if (deltaDist !== 0) {
      this.photoDistance = Math.max(10, Math.min(65, this.photoDistance + deltaDist));
    }
  }

  public resetPhotoCamera(): void {
    this.photoOrbitYaw = 0;
    this.photoOrbitPitch = 0.12;
    this.photoDistance = 26;
    this.photoFov = 48;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
  }

  public captureScreenshot(): string {
    this.composer.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  public restart(): void {
    this.phase = 'playing';
    this.clearInputs();
    this.resetRunState();
    this.syncCameraInstant();
    this.audio.setPlaying(true);
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.weatherMode = mode;
  }

  public getWeatherMode(): WeatherMode {
    return this.weatherMode;
  }

  public setZenMode(enabled: boolean): void {
    this.zenMode = enabled;
  }

  public getZenMode(): boolean {
    return this.zenMode;
  }

  public updateInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public triggerJump(): void {
    this.input.jumpJustPressed = true;
    this.input.jumpHeld = true;
  }

  public releaseJump(): void {
    this.input.jumpHeld = false;
  }

  public clearInputs(): void {
    this.input.left = false;
    this.input.right = false;
    this.input.jumpHeld = false;
    this.input.jumpJustPressed = false;
    this.input.tuck = false;
    this.input.pointerSteer = 0;
  }

  public resetRunState(): void {
    // Clear existing chunks
    for (const chunk of this.chunks.values()) {
      this.disposeChunk(chunk);
    }
    this.chunks.clear();
    this.propCache.reset();

    this.riderState = createInitialRiderState();
    this.smoothedRiderY = this.riderState.y;
    this.smoothedYaw = 0;
    this.dailyChallenge = getDailyChallenge();
    const existingDaily = loadDailyCompletion(this.dailyChallenge.dateKey);
    this.challengeCompletedThisRun = false;
    this.challengeBannerFired = existingDaily.completedToday;

    this.trailHistory = [];
    this.trailGeo.setDrawRange(0, 0);
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.lastEventSeq = 0;
    this.lastTrickSeq = 0;
    this.lastZone = 'ridge';
    this.activeBanner = null;
    this.activeTrickPopup = null;
    this.sprayLife.fill(0);
    this.sprayPositions.fill(-9999);
    this.sprayGeo.attributes.position.needsUpdate = true;

    this.dustLife.fill(0);
    this.dustPositions.fill(-9999);
    this.dustGeo.attributes.position.needsUpdate = true;
    this.dustAccumulator = 0;
    this.pendingDustJump = false;
    this.pendingDustLand = false;

    this.ensureChunksAround(this.riderState.s);
    this.placePersonalBestMarker();
    this.updateRiderVisuals(0.016);
    this.updatePersonalBestMarker(0);
    this.updateAtmosphere(0.016, true);
    this.pushHudSnapshot(true);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.phase === 'title') {
      // Live world camera tour: autonomous graceful S-carving down the desert ridge
      const t = now * 0.001;
      const autoSteer = Math.sin(t * 1.15) * 0.55;
      const titleInput: InputState = {
        left: false,
        right: false,
        jumpHeld: false,
        jumpJustPressed: false,
        tuck: false,
        pointerSteer: autoSteer,
      };
      // Keep rider safely centered on ridge in title preview
      if (Math.abs(this.riderState.u) > getRidgeHalfWidth(this.riderState.s) * 0.45) {
        titleInput.pointerSteer = -Math.sign(this.riderState.u) * 0.7;
      }
      stepRiderPhysics(this.riderState, titleInput, dt, this.propCache);
      if (this.riderState.crashed) {
        this.riderState.crashed = false;
        this.riderState.u = 0;
        this.riderState.y = getTerrainHeightAt(this.riderState.s, 0);
      }
      this.ensureChunksAround(this.riderState.s);
      this.updateRiderVisuals(dt);
      this.updateTrail();
      this.updateSprayParticles(dt);
      this.updateSandDustParticles(dt);
      this.updateAtmosphere(dt);
      this.updateCamera(dt, true);
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        stepRiderPhysics(this.riderState, this.input, dt, this.propCache);
        this.input.jumpJustPressed = false;
        this.handlePhysicsEvents();
      }

      if (this.riderState.crashed) {
        this.handleCrash();
      } else {
        this.checkLiveDailyChallenge();
        this.ensureChunksAround(this.riderState.s);
        this.updateRiderVisuals(dt);
        this.updatePersonalBestMarker(now * 0.001);
        updateWildlifeSystem(
          this.wildlifeSystem,
          this.riderState.s,
          this.riderRig.root.position,
          dt,
          now * 0.001
        );
        updateCloudSystem(this.cloudSystem, dt, this.weatherMode, this.riderRig.root.position.z);
        this.updateTrail();
        this.updateSprayParticles(dt);
        this.updateSandDustParticles(dt);
        this.updateAtmosphere(dt);
        this.updateCamera(dt, false);
        this.pushHudSnapshot(false);
      }
    } else if (this.phase === 'photo') {
      // Photo Mode: freeze simulation physics, update subtle cloud drift and DoF live
      updateCloudSystem(this.cloudSystem, dt * 0.3, this.weatherMode, this.riderRig.root.position.z);
      this.updatePersonalBestMarker(now * 0.001);
      this.updateAtmosphere(dt * 0.2);
      this.updateCamera(dt, false);
      if (this.dofPass) {
        this.dofPass.uniforms.uEnabled.value = this.photoDofEnabled ? 1.0 : 0.0;
        this.dofPass.uniforms.uAperture.value = this.photoAperture;
        this.dofPass.uniforms.uFocalRange.value = this.photoFocalRange;
        this.dofPass.uniforms.uAspect.value = this.camera.aspect;
      }
    } else {
      // Paused or gameover: keep subtle visual stability without advancing sim
      this.updatePersonalBestMarker(now * 0.001);
      this.updateCamera(dt * 0.2, false);
    }

    // Animate spinning collectible motes in active chunks
    this.animateNearbyProps(now * 0.001);

    // Smoothly transition Zen Mode sepia/desaturated post-processing
    const targetZen = this.zenMode ? 1 : 0;
    this.zenIntensity = THREE.MathUtils.damp(this.zenIntensity, targetZen, 8.5, dt);
    if (Math.abs(targetZen - this.zenIntensity) < 0.01) {
      this.zenIntensity = targetZen;
    }
    this.zenPass.uniforms.uIntensity.value = this.zenIntensity;
    this.renderer.domElement.dataset.zenMode = String(this.zenMode);
    this.renderer.domElement.dataset.zenIntensity = this.zenIntensity.toFixed(2);

    this.composer.render();
    this.scheduleNextTick();
  }

  private handlePhysicsEvents(): void {
    const trick = this.riderState.lastTrickSummary;
    let trickChanged = false;
    if (trick && trick.seq !== this.lastTrickSeq) {
      this.lastTrickSeq = trick.seq;
      this.activeTrickPopup = {
        seq: trick.seq,
        title: trick.title,
        combo: trick.combo,
        points: trick.points,
        airborne: trick.airborne,
        timer: trick.airborne ? 1.45 : 2.35,
      };
      trickChanged = true;
    }

    const ev = this.riderState.lastEvent;
    if (ev.seq === this.lastEventSeq) {
      if (trickChanged) this.pushHudSnapshot(true);
      return;
    }
    this.lastEventSeq = ev.seq;

    if (ev.type === 'jump') {
      this.audio.playJump(ev.value > 1);
      this.spawnSprayBurst(10, 1.1);
      this.pendingDustJump = true;
    } else if (ev.type === 'flip') {
      this.audio.playFlip(ev.value);
      this.pushHudSnapshot(true);
    } else if (ev.type === 'trick') {
      this.audio.playFlip(Math.max(1, ev.value));
      this.pushHudSnapshot(true);
    } else if (ev.type === 'boost') {
      this.audio.playBoostLanding();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.38);
      this.hitstopTimer = 0.035;
      this.spawnSprayBurst(22, 1.8);
      this.pendingDustLand = true;
      this.pushHudSnapshot(true);
    } else if (ev.type === 'land') {
      this.spawnSprayBurst(8, 0.85);
      this.pendingDustLand = true;
      if (trickChanged) this.pushHudSnapshot(true);
    } else if (ev.type === 'mote') {
      this.audio.playMote(this.riderState.flowCombo);
      this.spawnSprayBurst(7, 0.7);
      // Hide collected mote mesh immediately
      for (const chunk of this.chunks.values()) {
        for (const entry of chunk.propEntries) {
          if (entry.prop.type === 'mote' && entry.prop.collected) {
            entry.mesh.visible = false;
          }
        }
      }
      this.pushHudSnapshot(true);
    }
  }

  private checkLiveDailyChallenge(): void {
    if (this.challengeCompletedThisRun) return;
    if (
      isChallengeMet(
        this.dailyChallenge,
        this.riderState.distance,
        this.riderState.motes
      )
    ) {
      this.challengeCompletedThisRun = true;
      recordDailyCompletion(this.dailyChallenge);
      if (!this.challengeBannerFired) {
        this.challengeBannerFired = true;
        this.audio.playBoostLanding();
        this.activeBanner = {
          text: `Trial Complete · ${this.dailyChallenge.rewardTitle}`,
          timer: 2.6,
        };
      }
      this.pushHudSnapshot(true);
    }
  }

  private handleCrash(): void {
    this.phase = 'gameover';
    this.audio.setPlaying(false);
    this.audio.playCrash();
    this.shakeTrauma = 0.85;
    this.spawnSprayBurst(26, 2.2);

    const dist = Math.round(this.riderState.distance);
    const score = Math.round(this.riderState.score);
    addBazaarCurrency(score);

    if (dist > this.bestDistance) {
      this.bestDistance = dist;
      localStorage.setItem('sirocco_best_distance', String(dist));
    }
    if (score > this.bestScore) {
      this.bestScore = score;
      this.bestScoreDistance = dist;
      localStorage.setItem('sirocco_best_score', String(score));
      localStorage.setItem('sirocco_best_score_distance', String(dist));
    }

    const met = isChallengeMet(this.dailyChallenge, dist, this.riderState.motes);
    let challengeStatus;
    if (met || this.challengeCompletedThisRun) {
      challengeStatus = recordDailyCompletion(this.dailyChallenge);
    } else {
      const stored = loadDailyCompletion(this.dailyChallenge.dateKey);
      challengeStatus = {
        challenge: this.dailyChallenge,
        completedToday: stored.completedToday,
        completedThisRun: false,
        progress: getChallengeProgress(this.dailyChallenge, dist, this.riderState.motes),
        earnedTitles: stored.earnedTitles,
      };
    }

    this.pushHudSnapshot(true);
    this.callbacks.onGameOver({
      distance: dist,
      bestDistance: this.bestDistance,
      score,
      bestScore: this.bestScore,
      motes: this.riderState.motes,
      totalFlips: this.riderState.totalFlips,
      crashReason: this.riderState.crashReason,
      challengeStatus,
    });
  }

  private ensureChunksAround(s: number): void {
    const centerSeg = Math.floor(s / SEGMENT_LENGTH);
    const minSeg = centerSeg - 6;
    const maxSeg = centerSeg + 6;

    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minSeg - 1 || idx > maxSeg + 1) {
        this.disposeChunk(chunk);
        this.chunks.delete(idx);
      }
    }

    for (let idx = minSeg; idx <= maxSeg; idx++) {
      if (!this.chunks.has(idx)) {
        this.chunks.set(idx, this.buildChunk(idx));
      }
    }
  }

  /**
   * Builds a faceted low-poly desert ridge + steep flanking cliff drop-offs for one 22m chunk.
   */
  private buildChunk(segmentIndex: number): ChunkRecord {
    const sStart = segmentIndex * SEGMENT_LENGTH;
    const rows = 8; // 2.75m longitudinal resolution
    // Cross-section lateral fractions (left cliff bottom -> ridge edge -> center -> ridge edge -> right cliff bottom)
    const uOffsets = [-26, -15, -7, -1.0, -0.78, -0.42, 0, 0.42, 0.78, 1.0, 7, 15, 26];
    const cols = uOffsets.length;

    const positions: number[] = [];
    const uvs: number[] = [];
    const sandIndices: number[] = [];
    const cliffIndices: number[] = [];

    for (let r = 0; r <= rows; r++) {
      const s = sStart + (r / rows) * SEGMENT_LENGTH;
      const sample = sampleRidge(s);
      const hw = sample.halfWidth;

      for (let c = 0; c < cols; c++) {
        const tag = uOffsets[c];
        let u: number;
        if (Math.abs(tag) <= 1.0) {
          u = tag * hw;
        } else {
          u = Math.sign(tag) * (hw + Math.abs(tag));
        }

        // Subtle deterministic faceted vertex jitter for crisp low-poly desert look
        const jitter =
          Math.sin(s * 0.43 + c * 1.9) * 0.14 +
          (Math.abs(tag) > 1.0 ? Math.cos(s * 0.29 + c * 2.3) * 0.65 : 0);

        const pos = trackToWorld(s, u, jitter);
        positions.push(pos.x, pos.y, pos.z);
        uvs.push((u + 25) * 0.08, s * 0.08);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;

        // Top ridge surface sits between c = 3 (-1.0*hw) and c = 9 (+1.0*hw)
        const isSandSurface = c >= 3 && c < 9;
        const target = isSandSurface ? sandIndices : cliffIndices;
        target.push(a, d, b, b, d, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

    const allIndices = [...sandIndices, ...cliffIndices];
    geo.setIndex(allIndices);
    geo.clearGroups();
    geo.addGroup(0, sandIndices.length, 0);
    geo.addGroup(sandIndices.length, cliffIndices.length, 1);
    geo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(geo, [this.sandMat, this.cliffMat]);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;

    const group = new THREE.Group();
    group.add(terrainMesh);

    const props = this.propCache.getSegment(segmentIndex);
    const propEntries: Array<{ prop: TrackProp; mesh: THREE.Object3D; baseY: number }> = [];

    for (const prop of props) {
      let mesh: THREE.Object3D | null = null;
      if (prop.type === 'rock') {
        mesh = createBoulderGroup(prop.variant);
      } else if (prop.type === 'flora') {
        mesh = createFloraGroup(prop.variant);
      } else if (prop.type === 'ramp') {
        mesh = createRampGroup();
      } else if (prop.type === 'mote') {
        mesh = createMoteGroup();
        if (prop.collected) mesh.visible = false;
      } else if (prop.type === 'arch') {
        mesh = createArchGroup();
      } else if (prop.type === 'monolith') {
        mesh = createMonolithGroup();
      }

      if (!mesh) continue;
      const sample = sampleRidge(prop.s);
      const extraY = prop.type === 'mote' ? prop.height : -0.05;
      const worldPos = trackToWorld(prop.s, prop.u, extraY);

      mesh.position.set(worldPos.x, worldPos.y, worldPos.z);
      mesh.scale.setScalar(prop.scale);

      // Align ramps & arches along the local spline tangent
      if (prop.type === 'ramp' || prop.type === 'arch') {
        const yaw = Math.atan2(sample.dx, 1);
        mesh.rotation.y = yaw;
        if (prop.type === 'ramp') {
          mesh.rotation.x = Math.atan(sample.dy) * 0.4;
        }
      } else {
        mesh.rotation.y = prop.rotation;
      }

      group.add(mesh);
      propEntries.push({ prop, mesh, baseY: worldPos.y });
    }

    this.scene.add(group);
    return { index: segmentIndex, group, terrainMesh, propEntries };
  }

  private disposeChunk(chunk: ChunkRecord): void {
    this.scene.remove(chunk.group);
    chunk.terrainMesh.geometry.dispose();
  }

  private updateRiderVisuals(dt: number): void {
    const rs = this.riderState;
    const sample = sampleRidge(rs.s);
    const worldPos = trackToWorld(rs.s, rs.u, 0);
    const terrainY = worldPos.y;

    // Silky vertical glide over micro-crests while grounded, exact trajectory in air
    if (rs.grounded) {
      this.smoothedRiderY = THREE.MathUtils.damp(this.smoothedRiderY, rs.y, 24, dt);
    } else {
      this.smoothedRiderY = rs.y;
    }

    this.riderRig.root.position.set(worldPos.x, this.smoothedRiderY, worldPos.z);

    // Align board smoothly along curved glide vector (vu vs speed)
    const glideYaw = Math.atan2(rs.vu, Math.max(14, rs.speed)) * 0.72;
    const targetYaw = Math.atan2(sample.dx, 1) - glideYaw - rs.carveLean * 0.16;
    this.smoothedYaw = THREE.MathUtils.damp(this.smoothedYaw, targetYaw, 11, dt);
    this.riderRig.root.rotation.set(0, this.smoothedYaw, 0);

    // Procedural terrain-connected lean & steering counter-rotation
    const slopePitch = -Math.atan(sample.dy);
    const grabPitch = !rs.grounded && rs.airTuckHeld ? 0.22 : 0;

    const targetBodyPitch = slopePitch - rs.flipAngle + grabPitch + (rs.boostTimer > 0 ? -0.12 : 0);
    const targetBodyYaw = -rs.carveLean * 0.35 - (rs.vu * 0.02);
    const targetBodyRoll = -rs.carveLean * 0.65 - (rs.vu * 0.04);

    const currentBodyX = this.riderRig.bodyGroup.rotation.x;
    const currentBodyY = this.riderRig.bodyGroup.rotation.y;
    const currentBodyZ = this.riderRig.bodyGroup.rotation.z;

    this.riderRig.bodyGroup.rotation.set(
      THREE.MathUtils.damp(currentBodyX, targetBodyPitch, 16, dt),
      THREE.MathUtils.damp(currentBodyY, targetBodyYaw, 14, dt),
      THREE.MathUtils.damp(currentBodyZ, targetBodyRoll, 16, dt)
    );

    // Subtle squash-and-stretch on jump / aero grab / boost
    const targetScaleY = !rs.grounded
      ? rs.airTuckHeld
        ? 0.82
        : 1.07
      : rs.boostTimer > 0
        ? 0.94
        : 1.0;
    const targetScaleXZ = 1 / Math.sqrt(targetScaleY);
    this.riderRig.bodyGroup.scale.set(
      THREE.MathUtils.damp(this.riderRig.bodyGroup.scale.x, targetScaleXZ, 10, dt),
      THREE.MathUtils.damp(this.riderRig.bodyGroup.scale.y, targetScaleY, 10, dt),
      THREE.MathUtils.damp(this.riderRig.bodyGroup.scale.z, targetScaleXZ, 10, dt)
    );

    // Keep contact shadow grounded on terrain directly beneath rider
    const alt = Math.max(0, this.smoothedRiderY - terrainY);
    this.riderRig.contactShadow.position.y = terrainY - this.smoothedRiderY + 0.03;
    const shadowScale = Math.max(0.45, 1 - alt * 0.08);
    this.riderRig.contactShadow.scale.setScalar(shadowScale);
    (this.riderRig.contactShadow.material as THREE.MeshBasicMaterial).opacity =
      Math.max(0.12, 0.55 - alt * 0.06);

    // Flowing scarf ripple animation behind rider
    const t = rs.elapsed * 9.5;
    for (let i = 0; i < this.riderRig.scarfSegments.length; i++) {
      const seg = this.riderRig.scarfSegments[i];
      const wave = Math.sin(t - i * 0.85) * (0.06 + i * 0.035);
      const lagSide = -rs.carveLean * i * 0.085;
      seg.position.x = lagSide + wave;
      seg.position.y = 1.24 + Math.cos(t * 0.8 - i * 0.7) * (0.04 + i * 0.015) + (!rs.grounded ? i * 0.04 : 0);
      seg.rotation.y = wave * 1.4 - rs.carveLean * 0.18;
    }

    // Spawn carving spray when grounded and turning smoothly
    if (rs.grounded && Math.abs(rs.carveLean) > 0.32 && Math.random() < 0.65) {
      this.spawnSprayBurst(2, 0.55);
    }
    if (rs.boostTimer > 0 && Math.random() < 0.7) {
      this.spawnSprayBurst(2, 0.9);
    }

    // Glow accent on scarf during boost or night
    this.riderRig.scarfMaterial.emissiveIntensity =
      rs.boostTimer > 0 ? 1.15 : 0.25;
  }

  private updateTrail(): void {
    const rs = this.riderState;
    const nowSec = rs.elapsed;
    const sample = sampleRidge(rs.s);
    const pos = trackToWorld(rs.s, rs.u, 0.06);
    const active = rs.grounded ? 1 : 0;
    const { intensity: carveIntensity, signed: carveSigned } = computeCarveIntensity(
      rs.carveLean,
      rs.vu,
      rs.speed,
      rs.boostTimer > 0
    );

    if (this.trailHistory.length === 0) {
      this.trailHistory.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        s: rs.s,
        nx: sample.rightX,
        nz: sample.rightZ,
        createdAt: nowSec,
        carveIntensity,
        carveSigned,
        active,
      });
    } else {
      const last = this.trailHistory[this.trailHistory.length - 1];
      const stepDist = Math.hypot(pos.x - last.x, pos.z - last.z);
      const groundTransition = last.active !== active;
      if (stepDist >= TRAIL_SAMPLE_SPACING || groundTransition) {
        const normal = computePathNormalXZ(
          last.x,
          last.z,
          pos.x,
          pos.z,
          sample.rightX,
          sample.rightZ
        );
        this.trailHistory.push({
          x: pos.x,
          y: pos.y,
          z: pos.z,
          s: rs.s,
          nx: normal.nx,
          nz: normal.nz,
          createdAt: nowSec,
          carveIntensity,
          carveSigned,
          active,
        });
      }
    }

    pruneExpiredTrailNodes(this.trailHistory, nowSec, TRAIL_PERSISTENCE_SECONDS);

    const posAttr = this.trailGeo.attributes.position as THREE.BufferAttribute;
    const uvAttr = this.trailGeo.attributes.uv as THREE.BufferAttribute;
    const dataAttr = this.trailGeo.attributes.aTrailData as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const uvArr = uvAttr.array as Float32Array;
    const dataArr = dataAttr.array as Float32Array;

    const histCount = this.trailHistory.length;
    const lastHist = this.trailHistory[histCount - 1];
    const headNormal = computePathNormalXZ(
      lastHist.x,
      lastHist.z,
      pos.x,
      pos.z,
      sample.rightX,
      sample.rightZ
    );
    const totalPts = Math.min(TRAIL_MAX_NODES, histCount + 1);

    for (let i = 0; i < totalPts; i++) {
      const isHead = i === totalPts - 1;
      const entry = isHead
        ? {
            x: pos.x,
            y: pos.y,
            z: pos.z,
            s: rs.s,
            nx: headNormal.nx,
            nz: headNormal.nz,
            createdAt: nowSec,
            carveIntensity,
            carveSigned,
            active,
          }
        : this.trailHistory[i];

      const ageRatio = Math.min(
        1,
        Math.max(0, (nowSec - entry.createdAt) / TRAIL_PERSISTENCE_SECONDS)
      );
      const halfW = computeTrailHalfWidth(entry.carveIntensity, ageRatio, entry.active);
      const opacity = computeTrailOpacity(ageRatio, entry.carveIntensity, entry.active);

      const vIdx = i * 6;
      posArr[vIdx] = entry.x - entry.nx * halfW;
      posArr[vIdx + 1] = entry.y;
      posArr[vIdx + 2] = entry.z - entry.nz * halfW;

      posArr[vIdx + 3] = entry.x + entry.nx * halfW;
      posArr[vIdx + 4] = entry.y;
      posArr[vIdx + 5] = entry.z + entry.nz * halfW;

      const uIdx = i * 4;
      uvArr[uIdx] = 0;
      uvArr[uIdx + 1] = entry.s * 0.25;
      uvArr[uIdx + 2] = 1;
      uvArr[uIdx + 3] = entry.s * 0.25;

      const dIdx = i * 8;
      dataArr[dIdx] = opacity;
      dataArr[dIdx + 1] = entry.carveIntensity;
      dataArr[dIdx + 2] = entry.carveSigned;
      dataArr[dIdx + 3] = entry.active;

      dataArr[dIdx + 4] = opacity;
      dataArr[dIdx + 5] = entry.carveIntensity;
      dataArr[dIdx + 6] = entry.carveSigned;
      dataArr[dIdx + 7] = entry.active;
    }

    this.trailGeo.setDrawRange(0, Math.max(0, (totalPts - 1) * 6));
    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    dataAttr.needsUpdate = true;

    this.renderer.domElement.setAttribute('data-trail-nodes', String(totalPts));
    this.renderer.domElement.setAttribute(
      'data-trail-carve',
      carveIntensity.toFixed(2)
    );
  }

  private spawnSprayBurst(count: number, strength: number): void {
    const pos = trackToWorld(this.riderState.s, this.riderState.u, 0.2);
    for (let i = 0; i < count; i++) {
      const idx = this.sprayCursor;
      this.sprayCursor = (this.sprayCursor + 1) % SPRAY_COUNT;

      this.sprayPositions[idx * 3] = pos.x + (Math.random() - 0.5) * 0.6;
      this.sprayPositions[idx * 3 + 1] = this.riderState.y + 0.15;
      this.sprayPositions[idx * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.6;

      this.sprayVelocities[idx * 3] = (Math.random() - 0.5) * 6 * strength;
      this.sprayVelocities[idx * 3 + 1] = (2.5 + Math.random() * 4.5) * strength;
      this.sprayVelocities[idx * 3 + 2] = -(2 + Math.random() * 4) * strength;
      this.sprayLife[idx] = 0.45 + Math.random() * 0.35;
    }
  }

  private updateSprayParticles(dt: number): void {
    for (let i = 0; i < SPRAY_COUNT; i++) {
      if (this.sprayLife[i] <= 0) {
        this.sprayPositions[i * 3 + 1] = -9999;
        continue;
      }
      this.sprayLife[i] -= dt;
      this.sprayVelocities[i * 3 + 1] -= 15 * dt;
      this.sprayPositions[i * 3] += this.sprayVelocities[i * 3] * dt;
      this.sprayPositions[i * 3 + 1] += this.sprayVelocities[i * 3 + 1] * dt;
      this.sprayPositions[i * 3 + 2] += this.sprayVelocities[i * 3 + 2] * dt;
    }
    this.sprayGeo.attributes.position.needsUpdate = true;
  }

  private spawnDustParticle(
    originX: number,
    originY: number,
    originZ: number,
    rightX: number,
    rightZ: number,
    dx: number,
    carveLean: number,
    spread: number,
    intensity: number
  ): void {
    const idx = this.dustCursor;
    this.dustCursor = (this.dustCursor + 1) % SAND_DUST_COUNT;

    const lateralJitter = (Math.random() - 0.5) * spread * 1.4;
    this.dustPositions[idx * 3] = originX + rightX * lateralJitter;
    this.dustPositions[idx * 3 + 1] = originY + Math.random() * 0.25;
    this.dustPositions[idx * 3 + 2] = originZ + rightZ * lateralJitter;

    const carveKick = -carveLean * (2.2 + intensity * 3.0);
    const backSpeed = 3.2 + Math.random() * 3.8 + intensity * 3.2;
    this.dustVelocities[idx * 3] =
      -dx * backSpeed + rightX * (carveKick + (Math.random() - 0.5) * spread * 3.2);
    this.dustVelocities[idx * 3 + 1] =
      0.85 + Math.random() * (1.8 + intensity * 1.8);
    this.dustVelocities[idx * 3 + 2] =
      -backSpeed + rightZ * (carveKick + (Math.random() - 0.5) * spread * 3.2);

    this.dustLife[idx] = 0.52 + Math.random() * 0.42;
  }

  private updateSandDustParticles(dt: number): void {
    const rs = this.riderState;
    const profile = computeSandDustEmission({
      speed: rs.speed,
      grounded: rs.grounded,
      carveLean: rs.carveLean,
      boostActive: rs.boostTimer > 0,
      airTime: rs.airTime,
      justJumped: this.pendingDustJump,
      justLanded: this.pendingDustLand,
    });
    this.pendingDustJump = false;
    this.pendingDustLand = false;

    this.dustAccumulator += profile.ratePerSec * dt;
    const streamCount = Math.floor(this.dustAccumulator);
    this.dustAccumulator -= streamCount;
    const totalToSpawn = Math.min(28, streamCount + profile.burstCount);

    if (totalToSpawn > 0) {
      const sample = sampleRidge(rs.s);
      const tailPos = trackToWorld(rs.s - 0.55, rs.u, 0.14);
      const originY = rs.grounded ? tailPos.y : rs.y + 0.14;
      for (let i = 0; i < totalToSpawn; i++) {
        this.spawnDustParticle(
          tailPos.x,
          originY,
          tailPos.z,
          sample.rightX,
          sample.rightZ,
          sample.dx,
          rs.carveLean,
          profile.spread,
          profile.intensity
        );
      }
    }

    const drag = Math.exp(-2.3 * dt);
    let activeCount = 0;
    for (let i = 0; i < SAND_DUST_COUNT; i++) {
      if (this.dustLife[i] <= 0) {
        this.dustPositions[i * 3 + 1] = -9999;
        continue;
      }
      activeCount++;
      this.dustLife[i] -= dt;
      this.dustVelocities[i * 3] *= drag;
      this.dustVelocities[i * 3 + 1] =
        this.dustVelocities[i * 3 + 1] * drag - 1.2 * dt;
      this.dustVelocities[i * 3 + 2] *= drag;

      this.dustPositions[i * 3] += this.dustVelocities[i * 3] * dt;
      this.dustPositions[i * 3 + 1] += this.dustVelocities[i * 3 + 1] * dt;
      this.dustPositions[i * 3 + 2] += this.dustVelocities[i * 3 + 2] * dt;
    }

    this.dustMat.size = THREE.MathUtils.damp(
      this.dustMat.size,
      profile.particleSize,
      7.5,
      dt
    );
    this.dustMat.opacity = THREE.MathUtils.damp(
      this.dustMat.opacity,
      profile.opacity,
      7.5,
      dt
    );
    this.dustGeo.attributes.position.needsUpdate = true;
    this.renderer.domElement.setAttribute('data-dust-active', String(activeCount));
  }

  private updateAtmosphere(dt: number, instant = false): void {
    const atmo = getAtmosphereAtDistance(this.riderState.distance, this.weatherMode);

    if (atmo.weather !== this.lastWeather && this.phase === 'playing') {
      this.lastWeather = atmo.weather;
      this.activeBanner = {
        text: getWeatherLabel(atmo.weather),
        timer: 2.2,
      };
    }

    const colorBlend = instant ? 1 : 1 - Math.exp(-3.4 * dt);

    _skyTopColor.set(atmo.skyTop);
    _skyMidColor.set(atmo.skyMid);
    _skyHorizonColor.set(atmo.skyHorizon);
    _sunGlowColor.set(atmo.sunDiscColor);
    _fogTargetColor.set(atmo.fogColor);
    _sunTargetColor.set(atmo.sunColor);
    _hemiSkyTargetColor.set(atmo.hemiSky);
    _hemiGroundTargetColor.set(atmo.hemiGround);
    _sandTargetColor.set(atmo.sandColor);
    _cliffTargetColor.set(atmo.cliffColor);
    _mesaTargetColor.set(atmo.mesaColor);

    this.skyUniforms.uTopColor.value.lerp(_skyTopColor, colorBlend);
    this.skyUniforms.uMidColor.value.lerp(_skyMidColor, colorBlend);
    this.skyUniforms.uHorizonColor.value.lerp(_skyHorizonColor, colorBlend);
    this.skyUniforms.uSunGlowColor.value.lerp(_sunGlowColor, colorBlend);
    this.skyUniforms.uSunGlowStrength.value = instant
      ? atmo.sunGlowStrength
      : THREE.MathUtils.damp(this.skyUniforms.uSunGlowStrength.value, atmo.sunGlowStrength, 3.4, dt);

    this.fog.color.lerp(_fogTargetColor, colorBlend);
    this.fog.density = instant
      ? atmo.fogDensity
      : THREE.MathUtils.damp(this.fog.density, atmo.fogDensity, 3.4, dt);

    this.sunLight.color.lerp(_sunTargetColor, colorBlend);
    this.sunLight.intensity = instant
      ? atmo.sunIntensity
      : THREE.MathUtils.damp(this.sunLight.intensity, atmo.sunIntensity, 3.4, dt);
    this.hemiLight.color.lerp(_hemiSkyTargetColor, colorBlend);
    this.hemiLight.groundColor.lerp(_hemiGroundTargetColor, colorBlend);
    this.hemiLight.intensity = instant
      ? atmo.hemiIntensity
      : THREE.MathUtils.damp(this.hemiLight.intensity, atmo.hemiIntensity, 3.4, dt);

    this.sandMat.color.lerp(_sandTargetColor, colorBlend);
    this.dustMat.color.lerp(_sandTargetColor, colorBlend);
    this.sandMat.roughness = instant
      ? atmo.sandRoughness
      : THREE.MathUtils.damp(this.sandMat.roughness, atmo.sandRoughness, 3.4, dt);
    this.cliffMat.color.lerp(_cliffTargetColor, colorBlend);
    this.mesaMat.color.lerp(_mesaTargetColor, colorBlend);

    _trailTrenchTarget.setRGB(
      _sandTargetColor.r * 0.56,
      _sandTargetColor.g * 0.44,
      _sandTargetColor.b * 0.34
    );
    _trailDeepTarget.setRGB(
      _sandTargetColor.r * 0.38,
      _sandTargetColor.g * 0.26,
      _sandTargetColor.b * 0.18
    );
    _trailBermTarget.setRGB(
      Math.min(1.25, _sandTargetColor.r * 1.16),
      Math.min(1.20, _sandTargetColor.g * 1.10),
      Math.min(1.12, _sandTargetColor.b * 1.02)
    );
    this.trailUniforms.uTrenchColor.value.lerp(_trailTrenchTarget, colorBlend);
    this.trailUniforms.uDeepCarveColor.value.lerp(_trailDeepTarget, colorBlend);
    this.trailUniforms.uBermColor.value.lerp(_trailBermTarget, colorBlend);
    this.trailUniforms.uFogColor.value.copy(this.fog.color);
    this.trailUniforms.uFogDensity.value = this.fog.density;

    const targetStarOpacity = atmo.starAmount * 0.9;
    this.starsMat.opacity = instant
      ? targetStarOpacity
      : THREE.MathUtils.damp(this.starsMat.opacity, targetStarOpacity, 3.0, dt);

    this.weatherFxPass.uniforms.uAberration.value = instant
      ? atmo.sandstormAmount * 0.009 + (this.riderState.boostTimer > 0 ? 0.005 : 0.001)
      : THREE.MathUtils.damp(
          this.weatherFxPass.uniforms.uAberration.value,
          atmo.sandstormAmount * 0.009 + (this.riderState.boostTimer > 0 ? 0.005 : 0.001),
          4.0,
          dt
        );
    this.weatherFxPass.uniforms.uVignetteStrength.value = instant
      ? 0.16 + atmo.sandstormAmount * 0.38 + atmo.rainAmount * 0.24
      : THREE.MathUtils.damp(
          this.weatherFxPass.uniforms.uVignetteStrength.value,
          0.16 + atmo.sandstormAmount * 0.38 + atmo.rainAmount * 0.24,
          4.0,
          dt
        );

    this.sunMat.color.set(atmo.weather === 'starlight' ? '#ebeeff' : atmo.sunDiscColor);
    const targetSunOpacity = atmo.weather === 'monsoon' ? 0.25 : 0.92;
    this.sunMat.opacity = instant
      ? targetSunOpacity
      : THREE.MathUtils.damp(this.sunMat.opacity, targetSunOpacity, 3.4, dt);

    this.riderRig.scarfMaterial.emissiveIntensity = Math.max(
      this.riderState.boostTimer > 0 ? 1.15 : 0.22,
      atmo.scarfGlow * 0.85
    );

    // Expose solar phase & progress on canvas element for deterministic inspection
    this.renderer.domElement.setAttribute('data-solar-phase', atmo.solarPhase);
    this.renderer.domElement.setAttribute(
      'data-solar-progress',
      atmo.solarProgress.toFixed(3)
    );

    // Position sky dome, stars, solar disc, and directional light along dawn-to-dusk arc
    const riderWorld = this.riderRig.root.position;
    this.skyDome.position.copy(riderWorld);
    this.starsPoints.position.copy(riderWorld);

    _sunDir.set(atmo.sunAzimuthX, atmo.sunElevation, -210);
    this.sunDisc.position.set(
      riderWorld.x + _sunDir.x,
      riderWorld.y + _sunDir.y,
      riderWorld.z + _sunDir.z
    );
    this.sunDisc.lookAt(this.camera.position);
    this.skyUniforms.uSunDir.value.copy(_sunDir).normalize();

    // Keep distant mesas anchored smoothly alongside the rider's current track height
    const centerSample = sampleRidge(this.riderState.s);
    this.mesaGroup.position.set(
      centerSample.x * 0.55,
      centerSample.y - 10,
      centerSample.z + 4
    );

    this.sunLight.position.set(
      riderWorld.x + atmo.sunAzimuthX * 0.34,
      riderWorld.y + 18 + atmo.sunElevation * 0.65,
      riderWorld.z + 18 - atmo.solarProgress * 36
    );
    this.sunLight.target.position.copy(riderWorld);

    // Update weather particle volume around camera/rider
    const isRain = atmo.rainAmount > 0.35;
    this.weatherMat.color.set(isRain ? 0xcbe2f0 : 0xf5dfb8);
    this.weatherMat.size = isRain ? 0.22 : 0.28 + atmo.sandstormAmount * 0.14;
    this.weatherMat.opacity = Math.max(
      0.14,
      atmo.sandstormAmount * 0.55 + atmo.rainAmount * 0.65
    );

    const windVx = (isRain ? -4 : -18) * (0.4 + atmo.windStrength);
    const windVy = isRain ? -32 : -2.2;
    const windVz = isRain ? -6 : -14;

    for (let i = 0; i < WEATHER_PARTICLE_COUNT; i++) {
      const ix = i * 3;
      this.weatherPositions[ix] += windVx * dt;
      this.weatherPositions[ix + 1] += windVy * dt;
      this.weatherPositions[ix + 2] += windVz * dt;

      const dx = this.weatherPositions[ix] - riderWorld.x;
      const dy = this.weatherPositions[ix + 1] - riderWorld.y;
      const dz = this.weatherPositions[ix + 2] - riderWorld.z;

      if (Math.abs(dx) > 38 || dy < -18 || Math.abs(dz) > 45) {
        this.weatherPositions[ix] = riderWorld.x + (Math.random() - 0.5) * 70;
        this.weatherPositions[ix + 1] = riderWorld.y + 8 + Math.random() * 24;
        this.weatherPositions[ix + 2] = riderWorld.z + (Math.random() - 0.5) * 75;
      }
    }
    this.weatherGeo.attributes.position.needsUpdate = true;

    this.audio.updateAtmosphere(
      this.riderState.grounded,
      this.riderState.speed,
      this.riderState.carveLean,
      atmo.weather,
      this.riderState.boostTimer > 0,
      atmo.windStrength,
      atmo.sandstormAmount,
      atmo.rainAmount,
      atmo.starAmount
    );
    const mix = this.audio.getWeatherMix();
    if (mix) {
      this.renderer.domElement.dataset.audioWeather = atmo.weather;
      this.renderer.domElement.dataset.audioBreeze = mix.breezeGain.toFixed(3);
      this.renderer.domElement.dataset.audioStorm = mix.stormWindGain.toFixed(3);
      this.renderer.domElement.dataset.audioMuffle = mix.sandstormMuffleGain.toFixed(3);
      this.renderer.domElement.dataset.audioMusicCutoff = String(Math.round(mix.musicCutoffFreq));
    }

    if (this.activeBanner) {
      this.activeBanner.timer -= dt;
      if (this.activeBanner.timer <= 0) this.activeBanner = null;
    }

    if (this.activeTrickPopup) {
      this.activeTrickPopup.timer -= dt;
      if (this.activeTrickPopup.timer <= 0) {
        this.activeTrickPopup = null;
      }
    }
  }

  /**
   * Computes the deep perspective-shifting front-view camera target & look-at.
   * Frames the rider in the upper-middle third riding downhill toward the viewer,
   * while shifting lateral swing, elevation, and FOV across terrain zones.
   */
  private computeCameraDesired(
    posOut: THREE.Vector3,
    lookOut: THREE.Vector3,
    isTitle: boolean
  ): number {
    const rs = this.riderState;
    const riderSample = sampleRidge(rs.s);
    const zone = riderSample.zone;

    if (zone !== this.lastZone && this.phase === 'playing') {
      this.lastZone = zone;
      if (!this.activeBanner) {
        this.activeBanner = { text: getPerspectiveLabel(zone), timer: 2.0 };
      }
    }

    let leadS = 43;
    let camHeight = 25;
    let lookAheadS = 10.5;
    let lateralSwing = 0;
    let targetFov = 48;

    if (zone === 'ridge') {
      leadS = 43;
      camHeight = 25.5;
      lookAheadS = 10.5;
      lateralSwing = rs.u * 0.22 + Math.sin(rs.s * 0.012) * 3.5;
      targetFov = 48;
    } else if (zone === 'switchback') {
      leadS = 39;
      camHeight = 22.5;
      lookAheadS = 10.0;
      lateralSwing = -riderSample.dx * 15 + rs.u * 0.3;
      targetFov = 51;
    } else if (zone === 'plunge') {
      leadS = 36;
      camHeight = 31.5;
      lookAheadS = 12.5;
      lateralSwing = rs.u * 0.18;
      targetFov = 53;
    } else {
      // 'basin' panoramic sweeping desert floor view
      leadS = 47;
      camHeight = 20.5;
      lookAheadS = 8.5;
      lateralSwing = rs.u * 0.28 + Math.cos(rs.s * 0.011) * 7.5;
      targetFov = 50;
    }

    if (isTitle) {
      leadS = 44;
      camHeight = 24;
      lateralSwing += Math.sin(rs.elapsed * 0.4) * 6;
    }

    const terrainAtRider = getTerrainHeightAt(rs.s, rs.u);
    const airHeight = Math.max(0, rs.y - terrainAtRider);

    const leadSample = sampleRidge(rs.s + leadS);
    const lookSample = sampleRidge(rs.s + lookAheadS);

    posOut.set(
      leadSample.x + leadSample.rightX * lateralSwing,
      riderSample.y + camHeight + airHeight * 0.42,
      leadSample.z + leadSample.rightZ * lateralSwing
    );

    lookOut.set(
      lookSample.x + lookSample.rightX * (rs.u * 0.32),
      lookSample.y + 0.5 + airHeight * 0.25,
      lookSample.z + lookSample.rightZ * (rs.u * 0.32)
    );

    return targetFov + (rs.boostTimer > 0 ? 4.5 : 0) + Math.min(3.5, airHeight * 0.35);
  }

  private syncCameraInstant(): void {
    const fov = this.computeCameraDesired(_camTargetPos, _camTargetLook, this.phase === 'title');
    this.camPos.copy(_camTargetPos);
    this.camLook.copy(_camTargetLook);
    this.camFov = fov;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
  }

  private updateCamera(dt: number, isTitle: boolean): void {
    if (this.isPhotoMode) {
      const riderPos = this.riderRig.root.position;
      const dist = this.photoDistance;
      const cy = Math.cos(this.photoOrbitPitch);
      const sy = Math.sin(this.photoOrbitPitch);
      const sx = Math.sin(this.photoOrbitYaw);
      const sz = Math.cos(this.photoOrbitYaw);

      this.camPos.set(
        riderPos.x + sx * cy * dist,
        riderPos.y + Math.max(1.8, sy * dist + 3.8),
        riderPos.z + sz * cy * dist
      );
      this.camLook.set(riderPos.x, riderPos.y + 1.2, riderPos.z);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camera.fov - this.photoFov) > 0.05) {
        this.camera.fov = this.photoFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const desiredFov = this.computeCameraDesired(_camTargetPos, _camTargetLook, isTitle);

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _camTargetPos.x, 4.2, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _camTargetPos.y, 4.5, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _camTargetPos.z, 5.8, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _camTargetLook.x, 6.2, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _camTargetLook.y, 6.2, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _camTargetLook.z, 7.0, dt);

    this.camFov = THREE.MathUtils.damp(this.camFov, desiredFov, 4.0, dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    // Decaying trauma^2 camera shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTrauma > 0) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.75;
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private animateNearbyProps(t: number): void {
    for (const chunk of this.chunks.values()) {
      for (const entry of chunk.propEntries) {
        if (entry.prop.type === 'mote' && entry.mesh.visible) {
          entry.mesh.rotation.y = t * 2.2 + entry.prop.s * 0.2;
          entry.mesh.position.y = entry.baseY + Math.sin(t * 3.1 + entry.prop.s) * 0.2;
        }
      }
    }
  }

  private pushHudSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPushTime < 100) return; // <= 10Hz React HUD updates
    this.lastHudPushTime = now;

    const atmo = getAtmosphereAtDistance(this.riderState.distance, this.weatherMode);
    const zone = sampleRidge(this.riderState.s).zone;
    const stored = loadDailyCompletion(this.dailyChallenge.dateKey);
    const progress = getChallengeProgress(
      this.dailyChallenge,
      this.riderState.distance,
      this.riderState.motes
    );

    this.callbacks.onHudUpdate({
      distance: Math.round(this.riderState.distance),
      score: Math.round(this.riderState.score),
      motes: this.riderState.motes,
      speedKmh: Math.round(this.riderState.speed * 3.2),
      flowCombo: this.riderState.flowCombo,
      boostActive: this.riderState.boostTimer > 0,
      airFlips: this.riderState.flipsInJump,
      weather: atmo.weather,
      perspectiveZone: zone,
      solarPhase: atmo.solarPhase,
      solarProgress: atmo.solarProgress,
      bannerText: this.activeBanner ? this.activeBanner.text : null,
      trickPopup: this.activeTrickPopup
        ? {
            seq: this.activeTrickPopup.seq,
            title: this.activeTrickPopup.title,
            combo: this.activeTrickPopup.combo,
            points: this.activeTrickPopup.points,
            airborne: this.activeTrickPopup.airborne,
          }
        : null,
      challengeProgress: progress,
      challengeTarget: this.dailyChallenge.target,
      challengeMetric: this.dailyChallenge.metric,
      challengeCompleted: stored.completedToday || this.challengeCompletedThisRun,
    });
  }

  private placePersonalBestMarker(): void {
    this.pbMarkerDistance = resolvePersonalBestMarkerDistance(
      this.bestScoreDistance,
      this.bestDistance
    );
    this.pbMarkerCrossed = false;

    if (this.pbMarkerDistance <= 0) {
      this.pbMarkerRig.root.visible = false;
      this.renderer.domElement.dataset.pbDistance = '0';
      this.renderer.domElement.dataset.pbVisible = 'false';
      this.renderer.domElement.dataset.pbPassed = 'false';
      return;
    }

    const markerS = distanceToTrackS(this.pbMarkerDistance);
    const center = sampleRidge(markerS);
    const hw = center.halfWidth * 0.92;
    this.pbMarkerRig.root.position.set(center.x, center.y, center.z);

    // Conform the subtle glowing highlight ribbon over the curved sand ridge
    const posAttr = this.pbMarkerRig.groundRibbonGeo.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i <= PB_RIBBON_SEGMENTS; i++) {
      const frac = i / PB_RIBBON_SEGMENTS;
      const u = (frac * 2 - 1) * hw;
      const back = trackToWorld(markerS - 0.85, u, 0.06);
      const front = trackToWorld(markerS + 0.85, u, 0.06);

      const vIdx = i * 6;
      arr[vIdx] = back.x - center.x;
      arr[vIdx + 1] = back.y - center.y;
      arr[vIdx + 2] = back.z - center.z;
      arr[vIdx + 3] = front.x - center.x;
      arr[vIdx + 4] = front.y - center.y;
      arr[vIdx + 5] = front.z - center.z;
    }
    posAttr.needsUpdate = true;

    const crestY = getTerrainHeightAt(markerS, 0) - center.y;
    this.pbMarkerRig.groundAura.position.set(0, crestY + 0.05, 0);
    this.pbMarkerRig.silhouetteGroup.rotation.set(
      -Math.atan(center.dy) * 0.5,
      Math.atan2(center.dx, 1) + 0.14,
      0
    );

    this.renderer.domElement.dataset.pbDistance = String(this.pbMarkerDistance);
    this.renderer.domElement.dataset.pbVisible = 'false';
    this.renderer.domElement.dataset.pbPassed = 'false';
  }

  private updatePersonalBestMarker(t: number): void {
    const st = computePersonalBestMarkerState({
      riderDistance: this.riderState.distance,
      markerDistance: this.pbMarkerDistance,
      elapsed: t,
    });

    const show = st.visible && this.phase !== 'title';
    this.pbMarkerRig.root.visible = show;

    if (show) {
      const markerS = st.trackS;
      const center = sampleRidge(markerS);
      const crestY = getTerrainHeightAt(markerS, 0) - center.y;

      this.pbMarkerRig.silhouetteGroup.position.set(
        0,
        crestY + 1.95 + st.hoverOffset,
        0
      );
      this.pbMarkerRig.silhouetteGroup.rotation.z = Math.sin(t * 1.4) * 0.08;

      for (let i = 0; i < this.pbMarkerRig.scarfSegments.length; i++) {
        const seg = this.pbMarkerRig.scarfSegments[i];
        seg.position.x = Math.sin(t * 4.2 + i * 0.8) * (0.04 + i * 0.025);
        seg.position.y = 1.15 - i * 0.02 + Math.cos(t * 3.8 + i * 0.7) * 0.03;
      }

      this.pbMarkerRig.silhouetteMat.opacity = st.silhouetteOpacity;
      this.pbMarkerRig.scarfMat.opacity = st.silhouetteOpacity * 0.82;
      this.pbMarkerRig.haloMat.opacity = st.silhouetteOpacity * 0.9;
      this.pbMarkerRig.ribbonMat.opacity = st.groundOpacity;
      this.pbMarkerRig.auraMat.opacity = st.groundOpacity * 0.68;

      if (this.phase === 'playing' && st.passed && !this.pbMarkerCrossed) {
        this.pbMarkerCrossed = true;
        this.activeBanner = {
          text: `Personal Best · ${this.pbMarkerDistance} m`,
          timer: 2.3,
        };
        this.pushHudSnapshot(true);
      }
    }

    this.renderer.domElement.dataset.pbDistance = String(this.pbMarkerDistance);
    this.renderer.domElement.dataset.pbVisible = String(show);
    this.renderer.domElement.dataset.pbPassed = String(this.pbMarkerCrossed || st.passed);
  }

  public getBestStats(): { bestDistance: number; bestScore: number } {
    return { bestDistance: this.bestDistance, bestScore: this.bestScore };
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.timeoutId);
    this.resizeObserver.disconnect();
    for (const chunk of this.chunks.values()) {
      this.disposeChunk(chunk);
    }
    this.chunks.clear();
    this.trailGeo.dispose();
    this.trailMat.dispose();
    this.pbMarkerRig.groundRibbonGeo.dispose();
    this.pbMarkerRig.ribbonMat.dispose();
    this.pbMarkerRig.groundAura.geometry.dispose();
    this.pbMarkerRig.auraMat.dispose();
    this.pbMarkerRig.silhouetteMat.dispose();
    this.pbMarkerRig.scarfMat.dispose();
    this.pbMarkerRig.haloMat.dispose();
    for (const f of this.wildlifeSystem.falcons) {
      f.mesh.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        if ((obj as THREE.Mesh).material) {
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }
    for (const l of this.wildlifeSystem.lizards) {
      l.mesh.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        if ((obj as THREE.Mesh).material) {
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }
    this.sprayGeo.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.dustSpriteTex.dispose();
    this.weatherGeo.dispose();
    this.zenPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

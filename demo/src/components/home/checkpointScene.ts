/**
 * Three.js picture of what Openbuy does for a store, on a white base like a
 * shop counter. Visitors arrive from the left as identical grey balls (the
 * store can't tell who is who). At the Openbuy checkpoint each is identified:
 *
 * - verified agent: turns blue, goes through and pays; a signed receipt drops
 *   onto the stack (the audit trail);
 * - unknown agent (no signature): waits in amber for the buyer's OK, then pays;
 * - bot or fake signature: turns into a red cube, takes the blocked lane and
 *   drops off the edge.
 *
 * Real-time soft shadows on the base, a contact shadow under it. Fixed camera
 * fitted to the base, so the page can draw lines to the lane ends
 * (`onAnchors`). Renders only while on screen; reduced motion gets one frame.
 *
 * Framework-free: HeroStage.tsx mounts it and feeds it the theme colors.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Identity = 'verified' | 'unknown' | 'bot' | 'fake';
export type Outcome = 'paid' | 'approved' | 'blocked';

export interface Visit {
  identity: Identity;
  who: string;
  amount?: number;
}

/** One loop of visitors. Amounts follow the demo store's guardrails. */
export const VISITS: Visit[] = [
  { identity: 'verified', who: 'chatgpt.com', amount: 120 },
  { identity: 'bot', who: 'Scraper' },
  { identity: 'unknown', who: 'Unsigned agent', amount: 340 },
  { identity: 'fake', who: 'Fake chatgpt.com' },
  { identity: 'verified', who: 'chatgpt.com', amount: 89 },
  { identity: 'bot', who: 'Scraper' },
];

export interface CheckpointEvent {
  visit: Visit;
  outcome: Outcome;
}

export interface Point {
  x: number;
  y: number;
}

/** Where things are on screen, in CSS pixels from the canvas's top left. */
export interface Anchors {
  entry: Point;
  receipts: Point;
  blocked: Point;
}

export interface CheckpointColors {
  base: string;
  lane: string;
  neutral: string;
  agent: string;
  waiting: string;
  blocked: string;
  receipt: string;
  dark: boolean;
}

export interface CheckpointOptions {
  colors: CheckpointColors;
  reducedMotion: boolean;
  onEvent: (event: CheckpointEvent) => void;
  onAnchors: (anchors: Anchors) => void;
}

export interface CheckpointHandle {
  setColors(colors: CheckpointColors): void;
  dispose(): void;
}

const SPEED = 1.25; // units per second
const SPAWN_EVERY = 1.35; // seconds
const HOLD_FOR = 1.5; // an unknown agent waits this long for the buyer's OK
const IDENTIFY = 0.3; // morph time at the checkpoint
const TOKEN = 0.17;
const LANE = 0.05;
const BASE = { w: 5.6, d: 3.1, h: 0.24, r: 0.42 };
const SLAB = { w: 0.86, d: 0.58, h: 0.04, gap: 0.075 };
const MAX_SLABS = 8;

// The floor plan, on top of the base (y = 0).
const ENTRY = new THREE.Vector3(-BASE.w / 2, 0, 0.15);
const NODE = new THREE.Vector3(-0.85, 0, 0.15);
const STACK = new THREE.Vector3(1.85, 0, -0.62);
const EXIT = new THREE.Vector3(BASE.w / 2, 0, 1.0);
const entryCurve = new THREE.LineCurve3(ENTRY, NODE);
const acceptCurve = new THREE.CatmullRomCurve3([NODE, new THREE.Vector3(0.05, 0, -0.38), new THREE.Vector3(1.0, 0, -0.62), STACK]);
const blockedCurve = new THREE.CatmullRomCurve3([NODE, new THREE.Vector3(0.05, 0, 0.62), new THREE.Vector3(1.4, 0, 0.98), EXIT]);
const HOLD_AT = 0.4; // fraction of the accept lane where unknown agents wait

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A rounded slab lying flat, its top face at y = 0. */
function slabGeometry(w: number, d: number, h: number, r: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w, d, r), {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 24,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -h + bevel, 0);
  return g;
}

type Phase = 'entry' | 'route' | 'hold' | 'fall' | 'arrive' | 'free';

interface Token {
  group: THREE.Group;
  sphere: THREE.Mesh;
  cube: THREE.Mesh;
  sphereMaterial: THREE.MeshPhysicalMaterial;
  cubeMaterial: THREE.MeshPhysicalMaterial;
  visit: Visit;
  phase: Phase;
  s: number; // distance along the current curve
  t: number; // time in the current phase
  identified: number; // seconds since the checkpoint, -1 before
  approved: boolean;
}

interface Slab {
  mesh: THREE.Mesh;
  index: number;
  drop: number; // 0 → 1 as it lands
}

export async function createCheckpoint(container: HTMLElement, options: CheckpointOptions): Promise<CheckpointHandle> {
  const reducedMotion = options.reducedMotion;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft edges come from shadow.radius
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'Visitors reach a store’s checkout. Openbuy identifies each one: verified agents pay and leave a signed receipt, unknown agents wait for the buyer’s OK, bots and fake signatures are blocked.',
  );
  container.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
  const LOOK = new THREE.Vector3(0, -0.15, 0.1);
  const VIEW_DIR = new THREE.Vector3(0, 1.05, 1).normalize();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-2.5, 7, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 2.6, bottom: -2.6, near: 1, far: 16 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 0.45));

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  // The base: a rounded white counter, with a soft contact shadow under it.
  const baseMaterial = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 }));
  const base = new THREE.Mesh(keep(slabGeometry(BASE.w, BASE.d, BASE.h, BASE.r, 0.06)), baseMaterial);
  base.receiveShadow = true;
  scene.add(base);
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const ctx = shadowCanvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,0.4)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.12)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const contactMaterial = keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(shadowCanvas)), transparent: true, depthWrite: false }));
  const contact = new THREE.Mesh(keep(new THREE.PlaneGeometry(BASE.w * 1.18, BASE.d * 1.3)), contactMaterial);
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0.1, -BASE.h - 0.02, 0.12);
  scene.add(contact);

  // Lanes: low rails on the base.
  const laneMaterial = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.4 }));
  for (const curve of [entryCurve, acceptCurve, blockedCurve]) {
    const lane = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 120, LANE, 12)), laneMaterial);
    lane.scale.y = 0.35; // flatten into a rail
    lane.receiveShadow = true;
    scene.add(lane);
  }

  // The checkpoint: a glossy puck, its top ring flashing each verdict, and a pulse on the base.
  const puckMaterial = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, metalness: 0.25 }));
  const puck = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.42, 0.46, 0.16, 72)), puckMaterial);
  puck.position.copy(NODE).setY(0.08);
  puck.castShadow = true;
  puck.receiveShadow = true;
  scene.add(puck);
  const inlayMaterial = keep(new THREE.MeshStandardMaterial({ roughness: 0.3 }));
  const inlay = new THREE.Mesh(keep(new THREE.TorusGeometry(0.3, 0.022, 12, 96)), inlayMaterial);
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.copy(NODE).setY(0.165);
  scene.add(inlay);
  const pulseMaterial = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  const pulse = new THREE.Mesh(keep(new THREE.TorusGeometry(0.5, 0.012, 8, 96)), pulseMaterial);
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.copy(NODE).setY(0.01);
  scene.add(pulse);
  let pulseAge = 1;
  const verdict = new THREE.Color();
  const inlayIdle = new THREE.Color();

  // Where unknown agents wait for the buyer.
  const holdPoint = acceptCurve.getPointAt(HOLD_AT);
  const holdMaterial = keep(new THREE.MeshStandardMaterial({ roughness: 0.4, transparent: true }));
  const holdRing = new THREE.Mesh(keep(new THREE.TorusGeometry(0.26, 0.018, 10, 72)), holdMaterial);
  holdRing.rotation.x = -Math.PI / 2;
  holdRing.position.copy(holdPoint).setY(0.012);
  scene.add(holdRing);
  let holdGlow = 0;

  // The blocked exit: a red strip on the base's edge.
  const exitMaterial = keep(new THREE.MeshStandardMaterial({ roughness: 0.4 }));
  const exitStrip = new THREE.Mesh(keep(new THREE.BoxGeometry(0.03, 0.12, 0.5)), exitMaterial);
  exitStrip.position.set(BASE.w / 2 + 0.01, -0.07, EXIT.z);
  scene.add(exitStrip);

  // Receipts.
  const receiptGeometry = keep(slabGeometry(SLAB.w, SLAB.d, SLAB.h, 0.07, 0.01));
  const receiptMaterial = new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.8, transparent: true });
  keep(receiptMaterial);
  const slabs: Slab[] = [];
  let receipts = 0;
  let shift = 0; // how far the ledger has scrolled down
  function addReceipt() {
    const material = receiptMaterial.clone();
    const mesh = new THREE.Mesh(receiptGeometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.y = (Math.random() - 0.5) * 0.12;
    scene.add(mesh);
    slabs.push({ mesh, index: receipts++, drop: 0 });
  }

  // Visitors.
  const sphereGeometry = keep(new THREE.SphereGeometry(TOKEN, 48, 32));
  const cubeGeometry = keep(slabGeometry(TOKEN * 1.7, TOKEN * 1.7, TOKEN * 1.7, 0.05, 0.02));
  cubeGeometry.translate(0, TOKEN * 0.85, 0);
  const tokens: Token[] = Array.from({ length: 8 }, () => {
    const sphereMaterial = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.14, clearcoat: 1, iridescenceIOR: 1.4, transparent: true }));
    const cubeMaterial = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.28, clearcoat: 0.7, transparent: true }));
    const group = new THREE.Group();
    const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
    const cube = new THREE.Mesh(cubeGeometry, cubeMaterial);
    cube.position.y = -TOKEN * 0.85;
    sphere.castShadow = cube.castShadow = true;
    group.add(sphere, cube);
    group.visible = false;
    scene.add(group);
    return { group, sphere, cube, sphereMaterial, cubeMaterial, visit: VISITS[0], phase: 'free', s: 0, t: 0, identified: -1, approved: false };
  });

  const palette = { neutral: new THREE.Color(), agent: new THREE.Color(), waiting: new THREE.Color(), blocked: new THREE.Color(), receipt: new THREE.Color() };
  function setColors(c: CheckpointColors) {
    baseMaterial.color.set(c.base);
    laneMaterial.color.set(c.lane);
    puckMaterial.color.set(c.receipt);
    inlayIdle.set(c.lane);
    palette.neutral.set(c.neutral);
    palette.agent.set(c.agent);
    palette.waiting.set(c.waiting);
    palette.blocked.set(c.blocked);
    palette.receipt.set(c.receipt);
    holdMaterial.color.set(c.waiting);
    exitMaterial.color.set(c.blocked);
    receiptMaterial.color.set(c.receipt);
    for (const s of slabs) (s.mesh.material as THREE.MeshPhysicalMaterial).color.set(c.receipt);
    contactMaterial.opacity = c.dark ? 0.9 : 0.55;
    renderer.toneMappingExposure = c.dark ? 0.95 : 1.05;
    baseMaterial.envMapIntensity = c.dark ? 0.45 : 1;
  }

  // Simulation.
  let spawnTimer = 0;
  let nextVisit = 0;
  const blocks = (v: Visit) => v.identity === 'bot' || v.identity === 'fake';
  const mixed = new THREE.Color();

  function spawn() {
    const token = tokens.find((t) => t.phase === 'free');
    if (!token) return;
    token.visit = VISITS[nextVisit++ % VISITS.length];
    Object.assign(token, { phase: 'entry', s: 0, t: 0, identified: -1, approved: false });
    token.group.visible = true;
  }

  function advance(dt: number) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawn();
      spawnTimer += SPAWN_EVERY;
    }
    pulseAge = Math.min(1, pulseAge + dt / 0.8);
    let anyHolding = false;

    for (const token of tokens) {
      if (token.phase === 'free') continue;
      token.t += dt;
      if (token.identified >= 0) token.identified += dt;
      const blocked = blocks(token.visit);
      const route = blocked ? blockedCurve : acceptCurve;
      const position = token.group.position;
      let lift = 0;

      if (token.phase === 'entry') {
        token.s += SPEED * dt;
        const length = entryCurve.getLength();
        entryCurve.getPointAt(Math.min(token.s / length, 1), position);
        if (token.s >= length) {
          token.phase = 'route';
          token.s = 0;
          token.identified = 0;
          pulseAge = 0;
          verdict.copy(blocked ? palette.blocked : token.visit.identity === 'unknown' ? palette.waiting : palette.agent);
        }
      } else if (token.phase === 'route' || token.phase === 'hold') {
        const length = route.getLength();
        if (token.phase === 'hold') {
          anyHolding = true;
          if (token.t >= HOLD_FOR) {
            token.phase = 'route';
            token.approved = true;
            token.t = 0;
          }
        } else {
          token.s += SPEED * dt;
          if (token.visit.identity === 'unknown' && !token.approved && token.s >= HOLD_AT * length) {
            token.s = HOLD_AT * length;
            token.phase = 'hold';
            token.t = 0;
          }
        }
        route.getPointAt(Math.min(token.s / length, 1), position);
        // A small hop over the checkpoint.
        if (token.identified >= 0 && token.identified < 0.45) lift = Math.sin((token.identified / 0.45) * Math.PI) * 0.22;
        if (token.s >= length) {
          token.t = 0;
          if (blocked) token.phase = 'fall';
          else {
            token.phase = 'arrive';
            addReceipt();
            options.onEvent({ visit: token.visit, outcome: token.approved ? 'approved' : 'paid' });
          }
        }
      } else if (token.phase === 'fall') {
        // Off the edge of the base.
        position.copy(EXIT).add(new THREE.Vector3(token.t * 0.9, 0, token.t * 0.1));
        lift = -3.2 * token.t * token.t;
        if (token.t >= 0.8) {
          token.phase = 'free';
          token.group.visible = false;
          options.onEvent({ visit: token.visit, outcome: 'blocked' });
        }
      } else if (token.phase === 'arrive') {
        position.copy(STACK);
        lift = 0.25;
        if (token.t >= 0.25) {
          token.phase = 'free';
          token.group.visible = false;
        }
      }
      position.y = TOKEN + lift;

      // Look: grey until identified, then the identity's color and shape.
      const known = token.identified >= 0 ? smooth(token.identified / IDENTIFY) : 0;
      const paysLikeAgent = token.visit.identity === 'verified' || token.approved;
      const target = blocked ? palette.blocked : paysLikeAgent ? palette.agent : palette.neutral;
      mixed.copy(palette.neutral).lerp(target, token.approved ? 1 : known);
      if (token.phase === 'hold') mixed.lerp(palette.waiting, smooth(token.t / 0.3));
      token.sphereMaterial.color.copy(mixed);
      token.sphereMaterial.iridescence = paysLikeAgent ? known : 0;
      token.sphereMaterial.emissive.copy(palette.waiting);
      token.sphereMaterial.emissiveIntensity = token.phase === 'hold' ? 0.3 + 0.25 * Math.sin(token.t * 7) : 0;
      token.cubeMaterial.color.copy(palette.blocked);
      const toCube = blocked ? known : 0;
      token.sphere.scale.setScalar(Math.max(0.001, 1 - toCube));
      token.cube.scale.setScalar(Math.max(0.001, toCube));
      token.cube.rotation.y = token.t * 1.2;
      const fade = token.phase === 'fall' ? 1 - smooth((token.t - 0.35) / 0.45) : token.phase === 'arrive' ? 1 - smooth(token.t / 0.25) : 1;
      const appear = token.phase === 'entry' ? smooth(token.t / 0.35) : 1;
      token.sphereMaterial.opacity = token.cubeMaterial.opacity = fade * appear;
    }

    holdGlow += ((anyHolding ? 1 : 0) - holdGlow) * Math.min(1, dt * 6);
    holdMaterial.opacity = 0.35 + 0.65 * holdGlow;
    holdMaterial.emissive.copy(palette.waiting);
    holdMaterial.emissiveIntensity = holdGlow * 0.8;
    holdRing.scale.setScalar(1 + holdGlow * 0.15 * (0.5 + 0.5 * Math.sin(performance.now() / 160)));

    const flash = 1 - smooth(pulseAge);
    inlayMaterial.color.copy(inlayIdle).lerp(verdict, flash);
    inlayMaterial.emissive.copy(verdict);
    inlayMaterial.emissiveIntensity = flash * 1.4;
    pulse.scale.setScalar(1 + smooth(pulseAge) * 0.8);
    pulseMaterial.color.copy(verdict);
    pulseMaterial.opacity = flash * 0.8;

    // The receipt stack scrolls down when full, like a ledger.
    shift += (Math.max(0, receipts - MAX_SLABS) - shift) * Math.min(1, dt * 5);
    for (const slab of slabs) {
      slab.drop = Math.min(1, slab.drop + dt / 0.35);
      const level = slab.index - shift;
      slab.mesh.position.set(STACK.x, (level + 1) * SLAB.gap + (1 - smooth(slab.drop)) * 0.7, STACK.z);
      (slab.mesh.material as THREE.MeshPhysicalMaterial).opacity = Math.min(smooth(slab.drop * 2), smooth(level + 1));
    }
    for (let i = slabs.length - 1; i >= 0; i--) {
      if (slabs[i].index - shift < -1) {
        scene.remove(slabs[i].mesh);
        (slabs[i].mesh.material as THREE.Material).dispose();
        slabs.splice(i, 1);
      }
    }
  }

  // Camera fitted to the base, and the anchors the page draws lines to.
  const project = (v: THREE.Vector3, width: number, height: number): Point => {
    const p = v.clone().project(camera);
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
  };
  function resize() {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    // The front edge looks wider than the base (perspective): leave room for it.
    const fitWidth = (BASE.w * 1.34) / 2 / Math.tan(hHalf);
    const fitHeight = 2.3 / Math.tan(vHalf);
    camera.position.copy(LOOK).addScaledVector(VIEW_DIR, Math.max(fitWidth, fitHeight));
    camera.lookAt(LOOK);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    options.onAnchors({
      entry: project(ENTRY.clone().setY(0.05), width, height),
      receipts: project(STACK.clone().setY(0.45), width, height),
      blocked: project(EXIT, width, height),
    });
    renderer.render(scene, camera);
  }

  // Loop: runs only while on screen and the tab is shown.
  let last = 0;
  function frame(now: number) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    advance(dt);
    renderer.render(scene, camera);
  }
  let onScreen = true;
  const updateLoop = () => {
    last = 0;
    renderer.setAnimationLoop(!reducedMotion && onScreen && !document.hidden ? frame : null);
  };
  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateLoop();
  });
  intersection.observe(container);
  document.addEventListener('visibilitychange', updateLoop);

  setColors(options.colors);
  // Start mid-flow: a few visitors already on the base and receipts on the stack.
  // Reduced motion: that's the one frame shown.
  for (let i = 0; i < (reducedMotion ? 12 : 9) * 30; i++) advance(1 / 30);
  const resizer = new ResizeObserver(resize);
  resizer.observe(container);
  resize();
  updateLoop();

  return {
    setColors(colors) {
      setColors(colors);
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resizer.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', updateLoop);
      for (const s of slabs) (s.mesh.material as THREE.Material).dispose();
      for (const d of disposables) d.dispose();
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

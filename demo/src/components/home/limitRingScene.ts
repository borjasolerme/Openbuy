/**
 * Three.js picture of Openbuy's promise: the person's monthly limit is a
 * ring, and an AI agent (the glossy orb) goes around it buying things from
 * the demo store. Each purchase fills its share of the ring:
 *
 * - €120 keyboard: under €300, it pays at once.
 * - €340 headphones: the slice waits in amber until the person says yes.
 * - €650 camera: above €500, it turns red and falls off without counting.
 *
 * Slices are partial tori rebuilt as they grow, so they follow the ring
 * exactly. Renders only while on screen, holds the end state for reduced
 * motion, and turns by drag or arrow keys.
 *
 * Framework-free: LimitRing.tsx mounts it and feeds it the theme colors.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const LIMIT = 1000;

export const PURCHASES = [
  { name: 'Mechanical keyboard', amount: 120 },
  { name: 'Noise-cancelling headphones', amount: 340 },
  { name: 'Mirrorless camera', amount: 650 },
] as const;

export type PurchaseStatus = 'pending' | 'paying' | 'paid' | 'waiting' | 'approved' | 'blocked';

export interface RingState {
  statuses: PurchaseStatus[];
  spent: number;
}

export interface RingColors {
  track: string;
  tick: string;
  spent: string;
  waiting: string;
  blocked: string;
  agent: string;
  dark: boolean;
}

export interface RingOptions {
  colors: RingColors;
  reducedMotion: boolean;
  onState: (state: RingState) => void;
  /** Pointer movement over this element tilts the ring a little. */
  hoverArea?: HTMLElement | null;
}

export interface RingHandle {
  setColors(colors: RingColors): void;
  dispose(): void;
}

const R = 1.55; // ring radius
const TUBE = 0.075; // track thickness
const SLICE = 0.1; // purchase slices sit a little proud of the track
const GAP = 8; // euros of space between slices
const TILT = -1.02; // the ring lies back, seen from above
const AGENT_RADIUS = 0.15;

// Timeline, in seconds.
const KEYBOARD = { start: 0.7, grow: 1.1 };
const HEADPHONES = { start: 2.4, grow: 1.4, approveAt: 5.6, recolor: 0.45 };
const CAMERA = { start: 6.6, grow: 0.7, fall: 1.3 };
const FADE = { start: 10.4, length: 0.9 };
const PERIOD = 11.6;
const HOLD = 9.5; // reduced motion: the end state

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Angle on the ring for an amount in euros: clockwise from the top. */
const angleAt = (euros: number) => Math.PI / 2 - (euros / LIMIT) * Math.PI * 2;

type Tint = 'spent' | 'waiting' | 'blocked';

interface SlicePose {
  from: number; // euros
  length: number; // euros grown so far
  tint: Tint;
  /** 0–1 blend towards `spent` (the approved headphones). */
  settle: number;
  glow: number;
  lift: number;
  opacity: number;
}

function pose(t: number) {
  const fade = 1 - smooth((t - FADE.start) / FADE.length);
  const keyboardGrown = 120 * smooth((t - KEYBOARD.start) / KEYBOARD.grow);
  const headphonesFrom = 120 + GAP;
  const headphonesGrown = 340 * smooth((t - HEADPHONES.start) / HEADPHONES.grow);
  const approved = smooth((t - HEADPHONES.approveAt) / HEADPHONES.recolor);
  const cameraFrom = headphonesFrom + 340 + GAP;
  const cameraTried = 650 * 0.24 * smooth((t - CAMERA.start) / CAMERA.grow);
  const fall = smooth((t - CAMERA.start - CAMERA.grow) / CAMERA.fall);
  const waitingPulse = t > HEADPHONES.start + HEADPHONES.grow && t < HEADPHONES.approveAt ? Math.sin((t - HEADPHONES.start) * Math.PI * 1.6) ** 2 : 0;

  const slices: SlicePose[] = [
    { from: 0, length: keyboardGrown, tint: 'spent', settle: 0, glow: 0, lift: 0, opacity: fade },
    {
      from: headphonesFrom,
      length: headphonesGrown,
      tint: 'waiting',
      settle: approved,
      glow: (0.35 + 0.65 * waitingPulse) * (1 - approved) * (headphonesGrown > 0 ? 1 : 0),
      lift: 0,
      opacity: fade,
    },
    { from: cameraFrom, length: cameraTried, tint: 'blocked', settle: 0, glow: 0.6 * (1 - fall), lift: fall * 0.9, opacity: (1 - fall) * fade },
  ];

  // The agent rides the end of whatever is growing, then glides home during the fade.
  let agent = keyboardGrown;
  if (t >= HEADPHONES.start) agent = headphonesFrom + headphonesGrown;
  if (t >= CAMERA.start) agent = cameraFrom + cameraTried * (1 - fall) - GAP * fall;
  if (t >= FADE.start) agent *= fade;

  const statuses: PurchaseStatus[] = [
    t < KEYBOARD.start ? 'pending' : t < KEYBOARD.start + KEYBOARD.grow ? 'paying' : 'paid',
    t < HEADPHONES.start ? 'pending' : t < HEADPHONES.approveAt ? 'waiting' : 'approved',
    t < CAMERA.start ? 'pending' : t < CAMERA.start + CAMERA.grow ? 'paying' : 'blocked',
  ];
  if (t >= FADE.start + FADE.length) statuses.fill('pending');
  const spent = statuses[0] === 'paid' ? 120 + (statuses[1] === 'approved' ? 340 : 0) : 0;

  return { slices, agent, agentOpacity: smooth(t / 0.5) * (t > PERIOD - 0.3 ? 1 - smooth((t - PERIOD + 0.3) / 0.3) : 1), state: { statuses, spent } };
}

export async function createLimitRing(container: HTMLElement, options: RingOptions): Promise<RingHandle> {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'A ring for a €1,000 monthly limit. An AI agent buys a €120 keyboard, which pays at once; €340 headphones, which wait for the person’s OK; and a €650 camera, which is blocked. Drag or use the arrow keys to turn it; Home resets.',
  );
  container.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(2, 5, 4);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x808080, 0.5));

  // yaw (drag) → tilt (fixed lean + drag) → the ring in its own plane.
  const yawGroup = new THREE.Group();
  const tiltGroup = new THREE.Group();
  yawGroup.add(tiltGroup);
  scene.add(yawGroup);

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  // The track: the whole monthly limit.
  const trackMaterial = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  tiltGroup.add(new THREE.Mesh(keep(new THREE.TorusGeometry(R, TUBE, 24, 240)), trackMaterial));

  // A tick every €100 on the outside, longer at the start.
  const tickMaterial = keep(new THREE.MeshBasicMaterial());
  const tickGeometry = keep(new THREE.BoxGeometry(1, 0.016, 0.016));
  for (let euros = 0; euros < LIMIT; euros += 100) {
    const angle = angleAt(euros);
    const length = euros === 0 ? 0.2 : 0.1;
    const tick = new THREE.Mesh(tickGeometry, tickMaterial);
    tick.scale.x = length;
    const r = R + TUBE + 0.08 + length / 2;
    tick.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
    tick.rotation.z = angle;
    tiltGroup.add(tick);
  }

  // Purchase slices: partial tori, rebuilt when their length changes.
  const slices = PURCHASES.map(() => {
    const material = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true }));
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    tiltGroup.add(mesh);
    return { mesh, material, built: -1 };
  });
  function shape(slice: (typeof slices)[number], length: number) {
    if (Math.abs(length - slice.built) < 0.5) return;
    slice.mesh.geometry.dispose();
    const arc = (Math.max(length, 0.01) / LIMIT) * Math.PI * 2;
    slice.mesh.geometry = new THREE.TorusGeometry(R, SLICE, 20, Math.max(2, Math.ceil((arc / (Math.PI * 2)) * 240)), arc);
    slice.built = length;
  }

  // The agent.
  const agentMaterial = keep(
    new THREE.MeshPhysicalMaterial({
      roughness: 0.12,
      clearcoat: 1,
      iridescence: 1,
      iridescenceIOR: 1.4,
      transparent: true,
    }),
  );
  const agent = new THREE.Mesh(keep(new THREE.SphereGeometry(AGENT_RADIUS, 48, 32)), agentMaterial);
  tiltGroup.add(agent);

  const palette = { spent: new THREE.Color(), waiting: new THREE.Color(), blocked: new THREE.Color() };
  function setColors(c: RingColors) {
    trackMaterial.color.set(c.track);
    tickMaterial.color.set(c.tick);
    palette.spent.set(c.spent);
    palette.waiting.set(c.waiting);
    palette.blocked.set(c.blocked);
    agentMaterial.color.set(c.agent);
    renderer.toneMappingExposure = c.dark ? 0.95 : 1.05;
    trackMaterial.envMapIntensity = c.dark ? 0.6 : 1;
    dirty = true;
  }

  // View: drag, keys and hover tilt, eased.
  const reduced = options.reducedMotion;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let yaw = 0;
  let pitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let hoverX = 0;
  let hoverY = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let dirty = true;

  const events = new AbortController();
  const { signal } = events;
  const reset = () => {
    targetYaw = 0;
    targetPitch = 0;
    dirty = true;
  };
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!dragging) return;
      targetYaw += (e.clientX - lastX) * 0.007;
      targetPitch = THREE.MathUtils.clamp(targetPitch + (e.clientY - lastY) * 0.005, -0.5, 0.9);
      lastX = e.clientX;
      lastY = e.clientY;
      dirty = true;
    },
    { signal },
  );
  const release = (e: PointerEvent) => {
    dragging = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });
  canvas.addEventListener('dblclick', reset, { signal });
  canvas.addEventListener(
    'keydown',
    (e) => {
      const turns: Record<string, [number, number]> = {
        ArrowLeft: [-0.12, 0],
        ArrowRight: [0.12, 0],
        ArrowUp: [0, -0.1],
        ArrowDown: [0, 0.1],
      };
      if (e.key === 'Home') reset();
      else if (turns[e.key]) {
        targetYaw += turns[e.key][0];
        targetPitch = THREE.MathUtils.clamp(targetPitch + turns[e.key][1], -0.5, 0.9);
        dirty = true;
      } else return;
      e.preventDefault();
    },
    { signal },
  );
  if (!coarse && !reduced) {
    const area = options.hoverArea ?? container;
    area.addEventListener(
      'pointermove',
      (e) => {
        const r = container.getBoundingClientRect();
        hoverX = THREE.MathUtils.clamp((e.clientX - r.left - r.width / 2) / r.width, -1, 1) * 0.28;
        hoverY = THREE.MathUtils.clamp((e.clientY - r.top - r.height / 2) / r.height, -1, 1) * 0.14;
      },
      { signal },
    );
    area.addEventListener(
      'pointerleave',
      () => {
        hoverX = hoverY = 0;
      },
      { signal },
    );
  }

  function resize() {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Fit the ring (with its ticks) to 85% of the width, and its tilted height to the frame.
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const view = 2 * Math.tan(fov / 2);
    const ringWidth = 2 * (R + TUBE + 0.3);
    camera.position.set(0, 0, Math.max(ringWidth / 0.85 / (view * camera.aspect), 2.4 / 0.85 / view));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    dirty = true;
  }
  const resizer = new ResizeObserver(resize);
  resizer.observe(container);
  resize();

  // Loop: runs only while on screen and the tab is shown.
  let clock = reduced ? HOLD : 0;
  let last = 0;
  let lastState = '';
  const tint = new THREE.Color();
  function frame(now: number) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    const wantYaw = targetYaw + hoverX;
    const wantPitch = targetPitch + hoverY;
    const settling = Math.abs(wantYaw - yaw) + Math.abs(wantPitch - pitch) > 1e-4;
    if (reduced && !settling && !dirty) return;
    if (!reduced) clock = (clock + dt) % PERIOD;
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 7);
    yaw += (wantYaw - yaw) * ease;
    pitch += (wantPitch - pitch) * ease;
    yawGroup.rotation.y = yaw;
    tiltGroup.rotation.x = TILT + pitch;

    const p = pose(clock);
    p.slices.forEach((s, i) => {
      const slice = slices[i];
      shape(slice, s.length);
      slice.mesh.visible = s.length > 0.5 && s.opacity > 0.01;
      slice.mesh.rotation.z = angleAt(s.from + s.length);
      slice.mesh.position.z = -s.lift;
      slice.mesh.scale.set(1 + s.lift * 0.14, 1 + s.lift * 0.14, 1);
      tint.copy(palette[s.tint]).lerp(palette.spent, s.settle);
      slice.material.color.copy(tint);
      slice.material.emissive.copy(tint);
      slice.material.emissiveIntensity = s.glow * 0.7;
      slice.material.opacity = s.opacity;
    });
    const angle = angleAt(p.agent);
    agent.position.set(Math.cos(angle) * R, Math.sin(angle) * R, SLICE + AGENT_RADIUS * 0.85 + Math.sin(clock * 3) * 0.02);
    agentMaterial.opacity = p.agentOpacity;

    const key = `${p.state.statuses.join()}:${p.state.spent}`;
    if (key !== lastState) {
      lastState = key;
      options.onState(p.state);
    }
    renderer.render(scene, camera);
    dirty = false;
  }

  let onScreen = true;
  const updateLoop = () => {
    last = 0;
    renderer.setAnimationLoop(onScreen && !document.hidden ? frame : null);
  };
  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateLoop();
  });
  intersection.observe(container);
  document.addEventListener('visibilitychange', updateLoop, { signal });

  setColors(options.colors);
  frame(performance.now());
  updateLoop();

  return {
    setColors,
    dispose() {
      renderer.setAnimationLoop(null);
      events.abort();
      resizer.disconnect();
      intersection.disconnect();
      for (const s of slices) s.mesh.geometry.dispose();
      for (const d of disposables) d.dispose();
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

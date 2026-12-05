/**
 * Three.js globe, after https://stripe.com/blog/globe:
 *
 * - A solid ocean sphere with a fresnel rim and an atmosphere halo. It writes
 *   depth, so the far side's dots and arcs stay hidden behind it.
 * - Land dots on a Fibonacci (sunflower) spiral via setFromSphericalCoords, so
 *   they never bunch up at the poles. Each dot is tagged with a country id read
 *   from a color-encoded PNG (getImageData), which drives grouped animations:
 *   countries with attempts glow, and pulse when a new one arrives.
 * - Animated arcs (tubes) from each agent's location to the store, colored by
 *   outcome, with a landing ring.
 * - 60fps target: renderer.setAnimationLoop only while visible (on screen and
 *   tab shown), antialias off and pixel ratio capped for consistent cost on
 *   high-DPI screens, resize work batched per frame.
 *
 * Framework-free: Globe.tsx mounts it and feeds it data and theme colors.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Outcome } from '@/lib/attempts';

export interface LatLon {
  lat: number;
  lon: number;
}

/** CSS colors (any format THREE.Color parses), read from design tokens. */
export interface GlobeColors {
  ocean: string;
  rim: string;
  dot: string;
  highlight: string;
  store: string;
  outcomes: Record<Outcome, string>;
}

export interface GlobeArc {
  id: string;
  from: LatLon;
  outcome: Outcome;
  /** ISO alpha-2 of the origin; its dots pulse when the arc launches. */
  country: string;
}

export interface GlobeHandle {
  setColors(colors: GlobeColors): void;
  /**
   * Launches arcs; `staggerMs` spaces them out (for replaying history). With
   * `focus`, the globe first turns to face the first arc, so a purchase that
   * just happened is never on the far side.
   */
  addArcs(arcs: GlobeArc[], staggerMs?: number, focus?: boolean): void;
  /** Baseline glow per country, from attempt counts (ISO alpha-2 → count). */
  setCountryActivity(counts: Record<string, number>): void;
  dispose(): void;
}

export interface GlobeOptions {
  store: LatLon;
  colors: GlobeColors;
  reducedMotion: boolean;
  mapUrl: string;
  countriesUrl: string;
}

const RADIUS = 1;
const DOT_SAMPLES = 42_000; // Fibonacci samples over the sphere; ~30% land on land
const MAX_COUNTRIES = 256;
const CAMERA_DISTANCE = 4.4; // room for arcs and halo around the globe
const MAX_ARCS = 48;

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

const DEG = Math.PI / 180;

/** lat/lon in degrees → point on the sphere. lon 0 faces +z, north is +y. */
export function latLonToVector3(lat: number, lon: number, radius = RADIUS, target = new THREE.Vector3()) {
  return target.setFromSphericalCoords(radius, (90 - lat) * DEG, lon * DEG);
}

async function loadCountryMap(mapUrl: string) {
  const img = new Image();
  img.decoding = 'async';
  img.src = mapUrl;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.drawImage(img, 0, 0);
  return { data: ctx.getImageData(0, 0, img.width, img.height).data, width: img.width, height: img.height };
}

/** Land dots on a Fibonacci spiral, each with its country id (0 = unknown). */
function buildLandDots(map: { data: Uint8ClampedArray; width: number; height: number }) {
  const positions: number[] = [];
  const countries: number[] = [];
  const phases: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const v = new THREE.Vector3();

  for (let i = 0; i < DOT_SAMPLES; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / DOT_SAMPLES);
    const theta = (i * golden) % (Math.PI * 2);
    const lat = 90 - phi / DEG;
    const lon = ((theta / DEG + 180) % 360) - 180;

    const px = Math.min(map.width - 1, Math.floor(((lon + 180) / 360) * map.width));
    const py = Math.min(map.height - 1, Math.floor(((90 - lat) / 180) * map.height));
    const o = (py * map.width + px) * 4;
    if (map.data[o + 2] !== 255) continue; // water (B = 255 marks land)

    v.setFromSphericalCoords(RADIUS, phi, (lon * DEG));
    positions.push(v.x, v.y, v.z);
    countries.push(map.data[o] * 256 + map.data[o + 1]);
    phases.push(Math.random());
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aCountry', new THREE.Float32BufferAttribute(countries, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  return geometry;
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const oceanShader = {
  vertex: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragment: /* glsl */ `
    uniform vec3 uOcean;
    uniform vec3 uRim;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      float fresnel = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.6);
      gl_FragColor = vec4(mix(uOcean, uRim, fresnel * 0.85), 1.0);
    }`,
};

const atmosphereShader = {
  vertex: oceanShader.vertex,
  fragment: /* glsl */ `
    uniform vec3 uRim;
    uniform float uHaloStrength;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      // Back faces of a larger sphere. -dot(n, v) is ~0.5 where the globe's
      // edge is and 0 at the halo's outer edge: brightest on the globe, fading out.
      float glow = pow(smoothstep(0.0, 0.5, -dot(vNormal, vView)), 1.6);
      gl_FragColor = vec4(uRim, glow * uHaloStrength);
    }`,
};

const dotShader = {
  vertex: /* glsl */ `
    attribute float aCountry;
    attribute float aPhase;
    uniform float uTime;
    uniform float uSize;
    uniform float uPixelRatio;
    uniform float uMotion;
    uniform sampler2D uActivity;
    varying float vAlpha;
    varying float vActivity;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * position);
      float facing = dot(n, normalize(-mv.xyz));
      float activity = texture2D(uActivity, vec2((aCountry + 0.5) / ${MAX_COUNTRIES}.0, 0.5)).r;
      float twinkle = 0.78 + 0.22 * sin(uTime * (0.7 + aPhase * 1.6) + aPhase * 6.2831) * uMotion;
      vActivity = activity;
      // Front dots solid, limb fades, back dots faint through the ocean.
      vAlpha = mix(0.07, 1.0, smoothstep(-0.15, 0.35, facing)) * twinkle;
      gl_PointSize = uSize * (1.0 + activity * 0.7) * uPixelRatio * (${CAMERA_DISTANCE.toFixed(1)} / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragment: /* glsl */ `
    uniform vec3 uDot;
    uniform vec3 uHighlight;
    varying float vAlpha;
    varying float vActivity;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      float edge = 1.0 - smoothstep(0.32, 0.5, d);
      gl_FragColor = vec4(mix(uDot, uHighlight, clamp(vActivity, 0.0, 1.0)), vAlpha * edge);
    }`,
};

const arcShader = {
  vertex: /* glsl */ `
    varying float vT;
    void main() {
      vT = uv.x;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragment: /* glsl */ `
    uniform vec3 uColor;
    uniform float uStart;
    uniform float uEnd;
    uniform float uOpacity;
    varying float vT;
    void main() {
      if (vT < uStart || vT > uEnd) discard;
      // Soft trailing edge, bright head.
      float tail = smoothstep(uStart, uStart + 0.25, vT);
      float head = 0.6 + 0.4 * smoothstep(uEnd - 0.08, uEnd, vT);
      gl_FragColor = vec4(uColor, uOpacity * tail * head);
    }`,
};

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

interface LiveArc {
  mesh: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>;
  outcome: Outcome;
  bornAt: number;
  growMs: number;
  landed: boolean;
}

interface Ring {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  bornAt: number;
  lifeMs: number;
  maxScale: number;
}

export async function createGlobe(container: HTMLElement, options: GlobeOptions): Promise<GlobeHandle> {
  const { reducedMotion } = options;
  let colors = options.colors;

  // Antialias off: points and tubes look the same on every DPR, and it's cheaper.
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const globe = new THREE.Group();
  scene.add(globe);

  // Start looking at the store, slightly from the north.
  latLonToVector3(options.store.lat - 12, options.store.lon, CAMERA_DISTANCE, camera.position);
  camera.lookAt(0, 0, 0);

  // ---- ocean + atmosphere
  const oceanUniforms = { uOcean: { value: new THREE.Color() }, uRim: { value: new THREE.Color() } };
  // On light themes the halo reads as a grey shadow, so it's much fainter there.
  const haloStrength = { value: 0.5 };
  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS * 0.995, 96, 96),
    new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      vertexShader: oceanShader.vertex,
      fragmentShader: oceanShader.fragment,
      // Solid and depth-writing: it hides the far side's dots and arcs, so the
      // globe never looks see-through while it turns.
    }),
  );
  ocean.renderOrder = 0;
  globe.add(ocean);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS * 1.14, 64, 64),
    new THREE.ShaderMaterial({
      uniforms: { uRim: oceanUniforms.uRim, uHaloStrength: haloStrength },
      vertexShader: atmosphereShader.vertex,
      fragmentShader: atmosphereShader.fragment,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    }),
  );
  atmosphere.renderOrder = -1;
  scene.add(atmosphere); // not in `globe`: the halo doesn't need to rotate

  // ---- land dots (country map loaded in parallel with the first frame)
  const [map, countryIndex] = await Promise.all([
    loadCountryMap(options.mapUrl),
    fetch(options.countriesUrl).then((r) => r.json() as Promise<{ id: number; iso: string | null }[]>),
  ]);
  const isoToId = new Map<string, number>();
  for (const c of countryIndex) if (c.iso) isoToId.set(c.iso, c.id);

  const activityData = new Uint8Array(MAX_COUNTRIES * 4);
  const activityTexture = new THREE.DataTexture(activityData, MAX_COUNTRIES, 1, THREE.RGBAFormat);
  activityTexture.magFilter = THREE.NearestFilter;
  activityTexture.minFilter = THREE.NearestFilter;
  activityTexture.needsUpdate = true;
  const baseActivity = new Float32Array(MAX_COUNTRIES);
  const pulseActivity = new Float32Array(MAX_COUNTRIES);

  const dotUniforms = {
    uTime: { value: 0 },
    uSize: { value: 2.6 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uMotion: { value: reducedMotion ? 0 : 1 },
    uActivity: { value: activityTexture },
    uDot: { value: new THREE.Color() },
    uHighlight: { value: new THREE.Color() },
  };
  const dots = new THREE.Points(
    buildLandDots(map),
    new THREE.ShaderMaterial({
      uniforms: dotUniforms,
      vertexShader: dotShader.vertex,
      fragmentShader: dotShader.fragment,
      transparent: true,
      depthWrite: false,
    }),
  );
  dots.renderOrder = 1;
  globe.add(dots);

  // ---- store marker
  const storePosition = latLonToVector3(options.store.lat, options.store.lon, RADIUS * 1.003);
  const storeMarker = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 16), new THREE.MeshBasicMaterial());
  storeMarker.position.copy(storePosition);
  storeMarker.renderOrder = 3;
  globe.add(storeMarker);

  // ---- arcs and rings
  const arcs: LiveArc[] = [];
  const rings: Ring[] = [];
  const timeouts = new Set<ReturnType<typeof setTimeout>>();
  const ringGeometry = new THREE.RingGeometry(0.012, 0.018, 40);

  function addRing(position: THREE.Vector3, color: string, lifeMs: number, maxScale: number) {
    const mesh = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    mesh.position.copy(position);
    mesh.lookAt(position.clone().multiplyScalar(2)); // face outward
    mesh.renderOrder = 2;
    globe.add(mesh);
    rings.push({ mesh, bornAt: performance.now(), lifeMs, maxScale });
  }

  function launchArc(arc: GlobeArc) {
    const start = latLonToVector3(arc.from.lat, arc.from.lon, RADIUS);
    const end = storePosition.clone().setLength(RADIUS);
    const angle = start.angleTo(end);
    const lift = RADIUS + 0.04 + Math.min(0.3, angle * 0.16); // long arcs stay in frame
    // Control points along the great circle, raised above the surface.
    const c1 = start.clone().lerp(end, 0.25).setLength(lift);
    const c2 = start.clone().lerp(end, 0.75).setLength(lift);
    const curve = new THREE.CubicBezierCurve3(start, c1, c2, end);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colors.outcomes[arc.outcome]) },
        uStart: { value: 0 },
        uEnd: { value: reducedMotion ? 1 : 0 },
        uOpacity: { value: 1 },
      },
      vertexShader: arcShader.vertex,
      fragmentShader: arcShader.fragment,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.0042, 6, false), material);
    mesh.renderOrder = 2;
    globe.add(mesh);
    arcs.push({ mesh, outcome: arc.outcome, bornAt: performance.now(), growMs: 900 + angle * 700, landed: reducedMotion });

    // Grouped country animation: the origin country pulses.
    const id = isoToId.get(arc.country);
    if (id !== undefined && id < MAX_COUNTRIES) pulseActivity[id] = 1;
    addRing(start.setLength(RADIUS * 1.002), colors.outcomes[arc.outcome], 900, 2.2);

    // Keep the scene bounded if events arrive faster than arcs finish.
    while (arcs.length > MAX_ARCS) disposeArc(arcs.shift()!);
  }

  function disposeArc(arc: LiveArc) {
    globe.remove(arc.mesh);
    arc.mesh.geometry.dispose();
    arc.mesh.material.dispose();
  }

  // ---- colors
  function applyColors(next: GlobeColors) {
    colors = next;
    oceanUniforms.uOcean.value.set(next.ocean);
    oceanUniforms.uRim.value.set(next.rim);
    const isLight = oceanUniforms.uOcean.value.getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
    haloStrength.value = isLight ? 0.16 : 0.5;
    dotUniforms.uDot.value.set(next.dot);
    dotUniforms.uHighlight.value.set(next.highlight);
    storeMarker.material.color.set(next.store);
    for (const arc of arcs) arc.mesh.material.uniforms.uColor.value.set(next.outcomes[arc.outcome]);
  }
  applyColors(colors);

  // ---- controls: drag to spin, no zoom/pan; vertical swipes still scroll the page
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.55;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 0.35;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.maxPolarAngle = Math.PI * 0.82;
  renderer.domElement.style.touchAction = 'pan-y';
  renderer.domElement.style.cursor = 'grab';
  const grab = () => (renderer.domElement.style.cursor = 'grabbing');
  const release = () => (renderer.domElement.style.cursor = 'grab');
  // ---- focus: turn to face a live arc, hold, then go back to spinning
  const FOCUS_MS = 700;
  const FOCUS_HOLD_MS = 4000;
  let focus: { from: THREE.Vector3; to: THREE.Vector3; startedAt: number } | undefined;
  function focusOn(arc: GlobeArc) {
    // Face the middle of the arc, a little toward the camera's usual height.
    const middle = latLonToVector3(arc.from.lat, arc.from.lon, 1).add(storePosition.clone().normalize());
    if (middle.lengthSq() < 0.01) return; // opposite sides of the globe: no middle to face
    const to = middle.normalize();
    // Stay inside the polar range the controls allow.
    const polar = THREE.MathUtils.clamp(Math.acos(to.y), controls.minPolarAngle, controls.maxPolarAngle);
    const azimuth = Math.atan2(to.x, to.z);
    to.setFromSphericalCoords(1, polar, azimuth);
    controls.autoRotate = false;
    if (reducedMotion) {
      camera.position.copy(to.multiplyScalar(camera.position.length()));
      return;
    }
    focus = { from: camera.position.clone().normalize(), to, startedAt: performance.now() };
  }
  const cancelFocus = () => {
    focus = undefined;
    controls.autoRotate = !reducedMotion;
  };
  renderer.domElement.addEventListener('pointerdown', cancelFocus); // the person takes over

  renderer.domElement.addEventListener('pointerdown', grab);
  window.addEventListener('pointerup', release);

  // ---- size (batched to one resize per frame)
  let resizeQueued = false;
  function resize() {
    resizeQueued = false;
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep the whole globe in view on narrow (portrait) containers.
    camera.position.setLength(CAMERA_DISTANCE * Math.max(1, 0.9 / camera.aspect));
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(() => {
    if (!resizeQueued) {
      resizeQueued = true;
      requestAnimationFrame(resize);
    }
  });
  resizeObserver.observe(container);
  resize();
  container.appendChild(renderer.domElement);

  // ---- frame loop
  let last = performance.now();
  let activityDirty = true;

  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    dotUniforms.uTime.value = now / 1000;

    for (let i = arcs.length - 1; i >= 0; i--) {
      const arc = arcs[i];
      const u = arc.mesh.material.uniforms;
      const age = now - arc.bornAt;
      const grow = Math.min(1, age / arc.growMs);
      u.uEnd.value = reducedMotion ? 1 : 1 - Math.pow(1 - grow, 3);
      if (grow >= 1 && !arc.landed) {
        arc.landed = true;
        addRing(storePosition, colors.outcomes[arc.outcome], 1200, 3.2);
      }
      // Hold, then retract from the origin and fade.
      const retract = Math.max(0, Math.min(1, (age - arc.growMs - 600) / 900));
      u.uStart.value = reducedMotion ? 0 : retract * retract;
      u.uOpacity.value = reducedMotion ? 1 - Math.max(0, (age - 2400) / 1200) : 1 - retract * 0.3;
      if (retract >= 1 || u.uOpacity.value <= 0) {
        disposeArc(arc);
        arcs.splice(i, 1);
      }
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      const t = (now - ring.bornAt) / ring.lifeMs;
      if (t >= 1) {
        globe.remove(ring.mesh);
        ring.mesh.material.dispose();
        rings.splice(i, 1);
        continue;
      }
      ring.mesh.scale.setScalar(1 + (ring.maxScale - 1) * (reducedMotion ? 0.5 : t));
      ring.mesh.material.opacity = 1 - t;
    }

    // Country activity: baseline glow + decaying pulses, written to the texture.
    for (let id = 0; id < MAX_COUNTRIES; id++) {
      if (pulseActivity[id] > 0.001) {
        pulseActivity[id] *= Math.exp(-dt * 1.4);
        activityDirty = true;
      } else if (pulseActivity[id] !== 0) {
        pulseActivity[id] = 0;
        activityDirty = true;
      }
    }
    if (activityDirty) {
      for (let id = 0; id < MAX_COUNTRIES; id++) {
        activityData[id * 4] = Math.round(Math.min(1, baseActivity[id] + pulseActivity[id]) * 255);
      }
      activityTexture.needsUpdate = true;
      activityDirty = false;
    }

    // Store marker breathes.
    storeMarker.scale.setScalar(reducedMotion ? 1 : 1 + 0.18 * Math.sin(now / 420));

    if (focus) {
      const age = now - focus.startedAt;
      const t = Math.min(1, age / FOCUS_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      if (t < 1) {
        const distance = camera.position.length();
        camera.position.copy(focus.from).lerp(focus.to, eased).normalize().multiplyScalar(distance);
      } else if (age > FOCUS_MS + FOCUS_HOLD_MS) {
        cancelFocus();
      }
    }

    controls.update(dt);
    renderer.render(scene, camera);
  }

  // Only render while on screen and the tab is visible.
  let onScreen = true;
  const updateLoop = () => {
    const run = onScreen && document.visibilityState === 'visible';
    if (run) last = performance.now();
    renderer.setAnimationLoop(run ? frame : null);
  };
  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateLoop();
  });
  intersection.observe(container);
  document.addEventListener('visibilitychange', updateLoop);
  updateLoop();

  return {
    setColors: applyColors,
    addArcs(list, staggerMs = 0, turnToFirst = false) {
      if (turnToFirst && list[0]) focusOn(list[0]);
      list.forEach((arc, i) => {
        if (!staggerMs || i === 0) return launchArc(arc);
        const timeout = setTimeout(() => {
          timeouts.delete(timeout);
          launchArc(arc);
        }, i * staggerMs);
        timeouts.add(timeout);
      });
    },
    setCountryActivity(counts) {
      baseActivity.fill(0);
      const max = Math.max(1, ...Object.values(counts));
      for (const [iso, count] of Object.entries(counts)) {
        const id = isoToId.get(iso);
        if (id !== undefined && id < MAX_COUNTRIES) baseActivity[id] = 0.12 + 0.3 * (Math.log1p(count) / Math.log1p(max)); // leaves headroom for pulses
      }
      activityDirty = true;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      for (const timeout of timeouts) clearTimeout(timeout);
      intersection.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', updateLoop);
      renderer.domElement.removeEventListener('pointerdown', cancelFocus);
      renderer.domElement.removeEventListener('pointerdown', grab);
      window.removeEventListener('pointerup', release);
      controls.dispose();
      for (const arc of arcs) disposeArc(arc);
      for (const ring of rings) ring.mesh.material.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((m: THREE.Material) => m.dispose());
        }
      });
      ringGeometry.dispose();
      activityTexture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

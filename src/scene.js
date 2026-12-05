import * as THREE from 'three';

/**
 * Renders a slowly rotating torus knot that fills `container`.
 * Returns a cleanup function.
 */
export function mountScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 7);

  const geometry = new THREE.TorusKnotGeometry(1.4, 0.42, 240, 32);
  const material = new THREE.MeshStandardMaterial({ color: 0x6366f1, metalness: 0.35, roughness: 0.3 });
  const knot = new THREE.Mesh(geometry, material);
  scene.add(knot);

  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xec4899, 1.4);
  rim.position.set(-4, -2, -3);
  scene.add(rim);

  const resize = () => {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    if (!reducedMotion.matches) {
      const dt = timer.getDelta();
      knot.rotation.x += dt * 0.15;
      knot.rotation.y += dt * 0.25;
    }
    renderer.render(scene, camera);
  });

  return () => {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

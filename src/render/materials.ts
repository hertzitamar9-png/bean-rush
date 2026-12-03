import * as THREE from 'three';

/** Central colour palette so every system stays visually consistent. */
export const PALETTE = {
  sky: '#8ed7ff',
  fog: '#c3ecff',
  sun: '#fff3d6',
  grass: '#6fe07a',
  platformA: '#ffd166',
  platformB: '#ff9f68',
  platformC: '#8bd3ff',
  platformFinish: '#ffd166',
  spinner: '#ff7b54',
  spinnerPost: '#7a6cf0',
  checkpoint: '#06d6a0',
  finish: '#ffd166',
  bean: '#ff5d8f',
  beanAlt: '#7a6cf0',
  eye: '#ffffff',
  pupil: '#1d2340',
  mouth: '#1d2340',
} as const;

let gradientMap: THREE.DataTexture | null = null;

/** A tiny 3-step ramp that gives MeshToonMaterial its cel-shaded bands. */
function getGradientMap(): THREE.DataTexture {
  if (!gradientMap) {
    const steps = new Uint8Array([90, 170, 255]);
    gradientMap = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

const toonCache = new Map<number, THREE.MeshToonMaterial>();

export function toonMaterial(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  const key = new THREE.Color(color).getHex();
  let material = toonCache.get(key);
  if (!material) {
    material = new THREE.MeshToonMaterial({
      color,
      gradientMap: getGradientMap(),
    });
    toonCache.set(key, material);
  }
  return material;
}

export function glowMaterial(color: THREE.ColorRepresentation, intensity = 1.4): THREE.MeshStandardMaterial {
  const base = new THREE.Color(color);
  return new THREE.MeshStandardMaterial({
    color: base,
    emissive: base,
    emissiveIntensity: intensity,
    roughness: 0.35,
    metalness: 0.1,
  });
}

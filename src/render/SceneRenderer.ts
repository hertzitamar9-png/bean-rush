import * as THREE from 'three';
import { PALETTE } from './materials';

/**
 * Owns the WebGL renderer, scene, camera and lighting.
 * Everything visual is added to `scene`.
 */
export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.sky);
    this.scene.fog = new THREE.Fog(PALETTE.fog, 75, 190);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 8, 18);

    this.setupLights();
    this.setupClouds();

    window.addEventListener('resize', this.onResize);
  }

  private setupLights(): void {
    const hemisphere = new THREE.HemisphereLight(0xffffff, 0x7fc79a, 1.5);
    this.scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(PALETTE.sun, 2.7);
    sun.position.set(26, 42, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -50;
    sun.shadow.camera.right = 50;
    sun.shadow.camera.top = 50;
    sun.shadow.camera.bottom = -50;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);
  }

  /** Soft low-poly cloud clusters floating around the course. */
  private setupClouds(): void {
    const cloudMaterial = new THREE.MeshToonMaterial({ color: '#ffffff' });
    const cloudGeometry = new THREE.IcosahedronGeometry(1, 1);

    const clusterPositions: Array<[number, number, number, number]> = [
      [-40, 16, -20, 1.4],
      [35, 20, -55, 1.8],
      [-30, 24, -75, 2.1],
      [42, 18, 10, 1.2],
      [-48, 22, 30, 1.6],
      [10, 26, -100, 2.4],
    ];

    for (const [x, y, z, scale] of clusterPositions) {
      const cluster = new THREE.Group();
      const puffs = [
        [0, 0, 0, 1],
        [0.9, 0.15, 0.2, 0.72],
        [-0.9, 0.1, -0.15, 0.78],
        [0.1, 0.45, -0.5, 0.6],
      ];
      for (const [px, py, pz, puffScale] of puffs) {
        const puff = new THREE.Mesh(cloudGeometry, cloudMaterial);
        puff.position.set(px, py, pz);
        puff.scale.setScalar(puffScale);
        cluster.add(puff);
      }
      cluster.position.set(x, y, z);
      cluster.scale.setScalar(scale);
      this.scene.add(cluster);
    }
  }

  private readonly onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}

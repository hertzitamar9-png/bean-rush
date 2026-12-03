import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PALETTE } from './materials';

/**
 * ACES tone mapping applied exactly once. The composer already performs the
 * sRGB output conversion, so we must not use OutputPass (which would convert twice).
 */
const ToneMappingShader = {
  uniforms: {
    tDiffuse: { value: null },
    exposure: { value: 1.05 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float exposure;
    varying vec2 vUv;

    vec3 aces(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(aces(color.rgb * exposure), color.a);
    }`,
};

interface Cloud {
  group: THREE.Group;
  speed: number;
  baseX: number;
}

/**
 * Owns the WebGL renderer, scene, camera, lighting and post-processing.
 */
export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private readonly composer: EffectComposer;
  private readonly clouds: Cloud[] = [];

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(PALETTE.fog, 85, 210);

    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 8, 18);

    this.setupLights();
    this.setupSky();
    this.setupClouds();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.16,
      0.4,
      1.0,
    );
    this.composer.addPass(bloom);
    this.composer.addPass(new ShaderPass(ToneMappingShader));
    this.composer.addPass(new SMAAPass());

    window.addEventListener('resize', this.onResize);
  }

  private setupLights(): void {
    const hemisphere = new THREE.HemisphereLight(0xdff2ff, 0x6aa87a, 1.0);
    this.scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(PALETTE.sun, 2.1);
    sun.position.set(26, 42, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -55;
    sun.shadow.camera.right = 55;
    sun.shadow.camera.top = 55;
    sun.shadow.camera.bottom = -55;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 150;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);

    const fill = new THREE.DirectionalLight('#ffd9ec', 0.3);
    fill.position.set(-20, 14, -25);
    this.scene.add(fill);
  }

  /** Gradient sky dome plus a glowing sun disc. */
  private setupSky(): void {
    const skyGeometry = new THREE.SphereGeometry(420, 32, 16);
    const skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2f8fe8') },
        bottomColor: { value: new THREE.Color('#cdefff') },
        offset: { value: 40 },
        exponent: { value: 0.65 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(skyGeometry, skyMaterial));

    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(16, 32),
      new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false }),
    );
    sunDisc.position.set(150, 120, -260);
    sunDisc.lookAt(0, 10, 0);
    this.scene.add(sunDisc);
  }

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
      [-15, 30, -45, 1.1],
      [55, 26, -25, 1.5],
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
      this.clouds.push({ group: cluster, speed: 0.4 + Math.random() * 0.5, baseX: x });
    }
  }

  update(dt: number): void {
    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.speed * dt;
      if (cloud.group.position.x > cloud.baseX + 60) {
        cloud.group.position.x = cloud.baseX - 60;
      }
    }
  }

  private readonly onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  };

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}

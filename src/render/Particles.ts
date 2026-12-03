import * as THREE from 'three';

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 400;

function createCircleTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.8)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Lightweight CPU particle pool rendered as a single THREE.Points draw call. */
export class ParticleSystem {
  private readonly geometry = new THREE.BufferGeometry();
  private readonly positions = new Float32Array(MAX_PARTICLES * 3);
  private readonly colors = new Float32Array(MAX_PARTICLES * 3);
  private readonly particles: Particle[] = [];

  constructor(scene: THREE.Scene) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.42,
      map: createCircleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(this.geometry, material);
    points.frustumCulled = false;
    scene.add(points);
  }

  burst(
    position: THREE.Vector3,
    color: THREE.ColorRepresentation,
    count: number,
    options: { speed?: number; up?: number; life?: number } = {},
  ): void {
    const speed = options.speed ?? 3;
    const up = options.up ?? 2.5;
    const life = options.life ?? 0.6;
    const baseColor = new THREE.Color(color);

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) break;
      const angle = Math.random() * Math.PI * 2;
      const radial = Math.random() * speed;
      this.particles.push({
        position: position.clone(),
        velocity: new THREE.Vector3(
          Math.cos(angle) * radial,
          up * (0.4 + Math.random()),
          Math.sin(angle) * radial,
        ),
        life,
        maxLife: life * (0.6 + Math.random() * 0.6),
        color: baseColor.clone().offsetHSL((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.15),
      });
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const particle = this.particles[i];
      if (!particle) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      particle.velocity.y -= 14 * dt;
      particle.position.addScaledVector(particle.velocity, dt);
    }

    const count = this.particles.length;
    for (let i = 0; i < count; i++) {
      const particle = this.particles[i];
      if (!particle) continue;
      const fade = Math.max(0, particle.life / particle.maxLife);
      this.positions[i * 3] = particle.position.x;
      this.positions[i * 3 + 1] = particle.position.y;
      this.positions[i * 3 + 2] = particle.position.z;
      this.colors[i * 3] = particle.color.r * fade;
      this.colors[i * 3 + 1] = particle.color.g * fade;
      this.colors[i * 3 + 2] = particle.color.b * fade;
    }

    const positionAttribute = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colorAttribute = this.geometry.getAttribute('color') as THREE.BufferAttribute;
    positionAttribute.needsUpdate = true;
    colorAttribute.needsUpdate = true;
    this.geometry.setDrawRange(0, count);
  }
}

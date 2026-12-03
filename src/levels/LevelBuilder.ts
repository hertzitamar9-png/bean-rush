import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { glowMaterial, PALETTE, toonMaterial } from '../render/materials';
import { quatFromAxisAngle, UP } from '../utils/math';
import type { LevelDef, PlatformDef, SpinnerDef, Vec3 } from './types';

interface AnimatedProp {
  update(dt: number): void;
}

const PLATFORM_COLORS = [PALETTE.platformA, PALETTE.platformB, PALETTE.platformC];

function createBannerTexture(text: string, background: string, foreground: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = background;
    context.fillRect(0, 0, 512, 128);
    context.fillStyle = foreground;
    context.font = '900 76px "Segoe UI", system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 256, 70);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A rotating bar driven by a kinematic rigid body, so it physically shoves beans. */
export class Spinner {
  private angle = 0;

  constructor(
    private readonly body: RAPIER.RigidBody,
    private readonly mesh: THREE.Object3D,
    private readonly speed: number,
  ) {}

  preStep(dt: number): void {
    this.angle += this.speed * dt;
    this.body.setNextKinematicRotation(quatFromAxisAngle(UP, this.angle));
  }

  postStep(): void {
    const rotation = this.body.rotation();
    this.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  }
}

class FinishRing implements AnimatedProp {
  private time = 0;

  constructor(
    private readonly mesh: THREE.Object3D,
    private readonly baseY: number,
  ) {}

  update(dt: number): void {
    this.time += dt;
    this.mesh.position.y = this.baseY + Math.sin(this.time * 2) * 0.22;
    this.mesh.rotation.y = Math.sin(this.time * 0.7) * 0.2;
  }
}

class CheckpointBeacon implements AnimatedProp {
  private time = Math.random() * Math.PI * 2;

  constructor(
    private readonly column: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>,
    private readonly ring: THREE.Mesh,
  ) {}

  update(dt: number): void {
    this.time += dt;
    const pulse = 0.5 + Math.sin(this.time * 2.4) * 0.5;
    this.column.material.opacity = 0.1 + pulse * 0.1;
    this.ring.scale.setScalar(1 + pulse * 0.12);
  }
}

/** The runtime level: render group plus the pieces that need per-step updates. */
export class BuiltLevel {
  readonly group = new THREE.Group();
  readonly spawn: THREE.Vector3;
  readonly finish: THREE.Vector3;
  readonly finishRadius: number;
  readonly checkpoints: THREE.Vector3[];
  readonly killY: number;

  private readonly spinners: Spinner[] = [];
  private readonly animated: AnimatedProp[] = [];

  constructor(def: LevelDef) {
    this.spawn = new THREE.Vector3(...def.spawn);
    this.finish = new THREE.Vector3(...def.finish.position);
    this.finishRadius = def.finish.radius;
    this.checkpoints = def.checkpoints.map((checkpoint) => new THREE.Vector3(...checkpoint));
    this.killY = def.killY;
  }

  addSpinner(spinner: Spinner): void {
    this.spinners.push(spinner);
  }

  addAnimated(prop: AnimatedProp): void {
    this.animated.push(prop);
  }

  preStep(dt: number): void {
    for (const spinner of this.spinners) spinner.preStep(dt);
    for (const prop of this.animated) prop.update(dt);
  }

  postStep(): void {
    for (const spinner of this.spinners) spinner.postStep();
  }
}

/** Turns a LevelDef into meshes, colliders, animated props and scenery. */
export class LevelBuilder {
  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld,
  ) {}

  build(def: LevelDef): BuiltLevel {
    const level = new BuiltLevel(def);
    const group = new THREE.Group();
    group.name = `level:${def.id}`;

    def.platforms.forEach((platform, index) => this.buildPlatform(platform, index, group));
    for (const spinner of def.spinners) level.addSpinner(this.buildSpinner(spinner, group));
    for (const checkpoint of def.checkpoints) level.addAnimated(this.buildCheckpoint(checkpoint, group));
    level.addAnimated(this.buildFinish(def.finish.position, group));

    this.buildStartGate(def.spawn, group);
    this.buildFinishArch(def.finish.position, group);
    this.buildScenery(group);

    level.group.add(group);
    this.scene.add(level.group);
    return level;
  }

  private buildPlatform(platform: PlatformDef, index: number, parent: THREE.Group): void {
    const [width, height, depth] = platform.size;
    const geometry = new RoundedBoxGeometry(width, height, depth, 3, Math.min(0.18, height * 0.35));

    let color: string = PLATFORM_COLORS[index % PLATFORM_COLORS.length] ?? PALETTE.platformA;
    if (platform.kind === 'finish') color = PALETTE.platformFinish;
    if (platform.kind === 'start') color = PALETTE.grass;
    if (platform.color) color = platform.color;

    const mesh = new THREE.Mesh(geometry, toonMaterial(color));
    mesh.position.set(...platform.position);
    mesh.rotation.y = platform.rotationY ?? 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    // Light top cap so platforms read as candy rather than plain boxes.
    const capColor = new THREE.Color(color).offsetHSL(0, 0.02, 0.1);
    const cap = new THREE.Mesh(
      new RoundedBoxGeometry(width - 0.4, 0.16, depth - 0.4, 3, 0.07),
      toonMaterial(capColor),
    );
    cap.position.set(platform.position[0], platform.position[1] + height / 2 - 0.04, platform.position[2]);
    cap.rotation.y = platform.rotationY ?? 0;
    cap.receiveShadow = true;
    parent.add(cap);

    this.physics.addStaticBox(
      { x: platform.position[0], y: platform.position[1], z: platform.position[2] },
      { x: width / 2, y: height / 2, z: depth / 2 },
      { rotationY: platform.rotationY },
    );
  }

  private buildSpinner(def: SpinnerDef, parent: THREE.Group): Spinner {
    const [x, y, z] = def.position;
    const color = def.color ?? PALETTE.spinner;

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.42, 3.4, 16),
      toonMaterial(PALETTE.spinnerPost),
    );
    post.position.set(x, y - 0.5, z);
    post.castShadow = true;
    post.receiveShadow = true;
    parent.add(post);

    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), toonMaterial('#ffffff'));
    hub.position.set(x, y, z);
    hub.castShadow = true;
    parent.add(hub);

    const bar = new THREE.Group();
    bar.position.set(x, y, z);
    const barMesh = new THREE.Mesh(
      new RoundedBoxGeometry(def.length, 0.7, 0.7, 2, 0.2),
      toonMaterial(color),
    );
    barMesh.castShadow = true;
    barMesh.receiveShadow = true;
    bar.add(barMesh);

    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), toonMaterial(color));
      cap.position.x = (side * def.length) / 2;
      cap.castShadow = true;
      bar.add(cap);
    }
    parent.add(bar);

    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z),
    );
    const collider = RAPIER.ColliderDesc.cuboid(def.length / 2, 0.35, 0.35)
      .setFriction(0.2)
      .setRestitution(0.5);
    this.physics.world.createCollider(collider, body);

    return new Spinner(body, bar, def.speed);
  }

  private buildCheckpoint(checkpoint: Vec3, parent: THREE.Group): CheckpointBeacon {
    const [x, y, z] = checkpoint;
    const group = new THREE.Group();
    group.position.set(x, y - 0.9, z);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.12, 10, 32),
      glowMaterial(PALETTE.checkpoint, 0.7),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const columnMaterial = new THREE.MeshBasicMaterial({
      color: PALETTE.checkpoint,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 4.5, 24, 1, true),
      columnMaterial,
    );
    column.position.y = 2.25;
    group.add(column);

    parent.add(group);
    return new CheckpointBeacon(column, ring);
  }

  private buildFinish(position: Vec3, parent: THREE.Group): FinishRing {
    const [x, y, z] = position;
    const baseY = y + 1.0;
    const group = new THREE.Group();
    group.position.set(x, baseY, z);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.3, 16, 48),
      glowMaterial(PALETTE.finish, 1.1),
    );
    group.add(ring);

    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.1, 12, 40),
      glowMaterial('#ffffff', 0.8),
    );
    inner.position.z = 0.05;
    group.add(inner);

    parent.add(group);
    return new FinishRing(group, baseY);
  }

  private buildStartGate(spawn: Vec3, parent: THREE.Group): void {
    const gateZ = spawn[2] - 8;
    const gate = new THREE.Group();
    gate.position.set(0, 0, gateZ);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new RoundedBoxGeometry(0.7, 5.2, 0.7, 2, 0.16),
        toonMaterial('#ffffff'),
      );
      pillar.position.set(side * 5.6, 2.6, 0);
      pillar.castShadow = true;
      gate.add(pillar);
    }

    const beam = new THREE.Mesh(
      new RoundedBoxGeometry(12, 1.2, 0.7, 2, 0.18),
      toonMaterial(PALETTE.checkpoint),
    );
    beam.position.set(0, 5.1, 0);
    beam.castShadow = true;
    gate.add(beam);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 1.5),
      new THREE.MeshBasicMaterial({ map: createBannerTexture('START', '#06d6a0', '#ffffff') }),
    );
    banner.position.set(0, 5.05, 0.38);
    gate.add(banner);

    parent.add(gate);
  }

  private buildFinishArch(position: Vec3, parent: THREE.Group): void {
    const [x, , z] = position;
    const arch = new THREE.Group();
    arch.position.set(x, 0, z - 1.5);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new RoundedBoxGeometry(0.8, 6, 0.8, 2, 0.18),
        toonMaterial('#ffffff'),
      );
      pillar.position.set(side * 4.4, 3, 0);
      pillar.castShadow = true;
      arch.add(pillar);
    }

    const beam = new THREE.Mesh(
      new RoundedBoxGeometry(9.6, 1.3, 0.8, 2, 0.2),
      toonMaterial(PALETTE.finish),
    );
    beam.position.set(0, 6.1, 0);
    beam.castShadow = true;
    arch.add(beam);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.5),
      new THREE.MeshBasicMaterial({ map: createBannerTexture('FINISH', '#ffd166', '#1d2340') }),
    );
    banner.position.set(0, 6.05, 0.42);
    arch.add(banner);

    parent.add(arch);
  }

  private buildScenery(parent: THREE.Group): void {
    const islands: Array<[number, number, number, number]> = [
      [-17, -2, -4, 1],
      [16, 1, -18, 1.2],
      [-19, 4, -36, 0.9],
      [18, -1, -52, 1.1],
      [-12, 7, -62, 0.8],
    ];
    for (const [x, y, z, scale] of islands) this.buildIsland(x, y, z, scale, parent);

    // Floating decorative rings
    const ringPositions: Array<[number, number, number, number]> = [
      [-9, 7, -14, 0.9],
      [10, 9, -40, 1.1],
    ];
    for (const [x, y, z, scale] of ringPositions) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2, 0.18, 10, 32),
        glowMaterial('#ff8fb8', 0.6),
      );
      ring.position.set(x, y, z);
      ring.rotation.y = 0.6;
      ring.scale.setScalar(scale);
      parent.add(ring);
    }
  }

  private buildIsland(x: number, y: number, z: number, scale: number, parent: THREE.Group): void {
    const island = new THREE.Group();

    const rock = new THREE.Mesh(
      new RoundedBoxGeometry(6 * scale, 1.6 * scale, 6 * scale, 2, 0.4),
      toonMaterial('#c98b5e'),
    );
    rock.position.y = -0.6 * scale;
    rock.castShadow = true;
    rock.receiveShadow = true;
    island.add(rock);

    const grass = new THREE.Mesh(
      new RoundedBoxGeometry(6.4 * scale, 0.7 * scale, 6.4 * scale, 2, 0.3),
      toonMaterial(PALETTE.grass),
    );
    grass.position.y = 0.5 * scale;
    grass.castShadow = true;
    grass.receiveShadow = true;
    island.add(grass);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 * scale, 0.3 * scale, 1.6 * scale, 8),
      toonMaterial('#8a5a3b'),
    );
    trunk.position.y = 1.6 * scale;
    trunk.castShadow = true;
    island.add(trunk);

    const leaves = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1 * scale, 1),
      toonMaterial('#4ecb6a'),
    );
    leaves.position.y = 2.8 * scale;
    leaves.castShadow = true;
    island.add(leaves);

    island.position.set(x, y, z);
    parent.add(island);
  }
}

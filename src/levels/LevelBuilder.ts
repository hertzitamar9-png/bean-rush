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
    this.mesh.rotation.y = Math.sin(this.time * 0.7) * 0.22;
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

/** Turns a LevelDef into meshes, colliders and animated props. */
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
    const baseY = y + 2.2;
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
}

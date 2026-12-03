import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Input } from '../core/Input';
import { BEAN, COYOTE_TIME, JUMP_BUFFER } from '../game/constants';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { PALETTE, toonMaterial } from '../render/materials';
import { approach, clamp, damp, dampAngle } from '../utils/math';

export type BeanEvent =
  | { type: 'jump'; position: THREE.Vector3 }
  | { type: 'land'; position: THREE.Vector3; strength: number }
  | { type: 'hit'; position: THREE.Vector3 };

/**
 * The player character: a physics-driven jellybean with squash & stretch,
 * jump buffering, coyote time, diving, knockback and procedural animation.
 */
export class Bean {
  readonly group = new THREE.Group();
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly respawnPoint = new THREE.Vector3();

  private readonly visual = new THREE.Group();
  private readonly eyes: THREE.Object3D[] = [];
  private readonly arms: THREE.Object3D[] = [];
  private readonly feet: THREE.Object3D[] = [];
  private readonly events: BeanEvent[] = [];

  private grounded = false;
  private wasGrounded = false;
  private coyote = 0;
  private jumpBuffer = 0;
  private facing = Math.PI;
  private squash = 1;
  private diveTimer = 0;
  private diveCooldown = 0;
  private stunTimer = 0;
  private walkPhase = 0;
  private time = 0;
  private blinkTimer = 2;
  private blinkTime = 0;

  private readonly positionCache = new THREE.Vector3();
  private readonly velocityCache = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private readonly physics: PhysicsWorld,
    spawn: THREE.Vector3,
    color: THREE.ColorRepresentation = PALETTE.bean,
  ) {
    this.respawnPoint.copy(spawn);
    this.group.add(this.visual);
    this.buildVisual(color);
    this.group.position.copy(spawn);
    scene.add(this.group);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, spawn.y, spawn.z)
      .lockRotations()
      .setLinearDamping(0.08)
      .setCcdEnabled(true);
    this.body = physics.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.capsule(BEAN.halfHeight, BEAN.radius)
      .setFriction(0.35)
      .setRestitution(0.15)
      .setMass(1);
    this.collider = physics.world.createCollider(colliderDesc, this.body);
  }

  private buildVisual(color: THREE.ColorRepresentation): void {
    const baseColor = new THREE.Color(color);
    const bodyMaterial = toonMaterial(baseColor);

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(BEAN.radius, BEAN.halfHeight * 2, 16, 32),
      bodyMaterial,
    );
    body.castShadow = true;
    body.receiveShadow = true;
    this.visual.add(body);

    // Belly patch for a softer two-tone look.
    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(BEAN.radius * 0.82, 20, 16),
      toonMaterial(baseColor.clone().offsetHSL(0, -0.05, 0.12)),
    );
    belly.scale.set(1, 0.9, 0.5);
    belly.position.set(0, -0.12, BEAN.radius * 0.62);
    this.visual.add(belly);

    const eyeWhite = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const pupilMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.pupil });
    const highlightMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(0.155 * side, 0.3, BEAN.radius * 0.8);

      const white = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), eyeWhite);
      white.scale.z = 0.55;
      eye.add(white);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.066, 16, 12), pupilMaterial);
      pupil.position.set(0, 0, 0.1);
      eye.add(pupil);

      const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), highlightMaterial);
      highlight.position.set(0.028, 0.03, 0.155);
      eye.add(highlight);

      const brow = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.022, 0.09, 4, 8),
        new THREE.MeshBasicMaterial({ color: baseColor.clone().multiplyScalar(0.45) }),
      );
      brow.rotation.z = Math.PI / 2 + side * 0.18;
      brow.position.set(0.15 * side, 0.48, BEAN.radius * 0.72);
      this.visual.add(brow);

      this.visual.add(eye);
      this.eyes.push(eye);
    }

    // Blush
    const blushMaterial = new THREE.MeshBasicMaterial({
      color: '#ff8fb8',
      transparent: true,
      opacity: 0.55,
    });
    for (const side of [-1, 1]) {
      const blush = new THREE.Mesh(new THREE.CircleGeometry(0.085, 16), blushMaterial);
      blush.position.set(0.29 * side, 0.12, BEAN.radius * 0.72);
      blush.rotation.y = side * 0.5;
      this.visual.add(blush);
    }

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI),
      new THREE.MeshBasicMaterial({ color: PALETTE.mouth }),
    );
    smile.position.set(0, 0.11, BEAN.radius * 0.9);
    smile.rotation.z = Math.PI;
    this.visual.add(smile);

    const footGeometry = new THREE.SphereGeometry(0.17, 14, 10);
    const footMaterial = toonMaterial(baseColor.clone().multiplyScalar(0.7));
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(footGeometry, footMaterial);
      foot.scale.set(1, 0.5, 1.4);
      foot.position.set(0.19 * side, -0.73, 0.06);
      foot.castShadow = true;
      this.visual.add(foot);
      this.feet.push(foot);
    }

    const armGeometry = new THREE.CapsuleGeometry(0.08, 0.17, 6, 12);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeometry, bodyMaterial);
      arm.position.set(0.44 * side, 0.02, 0);
      arm.rotation.z = side * 0.55;
      arm.castShadow = true;
      this.visual.add(arm);
      this.arms.push(arm);
    }
  }

  /** Reads input, applies movement / jump / dive to the rigid body. Runs at fixed timestep. */
  update(dt: number, input: Input, cameraYaw: number): void {
    const pos = this.body.translation();
    const vel = this.body.linvel();

    const groundHit = this.physics.castRayDown(
      { x: pos.x, y: pos.y, z: pos.z },
      BEAN.halfHeight + BEAN.radius + 0.12,
      this.collider,
    );
    const grounded = groundHit !== null;
    this.wasGrounded = this.grounded;
    this.grounded = grounded;
    this.coyote = grounded ? COYOTE_TIME : Math.max(0, this.coyote - dt);

    const move = input.move;
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const wishX = cos * move.x - sin * move.z;
    const wishZ = -sin * move.x - cos * move.z;
    const hasWish = move.x !== 0 || move.z !== 0;

    // When a spinner launches us, don't fight it for a moment.
    const wasStunned = this.stunTimer > 0;
    if (Math.hypot(vel.x, vel.z) > BEAN.moveSpeed * 1.4) this.stunTimer = 0.3;
    if (!wasStunned && this.stunTimer > 0) {
      this.events.push({ type: 'hit', position: this.group.position.clone() });
    }
    this.stunTimer = Math.max(0, this.stunTimer - dt);

    let vx = vel.x;
    let vz = vel.z;
    if (this.stunTimer <= 0) {
      const accel = (grounded ? BEAN.groundAccel : BEAN.airAccel) * dt;
      vx = approach(vel.x, wishX * BEAN.moveSpeed, accel);
      vz = approach(vel.z, wishZ * BEAN.moveSpeed, accel);
    }

    if (hasWish && this.stunTimer <= 0) {
      this.facing = dampAngle(this.facing, Math.atan2(wishX, wishZ), 16, dt);
    }

    if (input.wasPressed('jump')) this.jumpBuffer = JUMP_BUFFER;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    let vy = Math.max(vel.y, -BEAN.maxFallSpeed);
    if (this.jumpBuffer > 0 && this.coyote > 0 && this.stunTimer <= 0) {
      this.jumpBuffer = 0;
      this.coyote = 0;
      vy = BEAN.jumpSpeed;
      this.squash = 0.72;
      this.events.push({ type: 'jump', position: this.group.position.clone() });
    } else if (!grounded && vel.y < 0) {
      vy = Math.max(vel.y - 6 * dt, -BEAN.maxFallSpeed);
    }

    this.body.setLinvel({ x: vx, y: vy, z: vz }, true);

    this.diveCooldown = Math.max(0, this.diveCooldown - dt);
    this.diveTimer = Math.max(0, this.diveTimer - dt);
    if (input.wasPressed('dive') && this.diveCooldown <= 0 && this.stunTimer <= 0) {
      this.diveCooldown = BEAN.diveCooldown;
      this.diveTimer = 0.32;
      this.body.applyImpulse(
        {
          x: Math.sin(this.facing) * BEAN.diveImpulse,
          y: grounded ? 3 : -2,
          z: Math.cos(this.facing) * BEAN.diveImpulse,
        },
        true,
      );
    }

    if (!this.wasGrounded && grounded && vel.y < -8) {
      this.squash = 0.68;
      this.events.push({
        type: 'land',
        position: this.group.position.clone(),
        strength: clamp(-vel.y / 20, 0.3, 1),
      });
    }
  }

  /** Copies physics transforms into the render objects and animates the bean. */
  postStep(dt: number): void {
    this.time += dt;
    const pos = this.body.translation();
    const vel = this.body.linvel();
    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.rotation.y = this.facing;

    const speed = Math.hypot(vel.x, vel.z);
    const moving = speed > 0.8 && this.grounded;

    const targetSquash = this.grounded ? 1 : clamp(1 - vel.y * 0.012, 0.85, 1.22);
    this.squash = damp(this.squash, targetSquash, 12, dt);
    const inverse = 1 / Math.sqrt(this.squash);
    this.visual.scale.set(inverse, this.squash, inverse);

    // Walk cycle
    this.walkPhase += speed * dt * 2.6;
    const swing = moving ? Math.sin(this.walkPhase) * 0.8 : 0;
    const leftArm = this.arms[0];
    const rightArm = this.arms[1];
    if (leftArm) leftArm.rotation.x = swing;
    if (rightArm) rightArm.rotation.x = -swing;
    const leftFoot = this.feet[0];
    const rightFoot = this.feet[1];
    if (leftFoot) leftFoot.position.z = 0.06 + swing * 0.16;
    if (rightFoot) rightFoot.position.z = 0.06 - swing * 0.16;

    // Idle breathing
    this.visual.position.y = this.grounded && !moving ? Math.sin(this.time * 3.2) * 0.02 : 0;

    // Blink
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2 + Math.random() * 3;
      this.blinkTime = 0.12;
    }
    this.blinkTime = Math.max(0, this.blinkTime - dt);
    const eyeScale = this.blinkTime > 0 ? 0.12 : 1;
    for (const eye of this.eyes) eye.scale.y = eyeScale;

    // Tumble while knocked around, lean while diving.
    const targetRoll = this.stunTimer > 0 ? Math.sin(this.time * 25) * 0.35 : 0;
    this.visual.rotation.z = damp(this.visual.rotation.z, targetRoll, 18, dt);
    this.visual.rotation.x = damp(this.visual.rotation.x, this.diveTimer > 0 ? 0.55 : 0, 14, dt);
  }

  /** Gameplay events produced since the last call (for particles, audio, ...). */
  consumeEvents(): BeanEvent[] {
    if (this.events.length === 0) return [];
    const events = this.events.slice();
    this.events.length = 0;
    return events;
  }

  respawn(point: THREE.Vector3 = this.respawnPoint): void {
    this.body.setTranslation({ x: point.x, y: point.y, z: point.z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.group.position.copy(point);
    this.squash = 0.6;
    this.stunTimer = 0;
    this.jumpBuffer = 0;
    this.coyote = 0;
  }

  get position(): THREE.Vector3 {
    const pos = this.body.translation();
    return this.positionCache.set(pos.x, pos.y, pos.z);
  }

  get velocity(): THREE.Vector3 {
    const vel = this.body.linvel();
    return this.velocityCache.set(vel.x, vel.y, vel.z);
  }
}

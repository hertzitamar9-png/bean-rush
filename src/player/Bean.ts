import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Input } from '../core/Input';
import { BEAN, COYOTE_TIME, JUMP_BUFFER } from '../game/constants';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { PALETTE, toonMaterial } from '../render/materials';
import { approach, clamp, damp, dampAngle } from '../utils/math';

/**
 * The player character: a physics-driven jellybean with squash & stretch,
 * jump buffering, coyote time, diving and knockback handling.
 */
export class Bean {
  readonly group = new THREE.Group();
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly respawnPoint = new THREE.Vector3();

  private readonly visual = new THREE.Group();
  private grounded = false;
  private wasGrounded = false;
  private coyote = 0;
  private jumpBuffer = 0;
  private facing = Math.PI;
  private squash = 1;
  private diveTimer = 0;
  private diveCooldown = 0;
  private stunTimer = 0;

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
    const bodyMaterial = toonMaterial(color);
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(BEAN.radius, BEAN.halfHeight * 2, 12, 24),
      bodyMaterial,
    );
    body.castShadow = true;
    body.receiveShadow = true;
    this.visual.add(body);

    const eyeGeometry = new THREE.SphereGeometry(0.11, 16, 12);
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.eye });
    const pupilGeometry = new THREE.SphereGeometry(0.055, 12, 8);
    const pupilMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.pupil });

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eye.position.set(0.14 * side, 0.26, BEAN.radius * 0.86);
      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.set(0, 0, 0.075);
      eye.add(pupil);
      this.visual.add(eye);
    }

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.022, 8, 16, Math.PI),
      new THREE.MeshBasicMaterial({ color: PALETTE.mouth }),
    );
    smile.position.set(0, 0.08, BEAN.radius * 0.92);
    smile.rotation.z = Math.PI;
    this.visual.add(smile);

    const footGeometry = new THREE.SphereGeometry(0.16, 12, 10);
    const footMaterial = toonMaterial(new THREE.Color(color).multiplyScalar(0.72));
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(footGeometry, footMaterial);
      foot.scale.set(1, 0.55, 1.35);
      foot.position.set(0.18 * side, -0.72, 0.08);
      foot.castShadow = true;
      this.visual.add(foot);
    }

    const armGeometry = new THREE.CapsuleGeometry(0.075, 0.16, 6, 10);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeometry, bodyMaterial);
      arm.position.set(0.43 * side, 0.05, 0);
      arm.rotation.z = side * 0.5;
      arm.castShadow = true;
      this.visual.add(arm);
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
    if (Math.hypot(vel.x, vel.z) > BEAN.moveSpeed * 1.4) this.stunTimer = 0.3;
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
    }
  }

  /** Copies physics transforms into the render objects and animates squash & stretch. */
  postStep(dt: number): void {
    const pos = this.body.translation();
    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.rotation.y = this.facing;

    const vy = this.body.linvel().y;
    const targetSquash = this.grounded ? 1 : clamp(1 - vy * 0.012, 0.85, 1.22);
    this.squash = damp(this.squash, targetSquash, 12, dt);
    const inverse = 1 / Math.sqrt(this.squash);
    this.visual.scale.set(inverse, this.squash, inverse);
    this.visual.rotation.x = damp(this.visual.rotation.x, this.diveTimer > 0 ? 0.55 : 0, 14, dt);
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

import RAPIER from '@dimforge/rapier3d-compat';
import { FIXED_DT, GRAVITY_Y } from '../game/constants';
import { quatFromAxisAngle, UP, type Vec3Like } from '../utils/math';

export interface StaticBoxOptions {
  rotationY?: number;
  friction?: number;
  restitution?: number;
}

/**
 * Thin wrapper around the Rapier world so gameplay code never touches
 * the raw WASM API directly.
 */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  private readonly eventQueue: RAPIER.EventQueue;

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.timestep = FIXED_DT;
    this.eventQueue = new RAPIER.EventQueue(true);
  }

  /** Loads the WASM module (once) and creates the world. */
  static async create(): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld();
  }

  step(): void {
    this.world.step(this.eventQueue);
  }

  /** Adds an immovable box collider (course platforms, walls, ...). */
  addStaticBox(position: Vec3Like, halfExtents: Vec3Like, options: StaticBoxOptions = {}): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z);
    if (options.rotationY !== undefined) {
      bodyDesc.setRotation(quatFromAxisAngle(UP, options.rotationY));
    }
    const body = this.world.createRigidBody(bodyDesc);
    const collider = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setFriction(options.friction ?? 0.9)
      .setRestitution(options.restitution ?? 0.05);
    this.world.createCollider(collider, body);
    return body;
  }

  /** Distance to the first surface below `origin`, or null when nothing is in range. */
  castRayDown(origin: Vec3Like, maxDistance: number, exclude?: RAPIER.Collider): number | null {
    const ray = new RAPIER.Ray({ x: origin.x, y: origin.y, z: origin.z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, maxDistance, true, undefined, undefined, exclude);
    return hit ? hit.timeOfImpact : null;
  }
}

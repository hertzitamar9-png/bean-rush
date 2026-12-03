import { FIXED_DT, MAX_FRAME_DT, MAX_STEPS_PER_FRAME } from '../game/constants';
import { firstCourse } from '../levels/firstCourse';
import { BuiltLevel, LevelBuilder } from '../levels/LevelBuilder';
import { validateLevel } from '../levels/validateLevel';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { Bean } from '../player/Bean';
import { CameraRig } from '../player/CameraRig';
import { PALETTE } from '../render/materials';
import { ParticleSystem } from '../render/Particles';
import { SceneRenderer } from '../render/SceneRenderer';
import { HUD } from '../ui/HUD';
import { Input } from './Input';

/**
 * Top-level game object: owns every subsystem and runs the fixed-timestep loop.
 * Physics/logic run at 60 Hz; rendering runs as fast as the display allows.
 */
export class Game {
  private accumulator = 0;
  private lastTime = 0;
  private elapsed = 0;
  private finished = false;
  private checkpointIndex = 0;
  private rafId = 0;

  private constructor(
    private readonly view: SceneRenderer,
    private readonly physics: PhysicsWorld,
    private readonly input: Input,
    private readonly bean: Bean,
    private readonly cameraRig: CameraRig,
    private readonly level: BuiltLevel,
    private readonly hud: HUD,
    private readonly particles: ParticleSystem,
  ) {}

  static async create(gameContainer: HTMLElement, hudContainer: HTMLElement): Promise<Game> {
    const errors = validateLevel(firstCourse);
    if (errors.length > 0) {
      throw new Error(`Invalid level "${firstCourse.name}": ${errors.join(' ')}`);
    }

    const view = new SceneRenderer(gameContainer);
    const physics = await PhysicsWorld.create();
    const level = new LevelBuilder(view.scene, physics).build(firstCourse);
    const bean = new Bean(view.scene, physics, level.spawn, PALETTE.bean);
    const cameraRig = new CameraRig(view.camera, view.renderer.domElement);
    const hud = new HUD(hudContainer, firstCourse.name, level.checkpoints.length);
    const input = new Input();
    const particles = new ParticleSystem(view.scene);

    return new Game(view, physics, input, bean, cameraRig, level, hud, particles);
  }

  start(): void {
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    const dt = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DT);
    this.lastTime = now;
    this.accumulator += dt;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
      this.fixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0;

    this.renderFrame(dt);
    this.rafId = requestAnimationFrame(this.frame);
  };

  private fixedUpdate(dt: number): void {
    if (this.input.wasPressed('restart')) this.restart();
    if (!this.finished) this.elapsed += dt;

    this.bean.update(dt, this.input, this.cameraRig.yaw);
    this.level.preStep(dt);
    this.physics.step();
    this.level.postStep();
    this.bean.postStep(dt);
    this.handleBeanEvents();
    this.checkProgress();
    this.input.endFrame();
  }

  private handleBeanEvents(): void {
    for (const event of this.bean.consumeEvents()) {
      switch (event.type) {
        case 'jump':
          this.particles.burst(event.position, '#ffffff', 10, { speed: 2, up: 3, life: 0.45 });
          break;
        case 'land':
          this.particles.burst(event.position, '#fff3d6', Math.round(6 + event.strength * 10), {
            speed: 2.5,
            up: 2,
            life: 0.5,
          });
          break;
        case 'hit':
          this.particles.burst(event.position, '#ffd166', 14, { speed: 4, up: 4, life: 0.6 });
          break;
      }
    }
  }

  private renderFrame(dt: number): void {
    this.cameraRig.update(dt, this.bean.position, this.bean.velocity);
    this.particles.update(dt);
    this.view.update(dt);
    this.hud.setTime(this.elapsed);
    this.hud.update(dt);
    this.view.render();
  }

  private checkProgress(): void {
    const position = this.bean.position;

    if (position.y < this.level.killY) {
      this.bean.respawn();
      this.hud.toast('Whoops! Back to the checkpoint');
      return;
    }

    const nextCheckpoint = this.level.checkpoints[this.checkpointIndex];
    if (nextCheckpoint && position.distanceTo(nextCheckpoint) < 3) {
      this.bean.respawnPoint.copy(nextCheckpoint);
      this.checkpointIndex++;
      this.hud.setCheckpoint(this.checkpointIndex, this.level.checkpoints.length);
      this.hud.toast(`Checkpoint ${this.checkpointIndex}/${this.level.checkpoints.length}!`);
    }

    if (!this.finished && position.distanceTo(this.level.finish) < this.level.finishRadius) {
      this.finished = true;
      this.hud.showResult(this.elapsed);
    }
  }

  private restart(): void {
    this.elapsed = 0;
    this.finished = false;
    this.checkpointIndex = 0;
    this.bean.respawnPoint.copy(this.level.spawn);
    this.bean.respawn(this.level.spawn);
    this.cameraRig.reset();
    this.hud.hideResult();
    this.hud.setCheckpoint(0, this.level.checkpoints.length);
    this.hud.toast('Go!');
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.input.dispose();
    this.cameraRig.dispose();
    this.view.dispose();
  }
}

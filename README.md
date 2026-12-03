# 🫘 Bean Rush

A 3D bean battle-royale party game in the browser, built with **Three.js** and **Rapier** physics.

![Bean Rush](docs/screenshot.png)

## Play

Run through the course, dodge the spinning bars and reach the finish ring.

| Action | Keys |
| --- | --- |
| Move | `WASD` / arrow keys |
| Jump | `Space` |
| Dive | `Shift` |
| Look around | Drag with the mouse |
| Zoom | Mouse wheel |
| Restart | `R` |

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (level validation)
npm run build    # type-check + production build
node tools/verify.mjs   # browser smoke test (needs `npm run dev` running)
```

## Architecture

- **Fixed 60 Hz simulation** with an accumulator, decoupled from rendering (`src/core/Game.ts`).
- **Physics**: Rapier 3D. The bean is a rotation-locked capsule; spinners are kinematic bodies that physically shove it.
- **Bean controller**: jump buffering, coyote time, dive impulses, knockback stun, squash & stretch (`src/player/Bean.ts`).
- **Levels are data**: a `LevelDef` describes platforms, spinners, checkpoints and the finish (`src/levels/types.ts`). `LevelBuilder` turns it into meshes, colliders and animated props.
- **Level validation** runs before the game starts and in unit tests, so broken courses fail fast.
- **Rendering**: toon-shaded materials, soft shadows, a follow camera with orbit controls.

```
src/
  core/        Game loop, input
  game/        Tuning constants
  levels/      Level data, builder, validation
  physics/     Rapier world wrapper
  player/      Bean controller, camera rig
  render/      Renderer, scene, materials
  ui/          HUD
  utils/       Math helpers
```

## Roadmap

- [x] Core slice: bean physics, camera, first course, spinners, checkpoints, finish
- [ ] More courses and game modes (survival, team, final)
- [ ] Bot opponents
- [ ] Cosmetics and progression
- [ ] Online multiplayer

## Credits

- [Three.js](https://threejs.org/) (MIT)
- [Rapier](https://rapier.rs/) (Apache-2.0)
- All game art is procedurally generated in code.

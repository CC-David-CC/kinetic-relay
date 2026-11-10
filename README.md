# Kinetic Relay

Kinetic Relay is a single-player Three.js/Rapier tabletop mechanism puzzle. It
implements eight compact puzzle layouts with a bounded mechanism kit, pivot
joints, ordered checkpoints and a physical bell body.

## User workflow

- Build while paused by adding or tapping mechanisms.
- Select a mechanism to rotate it; select two mechanisms and add a pivot joint.
- Launch the marble once. Reset the puzzle before launching again.
- Pass the checkpoint gates in order and drive the marble into the bell sensor.
- Pause, step one physics tick, reset, save to My files, close and reopen.
- Losing desktop focus, changing workspaces, minimizing, rolling up or leaving
  the browser pauses an active trial. Resume is explicit.

The app exports synchronous `mount(host)` and returns `{element, dispose}`
immediately. Each window owns one Rapier world, one Three.js renderer, one
AudioContext and independent state. `dispose()` is idempotent and releases the
Rapier world, animation loop, listeners, observers, geometry, materials,
subscribers and audio.

## Save behavior

`Save to My files` writes a versioned `.game.json` document with app id
`kinetic-relay`. It includes the portable build and joints plus the exact
same-build Rapier snapshot, logical tick, ordered checkpoint state, launch flag
and completion records. Loading validates the complete document and matching
physics-build fingerprint off to the side, then replaces the current relay.
Loading, reset, launch and every reopen start paused.

## Verification

```sh
npm ci --prefix apps/games/02-three-physics-xr/kinetic-relay --ignore-scripts
npm run typecheck --prefix apps/games/02-three-physics-xr/kinetic-relay
npm test --prefix apps/games/02-three-physics-xr/kinetic-relay
```

The model tests cover transactional joint edits, one launcher impulse, ordered
checkpoint state, reset constraint removal, XR state continuity and exact
snapshot restoration with stable logical IDs.

## Incomplete gates

- `relay-bell.riv` has not been supplied. The checkpoint panel and bell use a
  clearly labeled procedural fallback; the Rive acceptance gate remains open.
- A basic app-owned WebXR entry/exit path is implemented, but no physical
  Galaxy XR headset or immersive target-ray test was available.
- Physical-phone input, final mechanism artwork/audio, all eight full puzzle
  playthroughs and performance/thermal measurements remain unverified.

The isolated `tests/kinetic-relay-save-review.test.mjs` verifies single-step
unsaved-work protection, deletion of the current save, and save-copy sync and
reopen on desktop and emulated phone. Physical touch, XR hardware and a full
eight-puzzle playthrough remain untested.

## Design requirements

The original [design brief, controls, save rules, artwork and acceptance plans](design/README.md) are retained as reference. They describe targets; the implementation and qualification status above takes precedence.

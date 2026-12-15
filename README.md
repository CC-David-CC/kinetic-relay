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
Reopening a checkpoint leaves the game paused.

## Guest checkpoints

In the matching WebOS desktop preview, double-click a saved `.game.json` file in Files to open it paused. Files checks the selected revision before launch. If the checkpoint changed, refresh Files and open it again.

Expand **Save location**. Choose **Save to guest Files**, then
**Open from guest Files** to restore a paused game. Guest saves last only
in this tab. Download the checkpoint from Files before leaving. Signed-in
players use **My files**.

## Chromium preview checks on 15 December 2026

We played on the WebOS guest desktop with a locally built package at
1366 × 810. We edited and reset First Bell, stepped one tick and completed all three checkpoints.
We downloaded the checkpoint, tiled and maximized the window, closed the
game and reopened the checkpoint from inside the game.

| WebGL 2 renderer | Guest workflow | Time through reopening |
| --- | --- | --- |
| NVIDIA RTX PRO 6000 | Passed | 7.092 s |
| Explicitly enabled SwiftShader | Passed | 7.173 s |

These timings include automated controls and screenshots. Default software
fallback, other graphics adapters and signed-in browser recovery still
need separate verification. An active WebGL 2 context is required.

## Run the repository checks

From this repository with Node 24, run the following commands.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
```

Open `tests/resize.html` in a desktop browser with a 1366-pixel viewport.
The board should return to its original dimensions after each resize.

The model tests cover transactional joint edits, one launcher impulse, ordered
checkpoint state, reset constraint removal, XR state continuity and exact
snapshot restoration with stable logical IDs.

## Incomplete gates

- `relay-bell.riv` has not been supplied. The checkpoint panel and bell use procedural graphics.
- A basic app-owned WebXR entry/exit path is implemented, but no physical
  Galaxy XR headset or immersive target-ray test was available.
- Physical-phone input, final mechanism artwork/audio, all eight full puzzle
  playthroughs and performance/thermal measurements remain unverified.

## Design requirements

The original [design brief, controls, save rules, artwork and acceptance plans](design/README.md) are retained as reference. They describe targets; the implementation and qualification status above takes precedence.

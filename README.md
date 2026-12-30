# Kinetic Relay · The Bell Works

Guide a steel marble through the numbered rings in order, then ring the bell. Use a brass socket at D2 for the first puzzle. A gold rosette and the parts target can turn a solution into a three-star build.

## Play

- **The apprentice** introduces elbows, rotations and fixed pieces.
- **The spring house** adds pits, jumps and directional launch plates.
- **The night shift** introduces a copper switch. The last of four hinged dominoes must topple to unlock the gate.
- **The grand machine** revisits the same tile from another direction with a rail that flips after each pass.

All 20 puzzles can be selected from the book. Stars unlock six alternative marble finishes. They have the same radius and mass. The free workshop also lets you change the launcher, bell, rings, gates, switches and obstacles.

Tap a socket or drag a part from the tray. Tap a fitted part to rotate it. Use **Remove** on a selected piece or choose the eraser before touching a part. Drag a loose piece between sockets. Pinch to zoom, drag an empty area to pan, or use the zoom button. Try **Hint** for one step of a working blueprint. A previous path can be shown while rebuilding.

| Key | Action |
| --- | --- |
| Arrow keys or W A S D | Move the board cursor |
| Enter | Fit or turn a part |
| R / Delete | Rotate / remove |
| 1, 2, 3 | Select a tray slot |
| Space / period | Launch or pause / step one tick |
| E / H | Edit build / hint |
| Ctrl or Cmd + Z / Y | Undo / redo |
| M / Escape | Mute / game menu |

The headset preview appears in the game menu on supported WebXR browsers. Use the controller's select action for a socket or control. Squeeze to recenter. Exit to use Files and the full settings or workshop palette. The VR and AR tabletop uses the same live machine, with no room sensing or anchors.

## Storage and lifecycle

Quick resume and best scores are scoped to the current workspace. Guest progress lives in the tab. Use **Game menu → Game files** to save a named `.game.json` in guest Files or My files. Download guest files before leaving the tab.

The Bell Works uses a new save format. A checkpoint holds a validated blueprint, trial and hint counts and an exact simulation tick. Loading reconstructs the world before replacing the active game, verifies the selected file revision again and leaves the trial paused. Earlier prototype saves are unsupported. The original TypeScript prototype is retained as reference with its historical tests. The playable entry uses `src/model/{plans,bench,machine,collection}.mjs`.

`mount(host)` returns a window element, a readiness promise and an idempotent disposal function. Losing focus pauses an active run. Closing releases the Rapier world, WebGL objects, observers, event handlers, XR session, timers and audio resources.

## Physics and rendering

Rapier advances at 120 Hz with a dynamic sphere, floor strips, real gaps, solid barriers, short collision sensors, revolute constraints and continuous collision detection. Curved rails constrain the sphere to a tangent arc. Launch and spring impulses are designed for this grid. The trajectory, height and order of actual contacts determine the result. The reference solutions feed hints and tests only.

Three.js renders the 3D table. Software WebGL caches the stationary model and projects the rolling ball from its simulated pose. A Canvas 2D view uses the same simulation when WebGL is unavailable or lost. The bell, indicators and materials use procedural art. See [illustration prompts, music and licenses](ASSETS.md).

## Build and verification

Use Node 24 from this repository.

```sh
npm ci --workspaces=false
npm run typecheck
npm test
npm run build
```

The production bundle is `dist/index.mjs` with `dist/index.css` and `dist/assets/`. For a stand-alone preview run `node build.mjs --demo`, serve this directory over localhost and visit `dist/`. Named Files require the WebOS host. Open `tests/resize.html` after building to exercise the real board through repeated tiling and rotation.

Automated coverage includes every untouched board failing, a three-star path through each puzzle, all 20 exact checkpoint replays, invalid saves, editing and input targets. Chromium testing included the complete campaign, 4K, emulated phone touch, the guest Files picker, audio mute and close, and controller selection in emulated VR and AR. Physical phones, headset hardware, thermals and signed-in cross-device syncing remain unverified.

> Original design reference from 2026-10-30. This describes intended behavior, not current implementation or qualification. The current app README is authoritative for status. Pseudocode and template JSON here are documentation, not build entries.

# Kinetic Relay

**Rube-Goldberg mechanism puzzle · Three.js + Rapier · single-player · phone required · immersive XR required**

> Planned design, not implemented or browser-tested. `index.pseudo.mjs` is an explanatory entry point, not a playable game.

## Experience

Arrange a few levers, hinged gates and marbles so one initial push rings a bell.

## What this demonstrates

- Revolute joints and constraints
- Sensors and event sequencing
- Mechanism inspection and rewind-by-reset

## Rules and complete loop

- Arrange a limited kit while paused; no script editing. One launch impulse begins a trial.
- Ring the bell after required checkpoints in order. The bell is a physical sensor plus objective state, not a Rive event.
- Retry recreates the authored initial state. Mechanism construction and trial state are explicitly distinct.

## Bounded polished release

Eight puzzles; lever, seesaw, hinged door, pendulum and domino pieces; bounded free-build.

- Joint axes visible in edit mode
- One-step inspection without replaying audio bursts
- Clear failed-checkpoint explanation

No multiplayer, accounts, server simulation or generic editor is required. Start, rules/help, play/activity, pause, outcome/goal feedback and retry must all be complete. Settings include volume/mute, reduced motion, contrast and game-specific options where meaningful. State changes occur in the game model; animations illustrate them.

## Rive inside this app

Animated bell housing and checkpoint panel, reacting to real sensor outcomes. The requested asset is `relay-bell.riv`; it is **not included**. See [RIVE.md](RIVE.md) for the authoring/integration contract. A placeholder or unrelated animated logo does not satisfy this requirement.

## Save behavior

Build definitions are portable project data; active-trial snapshot is same-build only. See [SAVE.md](SAVE.md). Loading starts paused; resume is explicit. Entering/exiting XR preserves the live current state even when exported saves are checkpoints.

## Build sequence

Implement the rule loop in [gameplay.pseudo.txt](gameplay.pseudo.txt); bind the exact app lifecycle from [index.pseudo.mjs](index.pseudo.mjs); complete [CONTROLS.md](CONTROLS.md); author/integrate [RIVE.md](RIVE.md); then satisfy [ACCEPTANCE.md](ACCEPTANCE.md). The full XR flow and game-specific presentation are in [XR.md](XR.md).

Target wave: **3**. Integrator first reads [AGENTS.md](../../../../../docs/games/design-reference/ORIGINAL-INSTRUCTIONS.md); do not guess host APIs from symbolic helper names.

Use original/licensed artwork and audio. Keep the scope small enough to polish; expand content only after the release gates pass.

> Original design reference from 2026-10-30. This describes intended behavior, not current implementation or qualification. The current app README is authoritative for status. Pseudocode and template JSON here are documentation, not build entries.

# Acceptance — Kinetic Relay

**All runtime cases are NOT RUN.** This file is a plan; document checks are not gameplay evidence.

Apply all C01–C24 in [common acceptance](../../../../../docs/games/design-reference/ACCEPTANCE-COMMON.md). Also apply X01–X16 on the actual Galaxy XR.

## Game-specific cases

| ID | Experiment / invariant | Status |
|---|---|---|
| kinetic-relay-G01 | Invalid joint connection cannot leave a half-created joint. | not_run |
| kinetic-relay-G02 | Launch applies only one impulse. | not_run |
| kinetic-relay-G03 | Bell requires ordered checkpoints. | not_run |
| kinetic-relay-G04 | Reset removes all old constraints. | not_run |
| kinetic-relay-G05 | Save/load maps stable ids to restored joint handles. | not_run |
| kinetic-relay-G06 | Desktop and XR actions produce equivalent mechanism definitions. | not_run |

## Release evidence

Record rules/content and dependency versions, actual asset names/hashes, desktop browser, real phone and (where required) Galaxy XR build, commands/logs, complete-playthrough result, save restoration result, multiwindow/late-disposal behavior, frame timing and unresolved defects. Exercise actual Rive properties and texture input rather than substituting an HTML mock.

A pure rules unit test, a visual smoke test and a hardware XR test are different evidence. Preserve that distinction. All promised features must be demonstrated or explicitly left incomplete; do not relabel a generic engine scene as the finished game.

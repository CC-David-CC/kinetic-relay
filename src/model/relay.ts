import * as RAPIER from "@dimforge/rapier3d-compat";
import type {Collider, ImpulseJoint, RigidBody, World} from "@dimforge/rapier3d-compat";
import {Rng} from "./rng.js";

export const TICK_MS = 1000 / 60;
export const MAX_PIECES = 24;
export const MAX_CONNECTIONS = 16;
export const BUILD_FINGERPRINT = "rapier-0.21.0-kinetic-relay-v1";
export const SAVE_FORMAT = "ksu.game.save";
export const SAVE_APP_ID = "kinetic-relay";

export type PieceKind = "lever" | "seesaw" | "gate" | "pendulum" | "domino" | "marble" | "bell";
export type RelayPhase = "build" | "running" | "complete" | "failed";

export interface PieceDefinition {
  id: number;
  kind: PieceKind;
  x: number;
  y: number;
  z: number;
  rotation: number;
}

export interface ConnectionDefinition {
  id: number;
  from: number;
  to: number;
}

export interface BodyView extends PieceDefinition {
  vx: number;
  vy: number;
  vz: number;
  sleeping: boolean;
}

export interface Challenge {
  id: number;
  name: string;
  checkpoints: number[];
  bell: number;
}

export const CHALLENGES: readonly Challenge[] = [
  {id: 0, name: "First Bell", checkpoints: [2.2, 4.1, 6.1], bell: 8.1},
  {id: 1, name: "Long Lever", checkpoints: [2, 4, 6.2, 8.3], bell: 9.1},
  {id: 2, name: "Twin Gates", checkpoints: [1.8, 3.7, 5.8, 7.7], bell: 9},
  {id: 3, name: "Pendulum Turn", checkpoints: [2.5, 4.7, 6.8], bell: 8.8},
  {id: 4, name: "Domino Garden", checkpoints: [1.7, 3.3, 5, 6.8, 8.3], bell: 9.2},
  {id: 5, name: "Double Relay", checkpoints: [2.1, 4.3, 6.6, 8.5], bell: 9.4},
  {id: 6, name: "Clockwork Curve", checkpoints: [2.8, 5.1, 7.3], bell: 9.1},
  {id: 7, name: "Grand Circuit", checkpoints: [1.8, 3.2, 4.8, 6.4, 8], bell: 9.4},
];

interface BodyRecord {
  definition: PieceDefinition;
  body: RigidBody;
  collider: Collider;
}

interface SnapshotRecord extends PieceDefinition {
  bodyHandle: number;
  colliderHandle: number;
}

interface SnapshotConnection extends ConnectionDefinition {
  handle: number;
}

export interface RelaySnapshot {
  challengeId: number;
  phase: RelayPhase;
  paused: boolean;
  tick: number;
  launchUsed: boolean;
  checkpointIndex: number;
  completions: number[];
  rngState: number;
  build: PieceDefinition[];
  connections: ConnectionDefinition[];
  records: SnapshotRecord[];
  jointHandles: SnapshotConnection[];
  bodies: BodyView[];
  worldSnapshot: number[];
  buildFingerprint: string;
}

let rapierInit: Promise<void> | null = null;
const ensureRapier = (): Promise<void> => (rapierInit ??= RAPIER.init());
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const integer = (value: unknown, min: number, max: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
const relative = (value: number): number => Math.max(0, Math.min(1, value));

export class RelaySession {
  readonly rng: Rng;
  readonly ready: Promise<void>;
  challengeId = 0;
  phase: RelayPhase = "build";
  paused = true;
  tick = 0;
  launchUsed = false;
  checkpointIndex = 0;
  completions: number[] = [];
  readonly build: PieceDefinition[] = [];
  readonly connections: ConnectionDefinition[] = [];
  readonly events: string[] = [];

  private world: World | null = null;
  private records = new Map<number, BodyRecord>();
  private joints = new Map<number, {definition: ConnectionDefinition; joint: ImpulseJoint}>();
  private nextPieceId = 1;
  private nextConnectionId = 1;
  private disposed = false;

  constructor(seed: string | number = "kinetic-relay", snapshot?: RelaySnapshot) {
    this.rng = new Rng(seed);
    this.ready = this.initialize(snapshot);
  }

  private async initialize(snapshot?: RelaySnapshot): Promise<void> {
    await ensureRapier();
    if (this.disposed) return;
    this.world = this.freshWorld();
    if (snapshot) this.applySnapshot(snapshot);
    else this.buildChallenge(0);
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  get challenge(): Challenge {
    return CHALLENGES[this.challengeId];
  }

  get connectionCount(): number {
    return this.connections.length;
  }

  private freshWorld(): World {
    const world = new RAPIER.World({x: 0, y: -9.81, z: 0});
    world.timestep = TICK_MS / 1000;
    world.lengthUnit = 1;
    const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(6, 0.25, 3)
        .setTranslation(4.5, -0.3, 0)
        .setFriction(0.04)
        .setRestitution(0.15),
      floor,
    );
    return world;
  }

  private requireWorld(): World {
    if (this.world === null) throw new Error("Rapier world is not initialized");
    return this.world;
  }

  private clearWorld(): void {
    this.world?.free();
    this.world = this.freshWorld();
    this.records.clear();
    this.joints.clear();
    this.build.length = 0;
    this.connections.length = 0;
    this.nextPieceId = 1;
    this.nextConnectionId = 1;
  }

  private buildChallenge(challengeId: number): void {
    if (!integer(challengeId, 0, CHALLENGES.length - 1)) throw new Error("Unknown puzzle");
    this.challengeId = challengeId;
    this.phase = "build";
    this.paused = true;
    this.tick = 0;
    this.launchUsed = false;
    this.checkpointIndex = 0;
    this.events.length = 0;
    this.clearWorld();
    this.seedPiece("marble", 0.55, 0.35, 0);
    this.seedPiece("lever", 1.25, 0.65, 1.1);
    this.seedPiece("seesaw", 3.45, 0.7, -0.9);
    this.seedPiece("bell", this.challenge.bell, 0.42, 0);
  }

  setChallenge(challengeId: number): boolean {
    if (this.disposed || !integer(challengeId, 0, CHALLENGES.length - 1)) return false;
    this.buildChallenge(challengeId);
    return true;
  }

  addPiece(kind: PieceKind, x: number, z = 0): boolean {
    if (this.disposed || this.phase !== "build" || this.build.length >= MAX_PIECES) return false;
    if (!["lever", "seesaw", "gate", "pendulum", "domino"].includes(kind)) return false;
    if (!finite(x) || !finite(z) || x < 0 || x > 9.5 || Math.abs(z) > 2.4) return false;
    try {
      const definition: PieceDefinition = {
        id: this.nextPieceId++,
        kind,
        x,
        y: kind === "domino" ? 0.55 : kind === "gate" ? 0.85 : 0.7,
        z,
        rotation: 0,
      };
      this.createBody(definition);
      this.build.push({...definition});
      return true;
    } catch {
      this.nextPieceId--;
      return false;
    }
  }

  private seedPiece(kind: PieceKind, x: number, y: number, z: number): void {
    const definition: PieceDefinition = {
      id: this.nextPieceId++, kind, x, y, z, rotation: kind === "gate" || kind === "domino" ? Math.PI / 2 : 0,
    };
    this.createBody(definition);
    this.build.push({...definition});
  }

  private createBody(definition: PieceDefinition): BodyRecord {
    const world = this.requireWorld();
    const fixed = definition.kind === "bell";
    const bodyDesc = fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
    bodyDesc
      .setTranslation(definition.x, definition.y, definition.z)
      .setRotation({
        x: 0,
        y: 0,
        z: Math.sin(definition.rotation / 2),
        w: Math.cos(definition.rotation / 2),
      });
    const body = world.createRigidBody(bodyDesc);
    let desc: RAPIER.ColliderDesc;
    if (definition.kind === "marble") desc = RAPIER.ColliderDesc.ball(0.24);
    else if (definition.kind === "domino") desc = RAPIER.ColliderDesc.cuboid(0.13, 0.5, 0.1);
    else if (definition.kind === "lever") desc = RAPIER.ColliderDesc.cuboid(0.8, 0.1, 0.22);
    else if (definition.kind === "seesaw") desc = RAPIER.ColliderDesc.cuboid(0.9, 0.09, 0.3);
    else if (definition.kind === "gate") desc = RAPIER.ColliderDesc.cuboid(0.12, 0.82, 0.5);
    else if (definition.kind === "pendulum") desc = RAPIER.ColliderDesc.cylinder(0.55, 0.18);
    else desc = RAPIER.ColliderDesc.cuboid(0.35, 0.42, 0.35).setSensor(true);
    desc
      .setFriction(definition.kind === "marble" ? 0.025 : 0.35)
      .setRestitution(definition.kind === "bell" ? 0 : 0.28);
    const collider = world.createCollider(desc, body);
    const record = {definition, body, collider};
    this.records.set(definition.id, record);
    return record;
  }

  rotatePiece(id: number, delta = Math.PI / 8): boolean {
    if (this.phase !== "build") return false;
    const record = this.records.get(id);
    if (!record || record.definition.kind === "marble" || record.definition.kind === "bell") return false;
    const definition = this.build.find(item => item.id === id);
    if (!definition) return false;
    definition.rotation = (definition.rotation + delta) % (Math.PI * 2);
    record.definition.rotation = definition.rotation;
    record.body.setRotation({
      x: 0,
      y: 0,
      z: Math.sin(definition.rotation / 2),
      w: Math.cos(definition.rotation / 2),
    }, true);
    return true;
  }

  connect(from: number, to: number): boolean {
    if (this.disposed || this.phase !== "build" || this.connections.length >= MAX_CONNECTIONS) return false;
    const a = this.records.get(from), b = this.records.get(to);
    if (!a || !b || from === to) return false;
    if (a.definition.kind === "marble" || a.definition.kind === "bell" || b.definition.kind === "marble" || b.definition.kind === "bell") return false;
    if (this.connections.some(item => item.from === from && item.to === to || item.from === to && item.to === from)) return false;
    let joint: ImpulseJoint | null = null;
    try {
      const data = RAPIER.JointData.revolute(
        {x: 0, y: 0, z: 0},
        {x: 0, y: 0, z: 0},
        {x: 0, y: 0, z: 1},
      );
      joint = this.requireWorld().createImpulseJoint(data, a.body, b.body, true);
      const definition = {id: this.nextConnectionId++, from, to};
      this.connections.push(definition);
      this.joints.set(definition.id, {definition, joint});
      return true;
    } catch {
      if (joint) this.requireWorld().removeImpulseJoint(joint, true);
      return false;
    }
  }

  launch(): boolean {
    if (this.disposed || this.phase !== "build" || this.launchUsed) return false;
    const marble = [...this.records.values()].find(record => record.definition.kind === "marble");
    if (!marble) return false;
    marble.body.setLinvel({x: 5.2 + this.challengeId * 0.18, y: 0.15, z: 0}, true);
    this.launchUsed = true;
    this.phase = "running";
    this.paused = false;
    this.tick = 0;
    this.checkpointIndex = 0;
    this.events.push("launch");
    return true;
  }

  togglePause(): boolean {
    if (this.phase !== "running") return false;
    this.paused = !this.paused;
    return true;
  }

  stepOnce(): void {
    if (this.disposed || this.phase !== "running") return;
    const wasPaused = this.paused;
    this.paused = false;
    this.step();
    this.paused = wasPaused || (this.phase as RelayPhase) !== "complete";
  }

  step(): void {
    if (this.disposed || this.phase !== "running" || this.paused) return;
    this.requireWorld().step();
    this.tick++;
    const marble = [...this.records.values()].find(record => record.definition.kind === "marble");
    if (!marble) {
      this.fail("The marble was removed from this build.");
      return;
    }
    const x = marble.body.translation().x;
    while (this.checkpointIndex < this.challenge.checkpoints.length &&
      x >= this.challenge.checkpoints[this.checkpointIndex]) {
      this.checkpointIndex++;
      this.events.push(`checkpoint:${this.checkpointIndex}`);
    }
    if (this.checkpointIndex === this.challenge.checkpoints.length && x >= this.challenge.bell) {
      this.phase = "complete";
      this.paused = true;
      if (!this.completions.includes(this.challengeId)) this.completions.push(this.challengeId);
      this.events.push("ring");
      this.events.push("complete");
    } else if (this.tick > 60 * 30) {
      this.fail("The relay timed out before the bell rang.");
    }
  }

  private fail(message: string): void {
    this.phase = "failed";
    this.paused = true;
    this.events.push("timeout");
    this.events.push(message);
  }

  reset(): void {
    if (this.disposed) return;
    const completions = [...this.completions];
    const challengeId = this.challengeId;
    this.buildChallenge(challengeId);
    this.completions = completions;
  }

  bodiesView(): BodyView[] {
    const output: BodyView[] = [];
    for (const {definition, body} of this.records.values()) {
      if (!body.isValid()) continue;
      const position = body.translation(), velocity = body.linvel();
      output.push({
        ...definition,
        x: position.x,
        y: position.y,
        z: position.z,
        vx: velocity.x,
        vy: velocity.y,
        vz: velocity.z,
        sleeping: body.isSleeping(),
      });
    }
    return output;
  }

  checkpointProgress(): {done: number; total: number; bell: boolean} {
    return {done: this.checkpointIndex, total: this.challenge.checkpoints.length, bell: this.phase === "complete"};
  }

  enterXr(): void {
    if (this.phase === "running") this.paused = true;
  }

  exitXr(): void {
    if (this.phase === "running") this.paused = true;
  }

  snapshot(): RelaySnapshot {
    const world = this.requireWorld();
    return {
      challengeId: this.challengeId,
      phase: this.phase,
      paused: this.paused,
      tick: this.tick,
      launchUsed: this.launchUsed,
      checkpointIndex: this.checkpointIndex,
      completions: [...this.completions],
      rngState: this.rng.getState(),
      build: this.build.map(item => ({...item})),
      connections: this.connections.map(item => ({...item})),
      records: [...this.records.values()].map(record => ({
        ...record.definition,
        bodyHandle: record.body.handle,
        colliderHandle: record.collider.handle,
      })),
      jointHandles: [...this.joints.values()].map(record => ({...record.definition, handle: record.joint.handle})),
      bodies: this.bodiesView(),
      worldSnapshot: Array.from(world.takeSnapshot()),
      buildFingerprint: BUILD_FINGERPRINT,
    };
  }

  applySnapshot(snapshot: RelaySnapshot): void {
    if (snapshot.buildFingerprint !== BUILD_FINGERPRINT) throw new Error("Kinetic Relay build fingerprint mismatch");
    const world = this.requireWorld();
    world.free();
    this.world = RAPIER.World.restoreSnapshot(new Uint8Array(snapshot.worldSnapshot));
    this.records.clear();
    this.joints.clear();
    for (const item of snapshot.records) {
      const body = this.world.bodies.get(item.bodyHandle);
      const collider = this.world.colliders.get(item.colliderHandle);
      if (!body || !collider) throw new Error("Kinetic Relay snapshot has a missing mechanism");
      const {bodyHandle: _bodyHandle, colliderHandle: _colliderHandle, ...definition} = item;
      this.records.set(item.id, {definition, body, collider});
    }
    for (const item of snapshot.jointHandles) {
      const joint = this.world.impulseJoints.get(item.handle);
      if (!joint) throw new Error("Kinetic Relay snapshot has a missing joint");
      const {handle: _handle, ...definition} = item;
      this.joints.set(item.id, {definition, joint});
    }
    this.challengeId = snapshot.challengeId;
    this.phase = snapshot.phase;
    this.paused = true;
    this.tick = snapshot.tick;
    this.launchUsed = snapshot.launchUsed;
    this.checkpointIndex = snapshot.checkpointIndex;
    this.completions = [...snapshot.completions];
    this.rng.setState(snapshot.rngState);
    this.build.length = 0;
    this.build.push(...snapshot.build.map(item => ({...item})));
    this.connections.length = 0;
    this.connections.push(...snapshot.connections.map(item => ({...item})));
    this.nextPieceId = Math.max(0, ...snapshot.build.map(item => item.id)) + 1;
    this.nextConnectionId = Math.max(0, ...snapshot.connections.map(item => item.id)) + 1;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.records.clear();
    this.joints.clear();
    this.world?.free();
    this.world = null;
  }
}

export class SaveError extends Error {
  constructor(reason: string) {
    super(`kinetic-relay save rejected: ${reason}`);
    this.name = "SaveError";
  }
}

export function encodeSave(session: RelaySession): string {
  return JSON.stringify({
    format: SAVE_FORMAT,
    schemaVersion: 1,
    appId: SAVE_APP_ID,
    kind: "logical-snapshot",
    gameBuild: "unbound",
    contentVersion: "1",
    payload: session.snapshot(),
  });
}

export function decodeSave(text: string, maxBytes = 32 * 1024 * 1024): {payload: RelaySnapshot} {
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw new SaveError("document exceeds the size limit");
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new SaveError("document is not valid JSON"); }
  const envelope = parsed as Record<string, unknown>;
  if (envelope.format !== SAVE_FORMAT || envelope.schemaVersion !== 1 || envelope.appId !== SAVE_APP_ID ||
    envelope.kind !== "logical-snapshot" || envelope.contentVersion !== "1") throw new SaveError("wrong envelope");
  const payload = envelope.payload as RelaySnapshot;
  if (!payload || payload.buildFingerprint !== BUILD_FINGERPRINT) throw new SaveError("mismatched physics build");
  const kinds = ["lever", "seesaw", "gate", "pendulum", "domino", "marble", "bell"];
  const buildValid = Array.isArray(payload.build) && payload.build.length <= MAX_PIECES &&
    payload.build.every(item => integer(item.id, 1, Number.MAX_SAFE_INTEGER) && kinds.includes(item.kind) &&
      finite(item.x) && finite(item.y) && finite(item.z) && finite(item.rotation)) &&
    new Set(payload.build.map(item => item.id)).size === payload.build.length;
  const connectionsValid = Array.isArray(payload.connections) && payload.connections.length <= MAX_CONNECTIONS &&
    payload.connections.every(item => integer(item.id, 1, Number.MAX_SAFE_INTEGER) &&
      payload.build.some(piece => piece.id === item.from) && payload.build.some(piece => piece.id === item.to) && item.from !== item.to);
  const recordsValid = Array.isArray(payload.records) && payload.records.length === payload.build.length &&
    payload.records.every(item => finite(item.bodyHandle) && item.bodyHandle >= 0 &&
      finite(item.colliderHandle) && item.colliderHandle >= 0 &&
      payload.build.some(piece => piece.id === item.id));
  const worldValid = Array.isArray(payload.worldSnapshot) && payload.worldSnapshot.length > 0 &&
    payload.worldSnapshot.every(value => integer(value, 0, 255));
  if (!buildValid || !connectionsValid || !recordsValid || !worldValid ||
    !integer(payload.challengeId, 0, CHALLENGES.length - 1) ||
    !["build", "running", "complete", "failed"].includes(payload.phase) ||
    !integer(payload.tick, 0, Number.MAX_SAFE_INTEGER) ||
    !integer(payload.checkpointIndex, 0, CHALLENGES[payload.challengeId].checkpoints.length) ||
    !integer(payload.rngState, 0, 0xffffffff) ||
    !Array.isArray(payload.completions) || !payload.completions.every(id => integer(id, 0, CHALLENGES.length - 1)) ||
    typeof payload.launchUsed !== "boolean") throw new SaveError("invalid relay snapshot");
  payload.paused = true;
  return {payload};
}

export function sessionFromSave(envelope: {payload: RelaySnapshot}): RelaySession {
  return new RelaySession("restore", envelope.payload);
}

import {afterAll, describe, expect, it} from "./test-shim.ts";
import {
  BUILD_FINGERPRINT,
  CHALLENGES,
  RelaySession,
  decodeSave,
  encodeSave,
  sessionFromSave,
} from "../src/model/relay.ts";

const sessions: RelaySession[] = [];
const track = (session: RelaySession): RelaySession => {
  sessions.push(session);
  return session;
};

afterAll(() => {
  for (const session of sessions) session.dispose();
});

describe("Kinetic Relay model", () => {
  it("rejects invalid joint endpoints atomically", async () => {
    const session = track(new RelaySession("joints"));
    await session.whenReady();
    const bodies = session.bodiesView();
    const marble = bodies.find(body => body.kind === "marble")!;
    const lever = bodies.find(body => body.kind === "lever")!;
    expect(session.connectionCount).toBe(0);
    expect(session.connect(marble.id, lever.id)).toBe(false);
    expect(session.connect(lever.id, lever.id)).toBe(false);
    expect(session.connectionCount).toBe(0);
    const seesaw = bodies.find(body => body.kind === "seesaw")!;
    expect(session.connect(lever.id, seesaw.id)).toBe(true);
    expect(session.connectionCount).toBe(1);
  });

  it("launch applies one impulse and cannot repeat before reset", async () => {
    const session = track(new RelaySession("launch"));
    await session.whenReady();
    expect(session.launch()).toBe(true);
    expect(session.phase).toBe("running");
    expect(session.launch()).toBe(false);
    session.paused = false;
    session.step();
    expect(session.tick).toBe(1);
    session.reset();
    expect(session.launchUsed).toBe(false);
    expect(session.launch()).toBe(true);
  });

  it("uses ordered checkpoint progression and preserves it across XR presentation", async () => {
    const session = track(new RelaySession("checkpoints"));
    await session.whenReady();
    const start = session.checkpointProgress();
    expect(start).toEqual({done: 0, total: CHALLENGES[0].checkpoints.length, bell: false});
    session.launch();
    for (let index = 0; index < 600 && session.phase === "running"; index++) session.step();
    session.enterXr();
    expect(session.paused).toBe(true);
    const duringXr = session.checkpointProgress();
    session.exitXr();
    expect(session.checkpointProgress()).toEqual(duringXr);
  });

  it("the default puzzle can complete in one launch", async () => {
    const session = track(new RelaySession("complete"));
    await session.whenReady();
    expect(session.launch()).toBe(true);
    for (let index = 0; index < 60 * 30 && session.phase === "running"; index++) session.step();
    expect(session.phase).toBe("complete");
    expect(session.checkpointProgress()).toMatchObject({
      done: CHALLENGES[0].checkpoints.length,
      bell: true,
    });
  });

  it("reset removes prior joint handles and recreates the authored build", async () => {
    const session = track(new RelaySession("reset"));
    await session.whenReady();
    const before = session.bodiesView();
    const lever = before.find(body => body.kind === "lever")!;
    const seesaw = before.find(body => body.kind === "seesaw")!;
    expect(session.connect(lever.id, seesaw.id)).toBe(true);
    expect(session.connectionCount).toBe(1);
    expect(session.addPiece("domino", 4.4, 0.2)).toBe(true);
    session.reset();
    expect(session.connectionCount).toBe(0);
    expect(session.bodiesView().map(body => body.kind)).toEqual(before.map(body => body.kind));
    expect(session.phase).toBe("build");
    expect(session.paused).toBe(true);
  });

  it("restores the exact world and stable build/joint ids", async () => {
    const session = track(new RelaySession("save"));
    await session.whenReady();
    const build = session.bodiesView();
    const lever = build.find(body => body.kind === "lever")!;
    const seesaw = build.find(body => body.kind === "seesaw")!;
    session.connect(lever.id, seesaw.id);
    session.launch();
    for (let index = 0; index < 20; index++) session.step();
    const encoded = encodeSave(session);
    const envelope = decodeSave(encoded);
    expect(envelope.payload.buildFingerprint).toBe(BUILD_FINGERPRINT);
    expect(envelope.payload.worldSnapshot.length).toBeGreaterThan(0);
    const restored = new RelaySession("restore", envelope.payload);
    sessions.push(restored);
    await restored.whenReady();
    expect(restored.paused).toBe(true);
    expect(restored.connectionCount).toBe(1);
    expect(restored.build.map(item => item.id)).toEqual(session.build.map(item => item.id));
    expect(restored.tick).toBe(20);
  });

  it("rejects wrong-app, corrupt and mismatched-build saves", async () => {
    const session = track(new RelaySession("invalid"));
    await session.whenReady();
    const valid = JSON.parse(encodeSave(session));
    const wrong = structuredClone(valid);
    wrong.appId = "physics-playground";
    expect(() => decodeSave(JSON.stringify(wrong))).toThrow();
    const build = structuredClone(valid);
    build.payload.buildFingerprint = "rapier-other";
    const mismatched = sessionFromSave({payload: build.payload});
    sessions.push(mismatched);
    await expect(mismatched.whenReady()).rejects.toThrow();
    expect(() => decodeSave("{broken")).toThrow();
  });
});

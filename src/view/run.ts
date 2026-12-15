import {bindGameWorkspace} from "./game-workspace.js";
import * as THREE from "three";
import {SynthAudio} from "../audio/synth.js";
import {
  CHALLENGES,
  RelaySession,
  TICK_MS,
  decodeSave,
  encodeSave,
  type BodyView,
  type PieceKind,
  type RelaySnapshot,
} from "../model/relay.js";

interface FileContext {
  owner: string;
  storage?: string;
  valid(): boolean;
  path(value: string): string;
  name(value: string): string;
  files: {
    temporary?: boolean;
    read(path: string): Promise<{data: Uint8Array; version: string; status: string}>;
    write(path: string, data: Uint8Array, version?: string | null): Promise<{version: string; status: string}>;
    stat?(path: string): Promise<{version: string; status: string}>;
    subscribe?(callback: () => void): () => void;
  };
}

interface Host {
  session?(): unknown;
  signal: AbortSignal;
  w: {
    title?: string;
    ownerSub?: string;
    launchContext?: {version: 1; storage: "mirror"; path: string; owner: string};
    kineticRelay?: {dirty: boolean};
  };
  ui: {
    make(tag: string, className?: string, text?: string): HTMLElement;
    textButton(label: string, action: () => void): HTMLButtonElement;
    appInput(label: string, value?: string): HTMLInputElement;
    confirm?(
      message: string,
      options?: {
        title?: string;
        confirmLabel?: string;
        cancelLabel?: string;
        danger?: boolean;
        signal?: AbortSignal;
      },
    ): Promise<boolean>;
  };
  storage: {
    signedInSubject(): string | null;
    workspaceOwner?(): string | null;
    workspaceMirrorContext?(): Promise<FileContext>;
    mirrorFileContext(): Promise<FileContext>;
    pickFile(options: {extensions: string[]; signal?: AbortSignal}): Promise<string | null>;
    pickFolder(options?: {signal?: AbortSignal}): Promise<string | null>;
  };
}

export interface ViewHandle {
  element: HTMLElement;
  dispose(): void;
}

const PIECE_LABELS: Record<PieceKind, string> = {
  lever: "lever",
  seesaw: "seesaw",
  gate: "hinged gate",
  pendulum: "pendulum",
  domino: "domino",
  marble: "marble",
  bell: "bell",
};

const PIECE_COLORS: Record<PieceKind, number> = {
  lever: 0xd39b66,
  seesaw: 0x75a9c8,
  gate: 0xb97765,
  pendulum: 0xd5c06b,
  domino: 0xe4e0d4,
  marble: 0x78c6d6,
  bell: 0xe1b93f,
};

export async function startView(host: Host, signal: AbortSignal): Promise<ViewHandle> {
  const {ui, w} = host;
  const {make, textButton, appInput} = ui;
  const gameFiles = bindGameWorkspace(host, signal);
  if (!gameFiles.valid()) throw new Error("The workspace changed. Reopen this game.");
  const owner = gameFiles.owner;
  w.kineticRelay ??= {dirty: false};
  w.ownerSub = owner;

  const element = make("section", "relay-view");
  const toolbar = make("div", "relay-toolbar");
  const actions = make("div", "relay-actions");
  const layout = make("div", "relay-layout");
  const stage = make("div", "relay-stage");
  const side = make("div", "relay-side");
  const info = make("div", "relay-panel relay-info");
  const infoTextNode = make("span", "");
  const checkpointPanel = make("div", "relay-panel");
  const checkpointList = make("div", "relay-checkpoints");
  const rive = make("div", "relay-panel relay-rive");
  const notice = make("p", "relay-notice");
  const status = make("div", "app-status");
  notice.hidden = true;
  notice.setAttribute("role", "status");
  status.setAttribute("role", "status");
  rive.innerHTML = "<strong>Reach the bell</strong><span>Launch the marble through the numbered checkpoints in order.</span>";

  const challenge = document.createElement("select");
  challenge.setAttribute("aria-label", "Puzzle");
  for (const item of CHALLENGES) challenge.append(new Option(`${item.id + 1}. ${item.name}`, String(item.id)));
  const piece = document.createElement("select");
  piece.setAttribute("aria-label", "Mechanism type");
  for (const kind of ["lever", "seesaw", "gate", "pendulum", "domino"] as PieceKind[]) {
    piece.append(new Option(PIECE_LABELS[kind], kind));
  }
  const launchButton = textButton("Launch marble", () => launch());
  const pauseButton = textButton("Pause", () => togglePause());
  const stepButton = textButton("Step", () => stepOnce());
  const resetButton = textButton("Reset puzzle", () => void reset());
  const addButton = textButton("Add mechanism", () => addMechanism());
  const rotateButton = textButton("Rotate selected", () => rotateSelected());
  const connectButton = textButton("Connect selected", () => connectSelected());
  toolbar.append(challenge, launchButton, pauseButton, stepButton, resetButton);
  actions.append(piece, addButton, rotateButton, connectButton);

  const settings = document.createElement("details");
  settings.className = "relay-settings";
  const settingsSummary = make("summary", "", "Settings");
  const reducedMotionLabel = make("label", "", "Reduced motion ");
  const reducedMotion = document.createElement("input");
  reducedMotion.type = "checkbox";
  reducedMotion.setAttribute("aria-label", "Reduced motion");
  reducedMotionLabel.append(reducedMotion);
  const contrastLabel = make("label", "", "High contrast ");
  const contrast = document.createElement("input");
  contrast.type = "checkbox";
  contrast.setAttribute("aria-label", "High contrast");
  contrastLabel.append(contrast);
  const soundLabel = make("label", "", "Sound effects ");
  const sound = document.createElement("input");
  sound.type = "checkbox";
  sound.setAttribute("aria-label", "Sound effects");
  soundLabel.append(sound);
  const volume = document.createElement("input");
  volume.type = "range";
  volume.min = "0";
  volume.max = "100";
  volume.value = "30";
  volume.disabled = true;
  volume.setAttribute("aria-label", "Sound volume");
  settings.append(settingsSummary, reducedMotionLabel, contrastLabel, soundLabel, volume);

  const saveLocation = document.createElement("details");
  saveLocation.className = "relay-save";
  const saveSummary = make("summary", "", "Save location");
  const saveFields = make("div", "relay-save-fields");
  const path = appInput("Kinetic Relay save path", w.launchContext?.path || "/Kinetic Relay.game.json");
  const saveButton = textButton(gameFiles.saveLabel, () => void save());
  const openButton = textButton(gameFiles.openLabel, () => void open());
  saveFields.append(path, textButton("Choose folder", () => void chooseFolder()), saveButton, openButton);
  saveLocation.append(saveSummary, saveFields);
  if (gameFiles.temporary) saveLocation.append(make("p", "", gameFiles.guestHint));

  const help = document.createElement("details");
  help.className = "relay-help";
  help.append(
    make("summary", "", "How to play"),
    make(
      "p",
      "",
      "Build while paused. Tap a mechanism to select it; select two mechanisms and connect them with a pivot. Add and rotate pieces, then launch the marble once. Pass the gates in order and ring the bell. Reset restores the puzzle.",
    ),
  );
  const xrButton = textButton("Checking XR…", () => void toggleXr());
  xrButton.disabled = true;
  info.append(make("strong", "", "Relay status"), infoTextNode);
  checkpointPanel.append(make("strong", "", "Ordered checkpoints"), checkpointList);
  side.append(info, checkpointPanel, rive, settings, help, saveLocation, xrButton);
  layout.append(stage, side);
  element.append(toolbar, actions, layout, notice, status);

  let disposed = false;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let session: RelaySession | null = null;
  let selectedId: number | null = null;
  let previousSelectedId: number | null = null;
  let frameTime = performance.now();
  let accumulator = 0;
  let busy = false;
  let revision = 0;
  let savedPath: string | null = null;
  let savedVersion: string | null = null;
  let unwatch = () => {};
  let watchSerial = 0;
  let watchCheck = 0;
  let xrSession: XRSession | null = null;
  let desktopCameraPosition = new THREE.Vector3(4.6, 7.8, 13);
  const audio = new SynthAudio();
  const meshes = new Map<number, THREE.Object3D>();
  const disposables: Array<{dispose?: () => void; disconnect?: () => void}> = [];
  const valid = () => !disposed && gameFiles.valid();
  const tell = (message: string) => {
    if (valid()) status.textContent = message;
  };
  const mark = () => {
    revision++;
    w.kineticRelay = {dirty: true};
  };
  const setBusy = (value: boolean) => {
    busy = value;
    saveButton.disabled = value;
    openButton.disabled = value;
    launchButton.disabled = value;
    resetButton.disabled = value;
    syncInfo();
  };

  function current(): RelaySession {
    if (session === null) throw new Error("Relay world is not ready.");
    return session;
  }

  function clearWatch() {
    watchSerial++;
    watchCheck++;
    unwatch();
    unwatch = () => {};
    notice.hidden = true;
    notice.textContent = "";
  }

  function watch(context: FileContext, target: string, version: string) {
    clearWatch();
    const serial = watchSerial;
    const check = async () => {
      const id = ++watchCheck;
      if (!valid() || !context.valid() || savedPath !== target || savedVersion !== version) return;
      let warning = "";
      try {
        const file = context.files.stat ? await context.files.stat(target) : await context.files.read(target);
        warning = file.status === "conflict"
          ? "This relay file has conflicting copies. Resolve them in Files."
          : file.version !== version
            ? "The saved relay changed. Your current build remains open; save a copy or reopen it."
            : "";
      } catch {
        warning = "The saved relay is unavailable. Your current build remains open.";
      }
      if (valid() && context.valid() && serial === watchSerial && id === watchCheck) {
        notice.textContent = warning;
        notice.hidden = !warning;
      }
    };
    unwatch = context.files.subscribe?.(check) || (() => {});
    queueMicrotask(check);
  }

  function makePieceMesh(body: BodyView): THREE.Object3D {
    let geometry: THREE.BufferGeometry;
    if (body.kind === "marble") geometry = new THREE.SphereGeometry(0.24, 20, 14);
    else if (body.kind === "pendulum") geometry = new THREE.CylinderGeometry(0.18, 0.18, 1.1, 18);
    else if (body.kind === "bell") geometry = new THREE.CylinderGeometry(0.12, 0.38, 0.72, 20);
    else if (body.kind === "domino") geometry = new THREE.BoxGeometry(0.26, 1, 0.2);
    else if (body.kind === "gate") geometry = new THREE.BoxGeometry(0.24, 1.64, 1);
    else if (body.kind === "lever") geometry = new THREE.BoxGeometry(1.6, 0.2, 0.44);
    else geometry = new THREE.BoxGeometry(1.8, 0.18, 0.6);
    const material = new THREE.MeshStandardMaterial({
      color: PIECE_COLORS[body.kind],
      roughness: body.kind === "marble" ? 0.18 : 0.62,
      metalness: body.kind === "bell" ? 0.55 : 0.08,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.pieceId = body.id;
    mesh.userData.kind = body.kind;
    return mesh;
  }

  function disposeObject(object: THREE.Object3D) {
    scene?.remove(object);
    object.traverse(node => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) material.dispose();
      }
    });
  }

  function rebuildCheckpointMarkers() {
    for (const child of [...(scene?.children || [])]) {
      if (child.userData.checkpointMarker) disposeObject(child);
    }
    if (!scene || !session) return;
    for (const [index, x] of session.challenge.checkpoints.entries()) {
      const geometry = new THREE.TorusGeometry(0.5, 0.055, 8, 24);
      const material = new THREE.MeshBasicMaterial({color: 0x8ee3a5, transparent: true, opacity: 0.75});
      const ring = new THREE.Mesh(geometry, material);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.45, 0);
      ring.userData.checkpointMarker = true;
      ring.userData.checkpointIndex = index;
      scene.add(ring);
    }
    checkpointList.replaceChildren();
    for (let index = 0; index < session.challenge.checkpoints.length; index++) {
      const marker = make("span", "relay-checkpoint", String(index + 1));
      checkpointList.append(marker);
    }
    const bell = make("span", "relay-checkpoint bell", "Bell");
    checkpointList.append(bell);
  }

  function syncMeshes() {
    if (!scene || !session) return;
    const bodies = session.bodiesView();
    const seen = new Set<number>();
    for (const body of bodies) {
      seen.add(body.id);
      let mesh = meshes.get(body.id);
      if (mesh && mesh.userData.kind !== body.kind) {
        disposeObject(mesh);
        meshes.delete(body.id);
        mesh = undefined;
      }
      if (!mesh) {
        mesh = makePieceMesh(body);
        meshes.set(body.id, mesh);
        scene.add(mesh);
      }
      mesh.position.set(body.x, body.y, body.z);
      mesh.quaternion.setFromEuler(new THREE.Euler(0, 0, body.rotation));
      const selected = body.id === selectedId;
      mesh.scale.setScalar(selected ? 1.08 : 1);
    }
    for (const [id, mesh] of meshes) {
      if (!seen.has(id)) {
        disposeObject(mesh);
        meshes.delete(id);
      }
    }
  }

  function syncInfo() {
    if (!session) return;
    syncMeshes();
    const progress = session.checkpointProgress();
    infoTextNode.textContent =
      `${session.phase.toUpperCase()} · ${session.paused ? "Paused" : "Running"} · tick ${session.tick} · ` +
      `${progress.done}/${progress.total} checkpoints · ${session.bodiesView().length} pieces`;
    pauseButton.textContent = session.paused ? "Resume" : "Pause";
    pauseButton.disabled = busy || session.phase !== "running";
    stepButton.disabled = busy || session.phase !== "running";
    launchButton.disabled = session.phase !== "build" || busy;
    challenge.disabled = busy || session.phase === "running";
    piece.disabled = busy;
    addButton.disabled = busy;
    rotateButton.disabled = busy;
    connectButton.disabled = busy;
    const markers = [...checkpointList.children];
    for (let index = 0; index < progress.total; index++) {
      markers[index]?.classList.toggle("done", index < progress.done);
    }
    markers.at(-1)?.classList.toggle("done", progress.bell);
  }

  function launch() {
    if (busy || !valid()) return;
    const live = current();
    if (!live.launch()) {
      tell("Reset the puzzle before launching again.");
      return;
    }
    if (sound.checked) audio.unlock();
    accumulator = 0;
    mark();
    tell("Relay launched. Watch the gates in order.");
    syncInfo();
  }

  function togglePause() {
    if (busy || !valid()) return;
    const live = current();
    if (!live.togglePause()) return;
    accumulator = 0;
    if (!live.paused && sound.checked) audio.unlock();
    mark();
    tell(live.paused ? "Relay paused." : "Relay running.");
    syncInfo();
  }

  function stepOnce() {
    if (busy || !valid()) return;
    const live = current(), before = live.tick;
    live.stepOnce();
    if (live.tick !== before) mark();
    syncInfo();
    tell("Advanced one physics tick.");
  }

  function addMechanism() {
    if (busy || !valid()) return;
    const live = current();
    const kind = piece.value as PieceKind;
    const x = 1.7 + (live.build.filter(item => item.kind !== "marble" && item.kind !== "bell").length % 7) * 0.72;
    if (!live.addPiece(kind, x, 0.35)) {
      tell("That mechanism cannot be placed in the current build.");
      return;
    }
    mark();
    tell(`Added a ${PIECE_LABELS[kind]}.`);
    syncInfo();
  }

  function rotateSelected() {
    if (busy || !valid()) return;
    if (selectedId === null || !current().rotatePiece(selectedId)) {
      tell("Select a mechanism that can be rotated.");
      return;
    }
    mark();
    syncInfo();
  }

  function connectSelected() {
    if (busy || !valid()) return;
    if (selectedId === null || previousSelectedId === null) {
      tell("Select two mechanisms before connecting them.");
      return;
    }
    if (!current().connect(previousSelectedId, selectedId)) {
      tell("Those mechanisms cannot be joined.");
      return;
    }
    mark();
    tell("Pivot joint added.");
    syncInfo();
  }

  async function reset() {
    if (busy) return;
    const live = current();
    const currentSnapshot = encodeSave(live);
    live.paused = true;
    if (w.kineticRelay?.dirty && ui.confirm &&
      !await ui.confirm("Reset this puzzle and discard the current build?", {
        title: "Reset Kinetic Relay",
        confirmLabel: "Reset",
        cancelLabel: "Keep build",
        danger: true,
        signal,
      })) return;
    if (!valid() || current() !== live || encodeSave(live) !== currentSnapshot) {
      tell("The relay changed while confirming. Try again.");
      return;
    }
    clearWatch();
    live.reset();
    if (scene) scene.userData.completeAnnounced = false;
    selectedId = null;
    previousSelectedId = null;
    savedPath = null;
    savedVersion = null;
    delete w.launchContext;
    w.kineticRelay = {dirty: false};
    rebuildCheckpointMarkers();
    syncInfo();
    tell("Original puzzle restored.");
  }

  async function chooseFolder() {
    if (!valid() || busy) return;
    try {
      const folder = await host.storage.pickFolder({signal});
      if (folder === null || !valid()) return;
      const context = await gameFiles.fileContext();
      if (!valid() || !context.valid()) return;
      path.value = context.path(
        (folder === "/" ? "" : folder) + "/" + context.name(path.value.split("/").pop() || "Kinetic Relay.game.json"),
      );
    } catch (error) {
      tell("Could not choose folder: " + (error as Error).message);
    }
  }

  async function save() {
    if (!valid() || busy) return;
    setBusy(true);
    const previousDirty = !!w.kineticRelay?.dirty;
    const atRevision = revision;
    let committed = false;
    w.kineticRelay = {dirty: true};
    try {
      const live = current();
      live.paused = true;
      syncInfo();
      const requested = path.value;
      const data = new TextEncoder().encode(encodeSave(live));
      const context = await gameFiles.fileContext();
      const target = context.path(requested);
      if (!target.toLowerCase().endsWith(".game.json")) throw new Error("Use a .game.json filename.");
      let expected: string | null = null;
      try {
        const old = context.files.stat ? await context.files.stat(target) : await context.files.read(target);
        if (!valid() || !context.valid()) return;
        if (old.status === "conflict") throw new Error("Resolve the file conflict in Files first.");
        if (target === savedPath && savedVersion) {
          if (old.version !== savedVersion) throw new Error("The saved relay changed. Save a copy or reopen it.");
        } else if (ui.confirm && !await ui.confirm("Replace " + target + "?", {
          title: "Replace relay",
          confirmLabel: "Replace",
          cancelLabel: "Cancel",
          danger: true,
          signal,
        })) {
          tell("Save cancelled.");
          return;
        }
        expected = old.version;
      } catch (error) {
        if ((error as Error).message !== "File not found.") throw error;
        if (target === savedPath && savedVersion) throw new Error("The saved relay was removed. Save a copy or reopen it.");
      }
      if (!valid() || !context.valid()) return;
      const result = await context.files.write(target, data, expected);
      if (!valid() || !context.valid()) return;
      savedPath = target;
      savedVersion = result.version;
      if (path.value === requested) path.value = target;
      w.launchContext = {version: 1, storage: "mirror", path: target, owner};
      w.title = target.split("/").pop() + " — Kinetic Relay";
      w.kineticRelay = {dirty: revision !== atRevision};
      committed = true;
      watch(context, target, result.version);
      tell(result.status === "conflict"
        ? "Relay saved locally with a conflict. Resolve it in Files."
        : gameFiles.temporary ? gameFiles.guestSaved : "Relay saved to My files; syncing with the server.");
    } catch (error) {
      tell("Could not save relay: " + (error as Error).message);
    } finally {
      if (!committed && valid() && revision === atRevision) w.kineticRelay = {dirty: previousDirty};
      setBusy(false);
    }
  }

  async function open(selected?: string) {
    if (!valid() || busy) return;
    setBusy(true);
    let replacement: RelaySession | null = null;
    try {
      const live = current();
      live.paused = true;
      const before = encodeSave(live);
      const atRevision = revision;
      syncInfo();
      if (w.kineticRelay?.dirty && ui.confirm &&
        !await ui.confirm("Open a saved relay and discard the current build?", {
          title: "Unsaved relay",
          confirmLabel: "Discard build",
          cancelLabel: "Keep build",
          danger: true,
          signal,
        })) return;
      if (!valid() || current() !== live || revision !== atRevision || encodeSave(live) !== before) {
        throw new Error("The relay changed while confirming.");
      }
      const choice = selected || await host.storage.pickFile({extensions: [".game.json"], signal});
      if (!choice || !valid()) return;
      const context = await gameFiles.fileContext();
      const target = context.path(choice);
      const file = await context.files.read(target);
      if (!valid() || !context.valid()) return;
      if (file.status === "conflict") throw new Error("Resolve the file conflict in Files first.");
      if (file.data.byteLength > 32 * 1024 * 1024) throw new Error("Relay file is too large.");
      const text = new TextDecoder("utf-8", {fatal: true}).decode(file.data);
      const decoded = decodeSave(text);
      replacement = new RelaySession("restore", decoded.payload);
      await replacement.whenReady();
      if (!valid() || !context.valid()) return;
      if (current() !== live || revision !== atRevision) throw new Error("The relay changed while opening.");
      session = replacement;
      replacement = null;
      live.dispose();
      selectedId = null;
      previousSelectedId = null;
      savedPath = target;
      savedVersion = file.version;
      path.value = target;
      challenge.value = String(current().challengeId);
      w.launchContext = {version: 1, storage: "mirror", path: target, owner};
      w.title = target.split("/").pop() + " — Kinetic Relay";
      w.kineticRelay = {dirty: false};
      if (scene) scene.userData.completeAnnounced = false;
      rebuildCheckpointMarkers();
      syncInfo();
      watch(context, target, file.version);
      tell("Relay loaded and paused. Press Resume to continue.");
    } catch (error) {
      tell("Could not open relay: " + (error as Error).message);
    } finally {
      replacement?.dispose();
      setBusy(false);
    }
  }

  function suspend() {
    if (!session || session.paused || signal.aborted) return;
    session.paused = true;
    accumulator = 0;
    syncInfo();
    tell("Relay paused when its window lost attention. Press Resume when ready.");
  }

  async function toggleXr() {
    if (!renderer || disposed) return;
    if (xrSession) {
      await xrSession.end();
      return;
    }
    if (!navigator.xr) {
      tell("Immersive XR is unavailable in this browser.");
      return;
    }
    try {
      const requested = await navigator.xr.requestSession("immersive-vr", {optionalFeatures: ["local-floor"]});
      xrSession = requested;
      current().enterXr();
      requested.addEventListener("end", () => {
        xrSession = null;
        current().exitXr();
        camera?.position.copy(desktopCameraPosition);
        camera?.lookAt(4.5, 0.8, 0);
        syncInfo();
        tell("XR ended. The same relay is paused.");
        xrButton.textContent = "Enter XR";
        xrButton.setAttribute("aria-label", "Enter XR");
      }, {once: true});
      await renderer.xr.setSession(requested);
      xrButton.textContent = "Exit XR";
      xrButton.setAttribute("aria-label", "Exit XR");
      tell("XR active. The same relay is paused until you resume.");
    } catch (error) {
      tell("Could not enter XR: " + (error as Error).message);
    }
  }

  try {
    renderer = new THREE.WebGLRenderer({antialias: true, alpha: false});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.xr.enabled = true;
    stage.append(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x202b2e);
    camera = new THREE.PerspectiveCamera(45, 1, 0.05, 80);
    camera.position.copy(desktopCameraPosition);
    camera.lookAt(4.5, 0.8, 0);
    const hemi = new THREE.HemisphereLight(0xeaf1e2, 0x293335, 1.4);
    const sun = new THREE.DirectionalLight(0xfff3d4, 2.2);
    sun.position.set(3, 10, 5);
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.5, 6),
      new THREE.MeshStandardMaterial({color: 0x5f715c, roughness: 0.75}),
    );
    table.position.set(4.5, -0.55, 0);
    scene.add(hemi, sun, table);
    disposables.push(hemi, sun, table.geometry, table.material as THREE.Material);

    session = new RelaySession(crypto.randomUUID());
    await session.whenReady();
    if (!valid()) throw new Error("Window closed during startup.");
    rebuildCheckpointMarkers();
    syncInfo();

    const resize = () => {
      if (!renderer || !camera || !stage.isConnected) return;
      const width = Math.max(1, stage.clientWidth);
      const height = Math.max(1, stage.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 4)); renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Keep the launch ramp and bell in frame in a narrow desktop tile.
      camera.zoom = Math.min(1, camera.aspect / 1.05);
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    disposables.push(resizeObserver);
    resize();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.7);
    const point = new THREE.Vector3();
    const pick = (event: PointerEvent) => {
      if (busy || !valid() || !renderer || !camera || !session) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1;
      pointer.y = -(event.clientY - rect.top) / rect.height * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects([...meshes.values()], false)[0];
      if (hit) {
        const id = Number(hit.object.userData.pieceId);
        previousSelectedId = selectedId;
        selectedId = id;
        tell("Selected " + PIECE_LABELS[hit.object.userData.kind as PieceKind] + ".");
        syncInfo();
        return;
      }
      if (session.phase === "build" && raycaster.ray.intersectPlane(boardPlane, point)) {
        const kind = piece.value as PieceKind;
        if (session.addPiece(kind, Math.max(0, Math.min(9.5, point.x)), Math.max(-2.4, Math.min(2.4, point.z)))) {
          mark();
          tell(`Placed a ${PIECE_LABELS[kind]}.`);
          syncInfo();
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", pick);

    const visibility = () => {
      if (document.hidden) suspend();
    };
    window.addEventListener("blur", suspend);
    document.addEventListener("visibilitychange", visibility);
    let observedWindow: HTMLElement | null = null;
    const windowObserver = new MutationObserver(() => {
      if (observedWindow &&
        (observedWindow.hidden || !observedWindow.classList.contains("focused") || observedWindow.classList.contains("rolled"))) {
        suspend();
      }
    });
    const observer = new ResizeObserver(() => {
      const target = element.closest<HTMLElement>(".window");
      if (target !== observedWindow) {
        windowObserver.disconnect();
        observedWindow = target;
        if (target) windowObserver.observe(target, {attributes: true, attributeFilter: ["class", "hidden"]});
      }
    });
    observer.observe(element);
    disposables.push(observer);

    challenge.addEventListener("change", () => {
      if (!session || busy) { if (session) challenge.value = String(session.challengeId); return; }
      if (session.setChallenge(Number(challenge.value))) {
        if (scene) scene.userData.completeAnnounced = false;
        selectedId = null;
        previousSelectedId = null;
        rebuildCheckpointMarkers();
        syncInfo();
        mark();
        tell("Puzzle " + (session.challengeId + 1) + ": " + session.challenge.name + ".");
      }
    });
    sound.addEventListener("change", () => {
      volume.disabled = !sound.checked;
      audio.setMuted(!sound.checked);
      if (sound.checked) audio.unlock();
    });
    volume.addEventListener("input", () => audio.setVolume(Number(volume.value) / 100));
    contrast.addEventListener("change", () => {
      if (scene) scene.background = new THREE.Color(contrast.checked ? 0x050708 : 0x202b2e);
    });
    reducedMotion.addEventListener("change", () => {
      tell(reducedMotion.checked ? "Reduced motion enabled." : "Reduced motion disabled.");
    });

    void navigator.xr?.isSessionSupported("immersive-vr")
      .then(supported => {
        if (!valid()) return;
        xrButton.disabled = !supported;
        xrButton.textContent = supported ? "Enter XR" : "XR unavailable";
        xrButton.setAttribute("aria-label", supported ? "Enter XR" : "XR unavailable");
      })
      .catch(() => {
        if (valid()) {
          xrButton.textContent = "XR unavailable";
          xrButton.setAttribute("aria-label", "XR unavailable");
        }
      });

    const tick = (now: number) => {
      if (disposed || !session || !renderer || !scene || !camera) return;
      const delta = Math.min(100, now - frameTime);
      frameTime = now;
      if (!session.paused && session.phase === "running") {
        accumulator += reducedMotion.checked ? Math.min(delta, TICK_MS) : delta;
        let steps = 0;
        while (accumulator >= TICK_MS && steps++ < 8) {
          const completedBefore = session.checkpointProgress().done;
          session.step();
          const progress = session.checkpointProgress();
          if (progress.done > completedBefore) {
            audio.checkpoint();
            tell(`Checkpoint ${progress.done}/${progress.total}.`);
          }
          accumulator -= TICK_MS;
        }
        if (accumulator > TICK_MS * 8) accumulator = 0;
      }
      syncInfo();
      renderer.render(scene, renderer.xr.getSession() ? renderer.xr.getCamera() : camera);
      if (session.phase === "complete" && !scene.userData.completeAnnounced) {
        scene.userData.completeAnnounced = true;
        audio.ring();
        tell("Bell rung. Puzzle complete.");
      }
    };
    renderer.setAnimationLoop(tick);

    if (w.launchContext?.storage === "mirror" && w.launchContext.owner === owner) queueMicrotask(() => void open(w.launchContext?.path));
    else tell("Build the relay while paused, then launch the marble.");

    return {
      element,
      dispose() {
        if (disposed) return;
        disposed = true;
        clearWatch();
        renderer?.setAnimationLoop(null);
        if (xrSession) void xrSession.end().catch(() => {});
        xrSession = null;
        renderer?.domElement.removeEventListener("pointerdown", pick);
        windowObserver.disconnect();
        observer.disconnect();
        resizeObserver.disconnect();
        window.removeEventListener("blur", suspend);
        document.removeEventListener("visibilitychange", visibility);
        for (const mesh of meshes.values()) disposeObject(mesh);
        meshes.clear();
        for (const item of disposables) {
          try { item.dispose?.(); item.disconnect?.(); } catch {}
        }
        const canvas = renderer?.domElement;
        renderer?.dispose();
        renderer = null;
        canvas?.remove();
        session?.dispose();
        session = null;
        audio.dispose();
      },
    };
  } catch (error) {
    tell("Could not start Kinetic Relay: " + (error as Error).message);
    renderer?.dispose();
    session?.dispose();
    return {
      element,
      dispose() {
        if (disposed) return;
        disposed = true;
        renderer?.dispose();
        session?.dispose();
        audio.dispose();
      },
    };
  }
}

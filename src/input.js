// Turns keys, mouse and gamepad into the game's own actions.
const KEYS = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "place", Enter: "place", KeyX: "remove", Backspace: "remove", Delete: "remove", KeyR: "rotate",
  KeyQ: "prev", KeyE: "next", Tab: "factory", KeyF: "factory", Escape: "back",
};
const BUTTONS = { 0: "place", 1: "back", 2: "remove", 3: "factory", 4: "prev", 5: "next", 7: "rotate", 9: "factory", 12: "up", 13: "down", 14: "left", 15: "right" };
const REPEATS = ["up", "down", "left", "right"];

export class Input {
  constructor(game, view, onDevice) {
    this.game = game;
    this.view = view;
    this.onDevice = onDevice;
    this.device = "keys";
    this.down = new Map(); // action -> ticks held
    this.pad = new Set();
    this.mouse = { x: 0, y: 0, held: false };

    addEventListener("keydown", (event) => {
      const action = KEYS[event.code];
      if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      this.use("keys");
      if (!event.repeat) this.press(action);
    });
    addEventListener("keyup", (event) => KEYS[event.code] && this.release(KEYS[event.code]));
    addEventListener("blur", () => {
      for (const action of [...this.down.keys()]) this.release(action);
      this.mouse.held = false;
      this.game.steer(0, 0);
    });
    const surface = view.canvas;
    surface.addEventListener("pointermove", (event) => this.point(event));
    surface.addEventListener("pointerdown", (event) => {
      this.point(event);
      surface.setPointerCapture(event.pointerId);
      if (event.button === 2) return this.game.mode === "build" && this.overGrid && this.game.press("remove");
      if (event.button !== 0) return;
      this.mouse.held = true;
      if (this.game.mode === "build") this.overGrid && this.game.press("place");
      else if (["title", "picked", "passed"].includes(this.game.mode)) this.game.press("place");
    });
    surface.addEventListener("pointerup", (event) => {
      if (event.button !== 0 || !this.mouse.held) return;
      this.mouse.held = false;
      this.game.release("place");
      this.game.steer(0, 0);
    });
    surface.addEventListener("contextmenu", (event) => event.preventDefault());
    // A notch of a wheel is one big step; a swipe on a trackpad is dozens of them, mostly small.
    surface.addEventListener("wheel", (event) => {
      const rest = event.timeStamp - (this.wheeled ?? -1e3);
      const since = event.timeStamp - (this.turned ?? -1e3);
      this.wheeled = event.timeStamp;
      const notch = event.deltaMode > 0 || Math.abs(event.deltaY) >= 90;
      if (this.game.mode !== "build" || !(rest > 160 || (notch && since > 110))) return;
      this.turned = event.timeStamp;
      this.game.press("rotate");
    }, { passive: true });
  }

  use(device) {
    if (this.device === device) return;
    this.device = device;
    this.onDevice(device);
  }

  point(event) {
    this.use("keys");
    this.mouse.x = event.clientX;
    this.mouse.y = event.clientY;
    this.pointing = true;
    this.aim();
  }

  // Puts the cursor under the pointer.
  aim() {
    if (this.game.mode !== "build") return;
    const cell = this.view.cellAt(this.mouse.x, this.mouse.y);
    this.overGrid = Boolean(cell?.inside);
    if (!cell) return;
    const { builder } = this.game;
    if (cell.inside) builder.setCursor(cell.x, cell.y);
    else if (builder.drag) {
      // Pulling a line off the edge points its end off the hull.
      builder.setCursor(cell.x, cell.y);
      const d = cell.x < 0 ? 3 : cell.x > 4 ? 1 : cell.y > 4 ? 2 : -1;
      if (d >= 0) builder.lay(d);
    }
  }

  press(action) {
    if (REPEATS.includes(action)) this.pointing = false;
    this.down.set(action, 0);
    this.game.press(action);
  }

  release(action) {
    this.down.delete(action);
    this.game.release(action);
  }

  // When the game changes scene, whatever is still held was meant for the last one.
  // It mustn't move a cursor, but it should carry on steering.
  sync() {
    if (this.scene === this.game.mode) return;
    this.scene = this.game.mode;
    for (const action of REPEATS) {
      if (!this.down.has(action)) continue;
      this.down.set(action, -Infinity);
      if (this.game.driving) this.game.press(action);
    }
  }

  // Once per game tick: held keys repeat in menus, and the mouse can lead the way.
  tick() {
    const { game, mouse } = this;
    this.sync();
    if (game.driving && mouse.held) {
      const spot = this.view.groundAt(mouse.x, mouse.y);
      if (spot) game.steer(...unit(spot.x - game.player.x, spot.y - game.player.y));
    }
    // The desk may still be sliding into view under a mouse that isn't moving.
    if (game.mode === "build" && this.pointing && this.view.settling && !game.builder.drag) this.aim();
    if (game.mode !== "build" && game.mode !== "pick") return;
    for (const action of REPEATS) {
      if (!this.down.has(action)) continue;
      const held = this.down.get(action) + 1;
      this.down.set(action, held);
      if (held >= 18 && (held - 18) % 6 === 0) game.press(action);
    }
  }

  // Once per frame.
  poll() {
    const pad = [...(navigator.getGamepads?.() || [])].find((each) => each && each.connected);
    // A browser says nothing about a pad until something on it is pressed, and that press has to count too.
    if (!pad) return void (this.padScene = this.game.mode);
    this.padScene ??= this.game.mode;
    const now = new Set();
    for (const [index, action] of Object.entries(BUTTONS)) if (pad.buttons[index]?.pressed) now.add(action);
    const x = pad.axes[0] || 0;
    const y = pad.axes[1] || 0;
    const tilt = Math.hypot(x, y);
    if (now.size || tilt > 0.4) this.use("pad");
    if (this.device !== "pad") return void (this.padScene = this.game.mode);
    if (this.game.driving) this.game.steer(tilt > 0.2 ? x : 0, tilt > 0.2 ? y : 0);
    else if (tilt > 0.55) now.add(Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up");
    if (this.game.mode !== this.padScene) for (const action of REPEATS) if (now.has(action)) this.pad.add(action);
    this.padScene = this.game.mode;
    for (const action of now) if (!this.pad.has(action)) this.press(action);
    for (const action of this.pad) if (!now.has(action)) this.release(action);
    this.pad = now;
  }
}

function unit(x, y) {
  const length = Math.hypot(x, y);
  return length < 0.8 ? [0, 0] : [x / length, y / length];
}

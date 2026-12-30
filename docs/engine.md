# Engine notes: Wholly Owned Subsidiary

Read this before writing engine code. Check anything uncertain against the documentation for the exact versions below, not from memory.

## Versions

- Plain ES modules in the browser, with no build step
- three.js 0.188.0 in `vendor/three/` (`three.module.js` imports `three.core.js` beside it). WebGL2 through `WebGLRenderer`
- playwright-core 1.66.1, development only, driving the installed Chrome
- Documentation: https://threejs.org/docs/ and the shader text inside `vendor/three/three.module.js`

## How this project does things

- `src/data/`: content and numbers. `src/sim/`: rules, no browser. `src/view/`: drawing, reads the sim and never writes to it.
- The game ticks at 60 a second. The browser loop catches up with whole ticks; the harness calls them directly.
- All randomness in the rules comes from `game.rng`. The view has its own generator, so drawing can't change a run.
- The sim leaves short-lived `game.events` for the view, the sound and the harness.
- Units: a new harvester is always about 3 units wide. A fold divides the world's coordinates instead of growing the numbers.
- Grid directions are 0 front, 1 right, 2 back, 3 left, in the hull's frame.

## Gotchas

Add one line each time something behaves differently than expected: what happened, and what to do instead.

- three.js 0.188 ships no minified build, so the readable `three.module.js` and `three.core.js` are both vendored.
- `vColor` is a `vec4` in the built-in shaders now. Patches that treat it as a `vec3` don't compile.
- `PCFSoftShadowMap` is gone. Use `PCFShadowMap`.
- The browser can draw a frame before the first tick, but the harness always ticks first. Anything the view needs has to be ready in its constructor. `play smoke` runs the page without the harness, so run it before every push.
- A key or stick held through a change of scene was meant for the last scene. `Input.sync` keeps it from moving a cursor, and lets it carry on steering.
- Two harness sessions at once need different `PLAY_SESSION` names.
- Frame times measured with `readPixels` swing between 7 and 18 ms for the same scene as the graphics card changes speed. Compare against the old version in turns, more than once, before blaming a change.
- `play stop` closes the browser, so take the screenshots first.

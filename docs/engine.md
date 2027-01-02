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
- A number passed from vertex to pixel is blended on the way. The river marks each point wild, harmless or frozen with 0, 1 or 2, and in any other order a strip of ice appeared between the other two.
- A generator is a slow way to look things up thousands of times a tick. `near` returns a plain array, and runs went twice as fast. `Math.hypot` is slow too; compare squares in anything that runs that often.
- Nested factories multiply: two levels in runs 16 ticks for each of ours. An empty tile has to cost nothing, so `Factory.tick` skips it before calling `step`.
- Bots stop the clock while they try out machines. `play busy` leaves those frames out, or a level-up looks like a stall of a second.
- Checkpoints only build forward from a new game, so `play goto` reloads the page first.
- On Windows, a script outside the repository has to import the game by `file:///` address.
- Outlines are pushed out by a fixed number of pixels on the screen, so anything only a few pixels wide turned solid black. The shader now also limits them to the size of the thing itself.
- Bots reach a checkpoint with a random factory, and a real run gets there with one that has survived. The last fights are several times deadlier from `play goto` than in whole runs. To tune one, save `defs` and `topId` from bot runs as they reach level 7, then put them into a checkpoint with `new Factory(defs, topId)`: 200 fights take 15 seconds, and whole runs need ten minutes.
- The mower reacts at once, so it can't say whether a person could dodge something. Compare three drivers: one that ploughs straight in, one that reads warnings 20 ticks late, and the mower. If the first two get hit equally often, the warning is only decoration.
- Anything new that's drawn in the world has to answer to `view.room(x, y)`, or it can end up between the player and the factory.
- To tune one machine, have bots always take it and count how many get through one class. That takes 15 seconds for 500 runs, and shows a difference that whole runs need ten minutes for.
- One canvas can show the game in a small window at the same size per unit: a scissor for the window, and a viewport as large as the screen moved so that the harvester is in the middle of it. Anything that turns a screen position into a place on the ground has to allow for the same shift (`view.offset`).
- The HUD draws before the view, because on the last screen it decides where that window is.
- The nested-factory survey is fast enough for one card, but not for every frame. The last screen asks once.
- An instanced batch that's full drops whatever comes last without a word. From high up, half the shrubs were missing.
- Everything alive is food by the end of a run, so nothing counts as a target. Anything that needs the guns working there has to say so.
- To show a new screen's sound in a browser without the page's own loop, import `game.js` and `sound.js` in a page, step them on a timer and read an `AnalyserNode`. That also catches a part that's too quiet to notice.
- Products can go round in a loop and come back bigger, so anything that makes one has to respect `LOAD`. Ids are spelled out in full, and a crate of crates that doubled every pass ran out of memory in under a minute. Try random lines on saved factories after touching how goods move: the version with the bug ran out of memory every time within 45 seconds.
- What a subsidiary's tile connects to depends on the lines inside it, so only a built `Factory` knows (`cell.outs`, `cell.doors`), not the plan in `defs`. The editor asks the one that `survey` ran, through `builder.running()`.
- From inside a subsidiary the floor outside is six times larger, so a machine next door is three cells tall and leans over the edge. Everything out there is drawn at a tenth of its height (`FactoryView.flat`), and what happens at the walls is drawn on top, in the cells inside (`drawBays`).
- An error inside a tick stops the page's loop for good, so to a player every crash looks like a freeze. Look for a thrown error before looking for an endless loop.
- `npm test` takes nearly three minutes because the tests that play whole runs share files. Giving each of them a process of its own with `--test-name-pattern`, and the rest one with `--test-skip-pattern`, runs the same tests in under one.
- Nearly every tick of a nested factory only counts down. Each tick says how many more would (`Factory.spare`), and `run` skips that many. A floor that's waiting for the outside catches up when somebody asks (`settle`), from the top down, so read nothing from a nested factory before its parents have settled. To check a change here, compare whole runs with the version before, tick for tick.
- Five floors down, a cell is too small for the graphics card to place. `View.base` draws the floor two above you at the size of the hull, and moves the camera by the same amount, so nobody sees it happen.
- A company taken from one run to the next keeps references: a layout by id, a product by its line in one shared table. Anything new that a tile remembers has to go in `COUNTS` or `write` and `read` in `src/sim/company.js`, or it's lost on the way.
- A browser doesn't report a gamepad until something on it is pressed, so the first time `poll` sees one there's already a button down. That press has to count, or the first thing anyone does with a gamepad is ignored.
- `reload` in the harness closes the page and opens it again with the same storage. A session starts with nothing saved, and keeps what its runs save until it stops, so two `goto`s in a row aren't always the same: the second knows what the first one won.
- To prove a change leaves a first run alone, play whole runs in the version before and in this one, on the same seeds, and compare the state every tick. It needs no statistics, and eight runs take twenty seconds.
- A mistake in drawing code used to stop the page for good, because the next frame was only asked for at the end of this one. It's asked for first now, so it costs a frame. `npm test` can't see drawing at all, so run `play tour` after touching anything in `src/view`: it draws every checkpoint and every floor with goods moving, and inside the company of every save it's given. An old company's crash on loose goods got past everything else.

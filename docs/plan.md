# Plan: Wholly Owned Subsidiary

The `## Now

**Milestone 0: the harness.** Question: can Claude play this game without help?

Checks:

- [ ] `tools/harness/play start`, `do` and `stop` work
- [ ] A screenshot shows the real scene, not a blank frame
- [ ] The same seed and steps give the same `state` twice
- [ ] An error in the game makes the command fail and prints the error
- [ ] The live page loads and plays with no failed requests or console errors (`play smoke LIVE_LINK`)

**Milestone 1: first playable.** Question: does it feel good to outgrow your own factory?

Two size classes with one fold between them. A run ends when you eat the thing at the top of the second. Three kinds of matter at three chutes; free belts, splitters and bridges; eight machines and franchises.

Checks:

- [ ] A layer's order changes what the shot does (test and screenshot)
- [ ] A species that attacked at one level is tagged, flees and can be swallowed at a later one
- [ ] The folded factory visibly runs inside its tile, still fires through the outer grid, and can be opened and edited
- [ ] Editing a franchise changes every copy
- [ ] A whole run can be finished with a gamepad's actions alone
- [ ] Bots finish runs without errors, and no machine is always or never worth taking

State: both built. Waiting for the critic and a first-time playtest.

Useful for checking: `play goto bench` hands you every machine, `goto goose` is the last fight before a fold, `goto fold`, `goto county`, `goto finale`. `play drive FRAMES` lets a bot play on, and after `start --pad` it only has the gamepad.

## Next

Later, one line each:

- **Milestone 2:** third size class, with a second fold and nature fighting as landscape: roots, rivers, weather
- **Milestone 3:** the reversal and the end of a run
- **Milestone 4:** you as a draftable tile in the next run, and other starting machines
- **Milestone 5:** sound, muzak that nests, and a finished look for every screen
- **Milestone 6:** balance across many seeds, more machines that interlock

## Done

Nothing yet.

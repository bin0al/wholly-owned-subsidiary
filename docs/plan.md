# Plan: Wholly Owned Subsidiary

The `## Now` section is loaded into every session. Keep it accurate and under about 40 lines.

## Now

**Milestone 3: the reversal, and the end of a run.** Question: does being picked feel like winning?

- **Drinking the river stops being the end.** With the Region bare, something too big to fit on the screen takes an interest. It has a level-up screen of its own, and one of its three cards is you.
- **Your card is written by your run:** the company's name, one plain line about what it does, and the whole nested factory working in the little window where the other cards show theirs.
- **The cursor isn't yours.** Pressing left and right doesn't move it. What you can still do is run: what your factory turns out while it's deciding is what it's deciding on.
- **Picked, or passed over.** Picked, you're stamped into a tile of something larger, and the view pulls out until you're too small to see, still running. Passed over is an ending too, not a failure: a short one, in the same deadpan.
- **The closing report** becomes an annual report: the finished layout as a picture you'd want to keep, every generation in it. The player does most of their work in the inner factories, so those have to be readable too.

Checks:

- [ ] A run ends on the other's level-up screen, with the player's own card on it: right name, a line that matches what the factory makes, and the factory moving (two screenshots)
- [ ] The cursor ignores the player on keys, mouse and gamepad, and the screen can't be left early or got stuck on
- [ ] Both endings can be reached by playing differently, and a test covers each
- [ ] When you're picked, your factory is still running in the last shot (state changes between two shots)
- [ ] The report shows the whole nested layout, readable at 1600x900 with the smallest and the largest factory
- [ ] A new run can start from either ending on every device
- [ ] Bots finish runs without errors, and at least 95% of winning runs still take 8 to 14 minutes

State: built, waiting for `game-critic`. Milestones 0 to 2 are done and live. Both last fights were reworked after the player's runs, so ask how they feel now.

To protect, from the player:

- The fold feels like a reward because the old factory still works as it was: feed it, run its sides out, carry on.
- The order of the layers keeps every pick interesting. The favourite was Brand Press and Portion Slicer in turn, for swarms that split and hunt.
- The recursion is the best part, and seeing the second fold coming didn't spoil it: planning for it is the fun. Being picked can be foreseeable too.
- They rebuild old factories more than new ones, because a machine works harder further in. Never make the inner floors a worse place to work than the top one.
- Direct Mail paid that off: something deep inside that acts on the outside world.
- Taking a few tries to win is fine. The sound and the gamepad both work well as they are.

Next step: read `merger` and `fold()` in `src/sim/game.js`. Being picked is a third fold seen from the inside, so start from that code, not from the screens.

Left over, none of it blocking:

- Bots do worse with a copy of their first factory (about 8 points) and better with the Flash Freezer (about 6). A person may place the copy better. Look again once people have played.
- `game-critic` saw the hill moment dip to 53 frames a second in two of four runs. Nobody has made it happen again since: nine runs, no missed frames.
- After a fold, long product names still end in "Etc."; the picture says more than the name.
- A layout that only fires protein runs dry if you chase the storm over empty ground.
- Nobody has used a trackpad on it.

Good to know:

- `play goto NAME` starts a fresh game and jumps ahead. First class: `bench` (every machine in the tray), `wasps`, `goose`, `fold`. Second: `county`, `cards` (the three machines that need crates), `storm`, `weather` (the storm as the last fight of its class), `merger` (the second fold). Third: `region`, `river` (beside it), `hill`, `finale` (at the wet end of the river). `notice2` and `notice3` are the offers just before each last fight. The end of a run: `noticed` (the last swallow), `review` (the last screen), `picked`, `passed`, and `dead` (the report with the smallest factory).
- `play drive FRAMES` lets a bot play on, and after `start --pad` it only has the gamepad.
- Bots: `mower` plays properly, `loafer` does too but lets go of the wheel on the last screen, `fumbler` presses anything. `play sim` counts how their runs ended.
- `play busy [PLACE...]` finds the most crowded eight seconds after each checkpoint and times every frame of them at 1920x1080.
- `play sim` prints win rates for each machine when taken and when passed up, and how far chance alone could move the gap. With fewer than about 150 runs that's 12 points for most machines. `--always PART` and `--never PART` fix the choice instead; give those at least 200 runs each, or chance swamps the difference.
- `blind-playtester` can only send its report if its guard lets `SubagentHandback` through. If the report never arrives, give a different kind of agent the same brief.

## Next

- **Milestone 4:** what carries over between runs: you as a draftable tile in the next one, other starting machines, and unlocks. From the player: an unlock must never feel like a punishment, so an offer can be banned for the rest of the run, with another ban earned every few machines unlocked. No switching machines off beforehand, which only rewards cutting the list down to favourites. Basic parts can be unlocks too, such as the bridge or a sorter; the splitter stays free from the start. No stat buffs: they don't suit a game this countable. Ask about the save format first
- **Milestone 5:** sound worth leaving on, and a finished look for every screen
- **Milestone 6:** balance across many seeds, more machines that interlock, above all ones like Direct Mail that reach from an inner factory to the outside or to another floor

## Done

- **Milestone 0: the harness.** Start, act, look, read the state, jump ahead, simulate, and play the live page in real time.
- **Milestone 1: first playable.** Two size classes, one fold, eight machines and franchises, a last fight with the weather.
- **Milestone 2: the second fold.** The Region, where the threats are roots, a river and a sleeping hill. Factories three deep, all running and all open to editing. Three machines about crates. The run ends when the river is swallowed to its source. All seven of its checks passed with `game-critic` on 2026-12-30.

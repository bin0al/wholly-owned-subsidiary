# Plan: Wholly Owned Subsidiary

The `## Now` section is loaded into every session. Keep it accurate and under about 40 lines.

## Now

**Milestone 2: the second fold.** Question: is folding still a thrill when what you fold already has a factory in it?

- **A third size class,** the Conglomerate, on a map called The Region. Eating the weather stops ending the run and becomes the reason for the second fold. Rations are crates of crates. The factory inside the factory inside the factory all run, and every one can be opened and edited.
- **Nature fights as landscape.** In this class the threats are places, not animals:
  - Roots grow back across bare cardboard toward you, and close lanes you've cut. Mow them and they're fibre.
  - A river changes course to cut you off. It carries goods and creatures downstream, and can be swallowed at a later level.
  - A hill that turns out to be asleep.
- **Everything from class two turns up again** at its old size, now crumbs: boars like grubs, storms like puffs of steam.
- **The run ends** when you've swallowed the river to its source.
- **Two or three new machines** that only make sense with nesting, such as one that changes what a crate does when it bursts.

Checks:

- [ ] A run goes through two folds, and the third factory shows two generations running inside it at once (screenshot, and the inner ones' state changes between two shots)
- [ ] Opening goes three deep and comes back out one level at a time to the tile it came from, on keys and on a gamepad alone
- [ ] Roots retake bare ground and can close a lane; a mown root is fibre (test and two screenshots)
- [ ] The river moves, carries things, and is tagged and swallowed later in the same run
- [ ] A class-two creature can be seen at crumb size in class three
- [ ] Bots finish runs without errors, a whole run stays between 8 and 14 minutes for the bot, and taken-or-passed-up win rates stay within 12 points for every machine
- [ ] The busiest moment of class three holds 60 frames a second at 1920x1080 (`play smoke` only covers the opening, so measure this one from a checkpoint)

State: built, and being checked for the third and last time by `game-critic`. Milestones 0 and 1 are done and live, and so are the fixes from the player's first runs.

What those runs said, to protect while building this:

- The fold felt like a reward, because the old factory still worked as it was: feed it, run its sides out, carry on. The second fold has to allow the same.
- The order of the layers kept every pick interesting. The favourite was Brand Press and Portion Slicer in turn, for swarms that split and hunt. Don't balance that away.
- It took a few tries to win, and that was fine. The layout was only changed mid-fight once, to add a Warranty Desk. A third size class could give more reasons to.
- The sound and the gamepad both work well as they are.

Next step: `game-critic` on every check above, then publish.

Left over from Milestone 1, none of it blocking:

- Bots win more when they always take the Flash Freezer (85%) and less when they always take the Shareholder Chute (67%) or the Portion Slicer (67%). Single picks are closer to even, though the Chute is the weakest. Look again once people have played.
- After a fold, long product names still end in "Etc."; the picture says more than the name.
- A layout that only fires protein runs dry if you chase the last storm over empty ground.
- Nobody has used a trackpad on it.

Good to know:

- `play goto NAME` starts a fresh game and jumps ahead. First class: `bench` (every machine in the tray), `wasps`, `goose`, `fold`. Second: `county`, `cards` (the three machines that need crates), `storm`, `weather` (the storm as the last fight of its class), `merger` (the second fold). Third: `region`, `river` (beside it), `hill`, `finale` (at the wet end of the river).
- `play drive FRAMES` lets a bot play on, and after `start --pad` it only has the gamepad.
- `play busy [PLACE...]` finds the most crowded eight seconds after each checkpoint and times every frame of them at 1920x1080.
- `play sim` prints win rates for each machine when taken and when passed up, and how far chance alone could move the gap. With fewer than about 150 runs that's 12 points for most machines. `--always PART` and `--never PART` fix the choice instead; give those at least 200 runs each, or chance swamps the difference.
- `blind-playtester` can only send its report if its guard lets `SubagentHandback` through. If the report never arrives, give a different kind of agent the same brief.

## Next

- **Milestone 3:** the reversal and the end of a run
- **Milestone 4:** what carries over between runs: you as a draftable tile in the next one, other starting machines, and unlocks. From the player: an unlock must never feel like a punishment, so an offer can be banned for the rest of the run, with another ban earned every few machines unlocked. No switching machines off beforehand, which only rewards cutting the list down to favourites. Basic parts can be unlocks too, such as the bridge or a sorter; the splitter stays free from the start. No stat buffs: they don't suit a game this countable. Ask about the save format first
- **Milestone 5:** sound worth leaving on, and a finished look for every screen
- **Milestone 6:** balance across many seeds, more machines that interlock

## Done

- **Milestone 0: the harness.** Start, act, look, read the state, jump ahead, simulate, and play the live page in real time.
- **Milestone 1: first playable.** Two size classes, one fold, eight machines and franchises, a last fight with the weather.

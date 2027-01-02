# Plan: Wholly Owned Subsidiary

The `## Now` section is loaded into every session. Keep it accurate and under about 40 lines.

## Now

**Milestone 4: what carries over between runs.** Question: does finishing a run make you want to start the next one?

- **You as a card in the next one.** A company that was picked turns up among the offers of a later run, under its own name, still running the way you left it. The picked ending already shows whose run it went to: a level 2 lawnmower with you in a tile.
- **Unlocks are new machines, never bigger numbers.** Basic ones count too, such as the bridge or a sorter. The splitter stays free from the start.
- **An unlock must never feel like a punishment.** Any offer can be banned for the rest of the run, with another ban earned every few machines unlocked. No switching machines off beforehand, which only rewards cutting the list down to favourites.
- **Other starting machines**, so the first level can begin differently.

The design problem to solve first: a three-storey conglomerate dropped into a lawnmower would win the run on its own. How strong it may be, and when it's offered, decides whether this is a treat or a cheat.

Checks:

- [ ] A company that was picked is offered in a later run, by name, and does what it did when it left (state compared)
- [ ] Closing the page between runs loses nothing, and a save from the version before still loads (a test covers it)
- [ ] A first run with nothing unlocked is no harder than today: bots win as often, give or take chance
- [ ] Taking your old company helps, but bots that always take it win no more than 10 points more often than bots that never do
- [ ] Any offer can be banned for the rest of the run, on keys, mouse and gamepad
- [ ] No unlock changes a number the player already knows
- [ ] At least 95% of winning runs still take 8 to 14 minutes

State: not started, and waiting for the player's go-ahead. Milestones 0 to 3 are done and live. The player has been through the whole of Milestone 3, won several times, and was picked over Tuesday and Gravity; they're really enjoying where the game is. Their reports so far are all dealt with: molehills that couldn't be dodged, a belt back into a subsidiary that froze the game, subsidiaries that were open on three sides, a last screen that looked like their own, and no way to see how crates are opened and packed. They haven't seen the last two changes yet. Bots win 79% of first runs, which is the number the third check compares with.

To protect, from the player:

- The fold feels like a reward because the old factory still works as it was: feed it, run its sides out, carry on.
- The order of the layers keeps every pick interesting. The favourite was Brand Press and Portion Slicer in turn, for swarms that split and hunt.
- The recursion is the best part, and seeing the second fold coming didn't spoil it: planning for it is the fun. Being picked can be foreseeable too.
- They rebuild old factories more than new ones, because a machine works harder further in. Never make the inner floors a worse place to work than the top one.
- Direct Mail paid that off: something deep inside that acts on the outside world.
- What they settled on after several wins: a Shareholder Chute or Variety Packer right at the inlets so nothing is wasted, the three inlets joined into one belt, long chains of weapons, and subsidiaries chained one after another. Most of the work still goes into the smallest factory.
- Taking a few tries to win is fine. The sound and the gamepad both work well as they are.

The save is settled: the player agreed to keep it in the browser. It's one versioned JSON entry in `localStorage`, prefixed like the sound setting in `src/view/sound.js`.

Next step: solve the design problem above on paper, then build the save. `close()` in `src/sim/game.js` already gathers everything about a finished run, and `acquire()` puts a finished company into a tile of someone else's machine.

Left over, none of it blocking:

- One belt and one long chain is the player's best layout, which leaves the other sides with little to do. Side is half of "the layout is the weapon", so see in Milestone 6 whether three lines can be worth as much as one.
- Bots do worse with a copy of their first factory (about 8 points) and better with the Flash Freezer (about 6). A person may place the copy better. Look again once people have played.
- `game-critic` saw the hill moment dip to 53 frames a second in two of four runs. Nobody has made it happen again since: nine runs, no missed frames.
- After a fold, long product names still end in "Etc."; the picture says more than the name.
- After the last swallow there's no way to pause until the report, about half a minute later. Nothing can hurt you by then.
- On the last screen your card names goods in short: a crate of Pop-Up crates of fibre is only "Fibre 4-Packs". In a window of 800x600 the picture on it is small.
- Nobody has heard the last screen's music through speakers yet; it was only measured.
- A layout that only fires protein runs dry if you chase the storm over empty ground.
- Nobody has used a trackpad on it.

Good to know:

- `play goto NAME` starts a fresh game and jumps ahead. First class: `bench` (every machine in the tray), `wasps`, `goose`, `fold`. Second: `county`, `cards` (the three machines that need crates), `storm`, `weather` (the storm as the last fight of its class), `merger` (the second fold). Third: `region`, `river` (beside it), `hill`, `finale` (at the wet end of the river). `notice2` and `notice3` are the offers just before each last fight. The end of a run: `noticed` (the last swallow), `review` (the last screen), `picked`, `passed`, and `dead` (the report with the smallest factory).
- `picked`, then `reload`, then `pick` shows what carries over: the old company on a card, the machines that were won, other machines on the title, more offers to discontinue.
- `play sim --progress FILE` plays runs for somebody with that save. `tests/saves/` has one for every version, and `--always company` takes the company in it.
- `play drive FRAMES` lets a bot play on, and after `start --pad` it only has the gamepad.
- Bots: `mower` plays properly, `loafer` does too but lets go of the wheel on the last screen, `fumbler` presses anything. `play sim` counts how their runs ended.
- `play busy [PLACE...]` finds the most crowded eight seconds after each checkpoint and times every frame of them at 1920x1080.
- `play sim` prints win rates for each machine when taken and when passed up, and how far chance alone could move the gap. With fewer than about 150 runs that's 12 points for most machines. `--always PART` and `--never PART` fix the choice instead; give those at least 200 runs each, or chance swamps the difference.
- `blind-playtester` can only send its report if its guard lets `SubagentHandback` through. If the report never arrives, give a different kind of agent the same brief.

## Next

- **Milestone 5:** sound worth leaving on, and a finished look for every screen
- **Milestone 6:** balance across many seeds, more machines that interlock, above all ones like Direct Mail that reach from an inner factory to the outside or to another floor

## Done

- **Milestone 0: the harness.** Start, act, look, read the state, jump ahead, simulate, and play the live page in real time.
- **Milestone 1: first playable.** Two size classes, one fold, eight machines and franchises, a last fight with the weather.
- **Milestone 2: the second fold.** The Region, where the threats are roots, a river and a sleeping hill. Factories three deep, all running and all open to editing. Three machines about crates. The run ends when the river is swallowed to its source. All seven of its checks passed with `game-critic` on 2026-12-30.
- **Milestone 3: the reversal, and the end of a run.** The last level-up screen belongs to something else and you're one of its cards, judged on how hard your factory works while it chooses. Two endings, and an annual report with every generation in it, which can be kept as a picture. All seven of its checks passed with `game-critic` on 2026-12-30.

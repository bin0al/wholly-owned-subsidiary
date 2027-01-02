# Decisions: Wholly Owned Subsidiary

Newest first. Log choices that shape the game or would be awkward to undo, not every small one. When a decision is replaced, leave the old entry and link the new one.

## 2027-01-01: Rivals you beat become machines, and nothing is ever switched off for good

- The five others on the last screen were only ever a joke and a card. Now each one that loses is for sale, and turns up in later runs as a machine: the Moon circles the hull, Winter freezes everything outside, Gravity drags a crowd together, a Coastline comes in twos, and Tuesday keeps coming back. Being picked beats two of them, being passed over one. Those you haven't beaten yet are dealt first, so three wins have all five.
- Each does something no other machine does. None is a better version of one you have, and what you've won changes no number anywhere: a test compares every part, hull and payout for a save with everything and one with nothing.
- Each is sure to be offered once, early in the next run and one at a time, marked "New". Something you won and then don't see for three runs isn't a reward.
- The Sorter is the basic one: free, as many as you like, and it comes with the first fold. That's the moment one line starts carrying everything, which is what it's for.
- **Any offer can be discontinued for the rest of the run**, your old company and franchises included. It's stamped and something else takes its place at once. One a run from the start, and another for every three machines won. There's still always something on offer that you'd see in the air. Rejected: switching machines off before a run, which rewards cutting the list down to favourites.
- **Winning machines must not make the next run harder.** It did: five more in the deck made the Warranty Desk rarer, and a bot with everything unlocked won 71% of its runs against 81% with nothing (100 runs each). It's 77% of 500 now, against 78% of 200. The desk turns up as often as it always has, however many machines you've won, and a machine that's new never takes its card.
- **Your old company comes with its enemies.** While it's aboard, 60% more animals turn up in the first class and 15% more in the second. With every machine won, taking it was worth 12 points to a bot, and nearly all of that was a first class it couldn't lose. Rejected: a weaker company, one whose Warranty Desks don't count, and one that's offered later. The first breaks a promise, and the other two changed nothing. Enemies are also food, so that class is livelier and shorter instead of harder on you. Bots now win 86% with it and 78% without (250 runs each).
- Gravity's pile also hurts, harder the more it catches. Pulling a crowd together did nothing by itself, and it was the weakest card in the deck. Winter freezes rivers too, and a frozen river is food. It also slows the last fight down, which it used to leave alone, and takes less to set off.
- **Other machines to set out with**: the Edger fires everything from one side in packs of three, the Leaf Blower everything from the back, homing. Without a Warranty Desk, bots won 15% and 4% of their runs with them, so every one of them can mend itself, and each has a weapon to make up for firing one way. The Second-Hand Mower has the belts of your last run's first floor, with everything repossessed but the Warranty Desk, so even a lost run can leave something. Only if they're laid differently from the Mower's: a playtester saw two identical machines and took it for a mistake.
- With nothing unlocked, a run is the same as before, tick for tick.

To undo: `part` in `src/data/rivals.js` says who becomes what, `earn` and `leavings` in `src/sim/game.js` when, `BANS` in `src/data/tuning.js` how many offers can go, and `src/data/starts.js` holds the machines to set out with.

## 2027-01-01: An old company comes back whole, and there's only one of it

- A company that was picked is offered again at level 2 of a later run, in every size class until it's taken. It stands where you stood on the last screen. The newest comes first, one from longer ago in the second class, and the three newest are kept. A run can take on one.
- It arrives exactly as it left, with the same goods on the same belts, and can be edited like any subsidiary. The worry was that a conglomerate in a lawnmower would win on its own. It doesn't: over 200 seeds, bots that always take it win 89.5%, and bots that never do 81.5%. What limits it is what you can feed it. (Measured again with every machine won, it was worth 12 points, all of them in the first class. See the next entry up: now its enemies come with it.)
- So nothing about it is watered down. Rejected: fewer floors, a time limit, or a share of its output. All of them break "nothing you build stops running", and none turned out to be needed.
- **There's only one of it.** Franchises of the floor it stands on get a cardboard cut-out, which goods pass by. Otherwise a company holding a company holding a company would double at every fold, and the tenth run would stop the browser. Now each generation adds to the last instead of multiplying it.
- **Loose stays loose.** Anything put in without a crate leaves without one, and crates leave as crates. Packing everything in fours would have been a free multiplier in the first class, where nothing comes in crates.
- Eight companies can be inside each other. The ninth makes the oldest retire: a belt takes its place, so the line it stood on still runs.
- The save is one JSON entry with a version number. Each version has a step that brings the one before up to date, and `tests/saves/` keeps a file from every version. What can't be read is put aside under another name, never written over.

To undo: `invite` in `src/sim/game.js` decides when it's offered, `src/sim/company.js` how it's packed and opened, and `unique` in `src/sim/factory.js` is the rule about there being only one.

## 2027-01-01: The last screen says whose it is, and crates are opened where you can see it

- The player won several times, but the first time took the last screen for their own: three cards, one highlighted, and a prompt to take it. It was a perfect copy of their own screen, which was the point, and nothing said otherwise.
- Now the heading says that something larger has reached level 2 and that you're one of its offers. You land first, alone, on a card marked "You", and its cursor only turns up once the others are dealt. The prompt at the bottom says what it's looking at instead of "Take it". Pressing a button or clicking another card gets an answer, "This isn't your cursor", and says which card is you. It's about a second longer.
- Rejected: making it look less like a level-up screen. That it's yours, one size up, is the reversal.
- The player also couldn't tell what happens to goods when they enter a subsidiary, and built around not knowing. A crate disappeared at the wall, and its white front edge covered the three chutes.
- From inside, the walls are low and the front is off. A crate is opened in a bay at the front and its contents go to the chutes, in whatever was around the crate. At each way out a box fills up, and ships when four things are in it. It's all the real state of the tile (`inbox`, `boxes`, `ready`), so it can't drift from the rules. Nothing about the rules changed.
- Everything outside the factory you're in lies flat. At full height a machine next door is three cells tall from in there, and its arrow covered a chute.

To undo: `review` and `musing` in `src/view/hud.js`, and `drawBays` and `flat` in `src/view/factoryView.js`.

## 2027-01-01: A subsidiary's sides follow the belts inside it

- Goods leave a subsidiary only by the sides its own lines lead out of, counting just the lines that something can reach. At every other side it takes goods in, and lines that join there take turns, as at any other machine. So one with a single way out works like every other machine: it can stand against the edge of the hull, and belts can run past it.
- The player expected this. It was half true before: crates did leave where the inner belts led, but when such a side led nowhere they went to any other that took them, including over the edge or onto a passing belt. And all three sides counted as connected for how belts were drawn and which way parts faced.
- That way round was there for a reason: most factories send things out left and right, and dropping a copy of one onto a line used to cut the line. So when none of its own sides leads anywhere it still gets one more way out: a line that starts beside it, or else the edge. Never a line going past. In 288 drops onto real layouts, exactly as much firepower is left as before, and none goes silent.
- A paper arrow marks each side that's open, the same one every machine has.
- Dragging a line on out of a subsidiary with one way out turns it, like any machine. With more it stays put, because turning it would move the others too.
- Balance didn't move: 156 of 200 bot runs win, against 158 before, all in 8 to 14 minutes.

To undo: `ways`, `findOpenings` and `takesFrom` in `src/sim/factory.js`. For the old rule, have `ways` return all three sides and `takesFrom` only the front.

## 2027-01-01: Molehills can be dodged, and goods have a biggest size

- The player couldn't avoid molehills, and was right. Of three drivers on factories from real runs, one that never looked was caught by 41% of them, and one that reacted a third of a second late by 39%. The warning was 0.85 seconds and aimed a little ahead, so braking put you right on top of it.
- A molehill now gives 1.25 seconds, aims for where you'll be if you carry straight on, and only one comes up at a time. Going straight is always wrong; braking or turning within 0.4 seconds or so is right. The late driver went from 109 damage a minute to 29, and the one that never looks from 99 to 77.
- It still does 12 damage. Rejected: making it hit harder now that it can be dodged, because the complaint was about how much it hurt.
- Opening the factory while a molehill or a hill is winding up leaves at least 0.7 seconds to read it afterwards, as it already did for lightning.
- Hills stay as they are. They slam about once in two minutes, for 4 to 8 damage a minute.
- In 200 bot runs, 79% win, up from 68%. Molehills ended 5 of them, down from 25. All 158 wins took between 8 and 14 minutes.
- One product can have at most 2048 parts, counting everything in it and every layer and crate. A crate that would be bigger is packed with one thing out of each of its biggest items instead, so it still holds as many things and nothing ever waits. Without that, a line from a subsidiary back into itself, past a Variety Packer, made crates of crates until the page ran out of memory and froze. Rejected: refusing to draw the line, because loops are fun, and holding the goods back, because nothing may jam.

To undo: `MOLE` and `LOAD` in `src/data/tuning.js`.

## 2026-12-30: Progress is saved in the browser

- What carries over between runs is one JSON entry in the browser's own storage, with the game's name in front and a version number inside. The player agreed to this. It survives closing the page, but doesn't follow anyone to another browser or computer, and clearing the site's data deletes it.
- Not an account online: GitHub Pages only serves files, so that would need a separate service.

To undo: not cheaply, once people have saves. Every later version has to load the ones before it, and a test covers that.

## 2026-12-30: The reversal, and how a run ends

- What picks you is a harvester like yours, on level 2 of its own run, on a lawn of its own. Its shadow is a mower's teeth, the price tag that drops on you is the one you've been reading all along, its jingle is yours two octaves down, and you land on the tile your first folded factory always lands on. Rejected: a hand, a face or a god. One rule at every scale is the first pillar, so whatever is above you has to be you.
- How interested it is in you measures how hard your factory is working: the mass leaving the hull over the last few seconds, against what the same factory manages on a steady diet. A small factory hard at work beats a large one idling. Rejected: judging by the price of the goods, which grows so fast with every layer and fold that the layout would decide and the driving wouldn't.
- The cursor reads every card, then goes back to whichever pulls hardest, and once it's nearly sure it has a second look at another card. The first card to reach 100% is taken, and interest never falls, so it always ends. It takes about 18 seconds when you're picked, about 35 when you aren't, and never more than 50.
- Of the bots that got that far in whole runs, 133 of 135 that kept harvesting were picked, and none of 35 that let go of the wheel. Driving in a straight line regardless is picked about two times in three. Being passed over is meant to be rare and slightly your own fault, not a dice roll at the end of eleven minutes.
- Guns fire on the last screen with nothing to aim at. By then everything alive has a price tag, and a silent factory has nothing to show.
- Nothing can hurt you once the river is gone.
- The view pulls out to the edge of the other one's lawn and stops there, on blank paper. The rest of its run plays on until you turn the page.
- The annual report is a flat drawing with one plan per generation, each at the pace of its own floor, with lines from the tile to the factory inside it. Rejected: a picture from the 3D view, where the third generation is a smudge. If you were picked, the whole page is framed as a tile.
- Your card says what has really left by each side in the last minute, and keeps up while you're being looked at. It first named the most valuable thing a survey said the factory could make, and in most runs that was something it hardly ever fired.
- The window on your card is drawn from a little further away than the game, and an arrow points to uncut land when there's hardly any ahead. Losing should come from how you drove, not from what you couldn't see.
- The report ignores presses that come close together, so tapping through the ending doesn't throw it away.
- The report has two choices now, so the second can save the picture as a file. "Incorporate again" is the one highlighted.

To undo: `REVIEW`, `NOTICE`, `ACQUIRED` and `PASSED` in `src/data/tuning.js`, and `src/data/rivals.js`. For the river to end the run again, have `drank` call `setMode("won")`.

## 2026-12-30: What the player's runs through three classes changed

The player won both last fights by driving straight in and outhealing the damage, because the harvester is too slow to dodge. Measuring agreed. With reactions a third of a second late, dodging the storm took 6.6 hits a fight and ploughing in took 6.2. A swell crossed the screen in about a second.

- A swell is a creature. It comes down the river at just under the harvester's own speed, so it's in sight for seconds. Guns aim at it before anything else, frost holds it, and whatever is left of it decides how hard and how wide it lands. Shot flat, it gets a price tag and takes two stretches of river with it when it's eaten, so fighting back is the quick way as well as the safe one. This replaces the swells in the entries below, which were a number travelling through the water that only a dry or frozen bed could stop. Both still work.
- The storm strikes where you're heading. Straight on is always wrong; braking or curving away is right. After the first bite it also strikes where you are, so braking stops working, and later bites shut one side and then the other. Before, one bolt always landed where you stood, which made stopping the worst thing you could do.
- Hits are harder in both fights, up to 55% for a whole swell and 32% for lightning, because now they can be avoided. With factories saved from real runs, ploughing straight in loses the storm 50% of the time and the river 43%, and a driver who reads the warnings a third of a second late loses either less than 1%.
- Rejected: a quicker harvester, or one that reverses. The weight is part of driving a factory about, and a nimble one would make this a game about dodging instead of about the layout.
- What hit you and how hard is written over the hull. It used to be beside the panel in the corner, where nobody looks during a fight.
- The wet end holds still while a swell is about to land, so the mark on the ground can be trusted. It used to lunge at you.

To undo: `SURGE` and `VOLLEY` in `src/data/tuning.js`, and `swell` in `src/data/creatures.js`.

## 2026-12-30: What the second milestone's critic changed

- The Warranty Desk keeps every second thing and passes the rest along. As a dead end it swallowed everything mown, and in the third class the guns were silent for 45% of the time there was something dangerous to shoot. Now it's 12%, the same as in the second class. Rejected: more fibre, which feeds the same trap. This is the mistake the Shareholder Chute made before it, so the rule is general now: no machine takes a whole line.
- Direct Mail posts a copy of every second thing instead of the thing itself, for the same reason.
- The first thing out of a crate lands on whatever the crate hit, and the rest fly on. Before, against anything small, everything inside flew past. It holds for every crate, a franchise's included.
- The Variety Packer takes two things instead of three and adds a third free, a copy of the first. Waiting for three made a gun fire too rarely for a lawn full of small animals: bots that always took it got through the first class 74% of the time, and now 85%. Rejected: harder boxes, which didn't help, and cutting the Brand Press, which is half of the player's favourite pairing.
- However good the goods are, a hull is mended at 4% a second at most (`MEND`). Without a limit a rich enough factory couldn't be hurt, and nothing at the end of a run mattered.
- Growth from the Shareholder Chute is limited the same way, to 1.8% of a level a second (`PAYOUT`). A chute in a folded factory paid out sixteen times as often, and a few runs won in seven minutes with levels of three seconds. Past the limit it still clears the line; it just doesn't pay.
- (Changed in the entry above.) The river's swells come in sets, up to three by the end, with a lull after each. The lull is when to drink. One dry stretch weakens a swell, three in a row stop it, and a frozen one stops it at once, so shooting upstream protects you. This replaces the single swell in the entry below, which nobody ever lost to.
- The storm drops more bolts with every bite taken out of it, some of them beside you. Driving straight at it without dodging is meant to lose more often than not. The test for that situation now keeps the hull full and only asks whether the guns bring the storm down, because surviving it is a separate question.
- From the second class on, a new level pays a little under half at first and catches up over 21 seconds. A strong factory used to skip through levels, and the shortest wins took six minutes.
- Waste leaves in small bin bags, three things to a bag. In its own colours it looked like gunfire.
- The stretch of river you're drinking from never runs dry. Good guns used to empty it, so the price tag and the bursts stood on open grass for more than half of the last fight. Shooting it still makes it go down faster and too shallow to carry a swell or stop a shot, and further up it still runs dry. Without that the river beat three times as many bots, and only the Flash Freezer helped.
- Giving up a run takes two presses, and one Esc too many on the way out of the factory does nothing. The two together could end an eleven-minute run by accident.
- A full tray goes into two columns and the ingredients give way to it, so the buttons at the bottom are always there.
- An outline is never thicker than the thing it surrounds, and the subsidiary under the cursor is held up at nearly twice its size when only belts are beside it. Two factories down used to be a black smudge.
- Everything loose over or beside the hull shrinks away while you edit: stalls, shots, goods, fires. A market stall could cover the whole grid, and the game is stopped at the desk, so it never left.
- A tap on a machine no longer turns it. Turning is R, the wheel or RT, as the panel says. A second tap to be sure used to turn the machine just placed, and could silence every gun.
- The test run at the desk starts with your real goods in their real places. It used to start empty, which looked as if opening the factory had emptied it.

To undo: each stands alone. The numbers are in `src/data/tuning.js`.

## 2026-12-30: The Region, and what the second fold needed

- The river's points, the hills and the tips of the roots are creatures. Shots, frost, homing, price tags and the mouth work on them with no rules of their own, which is what "one rule at every scale" promises. Rejected: terrain with separate damage rules.
- Bare ground isn't permanent in the third class. Roots cross it, a root left alone turns back into meadow or forest, and the river leaves grass where it's been. Mowing is what you do to an enemy there, so the enemy can undo it. The first two classes keep the old promise.
- The river is eaten from its wet end, a stretch at a time, and fights back with swells that run down it and burst out of the end you're drinking. A dry or frozen stretch stops one (changed in the entry above). Without them the last fight only asked you to park.
- Eating the storm folds you, whatever your growth says. The fold is the reward for the biggest thing in the class, both times.
- Time slows as you go in. The floor you're standing on always runs at normal speed and the ones around it wait; at true speed the innermost factory runs sixteen times too fast to follow. Outside the editor nothing is slowed.
- Three machines are only offered once you own a subsidiary, because they're about crates: Pop-Up Shop sells a crate one thing at a time from where it lands, Unboxing Room empties one onto the belt, and Direct Mail skips every wall between it and the outside. Direct Mail also reaches further than any barrel; without that it had nothing to offer on the outermost floor.
- A level that has gone on for 40 seconds pays better and better, and the thing at the top of a class tires the same way. The longest bot runs took 17 minutes, all of it from weak factories waiting.
- The bots value being mended now. They used to put a new machine across the line that fed their only repair desk, which made some machines look far worse than they are.
- "Driving straight at the weather brings it down" is tested over twice as many random factories, and passes when 80% of those that fired at all win. Some random layouts feed everything to a repair desk, or burn only what the storm fight doesn't provide, and never fire: 11 of 40 before this milestone, 16 of 40 with three more machines in the deck.

To undo: each stands alone, except that the last fight needs the river to be made of creatures.

## 2026-12-30: What the player's first runs changed

- A belt takes the shape of what feeds it: straight, round a corner, or several lines joining. A gap means nothing arrives. The rules work out what feeds each belt (`cell.feeds`), so the picture can't disagree with them.
- Every row and column ends in a hatch, and a barrel comes out of whichever ones a line runs to, while it's being laid. Barrels used to wait until the factory closed, so the first two looked like the only places to fire from. The chimney looked like a third, so it ducks out of the way with the driver.
- Nothing covers the factory while you're in it: no warnings, tags or damage bars, and whatever stands beside the hull ducks out of sight. One warning hid most of the grid, and a tall tree hid a column. Lightning already on its way gives you at least 0.7 seconds when you come back.
- Names carry the joke and descriptions say what happens. "Finds its own customer" was only clear after seeing it.
- Each card shows its machine working, by the real rules. A new layer needs targets in `SCENES` in `src/view/demo.js`; without them it borrows the fryer's.

To undo: each stands alone.

## 2026-12-30: What the first critic and playtest changed

- Frozen food can be swallowed two levels early, not three. At three, bots that always took the Flash Freezer won 86% and bots that never did won 63%; now it's 85% and 70%, in line with the others. Under "always" and "never" policies every machine lands between 67% and 85%, and in mixed runs taking one or passing it up makes little difference. Good enough until people have played it.
- The Shareholder Chute lets a moving line through and pays out only what gets stuck. As a dead end it cost a whole weapon line: 35% wins when always taken, 61% when never. Rejected: paying more, which leaves the trap in place, and taking a share of the line, which still lost.
- Guns can reach the weather wherever any part of it is to their side, so driving straight at it still brings it down. Before, that was what the screen told you to do, and it silenced the factory and lost the run.
- A new part is offered over the belt where one press costs the least of what you fire, and lifting a machine out leaves belt behind. Before, one press could silence every gun, with no easy way back.
- The last storm circles within range, has to be shot down before each of five bites, and rains itself out slowly if you can't. It used to be one bite, either at once or after a long search, with the factory silent.
- A subsidiary turns to face whatever feeds it, and sends crates round to a side with a belt when one of its own sides leads nowhere. Before, dropping a franchise on a line usually silenced it. (Narrowed on 2027-01-01: "A subsidiary's sides follow the belts inside it".)
- A factory only fits inside a bigger size class. Inside itself it never ends.
- A company is named after the most valuable thing it makes when it's folded, not the thing it has fired most.
- Waste tumbles over the side where you can see it. Before, the closing report was the first you heard of it.
- After a hit there's a short moment when nothing else can land one, so a swarm can't take half the hull at once.
- An unplaced machine can be swapped for another offer.

To undo: each is a few lines. The rules among them have tests.

## 2026-12-30: Game logic runs without a browser

Why: `src/sim/` never touches the DOM, the clock or `Math.random`, so bots can play whole runs in Node in seconds and the same seed always gives the same game.
Rejected: logic inside the render loop.
To undo: hard, and there's no reason to.

## 2026-12-30: three.js 0.188.0, copied into `vendor/`

Why: the fold has to be seen. The old vehicle is stamped into a tile and keeps running in there, which is simplest as a real nested scene. Flat-ink shading with halftone shadows is one patch to one built-in material.
Rejected: Canvas 2D (no depth for the fold), a hand-written WebGL renderer (time better spent on the game).
To undo: only `src/view/` knows about it.

## 2026-12-30: Every machine takes every item

Why: machines wrap whatever arrives, so no layout can jam on a wrong ingredient. The puzzle is order, side and space. Three kinds of matter arrive at three fixed chutes.
Rejected: recipes with specific inputs.
To undo: moderate; the packaging idea depends on it.

## 2026-12-30: What leaves the hull is fired; in a folded factory, what leaves goes on the outer belt

Why: one rule makes every layout a weapon first and a component later. No gun parts exist. The front never fires, because the front is the mouth, so driving becomes broadside work.
Rejected: guns as grid machines, aiming all shots from the centre.
To undo: it's the seam the fold depends on.

## 2026-12-30: Concept

Why: folding explains growth, enemies that never scale, and the ending with one rule, and it means a finished build never stops being used.
Rejected, from six:
- *Everything Must Go*: shots are products, and no creature buys the same one twice. Its tone survives here. Per-creature memory would be unreadable in a crowd.
- *Trickle Down*: no belts; cargo tips through the grid as you steer. Bends the automation half too far.
- *Repeat Customer*: drop half-made bales, drive back and swallow them again. Best verb of the six, but it makes a finished layout a chore.
- *Closing Costs*: a finite wrapping planet whose cleared lanes are deleted. Goes quiet mid-run.
- *Futures*: position is time, so everything ages as it moves east. Fights the "nothing scales" rule.
To undo: start again.

## 2026-12-30: Browser, public repository, solo, mouse and keyboard plus gamepad

Why: the player chose publishing and gamepad support. Solo follows from the pausing.
To undo: online play would be expensive to add.

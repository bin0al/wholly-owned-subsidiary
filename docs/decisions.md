# Decisions: Wholly Owned Subsidiary

Newest first. Log choices that shape the game or would be awkward to undo, not every small one. When a decision is replaced, leave the old entry and link the new one.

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
- A subsidiary turns to face whatever feeds it, and sends crates round to a side with a belt when one of its own sides leads nowhere. Before, dropping a franchise on a line usually silenced it.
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

# Wholly Owned Subsidiary

An autoshooter where you drive a harvester with a live factory on its back: what it eats goes in the front, what leaves by the sides is fired.
Outgrow a size class and the whole running factory is stamped into one tile of a bigger grid, still running.

Pillars: one rule at every scale, the layout is the weapon, nothing you build stops running.

The vision and the current milestone are added to every session automatically. If you can't see them, read `docs/vision.md` and `docs/plan.md` before doing anything else.

## Commands

- Run: `npm start`
- Test: `npm test`
- Bots: `tools/harness/play sim --bot mower --runs 20`
- As a player gets it, in real time: `tools/harness/play smoke` (add the live link to check that instead)
- Play as an agent: `tools/harness/play` (the `game-playtest` skill has the details)

## Creative freedom

- Creative choices are yours. Don't ask; build it and let me react.
- Prefer the surprising option that fits `~/.claude/taste.md`, and include something it wouldn't predict.
- Only I can cut a signature idea.
- I'd rather discover things by playing. Don't explain the design unless I ask.

## Feedback

- When I ask for something specific, do it as asked. When I describe a reaction, finding the fix is up to you.
- If a request or reaction would apply to other games too, keep the lesson: one line in `~/.claude/skills/game-*/lessons.md`, in the skill it fits best. If it's about what I like, put it in `~/.claude/taste.md` instead.
- Write the principle, not the fix, and merge it with what's already there. If you can't write to `~/.claude/`, use `private/lessons.md` and move it when you can.

## Decisions

- If a choice is cheap to undo, make it. If it isn't, such as the engine, the netcode model or the save format, ask, and keep working on something else meanwhile.
- Log each real decision in `docs/decisions.md` when you make it.
- Read `docs/engine.md` before writing engine code, and add to it when something surprises you.

## Publishing

- Live at https://bin0al.github.io/wholly-owned-subsidiary/. GitHub Pages serves the root of `main` with no build step, so a push is a deploy.
- Push when `npm test` passes and the game runs, and at the end of every milestone. Then check the live page, not only the local one.
- Everything committed is public, including `docs/` and commit messages. Leave out personal details, call me "the player", and put anything private in `private/`.
- Make art and sound in code. No large files, and never Git LFS.
- The `game-web` skill has the details.

## Working

- You maintain `docs/`. I won't edit it. Rewrite `vision.md` and `plan.md` so they're always current; `decisions.md` is a running log.
- Delegate a job only if its brief is short and its result can be judged on its own. Otherwise do it yourself.
- Commit after each working step.
- A milestone is done when its checks pass and `game-critic` has seen them pass in the running game.
- Then update `## Now` in `docs/plan.md` so that a new session could take over with nothing else, and give me: the link or how to run it, one thing to try, two or three questions about how it feels, and a `/goal` line for the next milestone.

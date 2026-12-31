# What is finished and waits for a test in the browser

This branch, `test/finished-work`, holds `main` and every part that is finished but not in `main` yet. Each part passed the type check, the unit tests and the build, here as well as on its own branch. Nobody has seen these parts in a browser, so that is what this list is for.

- Nothing goes from here into `main` before David says so.
- Only test here. Write down what is wrong, with the style, the size of the window and what you did, and leave the mending to those who made it: new commits here would get in their way.
- A new part is built on a branch of its own that starts here, and comes back when it is finished. It then gets a section below. Nobody pushes to this branch with force.

## Before you begin

1. Use a computer that has the game's models, textures and sounds in `public/assets/`. They are not in this repository and must not be put into it.
2. **Always test in a worktree of its own, never in David's own checkout.** `npm run dev` first runs the script `predev`, which deletes the folder `data/` beside it, and that is where the players' saves are. So: `git fetch origin test/finished-work`, then `git worktree add ../finished-work origin/test/finished-work`, and copy `public/assets/` over. Copy no `data/` there that is the only one.
3. `npm ci`, then `npm run dev`, and open the address it names.
4. Every window has to hold in all eight styles. Put `?style=` and one of these behind the address: `glass`, `metal`, `chrome`, `leather`, `vellum`, `rose`, `brick`, `almanac`. (The last four cannot be chosen in the options yet, and that is meant so.) `/kit?style=brick` shows the parts that all windows are made of.
5. Look at each at these sizes: 1600 x 900, 1024 x 768, a phone upright (390 x 844) and a phone held sideways (844 x 390).

## 1. The large map

Pull request 419, from `claude/castle-interface`. The rules it follows are in `docs/rules/map.md`.

**How to see it:** load a game and press M. On a phone, tap the round map. It is also the last tab of the other windows.

**What to check**

- [ ] The land, the names, the pins and you yourself are where they are in the world, at home and in at least one other world.
- [ ] It moves by the mouse, a finger, the arrow keys and a gamepad's stick, and goes nearer and farther by the wheel, a trackpad, two fingers, plus and minus, and its buttons. A trackpad should not run through every step at once.
- [ ] Let go of the mouse outside the window while you drag: the map must not stick to the pointer afterwards.
- [ ] Open it while you hold a stick or a key: it must not jump away in the first moment.
- [ ] Names do not flash all over the sheet as it opens, and do not lie on each other or on a pin.
- [ ] A pin at the edge stays until it is really out of sight.
- [ ] The title plate and the legend can be read in all eight styles, above all in Rose Window (`rose`) and Master Builder (`brick`), whose title plate and legend have not been looked at at all.
- [ ] In small windows the legend is behind a button. It never covers the title, and scrolls where it is long. What lies in a corner can be drawn out from under it.
- [ ] A notice that comes while the map is open on a phone stands at the top and covers no button.
- [ ] Escape, M and the button each close it, and the game goes on as before.
- [ ] Open and close it ten times, also in a large world: it does not get slower.
- [ ] With "stronger contrast" and with "less motion" switched on it can still be read and used.


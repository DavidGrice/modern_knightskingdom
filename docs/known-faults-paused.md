# Known faults: where the work was paused

Paused on December 31, 2026 at David's wish. It is to be done last, after all the other tasks. Nothing of it is on `test/finished-work` or `main`, and nobody has seen any of it in a browser.

The work lies on four branches. Each starts at `test/finished-work` as it was at c53de40, and they have not been merged with each other. This page is only on the first.

| Branch | Holds | State |
| --- | --- | --- |
| `claude/known-faults` | a model file that is missing or broken takes only itself away (`src/lib/sureLoader.ts`, `standIn.ts`) | type check passed before its last change, its own tests after it; full tests not run |
| `claude/known-faults-attacks` (d73abae) | options over the running game, dragons and Cedric while one is away, one chance a night, taxes, builders at a ruin, weapons given back, raids while one travels, villagers on coming home, gold, distance and play time | finished; its helper reports that type check and full tests passed |
| `claude/known-faults-building` (a6dbf05) | pieces left hanging, castle parts in the build list, going home from a challenge by a held key, turning the Grand Keep, closed walls, crosswise castle walls, prompts, the siege camp, Richard's things | finished; its helper reports that type check and full tests passed |
| `claude/known-faults-raiders` (2a24996) | raiders at a door, ram, ladder, two guards on one post, guards by the Great Hall, crews' engines, rally point, the rolling tower, the stable's stall, claimed plots | stopped in the middle: the last commit is half done, and no full test run was made on the branch |

What each mends is in its commits, one to a fault, and each took its lines off `docs/known-faults.md`.

## Half done
- Walkers who are held between trees, rocks and walls that stand close together (the last commit of the raiders' branch). It takes both lines off the list already: put them back if it is not finished.

## Not begun
- Villagers and the merchant walk straight through walls and shut gates when they find no way round.
- With a controller one cannot get through the main menu, the options or the making of a knight.
- Everything under "Saving and starting again" but play time in a hidden tab. (A model file that failed to load once is asked for again; engines on wheels, workshop bricks and the dragon are not.)
- "Windows, words and controls", the rest of "People and the world", "Slower than it could be" and "Code that asks for tidying".

## Left on purpose
- The Springboard and the bridge of the Drawbridge Front: they need the original's models.
- What a raid that is settled without you leaves out: counting it changes how often a garrison holds, which is for David to decide.
- The King and Queen who go in at nightfall: the code means it so.
- David's open questions, such as whether hired crews may hit his own ram.

## When it is taken up again
1. Merge the latest `test/finished-work` into each branch, finish the raiders' one, then merge the four. `docs/known-faults.md` will conflict: a line that any branch took off stays off.
2. `raiderRam.ts` was changed on the raiders' branch, and on the building branch three brick doors and windows now count as doors and begin shut: check the two together.
3. The missing model's line is still on the list in all four: take it off.
4. Type check, all tests and the build on the merged whole, a section in `test/README-testing.md`, and only then onto `test/finished-work`.

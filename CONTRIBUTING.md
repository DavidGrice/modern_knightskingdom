# Working on this repo

What gets built next, and why, is in [PLAN.md](PLAN.md). **Before you write code,
read [docs/rules](docs/rules/README.md):** short pages on how things are done
here, one per subject, so that a thing is solved once and in one place. What is
known to be wrong is in [docs/known-faults.md](docs/known-faults.md); if you mend
something on that list, take it off in the same pull request.

`main` is protected. Nothing lands on it except through a pull request that
passes CI.

## The loop

```bash
git switch main && git pull
git switch -c feature/npc-ai-phase-2      # see naming below

# ... work, commit ...

npm run verify                            # the checks CI runs (types, unit tests, build) — do this first
git push -u origin feature/npc-ai-phase-2
```

That push is the last manual step. `auto-pr.yml` opens the PR for you (title
and body filled from your commit), and arms auto-merge on it in the same run
— it squash-merges the moment CI is green and the branch is conflict-free,
and waits if it is not. Nothing merges on a red check, and nothing merges
with a conflict — you resolve it and it proceeds. Pushing again to the same
branch (another commit, a fix) does not open a second PR; it just updates
the one already open.

If you ever open a PR by hand instead (the web UI, `gh pr create`), that
still works too — `auto-merge.yml` arms it the same way.

Once it has merged, the branch is deleted on GitHub: by GitHub itself where
your own account did the merge, and otherwise by `delete-merged-branches.yml`
(its head says what was seen of GitHub leaving the bot's merges alone). That
is usually about a minute after CI went green; a merge that came later than
that is picked up by the next run of CI or of Auto-merge, or by the nightly
sweep. The copy on your machine is yours to remove.

**When several pieces of work run side by side,** their order matters more than
speed. Then turn the PR into a draft right after it opens: a draft does not
merge, while turning auto-merge off lasts only until the next push. When its
turn comes, bring it up to the latest `main` and mark it ready, and it merges
once its checks are green.

The pull request is the record of what changed, why, and how it was checked.
With a single commit, its message becomes the title and the text of the PR, so
write it there. There is no log file to add to.

## Branch naming — enforced by CI

`<type>/<slug>`, lowercase slug:

| Type | For |
|---|---|
| `feature/` | new capability |
| `enhancement/` | improving something that already works |
| `bugfix/` | fixing broken behaviour |
| `chore/` | tooling, deps, CI, housekeeping |
| `docs/` | documentation only |

A branch that does not match fails the `Branch name` check before anything
else runs.

## What CI actually checks

`.github/workflows/ci.yml`, on Ubuntu, on the push itself (not just the PR —
see below):

1. **Branch name** — the pattern above.
2. **Typecheck** — `npm run typecheck`. There is no ESLint config in this
   project, so `tsc` *is* the linter: `strict`, plus the switches in
   `tsconfig.json` that refuse unused code, a missing `override`, a missing
   `return` and a `switch` case that falls through.
3. **Unit tests** — `npm run test:unit` (vitest; `*.test.ts` beside the module
   each covers).
4. **Build** — `npm run build`.

This passes without `public/assets/`, because the extracted models, textures
and sounds are runtime fetches from `public/`, not build inputs. The catalog
JSON that *is* a build input lives in `src/game/data/*.generated.json` and is
committed.

## Tables worked out from files that are not here

Some of the committed JSON says what only the models know, and can be made anew
only on a machine that has them. None of it is written by hand:

| table | made anew |
| --- | --- |
| `src/game/data/places.measured.json`: the ground under everybody's place in the eight worlds | `npx vitest run src/game/data/places.test.ts -u`, after moving a place |
| `src/game/data/setPlans.measured.json`: the workshop's sets, part by part in the order they are set | `npx vitest run src/game/data/setPlans.test.ts -u` |
| `src/lib/modelPoses.generated.json`: what puts the parts right that lie wrong in our model files; `src/game/data/bakedParts.generated.json`: what in the original's maps is no ground to stand on, such as the figures standing about, what is drawn smaller where it stands, and the castles, the bridge and the roads, which are set down anew; `src/lib/rig/figures.generated.json`: how the original's minifigures hang together, where their joints are and what each hand holds; `src/lib/modelColours.generated.json`: the colours of the original's that our model files leave out, its gold and silver among them; `src/lib/modelCloths.generated.json`: which parts of the models are flags and banners, and how the original waves each; `src/lib/movingParts.generated.json`: what moves on a model, such as an engine's arm or a gate's portcullis, and about which axis | `tools/model-parts.py`, from the original's own `.lca` files; its head says how |

The tests hold the first two against the models wherever those are, and
everywhere else go by what is written. `tools/` is run by hand: neither the game
nor its build needs it.

**Why CI triggers on `push`, not only on the PR being opened:** `auto-pr.yml`
opens the PR using the default `GITHUB_TOKEN`, and GitHub has a hard
loop-prevention rule — an event caused by `GITHUB_TOKEN` does not trigger
other workflow runs. So the usual `pull_request: opened` trigger never fires
for a PR opened this way. Running CI on `push` instead uses your own
credentials, which are not subject to that rule, and GitHub matches a
required status check by *(commit SHA, check name)*, not by which event
produced it — so the push-triggered result still satisfies the PR once it
exists for that same commit. You do not need to think about any of this; it
is why the automation works, not something you have to act on.

## Node and the libraries

- `.nvmrc` holds the Node version CI runs, the one place it is written down;
  `engines` in `package.json` is the oldest the tools accept.
- `vite` stays on 7 on purpose (`vitest.config.ts` says why).
- `overrides` in `package.json` hands Next a current `postcss`: Next 15 pins
  8.4.31, which has known holes. Drop it once `npm ls postcss` shows Next
  asking for 8.5.23 or later by itself.
- Update with npm 11 (it comes with Node 24). npm 10 rewrites
  `package-lock.json` without the `libc` lines.

## What CI does NOT check: the smoke tests

**The browser smoke tests do not run in CI, and cannot without a self-hosted
runner.** Three independent reasons:

1. `scripts/` is untracked — the tests are not in the repo.
2. `public/assets/` is untracked, so a CI checkout renders a blank world and
   anything past character creation fails on a missing minifig.
3. The tests launch Chrome from a hardcoded Windows path with
   `--enable-unsafe-swiftshader`.

All three are only satisfied on the development machine. So:

**Smoke tests are a local pre-merge step, run by you, on the machine that has
the assets.** State the result in the PR description. There is no workflow
file for this — a self-hosted-runner version was written once and removed
unused before anyone set one up. If you ever do want that, it needs a
Windows runner registered under Settings > Actions > Runners, a
`workflow_dispatch`-triggered job (manual-trigger only, so it never puts a
spurious red X on a PR), a checkout with `clean: false` so the untracked
`scripts/` and `public/assets/` stay on disk, and a step that starts
`next dev` before running the chosen script against it.

```bash
npx next dev -p 3789          # in one terminal
node scripts/smoke131.mjs     # in another
```

Two things that will waste your time otherwise: headless SwiftShader renders
at roughly 8 fps and the game clamps `dt` to 0.05/frame, so **real elapsed
time is about 2.4x game time** — a slow test is usually correct, not broken.
And `npx next build` against a `.next` that a running `next dev` still has
open corrupts its incremental chunks; kill the dev server first.

## Local guard rails (optional but recommended)

```bash
git config core.hooksPath .githooks
```

That enables `.githooks/pre-push`, which refuses a direct push to `main` and
runs the typecheck before letting a branch push through. It is a convenience,
not the enforcement — the enforcement is the ruleset on GitHub. Skip it once
with `git push --no-verify` if you genuinely need to.

## One-time GitHub settings

These cannot be configured from the repo; they are account-side. Without
them, auto-merge merges PRs instantly, which is just pushing to `main` with
extra steps.

**Settings > General > Pull Requests**
- ✅ Allow auto-merge
- ✅ Allow squash merging (and, if you like, uncheck merge commits + rebase)
- ✅ Automatically delete head branches (this acts only when a person's account
  does the merge; after a merge by the bot, `delete-merged-branches.yml` does it)

**Settings > Rules > Rulesets** — the ruleset is called
`auto-merge-with-claude`, targets the default branch (`main`), enforcement
**Active**, bypass list empty:
- ✅ Restrict deletions
- ✅ Block force pushes
- ✅ Require a pull request before merging — Required approvals: **0**
  (a solo repo cannot approve its own PR, so anything higher deadlocks; the
  CI check is the gate instead)
- ✅ Require status checks to pass:
  - `Typecheck & build`
  - `Branch name`

**Deliberately OFF: "Require branches to be up to date before merging."** On
with more than one PR open, every one of them needs an *Update branch* click
and a full CI re-run each time `main` moves. Off, a PR can merge having been
tested against a slightly older `main` — the exposure is a *semantic* conflict
(two branches that pass alone and break together), which git will not flag as
a text conflict because there isn't one. At one PR in flight that risk is
negligible. With several, bring each branch up to the latest `main` before it
merges, as said under "The loop", or turn this setting on.

Note the ruleset's name describes the workflow it supports, not what it does:
it is the branch protection. The auto-merge behaviour itself lives in
`.github/workflows/auto-merge.yml`.

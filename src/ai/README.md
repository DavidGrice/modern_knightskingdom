# `src/ai`: how the villagers think

Everybody on the villager roster, the squire Tam, the songbirds and the court of the world the player is in has an **agent**. Several times a second an agent looks around, gives every action it could take a mark, and takes the best one. The papers this was built from are in [`docs/ai`](../../docs/ai); comments that say "§5.1" mean a section of the paper named at the top of the file, or else of [NPC_AI_SPEC.md](../../docs/ai/NPC_AI_SPEC.md).

Raiders do not think this way: they are in `src/game/enemyAi/`. Sworn defenders are always moved by `components/world/Defenders.tsx`; their agent only watches, so its list of actions in `config/archetypes.json` must stay empty. What a villager does while their agent has nothing for them is `src/game/villagerRoutine.ts`.

## Where things are

| | |
| --- | --- |
| `AiRuntime.tsx` | the one place where the thinking is moved on, once a frame. Whoever is drawn takes their steps where they are drawn: `Villagers.tsx`, `Npc.tsx`, `Companion.tsx` and `AmbientWildlife.tsx` in `components/world/` |
| `core/AgentManager`, `core/Scheduler` | who there is, and who may think in this frame (3 at most). In view an agent thinks 10 times a second within 15 m and 5 times farther off; out of view, or more than 60 m away, twice; and in another world once in two seconds (`config/lod.json`) |
| `core/Agent`, `core/Blackboard` | one agent, and all it knows at the moment |
| `core/Reasoner`, `core/scoring`, `core/curves`, `core/commitment` | giving the marks, choosing, and staying with a choice for a while |
| `core/TargetRegistry`, `core/AnchorResolution` | the things one can do something with, and where to stand for it |
| `core/Locomotion`, `core/intentDrive` | turning a choice into steps and gestures |
| `core/Memory` | a short diary for each agent; nothing in the game reads it yet |
| `perception/` | eyes, ears, and what an agent believes about foes it has seen or heard |
| `actions/` | one file for each thing an agent can do: gather, haul, tend a field, sleep, get out of the rain, flee, take cover, fight, follow |
| `sync/` | keeps the agents in step with the game's own lists of people |
| `config/` | the numbers, as JSON, with notes on each |
| `debug/` | the panel for watching an agent think |

## A new action

1. Write it in `actions/`, after one that is like it (`gather.ts` for work, `flee.ts` for something without a target).
2. Add it to the list in `actions/index.ts`.
3. Name it for its kind of agent in `config/archetypes.json`. Without this it never runs (`actions/actions.test.ts` tells you).

## Watching it

In a running game, the key left of 1 (`` ` ``) opens the panel: what the agent believes, the marks of all its actions, what it does and why. With Shift it goes on to the next agent, with Alt it draws what they see into the world.

## Mind

- `actions/index.ts` and `perception/index.ts` register the actions and the senses, and `AiRuntime.tsx` alone imports those two. Importing them from `core/`, or `Locomotion` from `core/AgentManager.ts`, closes a loop of imports that has broken the game before, and the build does not notice.
- Whoever keeps something for each agent outside of the agent clears it in `despawnHooks` and `clearHooks` (`core/AgentManager.ts`). Otherwise it lives on into the next game, where the same ids come again.
- An agent has the world it lives in (`region`). Ask for things in that world only.
- The agents' clock stands still while the game is paused.

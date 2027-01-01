# What people say aloud

The court, Cedric, Gilbert and Weezil speak with the original's own recordings. Everybody else has one of twelve new voices: six for the folk (a young, a grown and an old man, and three women likewise), and one each for Tam, the merchant, the raiders (a man, a woman) and the bands' captains (a man, a woman). They were made with Suno in December 2026 for this game, and imitate none of the original's actors.

- **The recordings are not in the repository.** They belong in `public/assets/voices/<voice>/<line>.mp3`, which git leaves out like everything in `public/assets/`. The game does without them: where one is missing, what was there before happens, a grunt of the bank or words alone. After three that were not there, and none that was, no more are asked for in that session.
- **To put another in the place of one, change the file** and nothing else. Its name is the line's in `src/game/data/voiceLines.ts`, which also has its words.
- **The words come first.** A line that the game also writes somewhere (a captain's call, Tam's talk, what somebody says at their door) is found by its words (`lineOf`), so whoever changes them there silences it: `voices.test.ts` notices. For a new line, write its words in `voiceLines.ts` and put the file beside the others.
- **One speaks at a time.** All of them go through `say` in `src/game/voices.ts` and the voice channel (`audio.playVoice`). What is said in passing is let go while somebody else speaks; only an answer to the player, a captain's call and a last word cut in (`cuts`). Never play one with `playAt` or `playOnDemand`.
- **Everybody keeps their voice.** Who it is says `speaker`: by their id, and by whether they are a woman (a villager by the name, `NAMES_OF_WOMEN`; others by the head they wear), and a little higher or lower than the next one with the same. Whoever has recorded a line of their own (`name_...`) speaks with that voice.
- **Not the same thing twice in a row:** choose from several with `pickLine`. How often something is said at all is told by `isTime`, in seconds of play, and for the raiders' and the guards' cries by `barks.ts`, whose gate they go through as the grunts did.
- **When the folk speak unasked** is in `src/game/villageVoices.ts` and nowhere else: as the player comes by (one of them, every 14 seconds at the most, and each of them every two and a half minutes), in a raid, when it is beaten back, and Tam in a fight. Nothing is said for which there is no time: it does not wait.
- **The words are on the screen** as they are said (`subtitles.ts`), under the speaker's name, but where a talk shows them already (`words: null`). Nothing that matters may be told by voice alone.
- The option "Voices in passing" silences all of them (`isBark`).
- In a test, `listen(true)` from `src/testing/voices.ts` hears what is said. In the browser, `__kkvoices.hear('man_old', 'hello_day')` says a line at once.

**Without a recording** are Marit's, Captain Yrsa's and Mistress Hawise's words at their door, and what a captain who is a woman says as she flees or falls: what was made of these could not be used. The children (Young Tibb, Oda, Wren) have no voice.

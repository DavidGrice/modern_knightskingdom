# What is finished and waits for a test in the browser

This branch, `test/finished-work`, holds `main` and every part that is finished but not in `main` yet. Each part passed the type check, the unit tests and the build, here as well as on its own branch. Most of sections 2 to 19 were gone through in a browser on December 31, 2026 (what was seen and what was mended stands at the end of this list); nobody has seen the parts after those as they run yet, and that is what this list is for.

- Nothing goes from here into `main` before David says so.
- Write down what is wrong, with the style, the size of the window and what you did. From Monday, January 4, 2027 the project that tests may also mend here what it finds: fetch just before each push, run the type check, the tests and the build first, and write what was changed under "Mended while testing" at the end of this list. No new features here, and nothing that is only half done.
- A new part is built on a branch of its own that starts here, and comes back when it is finished. It then gets a section below. Nobody pushes to this branch with force.

## Before you begin

1. Use a computer that has the game's models, textures and sounds in `public/assets/`. They are not in this repository and must not be put into it.
2. **Always test in a worktree of its own, never in David's own checkout.** `npm run dev` first runs the script `predev`, which deletes the folder `data/` beside it, and that is where the players' saves are. So: `git fetch origin test/finished-work`, then `git worktree add ../finished-work origin/test/finished-work`, and copy `public/assets/` over. Copy no `data/` there that is the only one.
3. `npm ci`, then `npm run dev`, and open the address it names.
4. Every window has to hold in all eight styles. Put `?style=` and one of these behind the address: `glass`, `metal`, `chrome`, `leather`, `vellum`, `rose`, `brick`, `almanac`. (All eight can be chosen in the options too, under Interface.) `/kit?style=brick` shows the parts that all windows are made of.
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

## 2. The great hall and its floor

From `claude/great-hall`; it was draft 417 before. The rules it follows are in `docs/rules/mosaic.md`, "The hall in the keep".

**How to see it:** load a game that has a Grand Keep, walk up to it and press E ("Enter the Keep"). The more levels your skills have, the more of the floor lies.

**What to check**

- [ ] Half a second after you come in for the first time, the stones of the floor fall into place from the middle outward. When you go out and in again they lie there at once.
- [ ] Each stone is a real tile with its right side up: none is hollow, dark, or seen from the inside.
- [ ] The floor is the one that the abilities window (K, "Floor") shows, the same way up as you look from the door to the throne. Another floor chosen there, while you stand in the hall, falls once the window is closed.
- [ ] Seven tall windows fill with color from the foot up, as far as each skill has come, and are mirrored in the polished stones where they stand. The mirror goes along as you walk.
- [ ] The gems of open talents shine and the others are dark knobs. You can walk over all of it, up the three steps to the throne, and nothing holds you.
- [ ] The meadow does not show through the floor, and it does not rain or snow in the hall.
- [ ] Watch the frame rate as you come in and as you turn round, on "Balanced" and on "Performance".
- [ ] With "reduce motion" switched on in your system the stones lie there at once.

## 3. The shield and the pictures in the great hall

From `claude/great-hall`. The rules it follows are in `docs/rules/mosaic.md`, "The hall in the keep".

**How to see it:** in the great hall, as above. The shield hangs over the throne; King Leo's Lion and the Keep on the Hill hang behind the throne to its left and right, Cedric's Bull and the Great Salmon beside the door, and the Dragon looks down from under the beams. The last three hang there only once they are made (K, "Pictures").

**What to check**

- [ ] Each picture is laid of real tiles, the right way round and the right way up, in a golden frame of bricks. No tile is hollow or seen from its back, and nothing flickers where it lies on its wall.
- [ ] A stone that is still to come shows a hint of its color, and what is poured is easy to tell from that, by day and by night.
- [ ] The shield is the one you wear, laid as in the window, and big enough to be made out from the door. The jewels of talents that are awake shine, and the others are dull.
- [ ] The banners on the eight pillars have the two colors that your shield has most of, and stand clear of the torches.
- [ ] Look at a picture or at the shield from a few steps away: E opens the abilities window on that very page. Looking up at the Dragon works as well. At the throne and the chest E does what it always did, and by the door it lets you out.
- [ ] Pour stones into a picture there and close the window: they fly out of the hall to their places, shine up as they land, and are heard, but not as a rattle. The other pictures and the floor stay as they are.
- [ ] Opened with K, the window begins with the shield, as ever.
- [ ] The light before each picture does not wash out its colors, and the frame rate holds with all five of them.

## 4. New stones at a new level

From `claude/great-hall`.

**How to see it:** gain a level in any skill while you have a Grand Keep.

**What to check**

- [ ] A notice says how many new stones wait to fall into the floor of your great hall. Without a keep there is none, and none once the floor is whole.
- [ ] Go there: just these stones fall into place, half a second after you come in, shine up as they land and are heard. The skill's window has risen a little.
- [ ] Come in again: nothing falls.

## 5. The satchel, crafting, the quests, the roster and the lore

From `claude/castle-satchel`. The rules they follow are in `docs/rules/interface.md`. The five old windows are gone, and these stand in their place, made of the same parts as the abilities, the forge and the large map.

**How to see them:** load a game and press I (satchel), C (crafting), J (quests), N (roster) or L (lore), or go from one to the other by the row at the foot of each. If you have changed your keys, the satchel's page "Controls" names them. The workbench and the campfire open a smaller window with only what is made there. Use a game with many goods, at least two villagers, one of them a defender, and Tam, and look at a new game as well, in which nearly everything is empty.

**What to check**

- [ ] In each window, in all eight styles and all four sizes: nothing is cut off, no words lie on each other, and one thing is shown at one side while the list at the other side scrolls. On a phone held sideways the picture is small beside the name, and the words beneath it have at least two lines and scroll.
- [ ] Every good has a mark of its own that one can tell what it is by.
- [ ] Satchel, Goods: a press on a good only shows it. Food and potions are used by the button beneath, and a notice says what they did. What would do nothing, like food while you have all your vigour, is kept.
- [ ] Satchel, Goods: each weapon has a tile of its own, and "In hand" stands on the one you hold. "Take it in hand" gives you that very one, which you see in your hand after the window is closed.
- [ ] Satchel, Gear: your figure turns as you drag it, and wears what you put on it.
- [ ] Satchel, Controls: the keys are yours, and with a gamepad or on a phone they are its buttons.
- [ ] Crafting: the search and "Only what I have enough for" work together. What it takes is counted right, "Make" makes it, and what is missing is said. Letters typed into the search do nothing in the game.
- [ ] Mending: worn tools and weapons are mended by what is asked for them.
- [ ] Quests: the story opens at the quest that is next. An errand can be followed, and the large map and the round map then show the way to it.
- [ ] Roster: a trade, a trait, a chestplate, a watch, a post and a horse can each be given, and the person does so in the world. A trait is asked about before it is learned. The words about what somebody is doing change while the window is open.
- [ ] Roster, Armory: what is moved there is gone from the satchel, and the other way round.
- [ ] Lore: "Of late" tells the newest day first, and "What was said" has what people told you.
- [ ] With only a gamepad, and with only the keyboard: every button can be reached, long words can be scrolled, and Escape or B closes the window.
- [ ] Open and close each ten times: it does not get slower.

## 6. The living chessboard that plays by itself

From `claude/living-chess`; it was draft 418 before. The rules it follows are in `docs/rules/own-places.md`, "The living chessboard".

**How to see it:** travel to the Queen's Gardens ("On No Old Map" on the travel map) by day and in fair weather. The board is to the right of the avenue, and Old Wystan sits on a bench at its far end.

**What to check**

- [ ] Thirty-two people stand on their squares in the middle of a game: kings with a greatsword, queens in gowns, bishops with a bow or a crossbow, knights on horseback with a lance and a shield, rooks in a little tower, pawns with a spear or an axe. White wears blue and black red and black.
- [ ] A move comes every few seconds and never makes the picture stutter. (It is thought about in a worker: `thinker.worker.ts` in the browser's list of sources.)
- [ ] They walk with their feet on the board, cross weapons, shoot, ride over others in one leap, ram with the tower, and nobody fights a queen: one bows, and the other goes.
- [ ] Whoever is taken gets up, goes round the board and looks on from beside it, without walking through anybody.
- [ ] Stand in somebody's way: they stop before you and go round you after a few seconds. Stand on the very square they are to go to: they ask you for room, three times at the most, and go on as soon as you step aside.
- [ ] Stay to the end of a game: the king who has lost lies down, a horn sounds, the winners cheer, and all walk home and begin anew.
- [ ] Stay until night falls: they finish the move they are at, then sit down on their squares and sleep, and wake in the morning.
- [ ] Ask Old Wystan who is winning: what he says is so.
- [ ] The frame rate beside the board, on "Balanced" and on "Performance": all of it in view is some 770 more things to draw, shadows included, and nobody has measured that on a real graphics card.
- [ ] Leave the gardens and come back a few times: it does not get slower.

## 7. A game of chess against Old Wystan

From `claude/living-chess`. The rules it follows are in `docs/rules/own-places.md`, "The living chessboard".

**How to see it:** in the Queen's Gardens by day, talk to Old Wystan on his bench at the far end of the chessboard: "I would like to play against you.", then a page, a squire or a knight, then white or black. Stay in the court, and press E when it says "Make your move".

**What to check**

- [ ] All of them walk to their places, and Old Wystan calls when it is your move. The prompt says "Make your move" then, and "Look at the chessboard" while it is his.
- [ ] The window shows the board from above, with your own side at the bottom. Whoever can go somewhere can be chosen; the squares open to them are marked, and whom they would take has a ring.
- [ ] A square is pressed, the window shuts, and that very person walks there. A game to its end: a check is told, a mate ends it, and a pawn who comes all the way asks what to become.
- [ ] The page is easy to beat, the squire makes you think, and the knight is hard. None of them makes the picture stutter while he thinks.
- [ ] The first win against each pays 15, 40 and 100 gold, once.
- [ ] In the middle of a game leave the gardens, save, load, and come back: it stands as it stood.
- [ ] "Give up" asks once more, in the window and in the talk with Old Wystan.
- [ ] By night nobody can be sent, and the window says why. In the rain he stays on his bench as long as your game is on.
- [ ] The window in all eight styles and four sizes: the whole board is in sight, the men and the marks can be told apart, and the words at its side can be read. Also with "stronger contrast".
- [ ] With the keyboard (Tab and the arrows, Enter), a gamepad (up and down, A, and B to let go of whom you have chosen) and a finger.
- [ ] Stand on the square that somebody is to go to: they wait and ask you for room.

## 8. Talk, the shops, the travel map and all other windows

From `claude/castle-talk`. The rules they follow are in `docs/rules/interface.md`, and for the travel map in `docs/rules/map.md`. Fourteen old windows are gone, and these stand in their place.

**How to see them:** talk to anybody at home or in another world (E). The merchant has his window, and so has each guild's hall. The signpost opens the travel map. The looks of a villager are behind a button in the roster, your own behind one on the page "Gear" of the satchel. The workshop opens at its building. Click a finished piece with nothing in hand for its window. O opens the collection book. A lost raid brings its report. Use a game that has gold, two settlements with a cart between them, and a piece or two in ruins.

**What to check**

- [ ] In each window, in all eight styles and all four sizes: nothing is cut off, no words lie on each other, and long pages scroll.
- [ ] Talk: you see whom you talk to beside or above the window. The keys 1 to 9 give the answers, none is given in the first moment after a page has come, and an oath always asks you once more.
- [ ] Talk: errands, the duel with Storm, jousts, Alric and Beda, founding a settlement, its gold and its caravans all do what they did. The robber on the road and the parley with Cedric use the same window.
- [ ] A caravan: how much it takes can be set with the mouse, the arrow keys, a finger, and left and right on a gamepad's d-pad. The same d-pad moves the sliders in the options.
- [ ] Shops: buying and selling count right, for one and for many, and what you cannot pay says so. In a guild's hall the store and the work are for its members.
- [ ] Travel map: each pin stands on its place with its name below it, and no name is cut off at the edge or lies on a pin. A small sign at a pin tells where you have been (a check), what is yours (a crown) and where outlaws hide (an axe). A press on a pin only shows the place: you travel by the button. The places lie as in the plan of the one realm that David approved, with the sea all round. Only the arena stands where there was room, and Richard's six grounds on either side of the road to the Tourney Grounds.
- [ ] Looks: the figure is without armor there, so that the crest and the hair can be seen. Each face, crest and color shows on it at once, and a dye opens its colors.
- [ ] A piece you have built: moving it, taking it down (it says what you get back) and a charge on a wall.
- [ ] The workshop: a set is laid out, built at the workbench and gives its pieces. The question before a bench with work on it is cleared.
- [ ] The Grand Keep's foundation, the collection book, the raid's report, the emotes and the jail's paint each open, do what they did and close.
- [ ] With only a gamepad, and with only the keyboard: every button can be reached, long words can be scrolled, and Escape or B closes the window.
- [ ] Open and close the travel map and the looks ten times each: it does not get slower.

## 9. Bolts and arrows with an element

From `claude/forge-next`. The rules it follows are in `docs/rules/crafting.md`.

**How to see it:** at a forge, as a smith of level 3 with the jewels it takes, choose a crossbow or a longbow and then "Element". Without any of that, `/bench?kind=longbow&element=flame` shows every mix (only with `npm run dev`). Try it at night, and against several foes at once.

**What to check**

- [ ] In the forge's window a longbow has an arrow on its string as soon as it has an element, and none otherwise. All of it is in the picture.
- [ ] Each of the six glows at the head of the bolt or the arrow, not beside it or along the whole shaft: on the bench, in your hand (first and third person), and as it flies. **Nobody has measured the heads against the models:** if the glow sits off the metal, the numbers are the rows `bolt` and `arrow` of `BLADES` in `src/lib/rig/blades.ts`.
- [ ] As you draw the longbow the glow goes back with the arrow.
- [ ] A shot at night lights the ground and the walls it flies over in its color. The dark one takes light away.
- [ ] It goes out a second and a half after the shaft has struck a wall, the ground or somebody, and the shaft stays as it is.
- [ ] Bolts and arrows are of the metal of the weapon that shot them, in the air and where they stick.
- [ ] They do to a foe what a blade does: fire, ice at the feet, venom, lightning that leaps to the next one.
- [ ] The frame rate while you shoot as fast as you can, on "Balanced" and on "Performance".

## 10. The build view, the wheel of orders and the travel map's places

From `claude/castle-build`. The rules they follow are in `docs/rules/interface.md`. The frames no longer take on the colors of the house you have sworn to: only the old look did that.

**How to see them:** press B at home, or the hammer on a touch screen. Hold T while you have a defender, or press the flag on a touch screen. The travel map opens at the signpost.

**What to check**

- [ ] The list at the right and what is in hand at the upper left, in all eight styles, at 1600 x 900 and 1024 x 768: nothing lies on anything else, two pieces stand beside each other at least, and the chips for the day and the walls stay clear of the list.
- [ ] Each piece shows its picture, what it takes, or what it waits for. The search finds pieces of every kind, and "Only what I have enough for" is right.
- [ ] Hold the left button to lay a piece, Shift and drag to lay a row of walls, R turns, F leaves the grid, [ and ] make it smaller and larger, U takes the last one back, Q and E go round the view. Each has a button as well, but Q.
- [ ] The arrow keys move the view, but not while the list has the keyboard: there they go from tab to tab.
- [ ] Take down (X) and Dig (G): draw a patch, and nothing happens until you press the button in the list, which says what you get or pay.
- [ ] Blueprints can be saved, laid, turned and thrown away. The page "Land" sells the next deed.
- [ ] On a phone, upright and sideways: either the list or what is in hand is there, and the ground can be seen. A tap lays a piece, a finger drawn along lays a row of walls, and "Build it" puts it down. Two fingers move, turn and zoom the view, and one finger does it with nothing in hand. A tap on a piece that stands opens its window. **This way of building is new, and nobody has tried it on a real phone.**
- [ ] The wheel: held open, the mouse points at one of the five orders and the middle tells what it does. On a touch screen a tap gives the order. It fits on a phone held sideways, and goes away when you pause, open a window or leave.
- [ ] The travel map has the places where the plan of the one realm has them, with the sea all round: the homestead in the middle, the Frozen Pass in the north, the Sister Keep in the south, the Old Ruins in the west and the Tourney Grounds in the east.

## 11. Shields and armor of seven metals

From `claude/forge-next`. The rules it follows are in `docs/rules/crafting.md`.

**How to see it:** at a forge choose "Shield", "Helmet" or "Chestplate" on the page "Weapons and armor", then "Metal". Put it on there or in the satchel. Give one to the Armory and arm a guard or Tam with it. To see it without the bars, put them into the satchel by a cheat or a save that has them.

**What to check**

- [ ] The page has eight kinds to choose from, in all eight styles and at the narrowest window: no name is cut off ("Chestplate" is the longest).
- [ ] A shield, a helmet and a chestplate stand upright in the window, all of each is in the picture, and they turn slowly and by hand.
- [ ] Each of the seven metals shows on all three. The picture on the front of a chestplate and the lion on the shield stay as they are. **Nobody has seen these on the models yet:** if a part that is no metal takes the color, the rows `helmet`, `lionshield`, `knightly`, `gilded` and `royal` of `PIECES` in `src/lib/rig/moulds.ts` say which part does.
- [ ] A plain iron chestplate has gray iron at its sides and back now, where it had the lighter steel. A plain iron helmet and shield look as they did.
- [ ] It shows on you in first and in third person, at the front door, in the satchel and the menu's picture of you; and on a guard and on Tam just the piece that you gave them, on their weapons too.
- [ ] The finer chestplates are made here now, and are no longer in the crafting list. The satchel has a tile for each piece of armor, with "Wear this one" or "Carry this one".
- [ ] In an old save every weapon and every piece of armor is still there, and the plate with the castle's crest is still gold.
- [ ] What the metals do is small: a suit of steel takes 12% more off blows, black iron 24% off bolts and arrows, gold 28% off spells, silver 24% off what the dead do, blued steel 24% of the stamina for a block or a roll. Say if one of them is too much, or not to be felt.
- [ ] The guild asks 120 gold for the plate with the crest, not 90: the gold in it is worth more than that.

## 12. Guards and Tam with the very piece you gave them

From `claude/forge-next`. The rules it follows are in `docs/rules/crafting.md`, "In a fight".

**How to see it:** make two swords that differ, say one of iron and one with flame. In the roster, on the page "Armory", lay both in. Then choose one for a guard, and the other for Tam, on their page "Equipment". Wait for a raid, or lead Tam to a hideout.

**What to check**

- [ ] The Armory has a row for each weapon and each piece of armor by its own name, and says so when the one you would lay in is the one you use.
- [ ] "Which one" and "Shield" on the page "Equipment" come only when there is more than one to choose from. What somebody had goes back to the Armory, and nothing is ever lost or doubled.
- [ ] The guard and Tam hold the very piece at once, with its metal, its jewels and its glow, and wear the very helmet and plate.
- [ ] "What it does" on that page fits the piece. It says nothing for plain iron.
- [ ] In a fight a guard's flame sets a raider alight, frost slows him, lightning leaps on. A raider who burns to death counts for the guard, who learns by it.
- [ ] A guard with a weapon of blued steel strikes more often, one with gold less often but harder, and the swing still looks right.
- [ ] Tam can have finer weapons now, not only plain ones. He should stay weaker than a guard with the same weapon. Say if he is too strong.
- [ ] Raids are not much easier than before with the weapons your guards have in an old save.
- [ ] The two pages in all eight styles and at the narrowest window, with long names like "Legendary Star Iron Lightning Halberd of Embers".

## 13. A name for a weapon

From `claude/forge-next`. The rules it follows are in `docs/rules/crafting.md`, "Each thing is one of its own".

**How to see it:** in the satchel look at a weapon or a piece of armor, write a name under what is said of it, and press "Name it". At the forge the same field stands under "Kind", once one of your own is chosen.

**What to check**

- [ ] The name is there everywhere at once: in the satchel, at the forge, beside your weapon on the screen, on the wheel of weapons, in the roster and in what the game tells you.
- [ ] What it is made of still stands beside the name, such as "A Forged Steel Sword".
- [ ] While you write, no key does anything else in the game: E, B, I or the numbers only write. Escape is allowed to shut the window.
- [ ] It keeps its name when you make it over, give it to a guard, save and load.
- [ ] An empty field takes the name away again.
- [ ] A name of 24 letters without a space fits everywhere, in all eight styles and at the narrowest window. On a phone the field can be reached with the keyboard up.

## 14. Playing with one's fingers, in three layouts, and all eight styles to choose from

From `claude/castle-touch`. The rules they follow are in `docs/rules/hud.md`. With it the interface is finished: nothing wears the old look any more, and its stylesheets are gone.

**How to see them:** on a phone or a tablet they come by themselves. On a computer choose "Touch" under Options, Controls, "What prompts name", or use the browser's own view for phones. "Playing with your fingers", on the same page, changes the layout: One button (which one starts with), Two thumbs, Tap to go. **Nobody has tried any of this on a real phone. Please test on an iPhone and on an Android phone above all.**

**What to check in every layout**

- [ ] The stick, a finger that looks round and a button, all held at once; then one let go of while the others stay.
- [ ] Hold something and meanwhile open a window, pause, turn the phone, or change the layout: nothing stays held, and nobody walks on by themselves.
- [ ] The stick goes slowly when it is pushed a little, and you run when you push it past its edge (a line lights round it).
- [ ] The buttons and the stick can be told from the world and their words read, in all eight styles, by day and by night, and with stronger contrast.
- [ ] Nothing lies on anything else at 390 x 664, 360 x 640, 780 x 310, 750 x 340 and 667 x 331.
- [ ] No double tap or long press makes the page zoom, marks text or opens the browser's menu.
- [ ] Riding, a joust, a siege engine, a cart, the great hall and a room can each be entered, used and left. "Return home", "Dismount" and the like are pressed by tapping their words.
- [ ] A new enemy whom you look at can be recorded with the button that has a book.

**One button**

- [ ] The mark on Act changes with what is before you: an axe at a tree, a sword at a foe. Held at a tree it chops until the tree is down, and strikes nobody in between.
- [ ] A foe in reach is turned to and struck. Tap one of several, and Act is for him; tap him again, and it is not. Tap a thing, and Act is for that.
- [ ] The view comes round behind you as you walk, and rests for a moment after you have turned it yourself. Is it too fast or too slow?
- [ ] Guard holds the shield up. Pressed as you walk it rolls you out of the way. With a bow it aims.
- [ ] A bow: hold Act to draw, let go to shoot. It helps you aim up to 45 m.

**Two thumbs**

- [ ] You aim yourself, and a finger that holds Strike turns the view as well, so that you can aim a drawn bow.
- [ ] Roll goes the way you walk, or back if you stand still.

**Tap to go**

- [ ] Tap the ground, near and far, on hills, across a brook, behind a wall, through a gate: your knight finds a way, or stops if there is none.
- [ ] Tap a tree, a boulder, herbs, the pond, a workbench, a door, a horse, a villager: your knight goes there and does it. A tree is felled to its end.
- [ ] Tap a foe: he is fought until he is down, with a blade and with a bow. Struck while you stand there, your knight strikes back.
- [ ] Guard is there while an enemy is near. Held, nothing else is done; let go of, the fight goes on. **This is a guess of ours, so please try it in a real raid.**
- [ ] In the saddle, in a room, up on a wall, at an engine and in the arena you have the stick and Act instead.

**The styles**

- [ ] All eight are under Options, Interface, and each stays chosen after the page is loaded again.
- [ ] The front door, the options, the making of a knight, a game with every window, and the build view, once in each of the four new ones: `vellum`, `rose`, `brick`, `almanac`.
- [ ] The pages that never wore a style (an error page, the page while the game loads) still look right.

## 15. Richard's six challenge grounds, at the size of their people

From `claude/challenge-grounds`. The rules it follows are in `docs/rules/own-places.md`, "Richard's challenge grounds", and `docs/rules/scale.md`. The original's maps of the six are no longer drawn: the game lays them itself, with the same castle that King Leo has.

**How to see it:** travel to a challenge ground on the travel map ("Challenge Ground I" is open from the start). A new game is best for the challenges themselves. Take an old game too, one with something built on a challenge ground: its save is brought up to date as it loads (version 9), so test on a copy.

**What to check, at each of the six**

- [ ] You arrive on the road. The castle, the walls, the tents and the trees are as large as they ought to be beside you and your horse, and none of them hovers, sinks in or flickers. The road's plates join, also at the crossing of the first.
- [ ] Hills and woods close the ground all round. Nowhere is there a hole, a hard edge or the bare meadow to be seen between them, from the road, from horseback, and from up on the castle's wall.
- [ ] The large map and the round one show the hills, the road, the castle and its name.
- [ ] Claim land and build: the trees on the plot go. Build on a corner of a camp, and the whole camp is gone, with nothing solid left behind.
- [ ] Watch the frame rate as you arrive and as you turn round, on "Balanced" and on "Performance".

**The drawbridges and gates**

- [ ] At the first, near the end of the challenge, the bridge comes down when you work it from the end of the road, with its sound. Then you walk over it, and the gate goes up before you. Both can be walked and ridden through, and not before they are open.
- [ ] At the second, third and fourth both are shut when you come, and open by themselves when the wall is built, the cannon stands, or the tower has fallen.
- [ ] At the fifth and sixth they stand open.

**The six challenges**

- [ ] Play them through. Everybody who speaks stands where the task's words say, faces you, and is not inside anything. Cedric stands there himself while he jeers, at the first and the second, and is gone afterward.
- [ ] In the third, build the cannon near Richard and push it up the ramp from the road, on to the marked spot. It goes up evenly, and you can turn and set it down on top.
- [ ] In the fourth, the cannon and the catapult both reach the tower as it rolls by, and the soldiers march up the road and through the gap in the wall.
- [ ] An old game: what was built on a challenge ground is still there, and what was up on the third ground's platform is up on the new one. A plot has moved only where a castle or the platform stands now.

**The trials**

- [ ] The ring race on the fourth (claim the land, then "Run the ring race"): the first ring stands gold beside the road to the northwest until you are through it. Each one after that is gold for eight seconds. On horseback you get all five for 60 gold, and on foot most of that. The rings stand upright and across your way.
- [ ] Build something between two of the rings, and the race is on the other side of the road.
- [ ] The gathering race on the second and the fifth: all six markers can be reached in the time, at a run.

## 16. More light: dragon fire, a dark Crypt, flashes, and fires where people are at night

From `claude/more-light`. The rules it follows are in `docs/rules/drawing.md`, "What shines". Nobody has seen any of it drawn, and **nobody has measured the game's lights on a real graphics card yet, so please write down the frame rates below.**

**The frame rate first.** Switch on the display of frames in the options. Look at each of these on "Performance", "Balanced" and "Ultra", with "Firelight" on "Full", and once on "Low":

- [ ] at home at midnight beside a campfire and some torches,
- [ ] during a dragon's attack, while it breathes and three houses burn,
- [ ] in the largest room of the Crypt, and at the lake in the Jewel Deeps,
- [ ] in a raid at night with several crossbowmen, who carry torches,
- [ ] at Cedric's camp and before the gate of a walled outlaw camp at night.

60 frames a second on "Balanced" is the goal, and it should never fall under 30 on "Performance". If it does, say where, and whether "Firelight: No shadows" or "Low" puts it right. The game should not stop for a moment when a light comes or goes.

**The dragon**

How to see it: at home, with some wooden buildings, write `__kkenv.time = 0` in the browser's console for midnight, and then `__kkSiege.begin()`. (`__kkBlackSiege.begin()` is the black dragon, `__kkSiege.end(true)` ends it.)

- [ ] Before each hit a jet of flames leaves the dragon's mouth, not its neck or its belly, and strikes the roof as that catches. With several houses on fire it goes from one to the next.
- [ ] The head turns to where the fire goes, and to the right side: not away from it.
- [ ] The jet lights the ground, the roofs and the dragon's own head, softly up and down again.
- [ ] The dragon's shadow runs over the land in the moonlight. The same dragon high up on an ordinary night (the "huge shadow") may throw one too.
- [ ] With only stone buildings it breathes on one of those, and nothing burns.

**The Crypt and the mine**

- [ ] It is dark there, and torches and crystals are what one sees by. One still makes out walls, doorways and foes between two torches, and always sees the next light. **Say if it is too dark or still too light:** it is one line, `ROOFED.crypt` in `src/game/env.ts`.
- [ ] Torches stand free of the doorways in every room. The large rooms have up to six. In the room of the master of the Crypt they burn redder.
- [ ] Walking into the mine it gets dark step by step, and light again on the way out.
- [ ] The Night-Vision Brew helps a great deal down there.

**Flashes**

- [ ] A cannon has fire at its mouth and lights what is near for a moment. The flash is at the end of the barrel. It does not dazzle whoever stands behind the cannon.
- [ ] A powder barrel, chest, charge or mine set off by night lights the whole yard, with a ball of fire and smoke after it. A shot with powder in it does so where it comes down, stones and bolts do not. Cedric's tower on the fourth challenge ground goes up the same way.
- [ ] A caster's spell flashes where it breaks. Struck by one yourself, the screen does not go white.
- [ ] Lightning at night (`__kkenv.raining = true; __kkenv.rain = 1`) comes from one side, with hard shadows for a moment, and the moon's light is back after it without a jump. By day it is as it was.
- [ ] However many cannons fire, there are never more than three bright flashes in a second.
- [ ] **With "reduce motion" switched on in the system's settings all flashes are soft and dim:** cannons, charges, spells, lightning, a lightning blade's leap, and the dragon's breath is half as bright. Load the page again after switching it.

**Fires at night**

- [ ] A campfire at Cedric's camp, in the camp of a siege, and in the camps of Richard and Cedric on the challenge grounds. None of them touches a tent, and all can be walked round.
- [ ] Two torches in every guild's hall, two on either side of the gate of a walled outlaw camp, four at Princess Storm's ring (the duel has room between them), and one beside the flag of a settlement you have founded.
- [ ] A torch beside John, Richard, Wyeth, Garrick, Torvald and Fenwick, that stands on the ground and not in your way as you talk to them. Build on its spot, and it is gone.
- [ ] Travelers on the road at night carry a torch in the left hand, if that is free, and so do the raiders' crossbowmen and your own guards with a halberd, a crossbow or no weapon on their rounds. Guards with a shield have no hand for one. **Look at the hand:** the torch goes through its fingers, stands upright, and its flame sits on its end.
- [ ] A guard throws it away to fight, and has it again afterward. By day nobody has one.

## 17. One realm: walk and ride from place to place

From `claude/one-realm`. The rules it follows are in `docs/rules/realm.md`. **Keep a copy of your save first:** what was built and claimed in the eight worlds moves along with them when an old save is loaded, once and for good. Nobody has seen any of this drawn, and only the original's files show the eight worlds themselves, so look at the edges with care.

**How to see it:** load a game and walk away from the homestead along any road. In the browser's console `__kkcam.position` tells where you are (x to the east, z to the south, in meters from home). The travel map at the signpost shows where everything lies.

**The frame rate and the loading**

- [ ] In the first ten seconds the lands of ten places come one after the other. The picture may stutter a little then, but should never stand still for longer than a blink. Write down how bad it is on a slow machine.
- [ ] Stand on a hill halfway to the Tourney Grounds and turn round slowly, on "Performance", "Balanced" and "Ultra". Write the frame rates down.
- [ ] Ride at a gallop for two minutes: no jolt every few seconds as new ground is made.
- [ ] Riding up to the King's Approach, his castle is there before you can make it out, and does not pop up before your eyes. Going away it stays until the haze has it.

**The open country**

- [ ] Grass, sand and river banks go over into each other softly, and the grass of home is the same as the grass outside: no line at 200 m from the middle, and none at the edge of a world's square.
- [ ] No gaps or steps in the ground, also far off, and no far trees that stand in the air.
- [ ] Trees near you are real ones, those far off dark cones. Where the one becomes the other (about 170 m) it should not catch the eye.
- [ ] You cannot walk into deep water or out to sea. There are three fords, and one bridge on the road to the north-east. Cross that on foot, on horseback and with a cart.
- [ ] The two wheel ruts of the roads look like earth and lie on the ground, not over or in it. On a road you are faster.
- [ ] Travelers come along these roads and go on at the forks.

**From one place into the next**

- [ ] Go into each of the eight worlds by its gate. A trail leads over the pass and down to the road there. Say where it goes through a rock, a tree, water, or up a slope you cannot climb: it is found by the game itself.
- [ ] The mountains of no world stand in another's, or hang over its edge.
- [ ] "You come to ..." is said once, the first visit brings its gift, and the errand that asks for a visit counts it.
- [ ] Ride across an edge, push a cart across, take Tam across, lead a prisoner across: all of them stay with you. A horse you leave in the country is still there when you come back.
- [ ] Buildings and settlements of an old save stand where they stood in their valley, the right way round. So do its fields, its flag, its camp of outlaws.
- [ ] The Queen's Gardens and the Jewel Deeps can be seen from afar and walked into. The mine is dark, and light again as you come out.

**The gates of the challenge grounds and the maps**

- [ ] Six gates with two blue pennants and torches stand by the road to the Tourney Grounds. The first lets you in, the later ones say what opens them. Going home from one you come back out at that gate.
- [ ] The round map shows river, roads, woods and shore as you go, and home's bead on its ring. The large map shows the country round you.
- [ ] The travel map shows every place where it really is, and the names can be read in all eight styles, also on a phone.

## 18. Traveling by horse and by the merchant's cart

From `claude/one-realm`. The rules it follows are in `docs/rules/realm.md` ("Traveling"). The signpost no longer takes you anywhere for nothing, and E in a place no longer takes you home from wherever you stand.

**How to see it:** press M and then "Travel", or use a signpost: there is one at home, one by the road before every place, and one where you arrive in it.

- [ ] A place you have been to: with a horse of yours within 30 m (at home, one in the stable) the button says "Ride there", from anywhere. Without one, at a signpost, it says what the cart costs. It says how far it is and when you would be there, and the clock is right about that afterwards.
- [ ] A ride: you see yourself ride off for a moment along the road, it goes dark, and you come riding along the last stretch and stop where you arrive. No jerk, no moment under the ground, no look at a wall. From behind a house or a wall it only goes dark.
- [ ] With "less movement" switched on, and on the cart, it only goes dark for a moment.
- [ ] A place you have never been to only offers "Show me the way". The round map then leads you out of the gate and along the road, and stops once you are there.
- [ ] Tam, a prisoner on the rope and a hitched cart are with you at the end. So is a guard who has a horse and the order to follow, unless you go into a place: guards stay outside of it and go home.
- [ ] After two or three days, with some gold on you, robbers stop you now and then on a ride (seldom at first). You stand in the open country, they come up, and afterwards the map takes you on from there.
- [ ] Ride to a challenge ground: you are in it, and come back out at its gate.
- [ ] The travel map has a pin for home, whose name lies on no other. Look at it in all eight styles and on a phone, and at the button "Travel" on the large map.

## 19. A sky for every place

From `claude/one-realm`. The rules it follows are in `docs/rules/drawing.md` ("Light, sky, haze, grass"); the colors are one table, `src/game/data/airs.ts`. Nobody has seen them drawn: say which are too strong or too weak.

**How to see it:** ride from place to place in clear weather around noon. In the console `__kkenv.time = 0.27` is dawn, `0.5` noon, `0` midnight, and `__kkenv.raining = true` brings a shower.

- [ ] Each place looks different from afar and from within: a little gold at the King's Approach, deep blue at the Tourney Grounds, smoky brown at the Siege Camp, dark gray at the Rival Castle, rose at the Sister Keep, white at the Frozen Pass, green and dim at the Old Ruins, warm in the Queen's Gardens, cold blue at the Jewel Deeps. Buildings, people and grass keep their colors, but for the Rival Castle, where it is darker.
- [ ] Walk slowly into a place and out again: sky, haze and light go over bit by bit, with no jump at the edge. On the way to the Frozen Pass the high mountains of its painted sky come up slowly, with no dark flash as they do.
- [ ] What is far off always goes into the sky without a line, in each place, at noon, dusk and night, and in rain.
- [ ] A little snow always falls at the Frozen Pass, and nothing but snow. On the road there, rain ends before snow begins.
- [ ] Mist lies on the River Landing about dawn and dusk, a little at any hour in the Old Ruins.
- [ ] A shower goes on as you ride from one place into the next, and lightning still comes from one side.

## 20. Three new places: the First Builders' Field, the Barrow Moor and the Hollow Wood

From `claude/one-realm`. The rules they follow are in `docs/rules/own-places.md` ("The wild places"). Nobody has seen them drawn with the game's real bricks.

**How to see them:** follow the road from home (the travel map's "Show me the way" leads there): the Field lies to the west, the Moor to the southwest behind it, the Wood far to the northeast. In the console `__kkenv.time = 0` is midnight. An old game has to load as before.

- [ ] Walk into each from the road and out over its edge on another side: the ground goes on without a step or a line, and no tree stands on a brick or a way.
- [ ] Each is on the large map, the round map and the travel map, with its name, and its card has a picture. Its sky is its own: clear over the Field, gray over the Moor, green in the Wood.
- [ ] Watch the frame rate in the middle of each, on "Balanced" and on "Performance", above all in the hollow of the Wood.

**The First Builders' Field**

- [ ] Giants' bricks as large as houses stand half sunk in the grass. One can climb the ones with steps, and is stopped by the others.
- [ ] Three stone tables: E opens a riddle, to be laid with a handful of bricks. Try it in all eight styles, with the mouse and with a finger. A wrong try says what is wrong, and a solved one pays: 40 gold, then 60 gold and a jewel, then a royal drawing (or 150 gold for whoever has them all).
- [ ] Mistress Hawise, Piers and Young Tibb are there and talk.

**The Barrow Moor**

- [ ] The abbey has no roof, but its bell tower stands. One can walk through it, over the planks, and round the black pools, which are deep.
- [ ] After dark lights go about. Follow one: it goes on ahead and waits. Four of them come to rest over an old grave, where E digs something up (again after five days). Two of them go out over the water.
- [ ] By night up to five skeletons get up there, and are gone in the morning.
- [ ] The door in the barrow is the Crypt's: shut until its quest is done, and then one goes down by it and comes out at it again.

**The Hollow Wood**

- [ ] Six very large trees with a village on platforms round their trunks. One gets up by the stairs from the west, over every bridge, and into both houses, and nobody falls through a floor.
- [ ] Talk to Master Fulk by the round floor in the hollow, with a longbow or a crossbow. Ten marks come up one after the other, each with a light about it. All can be seen and hit from the floor, and 80 seconds are hard but enough. The first win pays 80 gold and 24 arrows, and after that 15 gold and 8 arrows once a day.
- [ ] Dame Isolde gives a falcon for a raw fish to whoever has none.
- [ ] Three old yews out in the wood (west, south and north of the hollow) give wood and a plank, again after three days.

## 21. The road at home and at the challenge grounds, with the real grass up to its edge

From `claude/one-realm`. It is `src/components/world/RoadPlates.tsx`: whatever is green on a road plate is not drawn, and the ground shows there. It was made without seeing the plates' own pictures.

- [ ] At home, from above in the build view and at the start of a new game: no dark green square beside the road, only grass, in one piece with the field. The road itself is as it was, with no holes in it and no green dots left along its edge. (If there are, `GREENER` in that file is the number to change.)
- [ ] The same at Richard's six challenge grounds, where the road also lies a little lower than before.
- [ ] The edge does not flicker, near by or from far above, and in autumn and winter the grass by the road goes over with the rest.
- [ ] The frame rate at home is what it was, on "Performance" too.

## 22. A living village: the infirmary, newcomers, ravens and guards for the settlements

From `claude/leo-cedric-war`. The rules are in `docs/rules/village.md` (from "Who comes to live with the player" on) and `docs/rules/chronicle.md` ("Ravens"). Nobody has seen any of it drawn. The numbers in it are first guesses: say what is too hard or too easy.

**How to see it:** a save with some villagers, a defender or two and at least one settlement. In the console `__kksettlements.nextDay()` turns a day over, and `__kksettlements.besiege('template-08')` puts raiders around the settlement at the Old Ruins (`template-07` is the Frozen Pass, `template-04` the Siege Camp).

- [ ] The infirmary can be built once Building 2 is learned: white walls and a green roof. Inside are three beds, a table and Ottilie, who has two errands. You can walk in, around the beds and out again.
- [ ] With an infirmary at home, a guard who is knocked down is up again in half the time, and the wounds of a guard who still stands heal while he has nobody to fight.
- [ ] The roster says what a guard is content with, and how much harder he strikes for it.
- [ ] With six people at home and life not good, nobody else comes, and the window of the land says why. With beds, fires, supper and huts for them more come, one a day, up to twelve.
- [ ] Roster, a defender, the page Watch: under Post stand the settlements. Send one: he is gone from the homestead, and when you ride there he stands near its flag, with his own weapon and armor. Talk to him. Call him home again.
- [ ] The lore (key L) has two new pages, Ravens and The realm. A raven's word appears at once at the edge of the screen and stands on its page as new until you have looked. In all eight styles, and on a phone.
- [ ] Besiege a settlement by the console: the realm's page and its people say so, it pays nothing, and no caravan can be sent there. Ride there: near its flag the fight begins, the card says how many are to be beaten, and your guards there fight beside you. When enough are down it is free.
- [ ] Besiege it and turn two days over: it is lost, a raven says so, and its guards are at home. Ride there and take it back.
- [ ] A save from before has all of this too, and nobody attacks its settlements in the first three days.

## 23. The Amber Coast

From `claude/one-realm`. The rules are the same as in section 20.

**How to see it:** follow the road from home to the south (the travel map's "Show me the way"). It is a beach with palms, in a light a little warmer than at home.

- [ ] The beach goes down into the sea without a step, and the sand goes over into the grass of the dunes. The palms look like palms from near by and from afar.
- [ ] The wreck: walk in through the hole in its side to the hold, where E finds something, again after a week.
- [ ] Five pieces of amber lie at the edge of the water each morning and glint. E picks them up. Marit by the hut buys them for more than the merchant pays.
- [ ] Three wild horses graze on the dunes. Ride one: it cannot be put into a stable.
- [ ] Speak to Joscelin from the saddle and ride the race: the next pole is golden with a light about it, the one after it white. A trot alone is too slow. The first win pays 90 gold and 3 leather, and after that 18 gold once a day. Leaving the coast, or running out of time, ends it.
- [ ] Little Oda and Old Harl are there and talk.

## 24. The Lantern Harbor

From `claude/one-realm`. The rules are the same as in section 20.

**How to see it:** the travel map's "Show me the way" leads there from home. It is best in the evening, when the lanterns are lit.

- [ ] The quay, the long pier, seven houses, the inn and the lighthouse. One walks up from the road on to the quay and out along the pier, and falls through nothing. Two ships lie at the pier.
- [ ] After dark seventeen lanterns and the lighthouse shine, and all go out in the morning. The frame rate stays as it was by day.
- [ ] Three nets hang from the pier: E hauls each in once a day.
- [ ] Captain Yrsa by her ship sells three things a day, each once, for less than the merchant, and buys one thing for more than he does. The next day both are others.
- [ ] Widow Tansy at the inn has a supper (5 gold, one is well again) and a bed until the morning (12 gold).
- [ ] Old Corvin, Bosun Wat and Merle are there and talk.

## 25. The Ember Isle and its ferry

From `claude/one-realm`. **How to see it:** speak to Ferryman Joss at the end of the harbor's pier, with 12 gold and without a cart.

- [ ] The travel map shows the isle out in the sea with no road to it, and says that only the ferry goes there. "Show me the way" leads to the ferryman.
- [ ] The crossing goes dark, some hours go by, and one stands on black ground by a landing stage. Joss is there too and takes one back. With less than 12 gold he does it for nothing.
- [ ] A mountain with fire and smoke in its top, and two glowing streams of it that flow down to the sea. Whoever steps into the fire is hurt again and again, and nobody is hurt on the path.
- [ ] By night a low red light stands over the sea in the north-east, seen from the coast and from high ground at home. It does not flicker, no hill in front of it glows, and it is gone by day.
- [ ] Follow the path past the smith Brand to the far side. In a ring of black rocks lies the dragon: it is on the ground (neither sunk in nor above it), its wings lie flat to both sides and its head is down, and it breathes slowly. (If not, `LIES` and `UP` in `src/components/places/IsleDragon.tsx` are the numbers to change. Nobody has seen it lie yet.)
- [ ] Walk up to it, and stand still whenever it stirs: it stays asleep. E takes something from its bed (gold and a jewel, again after eight days), and that nearly wakes it.
- [ ] Run up to it: it wakes, rises, turns to you and breathes fire at where you stand. Whoever keeps moving is not burned. Go far away and it lies down again. It cannot be killed.
- [ ] The frame rate on the isle, on "Performance" too.

## 26. The war: who holds what, errands, markets, the siege of the Rival Castle, the last battle and three endings

From `claude/leo-cedric-war`. The rules are in `docs/rules/war.md`. Nobody has seen any of it drawn. All numbers are first guesses.

**How to see it:** in the console `__kkwar.begin()` finishes the story up to the founding of the keep, and the war is on. `__kkwar.sway('template-07', 'leo')` moves the Frozen Pass toward King Leo (`'cedric'`, or `'own'` for away from both). `__kkwar.errand('goods')` gives you such an errand of John's: `letter`, `escort`, `goods`, `camp`, `foes` or `relief`.

- [ ] The travel map says on each of the eight places whom its people hold with, and what moved them last. The pins have a sign for it: a crown, a bull, or a flag for a settlement of yours.
- [ ] The lore (key L), page The realm, begins with all eight and whose they are.
- [ ] Burn down a camp of outlaws, or do an errand for somebody away from home: the place moves toward your side, and a raven comes when it is won. If you have sworn to nobody, it moves away from both houses.
- [ ] Four new quests follow after the keep: The Drums of War, Those in Between, Guards on the Border and Five Banners. An old save in which all quests were done has the first of them.
- [ ] Everybody who lives at one of the eight places has an errand of the realm once the war is on, beside their own, and another one two days later.
- [ ] A letter: carry it there and hand it in with whoever lives there. After its last day it is forgotten, and you are told so.
- [ ] A traveler: somebody walks behind you, through every world, and is beside you again when you have ridden ahead. Where they want to go three robbers wait. Beat them, then talk to somebody there to be paid. If the traveler is knocked down, the errand is lost.
- [ ] The King's Approach (John), the River Landing, the Siege Camp, the Frozen Pass and the Old Ruins each have a market: ask "What do you buy and sell here?" The window names the place, and says of a good how much more or less than at home they give for it.
- [ ] A caravan's desk names what the goods bring where it goes: wheat brings more at the Frozen Pass than at the Old Ruins.

**The siege of the Rival Castle.** `__kkwar.begin('bulls_castle')` brings the story to it. Ride to the Rival Castle.

- [ ] The castle is shut, also for a knight sworn to Cedric: King Leo's knights hold it then.
- [ ] Beside the way to the gate, some twelve meters before the bridge, E held sets up a siege camp. **Look where it stands,** and whether the ram stands before the bridge with room to push it: both places were chosen by numbers alone. If either is in something, say where it should be.
- [ ] Push the ram against the raised bridge. At the top it says how much of the gate is left. Two at a time the defenders come from the sides.
- [ ] Engines that stand finished at home can be set up at the camp, and hit the gate.
- [ ] When the gate is down (or `__kkcastle.gate()`), the bridge comes down and twelve come out, and then the one who keeps the castle: Gilbert the Bad, or Sir Baldwin the Tall.
- [ ] Afterwards the castle is yours: the realm's page has it among your settlements, guards can be sent there, and at the spot of the camp one collects its gold. Cedric is not at his camp any more, unless you have sworn to him.
- [ ] Get knocked out in the middle: the siege is over, and on the same day the gate is as far down as it was.

**The last battle.** `__kkwar.begin('last_battle')`, then the Tourney Grounds.

- [ ] A golden banner stands on the field between the two pennants. E held sounds the horn, and the words say for whom you fight.
- [ ] Your soldiers and up to four of your guards stand behind the banner and fight. Watch how smoothly it runs with about sixteen fighters.
- [ ] After 24 foes (30 for your own house) comes Cedric, or Sir Roland, or first the one and then the other.
- [ ] Try it sworn to King Leo, sworn to Cedric, and sworn to nobody. For King Leo there is a ceremony at the King's Approach. Then a window tells how the war has ended and what has become of the realm, in all eight styles and on a phone.
- [ ] Play on: errands and outlaws are still there, neither house attacks you any more, taxes and settlements pay a quarter more, and the lore has the ending again on the page The realm. The main menu offers New Game+.
- [ ] Lose it, or ride away: it can be begun again.

## 27. Cedric's castle in his own colors, his storm, and his engines

From `claude/cedrics-castle`. Play as a guest who has earned a knight's arms (or put `knights_arms` among the finished quests): Cedric and his engines are there from then on, the castle and the storm from the first day.

While it was built, the colors, the bull, the cloud with its bolts, the fog and the engines were laid over the game of commit `d809f63` in Chrome on David's PC, on the real models, and mended there until they looked right: by day from home and in the valley, and by night in the valley. The cloud cost a tenth of a millisecond a frame. What has not been seen yet is the finished thing as it runs: how the storm comes and goes, when it strikes and thunders, the drizzle, the switch for less motion, and the way through the engines on foot.

**How to see it:** stand at home and look south-west. Then ride to the Rival Castle.

- [ ] From home a great dark cloud stands over the mountains in the south-west, by day and by night. It is a heap that is widest low down, turns slowly, has no hard edge, and glows now and then where lightning is in it. No thunder is heard at home, and nothing at home lights up.
- [ ] On the way there the sky goes over into the storm bit by bit. In the valley the cloud is overhead, it drizzles, and the fog is so thick that the castle comes out of it as one walks up from where one arrives. One still finds the way.
- [ ] Lightning strikes somewhere in the valley every 7 to 20 seconds, never right beside you, and the thunder comes a moment later. Each bolt is one flash and does not flicker.
- [ ] Switch on "Stronger contrast" in the options, or "reduce motion" on the device: there are no bolts and no bright flashes, only a slow, soft glow in the cloud.
- [ ] The castle is black, gray and red. Nothing on it is blue, yellow or white any more, and one can still tell its stones apart by day. The hill it stands on is of dark ash with gray stones in place of the green one, and the great window in the tower over the gate is red. King Leo's castle and the Sister Keep look as they always did.
- [ ] The great banner on its back is red and shows Cedric's bull in its orange ring where the lion was, and so do the shields on its walls: the right way up, not cut off and not stretched. Three more flags with the bull fly over the castle: either side of the keep, and on the tower behind it.
- [ ] The half-built walls beside it are in the same colors.
- [ ] Round Cedric stand his siege tower, a ram with a bull's head, a catapult, a stone thrower, a cannon and a cart with blades, all looking at whoever comes. Each stands on the ground and in no tree. One walks to Cedric, round him and on to the gate without being stopped by any of them.
- [ ] While the story asks for the siege of the castle, and after it is yours, the engines are gone and the siege camp has the room.
- [ ] Beat Cedric: within half a minute the cloud thins out and a plain gray day is left. When he escapes, it comes back.
- [ ] The frame rate in the valley and at home, on "Performance" too, is as it was.

## 28. New buildings: the windmill, the chapel, the ravens' tower, the Lion Gate, the scribe's house and a tourney yard

From `claude/new-buildings`. You chose all six from the catalog's page. None of them has been seen in a browser yet: how they look is known only from drawings made of the same bricks.

**How to see them:** in the console this gives a guest's game all that they cost, and lets it build them; then set them down in the build view as anything else, and finish them with the hammer:

```js
const s = __kk.getState(); __kk.setState({ unlocks: [...new Set([...s.unlocks, 'building2', 'mining', 'smithing', 'keep'])], inventory: { ...s.inventory, wood: 100, plank: 100, stone: 200, iron_bar: 20, gold: 300, wheat: 20 } });
```

**The windmill** (Essentials; 12 wood, 24 planks, 24 stone; learned with "Cozy Beginnings", like the tavern).

- [ ] It stands on a foot of stone with a gallery round it and a red cap, and nothing in it hangs in the air or sticks through something else.
- [ ] Its four white sails turn slowly in front of it, clear of the gallery and of your head. When it rains they turn faster, and in a storm they race. While the game is paused they stand still.
- [ ] The sails are there only once it is finished. (The see-through picture of it before you build has none.)
- [ ] One goes in by its green door: two millstones on a shaft, crates and barrels. Villagers run in there from the rain as into other houses.
- [ ] Bake bread at a campfire: one baking of 2 wheat gives 2 loaves, where it gave 1. The crafting window says so and shows 2. Other dishes are as they were.
- [ ] The people of the homestead have two new things to say about it.

**The chapel** (Essentials; 6 wood, 18 planks, 36 stone; learned with "Stone Age").

- [ ] Pale stone on a gray foot, a steep blue-gray roof, three tall windows to either side, and before it a tower with a golden bell under a spire. The door is in the foot of the tower.
- [ ] At eight in the evening (`__kkenv.time = 0.832` and wait a moment) the bell swings and rings five times. **Listen to it:** the sound is reckoned by the game and nobody has heard it. It is louder nearby, comes from the side the chapel is on, and is still to be heard at the edge of the homestead. It follows the slider for effects.
- [ ] In the Roster everybody who lives there, the guards too, has "the evening bell" among what makes them content. Without a chapel nobody asks for one.
- [ ] Inside there are benches, and a table between two torches. Before the table, by day, it says that one keeps watch there by night. By night hold E: it is dawn, and a notice says that whatever strikes you does 15% less harm until midnight. The next day it does as much as ever.
- [ ] Villagers run in there from the rain, and speak of the bell.

**The ravens' tower** (Essentials; 6 wood, 14 planks, 32 stone; learned with "Stone Age"). It does something once you have a settlement: `__kkwar.begin()` gives you some.

- [ ] A slim, eight-sided tower of dark stone with a battlement, and on it a loft under a dark pointed roof, open to all sides.
- [ ] Three black ravens live up there. By day they take turns to fly a round, by night and in the rain they sit. (They are the original's parrot, painted black: do they pass for ravens?)
- [ ] Look at the tower and press E: the lore opens at the page of the ravens.
- [ ] A raven brings word the day before somebody attacks one of your settlements. Turn days over with `__kksettlements.nextDay()` until one comes, turn one more, and the attack is there. With guards sent there in time it is beaten back.
- [ ] `__kksettlements.besiege('template-08')`: now the tower offers to send a raven for help for 30 gold. Hold E. One raven is gone from the loft until the next morning, and with the next day riders have driven the raiders off. After that the raven rests for three days, and the tower says so.

**The Lion Gate** (Defense; 60 stone, 12 planks, 5 iron bars; learned with the keep). On the page it had another arch: this one is the gate of King Leo's castle, because its portcullis can move.

- [ ] It fills five squares of the building grid between two walls, with no gap on either side that one gets through. The golden lions' heads look outward, as the battlements of the walls do.
- [ ] E opens and shuts it, and the portcullis goes up slowly and down at a run. One walks and rides through while it is open.
- [ ] Roster, a guard's page, Post: "Lion gate, left tower" and "right tower". A guard climbs up behind the gate on a ladder and stands under the pointed roof behind the battlement, clear of its posts. One with a crossbow shoots out from there. You can climb the ladder too.
- [ ] Every guard on it adds to the warning before a raid, as one on a Watch Tower does.
- [ ] In a raid with a ram: the ram needs about sixteen blows before it breaks open, where any other gate bursts at the first. The gate can be repaired afterwards.
- [ ] Take the gate away while guards are posted on it: they walk round the homestead again.

**The Scribe's House** (Essentials; 8 wood, 16 planks, 8 stone; learned with "Cozy Beginnings").

- [ ] It is open to the front under a wide arch. One walks in up to the desk between the two bookcases, where the chronicle lies open.
- [ ] E at the house, "Read your chronicle", opens the chronicle straight away.
- [ ] While it stands, the chronicle keeps the last two hundred things that happened instead of the last forty. What was written down there stays when the house is taken away.
- [ ] Two of the villagers' talks are about it.

**The Tourney Yard** (Build, blueprints, beside the Rival Gatehouse). 21 pieces placed at once: a stand of honour, the bridge two duel on, a quintain, two banners, a long table, a market stall, and a fence with four torches. It costs 14 wood, 39 planks, 17 stone and 2 flowers together, and needs "Stone Age", "Cozy Beginnings" and "Forge Ahead".

- [ ] The outline shows the whole yard, about 25 by 14 metres. It turns with the turning key, and is red as long as one piece cannot stand.
- [ ] Nothing in it stands in anything else, and one walks in between the two torches at the front, round the quintain and over the bridge.
- [ ] Undo takes all 21 away at once and gives the materials back.

## 29. Settlements that grow: from a camp to a city

From `claude/settlement-phases`, all five parts of your plan "From a camp to a city". The rules are in `docs/rules/settlements.md`. **Nobody has seen it in the game yet:** the houses are known from drawings, the places of the houses from plans on level ground. The ground was measured in the game on January 1, 2027 (an older version of it): all three places are level for 40 m and more to most sides. Whether every piece really finds its place there is the first thing to find out.

**How to see it:** go to the Old Ruins (`template-08`), the Frozen Pass (`template-07`) or the siege camp (`template-04`), with a save that has a settlement there. Without one, stand there and type `__kksettlements.found('template-08')` in the console: it is founded for nothing, with the people who come with it. `__kksettlements.grow('template-08')` takes it one phase further for nothing, and `__kksettlements.nextDay()` finishes what is being built.

- [ ] **A camp** (as soon as one comes to a new settlement): three tents, a fire and two barrels round whoever founded it.
- [ ] **A farmstead** (after the errand that made it earn more until now): four huts, a well, a stockpile, six field plots beside the road and a paddock with two horses, first as building sites. A builder who lives there raises them, your hammer helps, and by the next morning all of it stands. A save from before gets camp and farmstead on the next visit, and nothing that you built there is moved or built over.
- [ ] **A hamlet:** talk to the founder: "How can this place grow?" It takes 6 people, 40 planks and 20 stone. A wall of stakes with an open gateway in the King's colors goes up round the plot, with three cottages, a long table, a stable, a windmill and a pond with three swans.
- [ ] **A village:** 8 people, 60 planks, 60 stone and level 3 in building. A tavern, a smithy, a market stall, an infirmary, a chapel, six trees and three more cottages. The tents are gone.
- [ ] **A fort:** 10 people, 40 planks, 160 stone, 10 iron bars, and all riddles of the First Builders' Field solved (the founder says so). The stakes come down and walls of stone go up a little further out: a corner tower at each end, the Lion Gate in front, and a smaller gate between two towers at the back. The huts make room for a weapons tower, a jail and two houses with two floors; four more such houses and two crossbow stations stand before the walls. The Old Ruins get an orchard besides, the Frozen Pass a mine, the Siege Camp a yard where engines are built.
- [ ] **A market town:** 12 people, 120 planks, 120 stone and level 5 in building. A fountain with water in it, lanterns that burn, three more market stalls before the gate, a storehouse, a scribe's house and three more houses. At the Old Ruins a garden begins behind the town, with an arch, flowers, trees and two ruined walls; at the Siege Camp two catapults stand there.
- [ ] **A river port:** 14 people, 160 planks, 80 stone, 20 iron bars, and a trade with the captain in the Lantern Harbor. None of the places has water, so a river of about 47 m is laid beside the town, to the right as one looks out of the gate: a quay with cranes, a trader's ship, a rowboat, three bridges with torches, a water mill, a lighthouse with a fire, a ravens' tower and two harbor houses.
- [ ] **A walled city:** 16 people, 80 planks, 320 stone, 40 iron bars and level 7 in building. High walls with spired turrets and a second Lion Gate go round all of it but the river, with a moat in front and on the left, a bridge with torches to the gate, two cannons and four more houses. Besides: a pond with swans in the garden of the ruins, two watch towers before the gate at the pass, a second wall with a gate behind the siege camp. The moat is missing where the ground is not level, and the wall where there is a hill: look whether that is acceptable, above all on the left of the Old Ruins.
- [ ] **A castle town:** 18 people, 120 planks, 400 stone, 60 iron bars, and Cedric's castle taken. A castle of the original's pieces on a hill behind a drawbridge, with four towers, a jewel tower, a jail tower, a catapult and a yard for tournaments: behind the town at the Old Ruins, to the left of it at the Frozen Pass, across the river at the Siege Camp. The keep and the towers stand on the hill and neither in it nor over it.
- [ ] **A city:** 21 people, 240 planks, 480 stone, 80 iron bars and level 9 in building. A great church with two towers, an aqueduct whose water falls into a basin, houses with three floors where the cottages were, two more of them and one of the harbor, a stone thrower and a small castle before the back gate. Besides: a fountain in the garden of the ruins, four more watch towers at the pass, a siege tower, another engine and a second yard at the siege camp.
- [ ] The water of the aqueduct runs on from one length to the next, and falls from the spout into the middle of the basin without a gap. The great church can be entered: benches to either side, a table with a cup at the end, and lights.
- [ ] **Raiders breach the walls:** `__kksettlements.besiege('template-08')`, and then `__kksettlements.nextDay()` until the place falls. Four lengths of its stone walls are breached or in ruins then. Win it back: they are building sites, and whole the next morning. Walls of your own are untouched.
- [ ] **A tournament** is held on every day whose number can be divided by seven, from the castle town on. Its gold is twice as much on that day, and a raven tells of it if you are elsewhere.
- [ ] Guards who fight without you stand longer behind walls: by a tenth in a hamlet, by a quarter in a fort, by half in a walled city and by four fifths in a city.
- [ ] The river: its water drifts and lies within its banks, its ends are round, and the lengths join without a gap. One wades through it, and walks and rides over the bridges. The villagers go round it.
- [ ] The ship sits in the water and not on it, and sways a little. Three gulls fly round its mast by day, and none by night or in the rain. (They are the original's parrot in white: do they pass for gulls?)
- [ ] The wheel of the water mill stands over the water, turns, and turns faster while it rains.
- [ ] At home a river can be laid by lengths with an end at either side, and ship, rowboat, mill and bridge can be set down on it.
- [ ] The town houses come in nine colorings, three of them with three floors, and all of it can be built at home too: great church, aqueduct and its waterfall, mine, engine yard, moat, nine town houses, fountain, lantern, cottages, well, tent, pond, paddock and the gateway for a palisade. Inside, a town house has one room.
- [ ] The walls of stone are closed all round, stand on the ground everywhere, and both gates open, shut and let people and riders through. At the Frozen Pass the trees and rocks that were in their way stand further out.
- [ ] The wall of stakes is closed all round, but for where a tree or a rock stands in it (the Frozen Pass has some there). One gets out through its gateway on foot and on horseback, and its people do too. (It cannot be shut. The fort gets a gate that can.)
- [ ] Nothing hangs in the air or sinks into the ground out before the wall, and nothing stands on the road, in water or in a rock.
- [ ] The people who live there sleep in the tents, huts and cottages. Inside a cottage there is a fireplace, a bed, a chest and a table.
- [ ] The swans swim round the pond, look where they swim, and rest now and then.
- [ ] A hamlet has room for 8 people and 5 guards, a village for 10 and 6, a fort for 12 and 7, a market town for 14 and 8, a river port for 16 and 9, a walled city for 18 and 10, a castle town for 21 and 11, a city for 24 and 12. From the village on they hold out for three days against raiders, smaller ones for two, a river port and a walled city for four, a castle town and a city for five.
- [ ] A hamlet makes 2 of its own goods a day, a village 4, a fort 6, a market town 8, a river port 10, a walled city 12, a castle town 14, a city 16: wheat at the ruins, iron ore at the pass, planks at the camp. They come with its gold, for five days at the most.
- [ ] The lore's page "The realm" says what each settlement is and what comes next. The chronicle, the villagers, people on the road and, if you are elsewhere, a raven tell that it has grown.
- [ ] Frames a second in a river port and in a finished city with everything in view, by day and at night. A city is some 180 pieces, and this has not been measured.

**Another place than in the plan:** the bridge with torches, which it had in the village, came with the river.

## 30. Music

From `claude/game-music`. The rules are in `docs/rules/music.md`. Which recordings there are says `public/music/pieces.json`. **The eight recordings are not in the repo, and stay out of it (David, December 31, 2026), so a clone of it is silent:** David has them as `castle-music.zip`: unpack it in `public/`, so that there is `public/music/home.mp3`. Without them the game is silent and nothing else changes. **Nobody has heard it in the game yet:** which piece plays when is known from the tests, and the recordings themselves were chosen by what Suno's own listening tool says of them.

**How to see what plays:** `__kkmusic.state` in the console: `wanted` is the piece that goes with where you are, `piece` the one that is heard (null while it is quiet), `quietFor` how many seconds of quiet are left.

- [ ] **Without the recordings** the game runs as before; the console shows one missing file for each piece that was wanted, once, and no error of the game's.
- [ ] **The front door:** after the first click or key the title's piece plays, and goes on from screen to screen without a break. (No browser plays anything before the first click.)
- [ ] **At home by day** there is a calm piece. It ends by itself, and then it is quiet for one to three minutes.
- [ ] **On the road, in the night, in the great hall, at the Tourney Grounds and the Lantern Harbor, in the Crypt and at Cedric's castle** another piece comes in, softly, within a few seconds. Walk to and fro across the edge of a place: it does not change each time.
- [ ] **A raid** (`__kkdirectors.raidForce.current = true` in the evening): the drums come in at once as the raiders come near, and leave about ten seconds after the last of them. Then the piece from before goes on where it was. One robber on the road brings no drums.
- [ ] **Somebody speaks** (talk to King Leo): the music drops, and comes back after the last word.
- [ ] **The pause and the options** make it softer, and a hidden tab stops it. Back in the game it goes on.
- [ ] **Options, Sound, "Music":** at 0 nothing plays and the network tab shows no file from `/music/`. "Surroundings" does what it did before. An old save and old settings keep all their values.
- [ ] Is the music behind the other sounds at the usual volumes? All pieces about as loud as one another? A piece that is too loud or too soft gets a `level` in `pieces.json`.
- [ ] On an iPhone or iPad the slider works too.

## 31. New voices for the people of the realm

From `claude/character-voices`. The rules are in `docs/rules/voices.md`.

**How to see it:** the recordings are not in the repository, and stay out of it (David, December 31, 2026). David has them as `castle-voices.zip`: unpack it in `public/`, so that there is `public/voices/man_old/hello_day.mp3`. Without them the game has to be as it was before. To hear one line at once: `__kkvoices.hear('man_old', 'hello_day')` in the console; `__kkvoices.linesOf('man_old')` names them. Nobody has heard any of it in the game yet, so sound has to be on, and somebody has to listen.

**What to check**

- [ ] Without the folder `voices`: villagers, Tam, the merchant, raiders and guards sound as before, and the console names three missing files at the most.
- [ ] Whoever of your people you talk to greets you by the hour, in a voice of their own that stays the same. Talked to again within a minute and a half they say something else, and it is what the window shows.
- [ ] Women have a woman's voice and men a man's, also with the newer names (Denise, Gilda, Maude). Those names wear women's clothes now too; they wore men's before.
- [ ] As you walk by somebody, one of them says a word about their work or the day, with the words on the screen. Not everybody, not all the time, and nobody twice in a row the same.
- [ ] At the table in the evening they speak of supper, at night of bed.
- [ ] No two speak at the same time, also in a raid.
- [ ] A raid: somebody cries out as it is announced; a captain calls out and the band shouts after it; the thief at your stores, the raider at your wall, one who sees you; your guards answer an order, see the enemy and say so when they are knocked down; a cheer when it is beaten back, and none when it is lost.
- [ ] Captains: a man and a woman (Edith Adder, Agnes Heron) each in their own voice. At their camp they call out too.
- [ ] Tam: talk to him several times; in a fight, hurt, struck down, up again, and as night falls.
- [ ] The merchant: as you open his window, buy, sell, have no gold for anything on his page "Buy", and leave.
- [ ] Alric, Beda, Fenwick, Torvald, Garrick, Wyeth, Bess, Ottilie, Corwin, Cutter, Perrin and Aldous; the people of the Queen's Gardens, the mine and the newer places; and travelers on the road.
- [ ] How loud they are beside the King's court, the surroundings and a fight. Where somebody is 40 meters off they are half as loud, and they come from the side they stand on.
- [ ] Nothing of a line is cut off at its beginning or end, and nothing strange sounds behind it (soft music lay under eight of the twelve recordings and was taken out).
- [ ] Options, Sound, "Voices in passing" off: all of these are silent, and the words of those who call out are still to be read.

**Not in it:** new voices for Marit, Captain Yrsa and Mistress Hawise, two lines of the captains who are women, and the children.

## 32. More than sixty known faults, mended

From `claude/known-faults`. What was wrong is no longer on the list in `docs/known-faults.md`; what is left there is still wrong. **Nobody has seen any of it in the running game:** each was mended from the code and is held by a test. So look above all for what a mend may have broken beside it.

**How to see it:** a grown homestead with walls, a gate, a stable, guards and a few villagers, best a copy of an old save. `__kkdirectors.raidForce.current = true` in the evening brings a raid, `__kkSiege.begin()` the dragon, `__kkDamagePlayer(999)` knocks you out, `__kksiege` is the siege of a stronghold and `__kkcampaign` what runs in Richard's challenges.

**Saves, and going on where one was**

- [ ] An old save loads with everything in it. Save, leave and load: you stand where you stood at home (up to 200 meters from its middle), not at the old spot, and not inside anything you have built there.
- [ ] A save that is damaged in one entry is loaded without that entry, and the menu says that something was left out. (Make a copy, and give one building `"x": "abc"` in it.)
- [ ] Load a second game without loading the page again: its story lines are said, no arrow of the first game flies on, no words of a ceremony from before.
- [ ] "Not saved" goes away as soon as the game has been saved. Play time stands still in a hidden tab.
- [ ] A villager is where they had got to when you come home from elsewhere, and a merchant has earned meanwhile.
- [ ] Gold you pay for land or a shield does not go down in "earned in all". Pushing against a wall makes no distance.

**Windows and the controller**

- [ ] With a controller only: the title, signing in as a guest, making a knight, the options, a pause, the deeds, the help, and back. B goes one step back. A button that is held as a window opens presses nothing in it. With two controllers plugged in, the one you used last counts.
- [ ] Open the options, the deeds and the help from the pause in the middle of a raid: the world is still there behind them, and at once again when you close them.
- [ ] Take one model away from `public/assets/`: only that thing is missing, and the rest of the world stands.
- [ ] After a ceremony the camera is back where it was before (the second round still found it behind you). No offer of land shows during it.

**Your own people and walls**

- [ ] Villagers, the merchant and settlers go through gates and doors, and round walls. At a gate that is shut they pass all the same. Wall somebody in: they wait three seconds, and are let through then.
- [ ] In narrow places (between trees, a rock beside a table, the gap between hall and castle wall) nobody stays stuck, and nobody trembles on the spot.
- [ ] A yard is said to be closed where nobody can walk in, also with walls turned freely and away from the middle, and not where there is a gap one fits through.
- [ ] A table or a tavern that no way leads to is nobody's in the Roster, and they eat by the fire.

**Raids, guards, the dragon and Cedric**

- [ ] The raiders' ram makes for the gate that bars their way and not for a garden door. It strikes a wall wherever its head is.
- [ ] A raider on a ladder climbs over the battlements. None wanders about lost on the far side, and a skeleton from afar comes round to the open gate.
- [ ] While you are in a house, raiders and skeletons wait at its door; none is in the room with you.
- [ ] Stand in a stall of the stable: they come in at its open front.
- [ ] Get knocked out far from home: the foes there are gone, those in other places are not. A dragon over the homestead is gone as you wake.
- [ ] Leave home in the middle of a dragon's attack or a raid. The attack goes on there and ends, and is not there from the beginning when you come back. A raid that neither side can win is settled after four minutes, and so are the men whom Cedric leaves behind.
- [ ] The dragon comes with the horn alone, without Cedric's war cry, and whoever screams lives at home. Each of the great attacks comes at most once in a night.
- [ ] Two guards at one tower and three at one long wall stand beside each other. A rally point called at a house lands before it. A guard who takes up another trade gives the weapon back to the Armory.
- [ ] Villagers who fight turn to the next foe at once, and strike nobody up on a wall from its foot.

**Building**

- [ ] Take away a lower piece: what stood on it comes to rest on what is below, or on the ground. Put the piece back, and everything is on it as it was. (What already hung in the air in an old save stays there.)
- [ ] The Grand Keep can be turned as it is laid and as it is moved, and its walls, its gate, the guards' posts and the way out of its hall go round with it.
- [ ] In the build list no large piece is called "Castle Piece" for 6 stone that the workshop should give. What was built of them before still stands.
- [ ] Two castle walls laid crosswise both stand on the ground. The doors and windows among the original's bricks open and shut.
- [ ] The build view looks down at the same angle over hills.
- [ ] Builders pass over a ruin that the stores cannot pay for, and go on.
- [ ] The castle's taxes count the people of the homestead alone.

**Siege camps and Richard's challenges**

- [ ] A stronghold: the camp offers the engine that it then sets up, says when there is no room, and does not stand in what you built. A gatehouse that is battered down is rubble. No building and no claim within the band's walls.
- [ ] Leave your ram at the gate of a stronghold while a hired crew fires at it: their shots do the ram no harm, however long it stands there. A shot of your own still does, and so does everything else that did.
- [ ] Shots and people are stopped by the engine of an enemy crew, and it stands on when its man has fallen.
- [ ] At a challenge ground the way home takes a key that is held, a second and a half.
- [ ] The third: the cannon cannot be built on its own mark. The fourth: nobody walks or shoots through Cedric's tower, nothing can be built in its way or the soldiers' until the challenge is passed, and one is told why. Afterward the cannon and the catapult are gone from the road once you are thirty meters off.

**Not mended, and why:** the Springboard and the Drawbridge Front need the original's models. Raiders wade through a ditch that leaves them no other way, or a moat would make a raid endless. How a raid is reckoned without you is for David to decide. The sections of `docs/known-faults.md` on windows, people and the world, speed and tidying were not part of this.

## Mended while testing

On December 31, 2026 commit `d809f63` was played through in Chrome on David's PC (RTX 2070, 1360 by 599, quality "Ultra" unless it says otherwise), as a guest. Sections 2 to 7, 9 and 11 to 13 were gone through, and of 15 to 19 what is told below; sound was off, and none of it was seen on a real phone.

**Seen and in order:** the great hall, its stones, windows, pictures and shield; the living chessboard, a full game against Wystan as a page and one begun against him as a knight; every element on bow and crossbow; the seven metals; names; guards and Tam with their own pieces, also in a fight; the Crypt, the mine, dragon fire (the green one's and the black one's), cannon, powder and lightning at night, a raid with torches, Cedric's camp fire; all six challenges from the first word to Cedric in his jail, with the gathering race (31 of its 75 seconds at a run) and the ring race (all five on foot, 53 gold); all ten places of the realm, the bridge, a ford and deep water, the cart and the ride; the windows in metal, chrome, leather, vellum and almanac.

**Milliseconds a frame** (16.7 are 60 frames a second): at home 10, by night in a raid 13; the great hall 9 to 10; the Crypt 5; the mine's hall 18, its lake 14; the challenge grounds 5 to 8; the other places 5 to 12; open country 7 to 11; all of the chessboard in view 18 to 20 on every quality. A gallop of 1.1 kilometers had ten jolts of 40 to 134.

**Mended:**

- [ ] The red plume of a helmet turned to metal with it. It stays red.
- [ ] The dragon's breath was a dotted line of single flames. It is a jet.
- [ ] At the gate of the Queen's Gardens a frame took 23 milliseconds, a third of it for the people of the chessboard, whom one hardly sees from there. Each of them is one shape from afar now (15.6 in a trial). Look at them from the gate, and as you come nearer than 45 meters: nobody should jump or change color.
- [ ] Whoever stood in the daylight on the island in the mine's lake saw everything through gray. The beam is thin now where one stands in it, and as bright as before from the shore.
- [ ] In chrome, leather and brick the button "Map" fell into a second row at the foot of a middling window. The letters of the keys go first now.
- [ ] In the almanac style "Essentials" and "Windows, decor" were cut in two in the build view.
- [ ] React's warning about a `key` in the satchel's goods.

- [ ] Roads and trails had hard, jagged edges, the ground came through the trails, and these ended in a point on top of a paved road (the King's Approach, the River Landing, the Rival Castle). They thin out into the grass now, and at their end into the road. Look at them on slopes too, by night and in rain, and at the bridge.
- [ ] The merchant's cart set one down with one's back to the place. One looks at it now, as after a walk through its gate. (On horseback one still looks along the road one came by.)
- [ ] Far out in the open country the sign by the round map said "The Homestead". It says "The Open Country".

**Not mended:** on the chrome style's travel map the pins of the challenge grounds lie on the names beside them in a low window (1360 by 599).

**A matter of taste:** the Crypt has no roof, one looks up into a dark sky. It never had one.

### The second round, on commit `9fb498f`

In the night of January 1, 2027, the same way, in "Glass" unless it says otherwise, and with the sound off again. Sections 20 to 29 and the ten points above were gone through by the console's helpers; not by riding every meter of it.

**Seen and in order:** a settlement at each of the three places from the camp to the city, their walls, gates, river, ship, mill, quay and lighthouse, the great church, a breach and its mending; the six new places, the riddle "The Gate", a light of the moor, all ten marks of the archers' contest, the ferry, the dragon asleep, robbed, awake and breathing fire; the map's signs, a market, an errand with a traveler, the whole siege of the Rival Castle up to Gilbert the Bad, the last battle, the endings for a house of one's own and for King Leo; guards at a post, ravens, the chapel's night watch, a raven sent for help, all six new buildings; Cedric's castle, his engines, the cloud from home by day and by night, and lightning.

**Milliseconds a frame:** a full city with 21 people 15 to 24 (by the processor, and more than half of it shadows), on "Performance" 13 to 15; the six new places 8 to 11; the siege 17; the last battle 13; Cedric's valley 13 to 14; the gate of the Queen's Gardens 18.

**Mended:**

- [ ] The last battle was lost by beating Cedric in it: that can make one a Marshal, and the King called one away for it on the spot. He waits now until a fight is over that is lost by leaving it (`src/game/summons.ts`), a siege too.
- [ ] Nobody could walk up the bridges of a river port, for the first step was too high. They are a piece of their own now, "Bridge with Torches", with a ramp at either end, and can be laid at home.
- [ ] In a city each lamp draws its shadows less often now, in turn, and by day less often still. In a trial that saved 1 to 3 milliseconds. Look whether a shadow jerks.
- [ ] In summer and autumn all bare ground went over to green with the grass: the Ember Isle was a green hill with fire in it. Only the snow lies on it now.
- [ ] The paved roads at home and at the challenge grounds had a hard edge, and a dark line between two plates. They thin out into the grass as the trails do.
- [ ] From afar the people of the chessboard had white faces and white coats. They have the colors of their pictures.
- [ ] What has just happened was told on top of the button that closes a talk. It stands at the left while somebody talks.
- [ ] The siege camp stood in between Cedric's horses. It is five meters farther to the right.
- [ ] In a battle or a siege, and before the King, one was offered the ground to build on.
- [ ] A soldier of the last battle stood on the figure that riders aim at.
- [ ] After a journey Tam stood right before one's eyes. He is a step behind now.
- [ ] A crate stood in the middle of the way on the Ember Isle, and the lines of the war's ending had no room between them.

**Not mended:** at the camp of a settlement one of the settlers stood on top of a tent for a while. (After a ceremony one still saw oneself from behind: that is mended since, in section 32.)

### The third round, on commit `2e6e4454`

Later in the same night, in "Glass", and with the sound off. All by the console's helpers, and the browser's window was minimized for most of it, so nothing is said here of its speed but one figure.

**Seen and in order:** all eight pieces of music and all 226 spoken lines are there, can be read, and belong to where they are asked for: the music changes with the title, home, night, a market, a feast, a battle and a dark place. Nobody has listened to them. Of the second round: the last battle to its end and the King after it, the city's bridges, the Ember Isle in summer, the paved roads, the people of the chessboard from afar, the news beside a talk, Tam after a ride; a full city at night took 14 to 16 milliseconds a frame. Of section 32: a save with a damaged piece; the spot one loads at, twice without loading the page again; villagers through an open gate, round the walls, and out again where they are walled in; the ram on its way to the gate; a raid and a dragon that one leaves behind; raiders while one is in the keep; waking at home; lifting a wall out from under another, two walls crosswise, the Grand Keep turned, with its gate and its hall; a stronghold stormed, its gatehouse rubble, and the player's ram at its gate unharmed by two hired crews; the title, the pause, options, deeds and help with a controller (a made-up one).

**Mended:**

- [ ] Whoever took up a controller after using a mouse did not see which button it stood on. There is a ring round it.
- [ ] Every talk opened with a dark frame round its first line, "1 of 4", with a mouse and keyboard too. It has none until the d-pad goes there.
- [ ] One was offered the ground to build on at the siege of a stronghold, and while its camp was stormed.
- [ ] Tam stood right before one's eyes at a challenge ground and wherever else one comes by a gate, a raven or a fall. He is a step behind, to the right.
- [ ] The siege camp before the Rival Castle could still stand among Cedric's horses: what had been in its way once counted for good. It is looked for anew each second.

**Not looked at:** the camera after a knighting, a villager who wants to walk through a shut gate, a raider on a ladder over the battlements, doors among the original's bricks, the third and the fourth challenge, a real controller.

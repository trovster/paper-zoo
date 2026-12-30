![Paper Zoo: Read between the leaps.](public/assets/img/og-image.jpg)

# Paper Zoo

> **Read between the leaps.**

[![Play Paper Zoo](play-the-game.svg)](https://paper-zoo.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/paper-craft/paper-zoo/)

An origami animal game, built with three.js. Choose a paper and an animal, watch the sheet fold itself, then press down and let go to hop from one stack of library books to the next. The longer you press, the further it goes. Judging the spring is the skill.

There are six animals and nine papers: lined, graph, newspaper and six colours. The paper only changes the look.

| Animal | What it's like |
| --- | --- |
| Frog | Good at everything |
| Rabbit | A quick press and a high hop |
| Crane | Opens its wings and glides down |
| Fox | Long, low and fast |
| Kangaroo | A slow press, and the furthest reach |
| Cat | Its claws catch the edge, so it's the easiest |

The animal always faces the next stack, so there's nothing to aim. There's no meter either: how far it has sunk is how far it will go. Your score is how many stacks you land on in a row, and each animal keeps its own best. Land within 2 cm of the middle and the book gets stamped. Miss, and it hops back to the last stack and starts again from nought.

The stacks shrink and spread out for the first 20, then stay that way. Further along the table are the encyclopaedias, the atlases and the librarian's desk.

| | Touch | Mouse | Keyboard |
| --- | --- | --- | --- |
| Hop | Press anywhere, then let go | Hold the button, then let go | Hold Space, then let go |
| Change your mind | Slide your finger away first | Drag away first | Escape |
| Fold another animal | The paper button | The paper button | N |
| Pause / take a screenshot | Buttons, top right | Buttons, top right | P or Escape / C |
| Mute | Button, top left | Button, top left | M |

It's in the same school as [Whoosh](https://github.com/trovster/whoosh), [Crumple Zone](https://github.com/trovster/crumple-zone), [Flick](https://github.com/trovster/flick) and [Drift](https://github.com/trovster/drift).

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`. `npm test` checks the hops, the stacks, the row and the folding, including that every animal can reach every stack, and 10,000 random presses. `npm run build` type-checks and builds `dist/`, including `sw.js`, which stores the game so that it plays offline.

Add these to the URL to jump to a view:

- `?animal=frog|rabbit|crane|fox|kangaroo|cat` and `?paper=lined|graph|news|red|orange|yellow|green|blue|pink` choose for you.
- `?stack=20` skips the folding and starts that many stacks along.
- `?touch` shows the hints for touch, and `?stats` the frame rate, triangles and draw calls.

How it works:

- `src/sim/` has no graphics in it. `Animals.ts` is a table of how each animal springs, `Hop.ts` turns a press into a hop, `Stacks.ts` places the next stack, and `Play.ts` keeps the row. `Folds.ts` says where each corner of the creased sheet ends up.
- `src/game/AnimalView.ts` folds the sheet by moving every corner from the flat page to the animal, so the print stays where it belongs.
- `src/game/LibraryView.ts` builds the library, a bay at a time as you reach it. The camera never turns, so there's nothing behind it.

Everything is drawn and every sound is made in code. The logo, icons, launch images and social card are described in [docs/artwork.md](docs/artwork.md).

A push to `main` tests, builds and deploys to GitHub Pages.

## Licences

[three.js](public/assets/licenses/three.txt) (MIT) and the [Outfit](public/assets/licenses/outfit.txt) typeface (SIL Open Font License).

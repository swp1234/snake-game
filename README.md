# Snake Game

Snake on a 15 by 15 plate, with three boards (walls, no walls, blocks), three speeds, golden apples and scissors that halve the tail. The first swipe, arrow button or arrow key starts the run. 12 languages.

- `js/app.js` holds the rules, the drawing and the buttons. Everything counts in steps, so a pause never eats into the time of a golden apple. A crash waits one extra beat for a late turn.
- Best scores stay in this browser (`snake_v2`).

## Measurement

`snake_view` → `snake_start` → `snake_progress` → `snake_complete`, each once per page load.

- Choosing a board or a speed and playing again do not count as a start.
- Start requires a first direction; progress requires the first completed movement; completion requires game over.
- `snake_share` and `snake_related_click` carry no score, board, speed, language or URL.

## Advertising

Ad serving is suspended for the invalid-traffic restriction that began on 2026-09-03. No ad code of any kind is on the page.

## Verification

Run `npm run verify:snake-suspension` and `npm run verify:apps -- snake-game --all-langs` from the portfolio root.

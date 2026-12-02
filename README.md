# VERDANT VALE — Gardening Game

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/0xDsky/verdant-vale-gardening-game/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/0xDsky/verdant-vale-gardening-game/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

A canvas gardening game for [make.fun's best gardening game bounty](https://make.fun/bounty/best-gardening-game-20261201-2200). Tend **24 plots** across **16 days and 4 seasons**: plant 5 crops (Tomato, Carrot, Pumpkin, Lettuce, Strawberry — each with its own growth time, price, and favorite season), water with the can, sell the harvest at the market (prices change daily), and fight weeds, aphids, and the weather. Rain waters everything for free; winter covers the vale in snow.

## How to play

| Control | Action |
|---|---|
| Mouse | Aim the watering can, click plots |
| Click a plot | Plant / water / harvest |
| Market panel | Buy seeds, sell harvest |
| Keyboard | Shortcuts for tools and market |

- **Crops** grow in stages and glow READY when ripe — harvest before they wither.
- **Weeds** steal water and space; **aphids** eat leaves. Clear both fast.
- **Seasons** change the sky, hills, and what grows best; prices shift every day.
- **16-day calendar**: finish the season with the biggest harvest.

## Run it

```sh
node main.ts
# game/ + screenshots/ are copied to the output directory, dossier.json is written
```

No build step, no network requests: `game/` is plain static files (vanilla canvas 2D, no external assets). Sounds are synthesized live with WebAudio — there are no audio files.

## Screenshots

![Summer Day 6, beds full](screenshots/1-summer-play.jpg)
![Spring Day 1, first planting](screenshots/2-spring-start.jpg)
![Autumn Day 9, market open](screenshots/3-autumn-market.jpg)
![Autumn Day 12, full harvest](screenshots/4-autumn-harvest.jpg)

## Layout

- `main.ts` — the hand-in program: copies the game and screenshots, writes the dossier.
- `game/index.html` — the page shell: one canvas, one script.
- `game/game.js` — the game itself: plots, crops, seasons, market, pests, weather, autopilot for staged screenshots.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see [LICENSE](LICENSE).

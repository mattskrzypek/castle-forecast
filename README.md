# Castle Forecast

Odds of which Path of Exile 2 castles will be captured in the next 24 hours, for all four Conquerors of Wraeclast leagues. Every daily forecast is locked in advance and scored in public against a simple rule: pick the ten weakest castles that touch an enemy.

![The Castle Forecast page](docs/screenshot.png)

## Run it

Needs Node.js 22 or newer. There are no packages to install.

```sh
node bin/update.js           # collect once and rebuild the site data
node bin/update.js --watch   # the same, every five minutes
node bin/serve.js            # preview at http://127.0.0.1:4170
node --test
```

`site/` is static and can be hosted anywhere once `site/data/` has been built.

## How it works

| Path | Job |
|---|---|
| `src/feed.js` | Fetches and validates GGG's feed |
| `src/history.js` | Stores snapshots in `data/history/`, one file per UTC day, and works out which castles fell |
| `src/forecast.js`, `src/model.js` | Logistic regression per league, refitted on each update from the last 21 days |
| `src/scorecard.js` | Decides when to lock odds and scores them |
| `src/chronicle.js` | Writes the daily war summary |
| `bin/backfill.js` | Seeds empty history from other trackers' Git history |

`data/forecasts/` is the record of locked odds. Only ever append to it. Entries marked `replay` were reconstructed from backfilled data and are never counted in the live score.

## Hosting notes

- The collector needs a machine that is always on. A tracker using a 15-minute GitHub Actions schedule got a snapshot only about every five hours.
- The API sends no CORS header, so browsers can't call it directly.
- The page warns visitors when data is more than 30 minutes old, so publish more often than that.
- The locked odds are only convincing if they are published before the outcome. Push `data/forecasts/` when it changes.

## Credits

Castle data comes from [GGG's public API](https://pathofexile2.com/news/13210). History before launch and trade league castle names come from [poe2-castle-map](https://github.com/moranmoa/poe2-castle-map) and [Wraeclast War Room](https://github.com/ArataCoder/wraeclast-war-room), both MIT licensed. The Barlow typeface is under the SIL Open Font License (`site/fonts/LICENSE`).

This is a fan project. It isn't affiliated with or endorsed by Grinding Gear Games.

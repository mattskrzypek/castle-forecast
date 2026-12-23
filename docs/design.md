# Design

**Goal:** give the PoE 2 community a daily castle forecast it can check. Good war maps already exist, so the map here supports the forecast.

**Stop rule:** after 14 live days, if the forecast's top ten hasn't beaten the simple rule, retire it and keep the chronicle.

## Approaches considered

| Approach | Trade-off |
|---|---|
| Rank by a hand-made score | Simple, but gives no real odds |
| **Logistic regression per league (chosen)** | Gives real odds, explains itself and works on a few days of data |
| Larger model | Can't be justified on five days of history |

## Decisions

- **One model per league.** Pooling made commander counts stand in for the league and worsened the trade odds.
- **Hostile neighbours matter most.** They separated losses from holds better than strength did.
- **"Under attack" is shown but not modelled.** It appeared only a handful of times in the backfill.
- **Unknown stays unknown.** GGG reports only the latest capture, so a feed gap can hide one. Those castles are left out of the score.
- **Live and replayed results stay apart.** The model's inputs were chosen after looking at the replayed days, so those results flatter it.
- **Player names** are shown without their number, and nothing profiles when individuals play.

## Look

Reading this as: a live forecast for PoE 2 players, in the style of a weather-service bulletin. Dial: ENERGY 2 / RHYTHM 2 / MOTION 1.

- **Threat contours** are the motif: isobars drawn from the odds themselves.
- **Red** means threat, focus or the current choice, and nothing else.
- **Factions** have a colour and a shape, so colour is never the only cue.
- **Barlow** comes from road signs and stays legible in dense lists and numbers.
- **Light and dark** both ship, following the visitor's system setting at first.

## Recovery

Agreed 2026-12-23. The GitHub repo is the record; the collector holds a working copy.

- **Acceptable loss:** about 15 minutes of unpushed data.
- **Acceptable downtime:** up to a day. The site stays up and warns that its data is old.
- **Rollback:** stop the collector, revert the bad commit, or turn off GitHub Pages.
- **Rebuild:** clone the repo and start the collector again. Never edit past lines in `data/forecasts/`.

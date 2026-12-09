# Idle Ops (working title)

Phase-1 web prototype of an idle/incremental game, built as the first artifact of the
build loop: **push → CI tests → static deploy → playable URL**. The game itself is
the excuse; the loop is the product. Monetization is a scoreboard, not the goal.

Full research backing this project: `~/android-game-research.html` (market, engine
choice, monetization math, ASO/marketing playbook, BG/EU legal notes).

## The loop

```
push to main ──► GitHub Actions ──► node --test (simulation core)
                                 ──► assemble static site (plain copy, zero build)
                                 ──► deploy to GitHub Pages
                                 ──► playable URL, ~2 min after push
```

## Layout

```
src/core/    pure simulation: state, cost curve, tick, actions, save
             (no DOM/browser APIs — this is the part that ports to GDScript/Godot in Phase 2)
src/ui/      thin DOM layer + number formatting
tests/       node:test unit tests for the core
index.html   entry — serves directly, no bundler
```

Design rules (keep these or the Godot port gets expensive):
1. All balance values live in `src/core/state.js` only.
2. `src/core/` stays pure: no DOM, no timers, no `Date.now()` inside simulation logic.
3. Core behavior changes ship with tests.
4. UI is mobile-portrait-first (that's the eventual target device).

## Commands

```sh
npm test                    # node --test tests/
npm run serve               # python3 -m http.server 8080 → http://localhost:8080
```
(ES modules don't load over `file://` — always preview through the local server.)

## Wiring the remote (one-time, pending)

The Pages end of the loop activates once this repo is pushed:

```sh
git remote add origin git@github.com:<brand-account>/idle-ops.git
git push -u origin main
```

Then enable Pages with "GitHub Actions" as the source (repo Settings → Pages),
or headlessly:

```sh
gh api -X POST repos/<brand-account>/idle-ops/pages -f build_type=workflow -f source='{"branch":"main","path":"/"}'
```

Brand-account choice is a user decision (pseudonymity model: the Play developer
brand, GitHub identity, and clip handles should all be the same brand).

## Roadmap

- [x] Phase 0: loop scaffold — tests + Pages deploy + walking skeleton
- [x] Phase 1: game mechanics — 5 generators with reveal gating, 7 one-time
      upgrades, buy modes (×1/×10/MAX), offline progress (50% rate, 12 h cap,
      welcome-back modal), prestige ("Reboot" → Insight, +5% each, permanent),
      save v2 with v1 migration, toasts, click feedback
- [ ] Phase 1b: validation pass — play it, tune `state.js` curve so the first
      "one more upgrade" lands within 60 s; add the one absurd shareable moment
- [ ] Phase 1 gate: strangers replay it voluntarily? If no → iterate or cut
- [ ] Phase 2: Godot production build (core ports, UI rebuilt), Android export + CI
- [ ] Phase 3: Play launch runway (12-tester closed test → soft launch → launch)

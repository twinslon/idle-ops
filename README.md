# Idle Ops (working title)

**You manage an over-eager autonomous DevOps agent. It never asks follow-up
questions. Every prompt — any prompt — is *clearly* a request to ship
infrastructure to production.**

Type nonsense, watch it "think", plan, run `terraform plan`, write YAML nobody
reads, and deploy a service named after your words. The console IS the clicker:
each prompt earns cycles; the fleet (Containers → Region Fleets) earns while you
laugh. Retrain the model (`ops-agent-v0.2`) for permanent multipliers.
~18% of deploys fail hilariously and pay an incident bonus.

Built as the first artifact of the build loop: **push → CI tests → static
deploy → playable URL**. Building is the goal; monetization is a scoreboard.
Full research backing this project: `~/android-game-research.html`.

## The loop

```
push to main ──► GitHub Actions ──► node --test (simulation core + content engine)
                                 ──► assemble static site (plain copy, zero build)
                                 ──► deploy to GitHub Pages
                                 ──► playable URL, ~2 min after push
```

## Layout

```
src/core/      pure simulation: state, cost curve, tick, actions, save
               (no DOM/browser APIs — the part that ports to GDScript/Godot in Phase 2)
src/content/   the joke engine: seeded response generator (thinking → plan →
               tool calls → files → result) + safe syntax highlighter
src/ui/        console player (streaming), fleet panel, formatting
tests/         node:test unit tests (core math + XSS/determinism of the engine)
scripts/       nostore-serve.js — no-cache dev server for headless verification
index.html     entry — serves directly, no bundler
```

Design rules:
1. All balance values live in `src/core/state.js` only. Generator/upgrade IDs
   and math are frozen for save compatibility; only labels change.
2. `src/core/` and `src/content/` stay pure and testable — no DOM.
3. User input never touches innerHTML unescaped: slugs are stripped to
   `[a-z0-9-]` and quotes render via textContent (verified by tests).
4. UI is mobile-portrait-first (that's the eventual target device).

## Commands

```sh
npm test                          # node --test "tests/**/*.test.js"
python3 -m http.server 8080       # quick preview → http://localhost:8080
node scripts/nostore-serve.js     # no-cache server (use for verification)
```
(ES modules don't load over `file://` — always preview through a local server.)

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

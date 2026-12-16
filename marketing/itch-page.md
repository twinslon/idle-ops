# itch.io page kit + upload steps

## Upload steps (one-time, ~15 min)

1. Create an itch account under the **brand handle** (whatever you want the
   public dev name to be — it shows on the page and can't easily change later).
2. Dashboard → **Upload new project**.
3. Kind of project: **HTML**.
4. Upload `dist/idle-ops-itch.zip`.
5. Check **"This file will be played in the browser"**. Viewport: **1280 × 800**,
   enable **Fullscreen button** (checkbox) and **Mobile friendly**.
6. Fill the page copy from below; upload the two screenshots from
   `marketing/screenshots/` (hero-fleet.png first).
7. Cover image: itch wants 630×500. Easiest: crop hero-fleet.png's top-left
   region; or skip the custom cover initially and add it later.
8. Visibility: **Public**. Price: free. (A "name your price" tip jar is fine and
   reversible — optional.)
9. Publish, then play the embedded version once end-to-end (the iframe can
   behave differently — localStorage saves still work within itch's embed).

## Page copy

**Title:** Idle Ops — the agent ships

**Short description (subtitle):**
An idle game disguised as an AI DevOps agent. Type anything. It deploys it. To production. Always.

**Body:**

You manage an autonomous DevOps agent with one setting: confidence.

Type anything — "my grandmother makes the best soup" — and watch it interpret
your request with 87% confidence, write the Terraform, generate the YAML nobody
will read, and ship it to production. A service named after your words is now
running. Digits in your prompt become replica counts, because they were in the
spec.

**Features**

- A fake AI CLI with streaming thoughts, plans, tool calls and incident arcs
- Real-ish DevOps content: terraform plans, kubectl, helm, ArgoCD, GitHub
  Actions, HPA manifests — written by an actual DevOps engineer
- Full idle/incremental economy: 8 generator tiers, upgrades, buy modes
- Prestige: **retrain the model** for permanent training tokens
- After retrain #1 the agent starts prompting *itself* — pure autonomy
- ~20% of deploys fail hilariously and pay incident bonuses
- 33 certifications ("CKA (agent-edited)", "3AM Pager Holder")
- Offline progress, autosave, zero tracking — everything in your browser

Works on desktop and mobile. No account. No ads. The agent does not learn. It
never did.

**Tags:** Idle, Incremental, Comedy, Simulation, Text based, Web

**Footer/community:** link the GitHub repo if/when you want it public; link the
same feedback questions as the Reddit post.

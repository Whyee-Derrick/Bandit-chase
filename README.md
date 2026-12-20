# Bandit Chase

**Bandit Chase** is a fast-paced, 10-stage rooftop parkour auto-runner inspired by *Vector*. Sprint across neon-lit rooftops, chain vaults, flips, and slides, dodge incoming hazards, and deploy your Support Drone as you hunt down the Stickman Bandit—culminating in a two-phase Grand Finale showdown against **The Master**.

> **Live Demo:** `[Add your deployed link here]`

---

## Features

- **10 Progressive Stages** — Escalating rooftop hazards, faster pacing, and a full Stage Selector so you can jump into any stage.
- **Parkour Stunt System** — Smooth animations and mechanics for jumping, double-jumping, vaulting, rolling, dashing, and sliding.
- **Overhead Slide Barriers** — Industrial low-clearance gantries that make sliding essential, rewarding clean slides with bonus points and a Dash Bar boost (or smash right through them in Dash Mode).
- **Tactical Support Drone** — Collectible hovering drone that fires rapid cyan Slow-Gun bursts at the Bandit **and** automatically intercepts incoming missiles, spiked bombs, and airborne Sticky Gum.
- **Checkpoints & Fair Respawns** — 2 Checkpoints on Stages 1–7 and 3 Checkpoints on Stages 8–10, each placed on a wide safe stretch. Falling into a pit returns you to your last reached checkpoint instead of draining health or ending your run.
- **Stage 10 Two-Phase Grand Finale:**
  - **Phase 1 (The Chase):** Catch the rebalanced Bandit with a clean Dash tackle to trigger the finale transition.
  - **Phase 2 (The Master Boss Fight):** Face **The Master** inside a giant armored battle drone. Your Support Drone stays permanently active while your rifle auto-locks onto the boss core—focus on jumping, sliding, and firing back until the boss HP hits zero.
- **Pause & Options Menu** — Pause mid-run, toggle audio effects (Web Audio API), and manage stages smoothly.

---

## Controls

| Action | Keys / Input |
| :--- | :--- |
| **Jump / Double Jump** | `Space` / `Arrow Up` / `W` |
| **Slide (Under Overhead Barriers)** | `Arrow Down` / `S` / On-screen Slide button |
| **Dash / Tackle** | `Arrow Right` / `D` / `Shift` |
| **Shoot (Stage 10 Boss Phase — Auto-Locked)** | `F` / `E` / `J` / `Left Click` / On-screen `SHOOT` button |
| **Pause / Resume** | `P` / `Esc` / Pause button |

---

## Tech Stack

- **React + TypeScript** — Game loop, state management (`useRef`-isolated for smooth frame updates), and UI overlays
- **HTML5 Canvas** — 2D rendering, rooftop environments, particle effects, and parkour animations
- **CSS / Tailwind** — Responsive HUD, Stage Selector, and menus
- **Web Audio API** — Lightweight synthesized sound effects

---

## Running Locally

If you want to run or tweak the project on your own machine:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/YOUR-USERNAME/bandit-chase.git
   cd bandit-chase
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

4. **Build for production:**
   ```bash
   npm run build
   ```

---

## Roadmap

- [x] 10-stage rooftop chase with Checkpoint system
- [x] Overhead Slide Barriers & Tactical Support Drone
- [x] Stage 10 two-phase boss fight with auto-targeting
- [ ] Long-term rebuild of core mechanics (Stage 1+) in **C++ & Raylib** as a learning project

---

## License

Built for learning and entertainment. Feel free to explore, fork, and play!

You can also play on: https://bandit-chase.vercel.app

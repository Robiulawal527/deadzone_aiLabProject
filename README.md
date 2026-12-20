# DEADZONE 3D AI — Complete README (A–Z Guide)

**Intelligent Zombie Survival** \
United International University · CSE 3812 · Fall 2026 · Section M \
Instructor: Md. Tamim Iqbal · Type A — Algorithm-Based Project \
**Release:** 1.2.0 · **License:** MIT (see `LICENSE`) · **Language:** TypeScript / React / Three.js + Python 3

A browser-first low-poly zombie survival game and classical AI laboratory. The web architecture supersedes the original desktop/Ursina brief. No Python installation is needed to play: a dedicated Web Worker downloads Python on first search and runs the shared `public/python/ai.py` through Pyodide. Native Python modules are separate laboratory extensions, not part of playable gameplay.

> **বাংলা দ্রুত শুরু (Quick start in Bengali)**
> 1. `git clone https://github.com/Robiulawal527/deadzone_aiLabProject.git` চালান, তারপর `cd deadzone_aiLabProject`। Source ZIP ব্যবহার করলে আগে extract করে `package.json` থাকা ফোল্ডারে যান।
> 2. Node 24 LTS + pnpm 10.33.0 ইনস্টল করুন → `pnpm install --frozen-lockfile` → `pnpm dev` → `http://localhost:3000`।
> 3. **Quick play** →briefing-এ "Python AI ready" অপেক্ষা → **Start mission**।
> 4. WASD = চলা, Shift = দৌড়, Space = লাফ, drag/arrow = aims, click/F = গুলি, R = reload, E = crate/extraction, Esc/P = pause।
> 5. ৩টি crate + ৩টি wave শেষ করে cyan extraction-এ E চাপলে জয়। বিস্তারিত নিচে §4–§6।

---

## 0. Start from the complete repository

The repository includes the runnable game in `app/`, `components/`, `lib/` and `public/`, plus the scripts, tests, native Python laboratory, benchmarks and study documentation. No separate source download is needed after cloning it.

```sh
git clone https://github.com/Robiulawal527/deadzone_aiLabProject.git
cd deadzone_aiLabProject
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000. Install Node 24 LTS and pnpm 10.33.0 first if needed; see [SETUP.md](SETUP.md) or §4–§5 below. If you already have this checkout, run the install and dev commands from its folder instead of cloning again.

See [source restoration and local validation](docs/SOURCE_RESTORATION.md) for the restored features, checks performed and remaining platform limitations. Enable **Show AI Paths** in the briefing or pause screen to see the player's green route to extraction.

Dependencies (`node_modules/` and `.venv/`) and build output (`.next/` and `out/`) are generated locally and excluded from Git. Browser gameplay needs internet for the Pyodide runtime download; native Python is needed only for the native laboratory and checks that call it.

---

## 1. What the project is

- **Game:** 3D arena survival. Collect three supply crates, clear three zombie waves, then reach the cyan extraction pad and press E. Browser needs WebGL2, keyboard and mouse.
- **AI lab:** Manual BFS, DFS, UCS, Greedy and A* over a four-cardinal-neighbour grid. Cell entry costs: `0` blocked, `1` road, `2` grass, `4` debris, `6` hazard. A* scales Manhattan by the minimum positive cell cost and discards stale queue entries. BFS minimizes steps; UCS and A* minimize cost; DFS/Greedy give no optimality guarantee. `SearchResult` carries path, edge count, actual cost, expansions, time, optional memory, success, expansion order and terminal frontier. **No ready-made pathfinding library is used.**
- **Two runtimes, one AI source:** the browser worker and native tests both load `public/python/ai.py`. Browser Python is pinned Pyodide 0.27.7 from jsDelivr; native scientific libraries are never downloaded during ordinary browser play.
- **Honest scope:** advanced native modules (runtime clustering, CSP obstacle generation, dynamic barricades, ML import/prediction, multi-map setup) are lab extensions with integration still future work. The project does not claim every original stretch requirement is complete.

---

## 2. Architecture

### 2.1 System map

```mermaid
flowchart TD
    P[Player: keyboard + mouse] --> APP[components/App.tsx<br/>menu · setup · briefing · debrief]
    APP --> GC[components/game/GameController.tsx<br/>input · camera · AI coordination]
    GC --> SIM[lib/simulation.ts<br/>movement · combat · waves · extraction · rewards]
    SIM --> WORLD[lib/world.ts<br/>grid · terrain cost · collision]
    GC --> VIEW[components/World.tsx<br/>react-three-fiber → three.js → WebGL2]
    GC --> FX[components/game/CombatEffects.tsx]
    APP --> HUD[components/PlayHUD.tsx<br/>components/ui/*]
    APP --> STORE[lib/store.ts<br/>zustand state]
    APP --> AUDIO[lib/audio.ts + AudioDirector.tsx<br/>procedural Web Audio]
    APP --> PERS[lib/persistence.ts<br/>opt-in local analytics]
    GC --> AI[lib/ai.ts<br/>worker client]
    AI --> WORKER[public/ai-worker.js<br/>Pyodide bootstrap + request/response]
    WORKER --> PY[public/python/ai.py<br/>BFS · DFS · UCS · Greedy · A*]
```

### 2.2 How it runs, step by step

1. **Static page loads** from `out/` (production) or the dev server. `app/layout.tsx` + `app/page.tsx` mount `components/App.tsx`.
2. **Menu / mission setup:** choose Quick play, or set difficulty, enemy count and search algorithm; aim sensitivity and audio mix are adjustable here.
3. **Briefing freezes gameplay.** This gives time to read controls and lets the worker initialize: `public/ai-worker.js` fetches pinned Pyodide 0.27.7 from `https://cdn.jsdelivr.net/pyodide/v0.27.7/full/`, imports `public/python/ai.py` and reports readiness. **Internet is required on first search.** A real user gesture (Start/Resume or a sound control) unlocks browser audio.
4. **Start mission** begins the game loop. `GameController` reads input, drives `simulation.ts`, asks `lib/ai.ts` for player/zombie paths, and renders through `World.tsx`. The camera and firing ray share the same aim, so the crosshair is authoritative.
5. **Outcome:** victory or failure → debrief with actual score breakdown, accuracy, headshots, best streak, medals and rank. Audio denial or missing Web Audio never blocks gameplay.

### 2.3 Why `ai.py` is renderer-independent

`public/python/ai.py` contains pure grid search with no Three.js, DOM or React imports. The worker only sends a grid/request and receives a `SearchResult`; native tests call the same functions directly. This is a project rule (see `AGENTS.md`): never silently replace the Python search with JavaScript.

### 2.4 Build and deployment flow

`next.config.ts` sets `output: 'export'` and `images: { unoptimized: true }`. So `pnpm build` produces a static site in `out/`. `pnpm start` runs `node scripts/serve.mjs` to serve `out/` — **`next start` is not the correct command**. On Vercel: import the repo, framework Next.js, `pnpm install --frozen-lockfile`, `pnpm build`, output `out`. No environment variables or paid services. Serve over HTTPS (localhost allowed); a restrictive CSP must allow the jsDelivr origin, Web Workers and WebAssembly.

---

## 3. File-by-file map

### 3.1 Root configuration

| File | Role |
|---|---|
| `package.json` | Name/version, scripts (`dev`, `build`, `start`, `typecheck`, `check`, `test:*`, `study`), dependencies (Next 16, React 19, three 0.180, R3F 9, drei 10, zustand 5, recharts 3), devDependencies (TS 5.9, Tailwind 4, types), `engines.node >=22.18.0`, `packageManager pnpm@10.33.0`. |
| `pnpm-lock.yaml` | Verified dependency resolutions (lockfile v9). Always install with `--frozen-lockfile`. |
| `next.config.ts` | `output: 'export'`, unoptimized images. |
| `tsconfig.json` | Strict TS, ES2020 target, bundler resolution, `@/*` path alias, `noUnusedLocals`/`noUnusedParameters`, includes `.next/types`. |
| `next-env.d.ts` | Next-generated route references, refreshed by typecheck, development and build commands. Do not hand-edit. |
| `postcss.config.mjs` | Enables `@tailwindcss/postcss`. |
| `pyproject.toml` | pytest config: `pythonpath = ["."]`, `testpaths = ["tests"]`. |
| `requirements.txt` | Loose native ranges: numpy, pandas, scikit-learn, matplotlib, pytest. |
| `requirements-lock.txt` | Exact tested native versions (Python 3.13.3); requires Python 3.12+. |
| `requirements-notebook.txt` | `-r requirements.txt` plus `jupyter>=1.1,<2`. |
| `AGENTS.md` | Project rules for assistants (see §10). |
| `README.md` | This guide. |
| `SETUP.md` | Shorter original setup/verification notes. |
| `SOURCE_MANIFEST.json` | File list, byte counts, SHA-256 hashes, version and distribution provenance. |
| `LICENSE` | MIT, © 2026 Robiul Awal. |

### 3.2 Next.js entry

| File | Role |
|---|---|
| `app/layout.tsx` | Root HTML shell / metadata. |
| `app/page.tsx` | Mounts the game UI. |
| `app/globals.css` | Global styling (largest CSS file in the manifest). |
| `app/error.tsx` | Route error boundary. |

### 3.3 UI and game components

| File | Role |
|---|---|
| `components/App.tsx` | Top-level menus, mission setup, briefing, HUD/debrief orchestration. |
| `components/World.tsx` | Three.js arena, terrain, lighting, camera, rendering. |
| `components/PlayHUD.tsx` | HUD: health, ammo, score, streak, mini-map, prompts, wave announcements. |
| `components/game/GameController.tsx` | Input handling, camera aim, AI coordination, game loop driver. |
| `components/game/CombatEffects.tsx` | Tracers, hit markers and other shot feedback. |
| `components/game/AudioDirector.tsx` | Maps game events to procedural sound cues and mix. |
| `components/game/GraphicsFallback.tsx` | WebGL / graphics fallback messaging. |
| `components/ui/AlgorithmArena.tsx` | Algorithm comparison/visualization UI. |
| `components/ui/PerformanceDashboard.tsx` | Charts/dashboard (recharts). |
| `components/ui/shared.ts` | Shared UI helpers/types. |

### 3.4 Core library

| File | Role |
|---|---|
| `lib/simulation.ts` | Movement easing/normalization, sprint/stamina, combat, reload, occlusion, waves, extraction, scoring, ranks. Largest TS logic file. |
| `lib/world.ts` | Shared grid, terrain costs, coordinate conversion, radius collision. |
| `lib/ai.ts` | Browser-side worker client: Python init, requests, results, recovery. |
| `lib/zombie-pursuit.ts` | Zombie-to-player endpoints and safe route application; [read the pursuit walkthrough](docs/ZOMBIE_PURSUIT.md). |
| `lib/audio.ts` | Procedural Web Audio synthesis, master/music mix, lifecycle. |
| `lib/store.ts` | zustand state store. |
| `lib/persistence.ts` | Opt-in, browser-local gameplay snapshots, export/delete. |

### 3.5 Public assets

| File | Role |
|---|---|
| `public/python/ai.py` | ⭐ Single shared AI source: manual BFS/DFS/UCS/Greedy/A*, `SearchResult`, grid costs. Used by worker **and** native tests. |
| `public/ai-worker.js` | Web Worker: loads Pyodide 0.27.7 from jsDelivr, imports `ai.py`, handles path requests. |
| `public/results/*` | Published copies of the native benchmark result files (see §3.9). |

### 3.6 Native lab

| Folder / file | Role |
|---|---|
| `python/advanced.py` | Hill climbing, CSP placement, both K-Means implementations, coordination — lab only. |
| `python/ml.py` | Five supervised pipelines with grouped splitting; run on genuinely exported completed sessions only. |
| `benchmarks/benchmark_runner.py` | Recorded-style native search experiment. |
| `benchmarks/dynamic_pursuit.py` | Pursuit simulation. |
| `benchmarks/advanced_analysis.py` | advanced-lab analysis. |
| `benchmarks/moving_ai_parser.py` | Parser for moving-AI data. |
| `benchmarks/generate_charts.py` | Regenerates charts (matplotlib; set `MPLCONFIGDIR`). |
| `notebooks/*.ipynb` | `clustering_analysis`, `ml_analysis`, `search_analysis`. |

### 3.7 Tests and scripts

| File | Role / command |
|---|---|
| `tests/test_search.py`, `tests/test_extensions.py` | Native pytest suites (`python -m pytest -q`). |
| `tests/navigation.test.mjs` | Coordinate conversion, authored spawn cells, radius collision (`pnpm test:navigation`). |
| `tests/gameplay.test.mjs` | Combat, reload, occlusion, waves and the full default mission driver; uses the real Python A* source and native Python (`pnpm test:gameplay`). |
| `tests/ai-worker.test.mjs` | Worker bootstrap/recovery (`pnpm test:worker`). |
| `tests/persistence.test.mjs` | Consent/storage behavior (`pnpm test:storage`). |
| `tests/rewards.test.mjs` | Rewards, ranks, movement easing, sprint recovery (`pnpm test:rewards`). |
| `tests/audio.test.mjs` | Audio lifecycle/mix with a fake browser audio context (`pnpm test:audio`). Tests do **not** prove speaker audibility. |
| `tests/server.test.mjs` | Validates built HTTP assets and boundaries (`pnpm test:server`). |
| `scripts/check.mjs` | Runs the aggregate `pnpm check`. |
| `scripts/serve.mjs` | Node static server for `out/` (used by `pnpm start`). |
| `scripts/generate_study_guide.py` | Regenerates annotated study copies (`pnpm study`). |
| `scripts/package_release.py` | Packages source and an existing static export, excluding local environments, credentials and gameplay records. |

### 3.8 Docs

`docs/ALGORITHMS.md`, `ARCHITECTURE.md`, `COURSE_ALIGNMENT.md`, `DATASET.md`, `EVALUATION.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_SUMMARY.md`, `LAUNCH_READINESS.md`, `LITERATURE_REVIEW.md`, `PROJECT_PROPOSAL.md`, `RELEASE_1_2.md`, `REPORT_DRAFT.md`, `SOUND_AND_GAME_FEEL.md`, `TEAM_CONTRIBUTIONS.md`, `VIVA_PREPARATION.md` (viva guide), and `docs/code-walkthrough/` (every-line annotated study copies — study artifacts, **not** replacement runnable files).

### 3.9 Results / evidence

`results/SUMMARY.md`, `search.csv`, `pursuit.csv`, `advanced.json`, `environment.json`, `release-checks.txt`, charts (`clustering`, `execution_time`, `hill_climbing`, `nodes_expanded`, `path_cost`, `path_length`, `peak_memory`, `scalability`, `success`), and screenshots (`gameplay-updated`, `live-public-victory`, `menu-preview`, `release-1.1-gameplay`, `release-1.2-debrief`, `release-1.2-gameplay`). `public/results/` mirrors the measured files. These are native benchmark evidence — **not player training records**. Current measured results live in `results/`; no invented tables are supplied.

### 3.10 Hidden / CI files

`.nvmrc` (recommended development Node version), `.gitignore` (excludes credentials, gameplay logs, venv, build output), `.github/workflows/quality.yml` (CI quality workflow).

---

## 4. Run it — macOS

```sh
# 1. Tools (Node 24 LTS recommended; >=22.18.0 required)
npm install --global pnpm@10.33.0
node --version
pnpm --version

# 2. New checkout (skip clone/cd if already in the project folder)
git clone https://github.com/Robiulawal527/deadzone_aiLabProject.git
cd deadzone_aiLabProject
pnpm install --frozen-lockfile
pnpm dev                      # http://localhost:3000 ; keep terminal open, Ctrl+C to stop

# 3. Production release
pnpm typecheck                # generates Next route types, then tsc --noEmit
pnpm build                    # static export → out/
pnpm test:server
pnpm start                    # serves out/ via scripts/serve.mjs (NOT next start)

# 4. Optional native lab
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-lock.txt
python -m pytest -q
PYTHON="$PWD/.venv/bin/python" pnpm check   # explicit interpreter; works without activation too:
.venv/bin/python -m pytest -q
```

Development platform is macOS on Apple Silicon. Windows uses the same pnpm commands with the Python differences below.

## 5. Run it — Windows (Command Prompt)

```bat
npm install --global pnpm@10.33.0
node --version
pnpm --version

git clone https://github.com/Robiulawal527/deadzone_aiLabProject.git
cd deadzone_aiLabProject
pnpm install --frozen-lockfile
pnpm dev

py -3.13 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
.venv\Scripts\python.exe -m pytest -q
set "PYTHON=%CD%\.venv\Scripts\python.exe"
pnpm check
```

`pnpm check` includes TypeScript, navigation, the real-Python A* mission, worker, storage, rewards and audio. Python is needed for that mission test even though ordinary browser play needs no native Python. The mission test picks `python` on Windows and `python3` elsewhere unless `PYTHON` is set. If port 3000 is busy: `pnpm dev --port 3001` and open `http://localhost:3001`. Virtual environments and `node_modules` are local — never copy them between machines.

---

## 6. How to play

**Start:** Quick play, or Mission setup (difficulty, enemy count, search algorithm, aim sensitivity, audio mix). In the briefing, wait for Python AI to be ready, then press Start mission. The briefing freezes gameplay while you read and Python initializes.

| Input | Action |
|---|---|
| **WASD** | Move; diagonal movement is normalized; movement eases in/out of walking/sprinting. |
| **Shift** | Sprint; stamina exhaustion forces a quarter-bar walk recovery before sprint resumes while held. |
| **Space** | Jump. |
| **Drag on canvas** / **arrow keys** | Aim. Optional free mouse look captures the cursor where supported; capture is never required. |
| **Left-click** / **hold F** | Shoot. Two body hits or one headshot kills a zombie; walls block bullets. Hit markers, tracers and health bars confirm shots. |
| **R** | Reload 18-round magazine (1.25 s, unlimited spare magazines). |
| **E** / on-screen prompt | Collect a nearby crate or board extraction. |
| **Esc / P / Pause** | Pause; switching tabs pauses automatically. |

**Mission:** collect three marked supply crates (+25 health each), defeat three waves, reach the cyan extraction pad in the far corner and press E. Clearing a wave refills the magazine and restores 15 health, once per wave. Elimination restores 4 health. Default Normal starts with 3 enemies, then 4, then 5. Mini-map: white = you, red = hostiles, green = uncollected crates, cyan = extraction.

**Sound and rewards (release 1.2):** procedural Web Audio (rifle/impact, reload, footsteps, nearby-enemy, low-health, supply, streak, wave, music, victory fanfare). *Master volume* controls the whole mix; *Music & atmosphere* can go to zero while combat cues stay audible. Both sliders and mute are in setup and briefing/pause **Audio mix**. Audio denial or unsupported Web Audio never blocks gameplay; no downloads or microphone.

**Scoring:** elimination 100 (headshot 150); chain kills within six seconds for a streak capped at ×5 adding 25/50/75/100 points; damage or timeout resets the streak; supply 150; wave clear 300/400/500; extraction 1,000 plus an actual accuracy/health/time bonus capped at 900. Each award is applied once by game rules.

**Ranks:** S = no damage and ≥70% accuracy; A = ≥50% accuracy and ≤60 damage; other victories B; failed runs C with a practical replay challenge. Reduced-motion preferences are respected.

**Limits:** desktop Chrome/Edge/Firefox with WebGL2; Chrome locally checked. Safari needs manual validation. Small screens adapt menus/HUD but **touch gameplay is not implemented**. Logging is optional and local.

---

## 7. Verification — what each command proves

| Command | Covers |
|---|---|
| `pnpm typecheck` | Route type generation + strict TypeScript. |
| `pnpm test:navigation` | Coordinate conversion, spawn cells, radius collision. |
| `pnpm test:gameplay` | Combat, reload, occlusion, waves, complete default mission — **actual Python A***, native Python required. |
| `pnpm test:worker` | Worker initialization/recovery. |
| `pnpm test:pursuit` | Zombie-to-player requests, endpoint snapshots, stale results and removed agents. |
| `pnpm test:storage` | Consent and local storage behavior. |
| `pnpm test:rewards` | Reward/rank/movement-easing/sprint-recovery rules. |
| `pnpm test:audio` | Audio lifecycle and mix with a fake audio context (not audibility). |
| `pnpm check` | Aggregate run of strict TS + navigation + real-Python mission + worker + storage + rewards + audio. |
| `pnpm build` → `pnpm test:server` | Static export `out/` and HTTP asset/boundary validation. |
| `python -m pytest -q` | Native Python search and extension suites. |
| `python -m benchmarks.benchmark_runner` | Recorded-style native search experiment. |
| `MPLCONFIGDIR=/tmp/deadzone-matplotlib python -m benchmarks.generate_charts` | Regenerate charts. |
| `python -m benchmarks.dynamic_pursuit` / `...advanced_analysis` | Pursuit / advanced analyses. |
| `pnpm study` | Regenerate annotated every-line study copies from exact source. |

These commands describe validation coverage, not a promise that every browser or platform has been tested. Run them in your checkout; archived release notes and benchmark results retain their original provenance. GitHub Actions runs the Python tests, aggregate game checks, production build and static-server checks on pushes and pull requests.

---

## 8. Native Python lab (separate from gameplay)

Python 3.13 recommended (development used 3.13.3); exact lockset needs 3.12+. This environment is separate from pinned browser Pyodide 0.27.7. Scientific libraries are never downloaded during ordinary browser gameplay.

```sh
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
python -m pytest -q
python -m benchmarks.benchmark_runner
MPLCONFIGDIR=/tmp/deadzone-matplotlib python -m benchmarks.generate_charts
python -m benchmarks.dynamic_pursuit
MPLCONFIGDIR=/tmp/deadzone-matplotlib python -m benchmarks.advanced_analysis
python -m pip install -r requirements-notebook.txt
python -m jupyter notebook notebooks/
# Only AFTER collecting genuine completed sessions:
python -m python.ml path/to/exported-gameplay.json
```

There is **no** fitted live difficulty model, invented gameplay dataset or claimed supervised accuracy. `python/advanced.py` capabilities (clustering, CSP, hill climbing, coordination) remain lab extensions; runtime integration is future work.

---

## 9. Deploy

No environment variables or paid services. Import into Vercel → Next.js → `pnpm install --frozen-lockfile` → `pnpm build` → static output `out`. Or `vercel --prod` in an authenticated CLI. No credentials are included in the repo. Pyodide loads from `https://cdn.jsdelivr.net/pyodide/v0.27.7/full/`; restrictive CSP must allow that origin, worker execution and WebAssembly. Serve over HTTPS. Optional Supabase/online leaderboard is **not** implemented.

## 10. Project rules, ethics and authorship

From `AGENTS.md`: keep `public/python/ai.py` renderer-independent and shared by worker/native tests; never fabricate measurements, training data, student authorship or completed validations; run `pnpm typecheck`, `pnpm build` and Python `pytest` after relevant changes; do not silently replace Python search with JavaScript; document extension limitations separately from the playable core; avoid committing credentials, gameplay logs, venvs or build output.

Gameplay logging is opt-in and browser-local. Snapshots are collected every five seconds and labeled only when a session completes. Export/delete via Analytics. Unfinished sessions must be excluded from supervised training. Data are not sent to a server. Explain genuine assistant-assisted work honestly — see `docs/TEAM_CONTRIBUTIONS.md`; explain individual contributions during viva.

**Team:** Robiul Awal — 0112320108 · Sumaiya Akter — 0112230065 · Radowana Islam — 0112330205 · Sadman Sakib — 0112330403.

## 11. A–Z troubleshooting index

| # | Symptom | What to do |
|---|---|---|
| A | **Audio** denied / unsupported | Gameplay still works; unlock with Start/Resume or a sound control; check master/music sliders. |
| B | **Browser** support | Desktop Chrome/Edge/Firefox with WebGL2; Safari manual validation; no touch gameplay. |
| C | **CSP** blocks Pyodide | Allow jsDelivr origin, Web Workers and WebAssembly; serve over HTTPS. |
| D | **Dev server** won't start | Check Node ≥22.18 and that you are in the folder with `package.json` and `app/`. |
| E | **Extraction** not working | Collect all three crates and clear three waves first, then press E on the cyan pad. |
| F | **Free mouse look** | Optional; drag or arrow keys always work; capture is never required. |
| G | **Graphics/WebGL** message | Enable hardware acceleration or use a supported desktop browser. |
| H | **Hardware platform** | macOS Apple Silicon is the dev platform; Windows/Linux commands are documented but not locally verified. |
| I | **Install / disk space** | If "no space left", free space and repeat; installs are local, not copied. |
| J | **jsDelivr** unreachable | Internet needed on first Python startup; retry from the briefing. |
| K | **Keyboard** aim | Arrow keys as drag alternative; crosshair matches firing ray. |
| L | **Logging** | Opt-in, local only; export/delete in Analytics; exclude unfinished sessions. |
| M | **Mission setup** | Change difficulty, enemy count and algorithm before the briefing. |
| N | **Node** version | Use 24 LTS; `>=22.18.0` required. |
| O | **Offline play** | Game itself needs no Python install, but first Pyodide download needs internet. |
| P | **Port 3000** busy | Stop the other server or `pnpm dev --port 3001`. |
| Q | **Quality check** | `pnpm check` covers TS + navigation + real Python mission + worker + storage + rewards + audio. |
| R | **Reload** | R; 1.25 s; unlimited spare magazines; wave clear auto-refills once. |
| S | **Sprint** exhaustion | Walking restores a quarter stamina bar before sprint resumes. |
| T | **TypeScript** errors | Run `pnpm typecheck` (it generates route types on a fresh checkout). |
| U | **Unfinished sessions** | Must be excluded from training; never fabricate gameplay data. |
| V | **Venv** | Recreate on the target machine; Windows uses `.venv\Scripts\...`. |
| W | **Windows Python** | `py -3.13`, `set "PYTHON=..."`, use `python` in the mission test. |
| X | **eXport build** | `pnpm build` → `out/`; `pnpm start` serves it — `next start` is wrong. |
| Y | **Your first run** | Clone the repository, enter its folder, then run `pnpm install --frozen-lockfile` and `pnpm dev`. |
| Z | **Zero claims** | No fabricated measurements, training results or individual commit histories. |

## 12. Links and provenance

- Start here: [simple local setup and code guide](SETUP.md).
- Source repository: https://github.com/Robiulawal527/deadzone_aiLabProject
- Public resources (report, viva guide, presentation, video, source download): https://deadzone-project-media.magicalferry64.chatgpt.site/
- Play online: https://deadzone-3d-ai-uiu.magicalferry64.chatgpt.site/
- Study: [viva guide](docs/VIVA_PREPARATION.md), [architecture](docs/ARCHITECTURE.md), [every-line study copies](docs/code-walkthrough/README.md), [release 1.2 evidence](docs/RELEASE_1_2.md), [launch readiness](docs/LAUNCH_READINESS.md).
- Manifest: `SOURCE_MANIFEST.json` — source inventory, byte counts, file hashes and release provenance. Archived benchmark files retain their original measurements; a source hash does not establish a completed gameplay validation.
- Coding-assistant support is acknowledged; source verification was performed on macOS — do not treat that as a completed Windows or Linux test.

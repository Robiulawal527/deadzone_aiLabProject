# Complete source restoration — 2026-12-19

The previous `main` contained root configuration and documentation but omitted the application folders. The complete source is restored from PR #2 (`8df545dc8a74ae9addca93d41842506365a51706`), with the player-to-extraction route feature from PR #1 integrated into that playable core. The restoration retains the original commits and does not assign new individual authorship.

## Local startup

```sh
git clone https://github.com/Robiulawal527/deadzone_aiLabProject.git
cd deadzone_aiLabProject
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000, choose Quick play, wait for Python AI online, then start the mission. No API keys or database are needed. Browser AI downloads Pyodide 0.27.7 from jsDelivr, so internet access is required. Native Python is optional for playing, but required for the complete test suite and laboratory extensions.

Enable Show AI Paths in the briefing or pause screen to display the Python-generated player-to-extraction route in green, alongside the existing enemy routes. Guidance is recalculated when the player changes grid cell or algorithm; late results from another mission or player cell are discarded.

## Validation performed

On macOS with Node v25.6.1, pnpm 10.33.0 and Python 3.13.3:

- `pnpm install --frozen-lockfile` completed using the committed JavaScript lockfile.
- The native dependencies installed from `requirements-lock.txt` into a local, ignored virtual environment.
- `pnpm typecheck` passed.
- `pnpm check` passed navigation, a full mission using the actual Python A*, worker recovery, consent storage, rewards and audio lifecycle checks.
- `.venv/bin/python -m pytest -q` passed all 44 tests.
- `pnpm build` generated the static export, and `pnpm test:server` passed its HTTP and asset-boundary checks.
- Browser smoke checks of development and production servers confirmed the 3D mission renders, real browser Python becomes online, firing consumes ammunition, and pause works. Development checks also confirmed movement and the green minimap extraction route. No browser console warnings or errors were reported during those checks.

Node 24 LTS remains the recommended development version and the CI target. The workflow uses the pnpm version pinned in `package.json` and checks the production server after building. These local results do not claim a completed Windows/Linux run, subjective audio quality check, or full manual browser mission completion. The full mission completion above is an automated native-Python gameplay test.

## Source inventory and extension limits

`SOURCE_MANIFEST.json` records the restored source inventory and hashes. Its original distribution metadata and the archived benchmark files retain their historical provenance. Study copies are regenerated from the restored source; they are documentation, not alternative implementations.

Native clustering, CSP placement, hill climbing and supervised learning remain laboratory extensions, separate from the playable core. This restoration does not add an offline Pyodide runtime, mobile touch controls, online services, fitted gameplay models or fabricated training records. Dependencies, build output, virtual environments, credentials and local gameplay logs remain excluded from commits.

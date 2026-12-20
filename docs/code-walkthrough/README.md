# Line-by-line code study guide

These are **study copies**, not alternative runnable implementations. Each numbered source line has an explanation beside it. The SHA-256 identifies the exact source bytes. JSX punctuation/property lines are explained here rather than adding invalid JavaScript comments to markup.

Start with the viva guide, then read world → simulation → store → AI client → worker → Python search → Controller → World → HUD. Core executable logic also contains direct inline comments.

Be honest during the viva: this project used coding-assistant support. Explain the real code and your own verified changes; do not claim fabricated individual authorship.

Regenerate with `python3 scripts/generate_study_guide.py` after changing source.

| Source | Lines | Annotated study copy |
|---|---:|---|
| `app/error.tsx` | 24 | [app__error.tsx.annotated.txt](app__error.tsx.annotated.txt) |
| `app/layout.tsx` | 18 | [app__layout.tsx.annotated.txt](app__layout.tsx.annotated.txt) |
| `app/page.tsx` | 9 | [app__page.tsx.annotated.txt](app__page.tsx.annotated.txt) |
| `benchmarks/advanced_analysis.py` | 38 | [benchmarks__advanced_analysis.py.annotated.txt](benchmarks__advanced_analysis.py.annotated.txt) |
| `benchmarks/benchmark_runner.py` | 60 | [benchmarks__benchmark_runner.py.annotated.txt](benchmarks__benchmark_runner.py.annotated.txt) |
| `benchmarks/dynamic_pursuit.py` | 56 | [benchmarks__dynamic_pursuit.py.annotated.txt](benchmarks__dynamic_pursuit.py.annotated.txt) |
| `benchmarks/generate_charts.py` | 40 | [benchmarks__generate_charts.py.annotated.txt](benchmarks__generate_charts.py.annotated.txt) |
| `benchmarks/moving_ai_parser.py` | 48 | [benchmarks__moving_ai_parser.py.annotated.txt](benchmarks__moving_ai_parser.py.annotated.txt) |
| `components/App.tsx` | 522 | [components__App.tsx.annotated.txt](components__App.tsx.annotated.txt) |
| `components/PlayHUD.tsx` | 730 | [components__PlayHUD.tsx.annotated.txt](components__PlayHUD.tsx.annotated.txt) |
| `components/World.tsx` | 673 | [components__World.tsx.annotated.txt](components__World.tsx.annotated.txt) |
| `components/game/AudioDirector.tsx` | 182 | [components__game__AudioDirector.tsx.annotated.txt](components__game__AudioDirector.tsx.annotated.txt) |
| `components/game/CombatEffects.tsx` | 74 | [components__game__CombatEffects.tsx.annotated.txt](components__game__CombatEffects.tsx.annotated.txt) |
| `components/game/GameController.tsx` | 324 | [components__game__GameController.tsx.annotated.txt](components__game__GameController.tsx.annotated.txt) |
| `components/game/GraphicsFallback.tsx` | 36 | [components__game__GraphicsFallback.tsx.annotated.txt](components__game__GraphicsFallback.tsx.annotated.txt) |
| `components/ui/AlgorithmArena.tsx` | 346 | [components__ui__AlgorithmArena.tsx.annotated.txt](components__ui__AlgorithmArena.tsx.annotated.txt) |
| `components/ui/PerformanceDashboard.tsx` | 373 | [components__ui__PerformanceDashboard.tsx.annotated.txt](components__ui__PerformanceDashboard.tsx.annotated.txt) |
| `components/ui/shared.ts` | 43 | [components__ui__shared.ts.annotated.txt](components__ui__shared.ts.annotated.txt) |
| `lib/ai.ts` | 165 | [lib__ai.ts.annotated.txt](lib__ai.ts.annotated.txt) |
| `lib/audio.ts` | 446 | [lib__audio.ts.annotated.txt](lib__audio.ts.annotated.txt) |
| `lib/persistence.ts` | 79 | [lib__persistence.ts.annotated.txt](lib__persistence.ts.annotated.txt) |
| `lib/simulation.ts` | 685 | [lib__simulation.ts.annotated.txt](lib__simulation.ts.annotated.txt) |
| `lib/store.ts` | 58 | [lib__store.ts.annotated.txt](lib__store.ts.annotated.txt) |
| `lib/world.ts` | 75 | [lib__world.ts.annotated.txt](lib__world.ts.annotated.txt) |
| `lib/zombie-pursuit.ts` | 61 | [lib__zombie-pursuit.ts.annotated.txt](lib__zombie-pursuit.ts.annotated.txt) |
| `public/ai-worker.js` | 45 | [public__ai-worker.js.annotated.txt](public__ai-worker.js.annotated.txt) |
| `public/python/ai.py` | 154 | [public__python__ai.py.annotated.txt](public__python__ai.py.annotated.txt) |
| `python/advanced.py` | 172 | [python__advanced.py.annotated.txt](python__advanced.py.annotated.txt) |
| `python/ml.py` | 132 | [python__ml.py.annotated.txt](python__ml.py.annotated.txt) |
| `scripts/check.mjs` | 21 | [scripts__check.mjs.annotated.txt](scripts__check.mjs.annotated.txt) |
| `scripts/generate_study_guide.py` | 107 | [scripts__generate_study_guide.py.annotated.txt](scripts__generate_study_guide.py.annotated.txt) |
| `scripts/package_release.py` | 24 | [scripts__package_release.py.annotated.txt](scripts__package_release.py.annotated.txt) |
| `scripts/serve.mjs` | 64 | [scripts__serve.mjs.annotated.txt](scripts__serve.mjs.annotated.txt) |
| `tests/ai-worker.test.mjs` | 96 | [tests__ai-worker.test.mjs.annotated.txt](tests__ai-worker.test.mjs.annotated.txt) |
| `tests/audio.test.mjs` | 391 | [tests__audio.test.mjs.annotated.txt](tests__audio.test.mjs.annotated.txt) |
| `tests/gameplay.test.mjs` | 307 | [tests__gameplay.test.mjs.annotated.txt](tests__gameplay.test.mjs.annotated.txt) |
| `tests/navigation.test.mjs` | 26 | [tests__navigation.test.mjs.annotated.txt](tests__navigation.test.mjs.annotated.txt) |
| `tests/persistence.test.mjs` | 57 | [tests__persistence.test.mjs.annotated.txt](tests__persistence.test.mjs.annotated.txt) |
| `tests/rewards.test.mjs` | 262 | [tests__rewards.test.mjs.annotated.txt](tests__rewards.test.mjs.annotated.txt) |
| `tests/server.test.mjs` | 51 | [tests__server.test.mjs.annotated.txt](tests__server.test.mjs.annotated.txt) |
| `tests/test_extensions.py` | 93 | [tests__test_extensions.py.annotated.txt](tests__test_extensions.py.annotated.txt) |
| `tests/test_search.py` | 116 | [tests__test_search.py.annotated.txt](tests__test_search.py.annotated.txt) |
| `tests/zombie-pursuit.test.mjs` | 158 | [tests__zombie-pursuit.test.mjs.annotated.txt](tests__zombie-pursuit.test.mjs.annotated.txt) |

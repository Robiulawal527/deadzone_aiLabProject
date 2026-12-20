"""Create exact-source, side-by-side viva annotations without breaking JSX syntax."""
from pathlib import Path  # Use portable paths for every project file.
import hashlib  # Tie each study copy to the exact runnable source revision.
import re  # Recognize ordinary TypeScript/JSX/CSS structures for concise explanations.

ROOT = Path(__file__).resolve().parents[1]  # Run correctly from any current directory.
OUTPUT = ROOT / "docs" / "code-walkthrough"  # Keep study artifacts separate from executable modules.
PURPOSES = {
    "public/python/ai.py": "manual cardinal-grid search and standardized search metrics",
    "lib/simulation.ts": "renderer-independent movement, combat, supplies, waves and end conditions",
    "lib/ai.ts": "bounded asynchronous requests to the Python worker, with recovery",
    "lib/zombie-pursuit.ts": "zombie-to-player endpoint snapshots and safe application of Python routes",
    "lib/store.ts": "shared menu, settings and mission state",
    "lib/world.ts": "one navigation grid shared by collision and Python pathfinding",
    "lib/persistence.ts": "optional genuine snapshots and exact-session outcome labels",
    "lib/audio.ts": "gesture-unlocked generated sound effects, music, gain routing and cleanup without external assets",
    "components/game/AudioDirector.tsx": "actual game-state transitions driving audio cues and focus-safe music",
    "components/game/CombatEffects.tsx": "bounded render-only elimination particles with reduced-motion support",
    "tests/audio.test.mjs": "fake WebAudio lifecycle, sound-layering and bounded resource regressions, not listening measurements",
    "tests/rewards.test.mjs": "real reward accounting, streak limits and smooth movement regressions",
    "components/game/GameController.tsx": "browser input, camera, staggered Python AI and the simulation loop",
    "components/World.tsx": "procedural 3D city, enemies, rifle and extraction visuals",
    "components/PlayHUD.tsx": "readable objectives, combat feedback and pause/briefing screens",
    "components/App.tsx": "screen selection, settings and honest local scores",
    "components/ui/AlgorithmArena.tsx": "identical search experiments and expansion animation",
    "components/ui/PerformanceDashboard.tsx": "actual measured result loading, experiments and exports",
    "python/advanced.py": "optional bounded CSP, local search, spatial clustering and target coordination",
    "python/ml.py": "genuine-data-only preprocessing, grouped training and model evaluation",
}


def explanation(line, purpose):
    text = line.strip()  # Ignore indentation only when describing a line.
    if not text:
        return "Blank line separates related ideas; it performs no operation."
    if text.startswith(("//", "#", "/*", "*", "{/*")):
        return "Explanatory comment; it does not execute as game logic."
    if " // " in text:
        return text.rsplit(" // ", 1)[1]  # Prefer the explanation written beside the actual code.
    if " # " in text:
        return text.rsplit(" # ", 1)[1]  # Preserve the author's specific Python explanation.
    if text.startswith(("import ", "from ")):
        return "Import the named dependency used for " + purpose + "."
    if text in ("'use client';", '"use client";'):
        return "Tell Next.js that this module uses browser-side React behavior."
    if text.startswith(("export type ", "type ", "interface ")):
        return "Describe a TypeScript data shape; this type is checked during development, not executed."
    if re.match(r"(?:export )?(?:default )?(?:async )?function ", text) or text.startswith("def "):
        return "Begin a named reusable function; parameters provide its input values."
    if text.startswith(("class ", "export class ")):
        return "Group related behavior and state in a class."
    if text.startswith(("const ", "let ", "var ")):
        return "Create the named local value or reference for " + purpose + "."
    if text.startswith(("if ", "if(", "if (", "elif ", "else")):
        return "Choose behavior according to the displayed condition; only the matching branch runs."
    if text.startswith(("for ", "for(", "for (", "while ", "while(")):
        return "Repeat the following operation over the displayed items or while the condition remains true."
    if text.startswith(("return ", "return;", "return(")):
        return "Return the computed value or rendered view to the caller."
    if text.startswith(("raise ", "throw ")):
        return "Report invalid input or a failed operation instead of silently inventing a result."
    if text.startswith(("try", "catch", "except", "finally")):
        return "Handle a recoverable failure and perform the indicated error or cleanup behavior."
    if text.startswith("</"):
        return "Close the named JSX view or 3D object; this is rendering structure."
    if text.startswith("<"):
        tag = re.match(r"<([\w.]+)", text)
        return "Render a " + (tag[1] if tag else "JSX") + " element with the displayed properties."
    if re.match(r"\w[\w-]*=", text):
        return "Pass this explicit property to the surrounding React or Three.js element."
    if text in ("{", "}", "};", ");", "));", "]", "],", ")", ")}", "};", "</>"):
        return "Close or group the surrounding block, call, array or rendered fragment; no separate algorithm is added."
    if text.startswith(("@", "@pytest")):
        return "Attach the displayed decorator, such as repeated test inputs, to the following Python definition."
    if "=" in text:
        return "Set the displayed field or configuration value used by " + purpose + "."
    if "." in text and "(" in text:
        return "Call the displayed object's method as part of " + purpose + "."
    return "Continue the surrounding " + purpose + " definition; read this line together with its enclosing function."


def generate():
    OUTPUT.mkdir(parents=True, exist_ok=True)  # Create the study directory without touching source files.
    files = []  # Collect only project-owned executable sources, never dependencies or secrets.
    for folder in ("app", "components", "lib", "public/python", "python", "benchmarks", "scripts", "tests"):
        for path in (ROOT / folder).rglob("*"):
            if path.suffix in (".ts", ".tsx", ".js", ".mjs", ".py") and "__pycache__" not in path.parts:
                files.append(path)
    files.append(ROOT / "public/ai-worker.js")  # The browser worker lives outside the Python source folder.
    index = ["# Line-by-line code study guide", "", "These are **study copies**, not alternative runnable implementations. Each numbered source line has an explanation beside it. The SHA-256 identifies the exact source bytes. JSX punctuation/property lines are explained here rather than adding invalid JavaScript comments to markup.", "", "Start with the viva guide, then read world → simulation → store → AI client → worker → Python search → Controller → World → HUD. Core executable logic also contains direct inline comments.", "", "Be honest during the viva: this project used coding-assistant support. Explain the real code and your own verified changes; do not claim fabricated individual authorship.", "", "Regenerate with `python3 scripts/generate_study_guide.py` after changing source.", "", "| Source | Lines | Annotated study copy |", "|---|---:|---|"]
    for path in sorted(set(files)):
        relative = path.relative_to(ROOT).as_posix()  # Store portable references rather than machine-specific paths.
        content = path.read_text(encoding="utf-8")  # Read the exact runnable source.
        lines = content.splitlines()  # Preserve source line numbers in the generated copy.
        digest = hashlib.sha256(path.read_bytes()).hexdigest()  # Detect out-of-date annotations after edits.
        purpose = PURPOSES.get(relative, "the " + path.stem.replace("_", " ") + " module")  # State the file's real role.
        target = OUTPUT / (relative.replace("/", "__") + ".annotated.txt")  # Avoid ambiguous duplicate filenames.
        rows = ["SOURCE: " + relative, "SHA256: " + digest, "PURPOSE: " + purpose, "STUDY COPY ONLY — open the original source to run or edit the project.", ""]
        rows += [f"{number:04d} | {line:<100} | EXPLANATION: {explanation(line, purpose)}" for number, line in enumerate(lines, 1)]  # Annotate every physical source line, including comments and punctuation.
        target.write_text("\n".join(rows) + "\n", encoding="utf-8")  # Save annotations without changing runnable source.
        index.append(f"| `{relative}` | {len(lines)} | [{target.name}]({target.name}) |")  # Link each guide from one compact index.
    (OUTPUT / "README.md").write_text("\n".join(index) + "\n", encoding="utf-8")  # Provide the requested entry point for viva study.
    print(f"Generated exact-source annotations for {len(set(files))} files")  # Report actual generated coverage.


if __name__ == "__main__":
    generate()  # Generate only when explicitly running this script.

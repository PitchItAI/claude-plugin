"""Build one zip per skill for uploading to claude.ai (Settings, Capabilities, Skills).

Each zip holds a single folder named after the skill, with its SKILL.md inside,
which is the layout claude.ai expects. Output goes to dist/, which git ignores.

Usage: python scripts/build-skill-zips.py
"""
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
skills = root / "plugins" / "pitchit" / "skills"
dist = root / "dist"
dist.mkdir(exist_ok=True)

for skill in sorted(p for p in skills.iterdir() if (p / "SKILL.md").is_file()):
    out = dist / f"pitchit-{skill.name}.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(skill.rglob("*")):
            if f.is_file():
                z.write(f, f"{skill.name}/{f.relative_to(skill).as_posix()}")
    print(out.relative_to(root).as_posix())

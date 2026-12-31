---
name: papit
description: How to build with the @papit/* libraries - use papit instead of reinventing it, zero other dependencies, how to split packages, branch and commit. Load ONLY when working on code in a papit project, meaning its package.json has @papit/* dependencies or its CLAUDE.md asks for this skill, or when starting a new project with papit. Not for other projects, and not for plain questions.
---

# Papit

The skill itself lives in the papit repo, so it's the same in every project and on every device. Read it before you write code, from the first place that has it:

1. `~/Developer/projects/papit/.claude/skills/papit/SKILL.md`
2. https://raw.githubusercontent.com/onkelhoy/papit/main/.claude/skills/papit/SKILL.md

The catalog of every package is beside it, in `.claude/CATALOG.md`.

If neither can be read, say so and keep to the core:

- Don't reinvent the wheel. Look for a `@papit/*` package first, and import it.
- Zero runtime dependencies outside `@papit/*`. Ask before adding one.
- Something missing in papit? Say so and suggest adding it there.
- Never work on `main`. Branches are `{type}/{issue}-short-name`, the owner says when.
- Commit each working slice as `{type}: [package] message`. Pushing and publishing need a yes.

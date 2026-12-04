---
inclusion: auto
name: spec-workflow
description: How specs work in this repo. Use when creating or updating a spec in .kiro/specs, a module doc in docs/modules, requirements, correctness properties or an implementation task list.
---

# How we write specs

One spec per module: `.kiro/specs/<module>/` mirrors `docs/modules/<module>.md`.

## requirements.md

- Group the module's requirements under user stories. Each acceptance criterion is the requirement ID
  followed by its EARS text **copied word for word** from `docs/requirements.json`
  (`WHEN … THE SYSTEM SHALL …`, `IF … THEN …`, `WHILE …`). Don't paraphrase it.
- We use the repo's IDs (`FR-CURSE-003`) instead of Kiro's default `1.1` numbering, so specs, test headers
  (`// Validates:`) and `docs/TRACE.md` all share one ID space.

## design.md

Overview → Architecture → Components and Interfaces → Data Models → **Correctness Properties** → Error
Handling → Testing Strategy. Each property is `### Property P-<AREA>-<x>: <title>`, a "*For any* …"
statement, then `**Validates: FR-…**` and the test file. **Name the properties before writing code.**

## tasks.md

Checkbox tasks with sub-tasks, a `**Property P-…**` line on property-test tasks, and a
`_Requirements: FR-…_` line on each. Tick a box only when the code is merged and its tests are green. Write
anything still open as "Open: …".

## When the spec disagrees with itself

Pick the more private, more conservative option and add a row to `docs/spec-decisions.md` (use the
`spec-decision` skill) before you change the spec or the code.

# Module: `{{module}}`

> Copy this file to `docs/modules/<module>.md` (or run `pnpm new:game <name>` for a game).
> Write sections 1–3 **before** the code (§19.1). A requirement with no property or test is not done.

| Field | Value |
|---|---|
| Owner | {{owner}} |
| Priority | {{priority}} |
| Depends on | {{depends}} |
| Branch | `mod/{{module}}` |
| Code | {{code}} |
| Spec | {{spec}} |

## 1. Requirements

Copied by ID from §5 (the wording in `docs/requirements.json` is canonical; don't paraphrase the EARS text here).

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| {{fr}} | | M | |

## 2. Design summary

- Where the logic lives (pure reducer first, then the route, then the UI).
- Inputs and outputs (contracts in `packages/contracts`).
- What is stored on the server, and why it is allowed by §15.3.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| {{prop}} | | `{{propFile}}` |

Every test file starts with `// Validates: FR-…, P-…` (guard G7 reads it).

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| {{e2e}} | |

## 5. Tasks

Tick a box only when the code is merged and the named tests are green.

- [ ] Module doc reviewed by the owner
- [ ] Reducer / logic with properties green (fast tier)
- [ ] Route(s) with contract tests
- [ ] UI wired
- [ ] E2E green on the preview

## 6. Notes, decisions and `fix-<slug>` entries

- Decisions that differ from the spec go to `docs/spec-decisions.md` first.
- Each real bug found in use gets a `fix-<slug>` entry here: symptom, root cause, regression property or example, fix commit.

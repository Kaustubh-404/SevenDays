# Property-based testing: counterexamples

This folder holds **every real counterexample** a property test found (spec §19.6), with the requirement it maps to and the fix commit. Never invent a counterexample for the record; only real ones go here.

## When a property fails

1. **Capture it.** fast-check prints the `seed`, the `path` and the shrunk counterexample. In CI the log has them; the nightly deep run puts them in the issue it opens.
2. **Replay it exactly:**

   ```bash
   FC_SEED=<seed> FC_PATH=<path> pnpm test:props <test file>
   # the deep tier, if it was found there:
   FC_TIER=deep FC_SEED=<seed> FC_PATH=<path> pnpm test:props <test file>
   ```

   `vitest.fc-setup.ts` reads `FC_SEED` and `FC_PATH` and passes them to `fc.configureGlobal`.
3. **Record it** as `docs/pbt/<YYYY-MM-DD>-<P-ID>.md` using the template below.
4. **Add a regression example** that fails before the fix: an `examples: [[…]]` entry on the `fc.assert` call, or a plain unit test next to the property. Its file keeps the `// Validates:` header.
5. **Fix the code.** Commit with the IDs: `fix(<module>): <what> [FR-…, P-…]`.
6. **Close the loop:** link the fix commit in the record, and add a `fix-<slug>` entry to the module doc (`docs/modules/<module>.md`) if the bug was seen in use.

## The nightly deep run

`.github/workflows/deep-props.yml` runs `FC_TIER=deep pnpm test:props` (20,000 runs) at 21:30 UTC (03:00 IST). On failure it opens an issue with the log tail (seed, path, shrunk case). The module owner reviews it at the 07:00 standup and follows the steps above. Close the issue with a link to the record and the fix commit.

## Never weaken a property to make it pass

If the property is right, the code is wrong. If the property is wrong, the spec is ambiguous: raise it in `docs/spec-decisions.md` and get the owner's agreement before changing the property. Don't narrow a generator, add a filter, lower `numRuns` or skip a case to go green.

## Entry template

Copy into `docs/pbt/<YYYY-MM-DD>-<P-ID>.md`:

```markdown
# <P-ID>: <one-line symptom>

| Field | Value |
|---|---|
| Date found | YYYY-MM-DD |
| Found by | fast tier / deep tier (nightly) / CI / local |
| Property | P-… (statement from docs/requirements.json) |
| Requirement(s) | FR-… |
| Test file | `packages/<pkg>/src/<file>.prop.test.ts` |
| Seed | |
| Path | |
| Replay | `FC_SEED=… FC_PATH=… pnpm test:props <file>` |

## Shrunk counterexample

(paste exactly as printed; fictional data only)

## Root cause

## Regression example

(file and test name)

## Fix

Commit: <sha> · PR: <link>
```

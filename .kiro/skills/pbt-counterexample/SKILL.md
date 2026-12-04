---
name: pbt-counterexample
description: Handle a failing fast-check property test. Use when a *.prop.test.ts fails locally, in CI or in the nightly deep run, or when the user pastes a seed, path or shrunk counterexample.
---

# A property failed: record, reproduce, fix

**Never weaken the property to make it pass.** Don't narrow the generator, add a filter, lower `numRuns` or
skip the case. If the property is right, the code is wrong. If the property is wrong, the spec is ambiguous:
use the `spec-decision` skill and get the owner's agreement first.

1. **Capture** the `seed`, the `path` and the shrunk counterexample from the output.
2. **Replay it exactly:**

   ```bash
   FC_SEED=<seed> FC_PATH=<path> pnpm test:props <test file>
   # found by the nightly deep tier:
   FC_TIER=deep FC_SEED=<seed> FC_PATH=<path> pnpm test:props <test file>
   ```

3. **Record it** in `docs/pbt/<YYYY-MM-DD>-<P-ID>.md`, using the template in `docs/pbt/README.md`: date,
   found by, property, requirement(s), test file, seed, path, replay command, shrunk counterexample,
   root cause. Only real counterexamples go there; never invent one.
4. **Add a regression example** that fails before the fix: an `examples: [[…]]` entry on the `fc.assert`, or
   a unit test next to the property. Keep the file's `// Validates:` header.
5. **Fix the code.** Commit as `fix(<module>): <what> [FR-…, P-…]`.
6. **Close the loop:** link the fix commit in the record. If the bug was seen in use, add a `fix-<slug>`
   entry (symptom, root cause, regression, fix commit) to `docs/modules/<module>.md`.

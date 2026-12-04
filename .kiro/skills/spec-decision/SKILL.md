---
name: spec-decision
description: Log a decision where the product spec is ambiguous, contradicts itself, or doesn't cover what the build needs. Use before changing behaviour that differs from the spec's wording.
---

# Log a spec decision

1. **Check first.** Read `docs/spec-decisions.md`. The question may already be decided (for example #2 for
   AI tones, #45 for handles in the scanner, #56 for city bubbles). If a later row supersedes an earlier
   one, the later row wins.
2. **Choose.** Where sections disagree or say nothing, pick the **more private and more conservative**
   behaviour (spec §0.2 rule 1).
3. **Append one row** to the table, with the next number:

   ```markdown
   | <n> | <Topic> | <the conflict or gap, citing the spec sections> | <what we chose and why; name the code, contract or migration that implements it> |
   ```

   If the row replaces an earlier decision, write "Supersedes #<m>." in it and add
   "**Superseded by #<n>.**" to row <m>.
4. **Propagate.** Update the affected `docs/modules/<module>.md`, `.kiro/specs/<module>/` (design and tasks)
   and any guideline that quotes the old rule. Don't edit the EARS text in `docs/requirements.json`; it is
   extracted from the spec.
5. **Flag it** for the product owner in the PR description. Every row is a candidate question for spec §23.3.

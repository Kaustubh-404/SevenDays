# Implementation Plan: `invite-links-og`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/invite-links-og.md]] §5.

- [x] 1. Module doc written
  - `docs/modules/invite-links-og.md`; P-LINK-a…d named
  - _Requirements: FR-LINK-001…011, FR-GHOST-001…006, FR-GHOST-009_

- [x] 2. Token helper and hashing
  - `packages/chain-core/src/tokens.ts`, `apps/web/src/lib/server/tokens.ts`
  - **Property P-LINK-c** in `packages/chain-core/src/tokens.prop.test.ts`
  - _Requirements: FR-LINK-001_

- [x] 3. `/t/[token]` and `/r/[token]` metadata, pages without side effects
  - `generateMetadata` plus read-only `tapeLinkInfo` / `ghostLinkInfo`
  - **Property P-LINK-a** in `supabase/tests/rls-sweep.int.test.ts`
  - _Requirements: FR-LINK-002, FR-LINK-003, FR-GHOST-002_

- [x] 4. OG images and static fallbacks ≤ 300 KB
  - `opengraph-image.tsx` for `/t` and `/r`, `apps/web/src/lib/server/og.tsx`, `apps/web/public/og/`
  - **Property P-LINK-b** in `apps/web/src/lib/server/og.prop.test.ts`
  - _Requirements: FR-LINK-004, FR-LINK-005, FR-LINK-011_

- [x] 5. Share sheet and `wa.me` builders with length checks
  - `ShareButtons`, `apps/web/src/lib/share/index.ts`, `fitWhatsAppUrl` in `packages/copy/src/share-text.ts`
  - _Requirements: FR-LINK-006, FR-LINK-007, FR-LINK-009_

- [x] 6. (A) `/api/ghost-link` and `/api/ghost-link/verify`
  - [x] 6.1 Create: named ghost only, 3 per node
    - _Requirements: FR-GHOST-001_
  - [x] 6.2 Verify: L1, heart, Join, Not now; idempotent, strongest response wins
    - Covered by `supabase/tests/ghost-haunt.int.test.ts`
    - _Requirements: FR-GHOST-003, FR-GHOST-004, FR-GHOST-005, FR-GHOST-006, FR-GHOST-009_

- [ ] 7. A real WhatsApp preview renders on Android and iPhone with fresh tokens
  - Open: needs real Android and iPhone devices
  - _Requirements: FR-LINK-003, FR-LINK-004_

- [x] 8. G6 baselines captured in `docs/og-snapshots/`
  - 10 cards; fixtures via `pnpm og:fixtures` (spec decision #52)
  - _Requirements: FR-LINK-004, FR-LINK-011_

- [ ] 9. E2E-05 and E2E-07 green on the preview
  - `e2e/crawler-safety.spec.ts`, `e2e/ghost-link.spec.ts`
  - Open: needs a preview deployment
  - _Requirements: FR-LINK-002, FR-GHOST-003, FR-GHOST-004_

- [x] 10. (P1) Contact Picker label stored locally
  - `PassComposer` saves the label with `saveLabel` (IndexedDB only)
  - _Requirements: FR-LINK-008_

# Module: `summons`

| Field | Value |
|---|---|
| Owner | A (data, routes, rise job) + B (UI, client-generated `.ics`) |
| Priority | P2 |
| Depends on | 10 (`haunt-profiles-bonds`), 11 (`candles`) |
| Branch | `mod/summons` |
| Code | `packages/haunt-core/src/summonReducer.ts`, `apps/web/src/app/api/summons/` (`route.ts`, `[id]/{vote,confirm,cancel}`, `resolve`), `apps/web/src/app/summons/`, `apps/web/src/app/s/[token]/`, `apps/web/src/components/summons/` (`SummonCard`, `SummonComposer`, `VoteButtons`), `apps/web/src/lib/share/ics.ts`, `supabase/migrations/0005_summons.sql` |
| Spec | §5.12, §8.9, §10.5.7, §12.5, §13.4 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-SUMMON-001 | Create: kind, title ≤ 60, 1–5 invitees from active bonds, 2–4 future options | M | P2 |
| FR-SUMMON-002 | Options in UTC with a duration (default 60 min), shown in each viewer's zone | M | P2 |
| FR-SUMMON-003 | Members vote yes / maybe / no per option, editable until confirmation | M | P2 |
| FR-SUMMON-004 | All members `yes` on one option → auto-confirm the earliest such option | M | P2 |
| FR-SUMMON-005 | The creator can **Confirm** any option regardless of votes | M | P2 |
| FR-SUMMON-006 | On confirm: `summon_confirmed` whispers, client `.ics`, WhatsApp prefill to the group | M | P2 |
| FR-SUMMON-007 | Open summons rise every 7 days (max 3), then expire 7 days after the third rise | M | P2 |
| FR-SUMMON-008 | All options past → ask the creator for new ones; no votes on past options | M | P2 |
| FR-SUMMON-009 | The creator can cancel; members are told in-app | M | P2 |
| FR-SUMMON-010 | `/s/[token]` opens the vote screen for members only; never grants membership | S | P2 |

## 2. Design summary

- `summonReducer`: create, vote, confirm, auto-confirm, cancel, rise, expire, member removal on block or bond end; pure with injected `now`.
- Tables (`0005_summons.sql`): `summons` (title, creator_tz, `rise_count ≤ 3`, `next_rise_at`, token hash), `summon_members`, `summon_options`, `summon_votes`; triggers reject < 2 or > 4 options, > 5 invitees, non-member votes, past-option votes (`option_past`) and votes after confirmation.
- Check constraint: `status = 'confirmed'` iff `confirmed_option_id` is set (P-SUMMON-a).
- Rise job: the sweep raises due summons with a `summon_new` whisper (`rise` in the payload) and expires them after rise 3 + 7 days.
- `/s/[token]` resolves via `GET /api/summons/resolve?token=` → `{summonId}` for members, `404` otherwise (spec decision #15).
- `.ics` built on the client (`apps/web/src/lib/share/ics.ts`) from the confirmed option: one VEVENT, DTSTART in UTC, the option's duration; WhatsApp prefill CP-WA-07.
- Bond events: `summon_vote` (+10) and `summon_confirmed` (+40) relight the candle.
- Retention: 30 days after the confirmed or expired time (§15.3).

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-SUMMON-a | A confirmed summon has exactly one confirmed option, valid and future at confirmation | `packages/haunt-core/src/summons.prop.test.ts` |
| P-SUMMON-b | Auto-confirm iff all members voted `yes` on a common option, choosing the earliest | `packages/haunt-core/src/summons.prop.test.ts` |
| P-SUMMON-c | `rise_count ≤ 3`; `expired` only after rise 3 + 7 days | `packages/haunt-core/src/summons.prop.test.ts` |
| P-SUMMON-d | Members are active bonds of the creator at creation; block or end removes them | `packages/haunt-core/src/summons.prop.test.ts` |
| P-SUMMON-e | Votes only from members; cancelled and expired summons take no votes | `packages/haunt-core/src/summons.prop.test.ts` |
| P-SUMMON-f | The client `.ics` parses as one VEVENT with DTSTART in UTC and the option's duration | `packages/chain-core/src/ics.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-15 | Create with 3 options; both vote `yes` on option 2 → auto-confirm; `.ics` downloads; WhatsApp prefill; past option → `option_past` |

## 5. Tasks

- [ ] 4.3 Module doc reviewed; P-SUMMON-a…f named — open: doc exists and names P-SUMMON-a…f; owner review not recorded
- [x] 4.3 `summonReducer`; P-SUMMON-a…e green (FR-SUMMON-001, 003…005, 007…009)
- [x] 4.3 `0005_summons.sql` + triggers + RLS
- [x] 4.3 `/api/summons*` routes incl. `resolve` (FR-SUMMON-001…010)
- [x] 4.3 Rise and expire in the sweep (FR-SUMMON-007)
- [x] 4.3 (B) Client `.ics` builder; P-SUMMON-f green (FR-SUMMON-002, FR-SUMMON-006)
- [x] 4.4 (B) `/summons`, `/s/[token]` UI with times shown as "your time · their time"
- [x] E2E-15 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #15: `GET /api/summons/resolve` for the vote link.
- Cut order (§20.4 item 8): if behind, degrade voting to "propose one time → confirm → `.ics`".

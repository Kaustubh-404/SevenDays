# ADR-010: No web push; reminders via in-app, .ics and a WhatsApp self-message

- **Status:** Accepted, 2026-12-02
- **Owner:** B (UI), A (data)
- **Spec:** §4.4, §4.5 D11, §5.2 FR-TAPE-009/010, §5.10 FR-WHISPER-006

## Context

The curse has a 7-day deadline, summons need a date, and candles dim with silence, so people benefit from reminders. Web push on iOS works only after a home-screen install, needs a permission prompt that most first-time visitors decline, and adds service-worker and key-management work. The team has three days.

## Decision

- **No web push in the MVP.** Reminders are:
  - **in-app:** day 1, 3 and 6 copy on return; Whispers inbox items with an unread badge;
  - **calendar:** `GET /api/calendar/[nodeId].ics` with alarms on days 1, 3 and 6 at 19:00 local; a client-generated `.ics` for confirmed summons;
  - **WhatsApp self-message:** a prefilled "Remind me on WhatsApp" message the user sends to themselves.
- Whispers are never delivered outside the app (no email, SMS or push).
- Web Push for installed apps is a V1 item.

## Consequences

- No permission prompts, no push keys, no notification fatigue.
- Reminders depend on the user adding the calendar event or self-message; some curses will lapse unnoticed. That's acceptable: day 7 is "forgiven", and one Rewind exists.
- Calendar files and self-messages are built on the device or contain no personal data beyond the user's own node.

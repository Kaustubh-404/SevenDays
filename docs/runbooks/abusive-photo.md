# Runbook: abusive photo (reported or auto-hidden Polaroid)

**Owner:** A · **Spec:** §15.8, §16.8, §12.3–§12.4 · **Review cadence:** open reports twice a day during launch week

## Symptoms

- A row appears in `open_reports` (a viewer reported a Polaroid, profile, room, summon or node).
- A Polaroid has `hidden_at` set with `hidden_reason = 'auto:3_reports'` (three distinct reporters; `trg_reports_thresholds`).
- A profile has `search_hidden_at` set (three distinct profile reports).

## Rules

- **Never make the `polaroids` bucket public**, not even for a minute. Inspect images only through a short-lived signed URL.
- Don't download images to shared drives or chats. Don't paste captions, handles or names into the ops log, issues or chats (privacy.md rule 9). Log IDs only.
- Act on the content, not the reporter. Reporter identities stay with the team.

## 1. Review open reports (Supabase dashboard → SQL editor, `sd-prod`)

```sql
select * from open_reports order by first_at;
```

`open_reports` groups open reports by `(target_type, target_id, reason)` with the number of distinct reporters.

## 2. Look up a reported Polaroid and its reports

```sql
select id, author_id, storage_path, width, height, bytes, report_count,
       hidden_at, hidden_reason, deleted_at, created_at
from polaroids
where id = '<polaroid uuid>';

select id, reason, note, status, created_at, resolved_at
from reports
where target_type = 'polaroid' and target_id = '<polaroid uuid>'
order by created_at;
```

## 3. Inspect the image (signed URL, never public)

Either Supabase dashboard → Storage → `polaroids` → the object at `storage_path` → "Get URL" (signed, short expiry), or locally, with the service-role key in your shell only (never committed, never pasted anywhere):

```bash
node --input-type=module -e "
import { createClient } from '@supabase/supabase-js';
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const { data, error } = await sb.storage.from('polaroids').createSignedUrl(process.argv[1], 300);
console.log(error ?? data.signedUrl);
" '<storage_path>'
```

The URL expires in 5 minutes. Open it in a private window and close it when done.

## 4. Decide and act

**Hide** (keeps the row and object for 30 days pending a final decision):

```sql
update polaroids
set hidden_at = now(), hidden_reason = 'admin:<short reason>'   -- hidden_reason ≤ 40 chars
where id = '<polaroid uuid>';
```

**Restore** (a false or malicious report):

```sql
update polaroids
set hidden_at = null, hidden_reason = null
where id = '<polaroid uuid>';
```

**Delete** (clear violation). Remove the storage object first, then mark the row:

1. Dashboard → Storage → `polaroids` → select the object at `storage_path` → Delete. (Or locally: `sb.storage.from('polaroids').remove(['<storage_path>'])` with the same one-off script pattern as step 3.)
2. Then:

```sql
update polaroids
set deleted_at = now(), hidden_at = coalesce(hidden_at, now()), hidden_reason = 'admin:deleted'
where id = '<polaroid uuid>';
```

The sweep hard-deletes hidden rows 30 days after hiding (§12.11); tags and reactions cascade.

**Restore a profile hidden from search:**

```sql
update profiles set search_hidden_at = null where player_id = '<player uuid>';
```

## 5. Block or remove the author (only if needed)

- **Block on behalf of affected users** (one row per affected user; the cascade ends bonds, removes summons membership, abandons rooms and hides content both ways):

```sql
insert into blocks (blocker_id, blocked_id)
values ('<affected player uuid>', '<author player uuid>')
on conflict do nothing;
```

- **Delete the author's Haunt entirely** (repeated or severe abuse). The RPC removes every row in one transaction, re-points their chain nodes to the tombstone player, and returns the storage paths to delete:

```sql
select public.delete_haunt('<author player uuid>',
                           (select id from players where is_tombstone limit 1));
```

Then delete every path in the returned `paths` array from the `polaroids` bucket (dashboard or the script in step 3), and delete the auth user in Authentication → Users.

## 6. Close the reports

```sql
update reports
set status = 'actioned', resolved_at = now()      -- or status = 'dismissed'
where target_type = 'polaroid' and target_id = '<polaroid uuid>' and status = 'open';
```

Resolved reports are deleted 90 days after `resolved_at` (§12.11).

## Verify

- `select * from open_reports where target_id = '<polaroid uuid>';` returns no rows.
- A bond of the author no longer sees the Polaroid on `/wall` (if hidden or deleted).
- The storage object is gone (if deleted): the signed URL from step 3 now returns an error.

## Log it

Add a row to [`ops-log.md`](./ops-log.md): date, who, action (hide / restore / delete / block / delete Haunt), the Polaroid or report ID only, and the reason category. No captions, names or handles.

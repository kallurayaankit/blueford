# Connecting Blueford Server

The default installation sends no integration traffic. Extensions run outside Rails through signed HTTP messages or a built-in adapter. Never load untrusted gems or patch framework classes. Changes to the public event shape require a new version and a compatibility period.

## Configure a pilot

1. Create a sandbox project and a dedicated active editor. Get their numeric IDs from **Settings**. Use a separate provider sandbox with a least-privilege token. Configure a unique high-entropy signing secret per connection, at least 32 bytes. Keep credentials in a secret manager or the private pilot `.env`.
2. Replace `BLUEFORD_EXTENSIONS={}` with a single-quoted JSON object on one line in `.env`. For example, adapt this line and set `PILOT_SECRET` and `PILOT_TOKEN` separately. The names in the manifest refer to environment variables.

```dotenv
BLUEFORD_EXTENSIONS='{"pilot":{"api":1,"kind":"github","project_id":1,"actor_id":2,"project":"example/board","secret_env":"PILOT_SECRET","token_env":"PILOT_TOKEN","read_only":true}}'
```

3. Run `docker compose run --rm web bundle exec ruby bin/rails blueford:preflight` and recreate both web and worker with `docker compose up -d --force-recreate --wait web worker`. Avoid printing the resolved Compose environment. Only trusted operators should set manifests and endpoints. Restrict outbound HTTPS to approved destinations at the network boundary.
4. As an admin open an **existing issue**, enter the external numeric identifier and select **Queue sync**. Refresh the issue after the worker runs. Initial differences require review. Verify both directions on sample records before enabling remote writes by setting `read_only` to false. Read-only protects the provider. It still allows external edits to change Blueford.
5. Keep each connection ID, project and destination stable. To pause a connector set `"disabled":true` on that entry, recheck and recreate both processes. Disabled jobs are deferred. Never repurpose an existing ID for a different target, since links and queued deliveries retain its identity.

## Supported mappings

| Kind | Address and identifier | Bidirectional fields |
| --- | --- | --- |
| `github` | GitHub.com `owner/repo` and issue number | Title and open/closed state. Pull requests are rejected. |
| `gitlab` | GitLab.com namespace/project path and issue IID | Title and open/closed state. |
| `jira` | Jira Cloud `site`, project key and numeric issue ID | Summary, plus optional status, priority and issue type ID maps. |

GitHub and GitLab map Done to closed. Reopening a completed item puts it in Backlog. An already-open issue keeps its current open column. Add `"sync_description":true` only if both sides may receive issue text. Jira requires `email_env` and `token_env` for API token authentication. Example Jira entry with illustrative IDs, which must be replaced with the site's actual IDs

```json
{
  "jira_demo": {
    "api": 1, "kind": "jira", "project_id": 1, "actor_id": 2,
    "site": "example.atlassian.net", "project": "DEMO",
    "email_env": "JIRA_EMAIL", "token_env": "JIRA_TOKEN",
    "secret_env": "JIRA_SECRET", "read_only": true,
    "statuses": {"Backlog":"10","In progress":"11","In review":"12","Done":"13"},
    "priorities": {"Low":"4","Medium":"3","High":"2","Urgent":"1"},
    "types": {"Task":"21","Bug":"22","Feature":"23","Story":"24","Epic":"25"}
  }
}
```

Maps must be one-to-one. Omit any map you cannot fully support. The adapter discovers an available transition to a target status. Unknown mappings and unavailable transitions require operator attention. Transitions requiring extra fields need custom handling. Native adapters do not provision issues, delete data or mirror comments, users, attachments or release links.

**Conflict handling.** Each link records the last agreed value per field. One-sided changes propagate, independent edits merge and overlapping changes are shown to an admin. Choose local or remote for the displayed conflicts. A changed pair requires fresh review. The worker re-reads before and after a remote write and suppresses immediate echoes to the source. Provider APIs can still race between reads and writes. External calls cannot participate in a PostgreSQL transaction. Check vendor history if a request times out or a multi-step Jira update partially succeeds.

## Event delivery and CI or helpdesk bridges

The worker polls linked records every 15 minutes and handles local issue changes from a transactional outbox. For faster updates configure GitHub Issues JSON webhooks at `POST /hooks/pilot` using the matching secret and HTTPS. The server verifies `X-Hub-Signature-256` and deduplicates `X-GitHub-Delivery`. Jira and GitLab can use polling or an operator-owned relay posting a signed `{"remote_id":"12"}`. The worker fetches current provider data before merging.

Other systems can consume outbound events and send narrow commands back. Example manifest entries

```json
{
  "events": {
    "api": 1, "kind": "webhook", "project_id": 1,
    "secret_env": "EVENTS_SECRET", "url": "https://receiver.example.org/blueford",
    "topics": ["issue.created.v1","issue.updated.v1","comment.created.v1"]
  },
  "builds": {
    "api": 1, "kind": "bridge", "project_id": 1, "actor_id": 2,
    "secret_env": "BUILDS_SECRET", "operations": ["comment","status"]
  }
}
```

- Outbound POST messages carry `event_id`, `event_type`, `entity_id`, `workspace_id`, `source`, `occurred_at` and `data` with issue revision, project ID and changed field names. Comment events include a comment ID. The receiver should persist and deduplicate event IDs before returning 2xx.
- For a CI result, sign and POST `{"operation":"comment","issue_id":42,"body":"Build 15 passed"}` to `/hooks/builds`. A status command looks like `{"operation":"status","issue_id":42,"version":3,"status":"In review"}`. Use the **Blueford** issue ID and current lock version. A 202 response acknowledges receipt. The worker checks membership, scope and revisions. Never retry a stale command with a new revision without reviewing the current issue.
- Blueford messages use `Content-Type: application/json`. `X-Blueford-Time` is Unix time in seconds, `X-Blueford-Id` is a stable unique delivery string up to 128 characters and `X-Blueford-Signature` is the lowercase hex HMAC-SHA256 of `timestamp + "." + delivery_id + "." + raw_body` under the connection secret. Verify raw bytes with constant-time comparison, allow at most five minutes of skew and deduplicate by source and delivery ID. For retries keep the ID and refresh the timestamp and signature. Limit incoming JSON to 1 MiB.
- Delivery is at least once. Transient transport errors and selected retryable HTTP failures use waits of 30 seconds, 2 minutes, 10 minutes, 30 minutes and 2 hours plus jitter, respecting longer Retry-After values. Permanent failures and exhausted retries move to dead letters. See [queue recovery](OPERATIONS.md#queue-recovery). These are generic signed contracts. A helpdesk or pipeline still needs a receiver or sender that implements them.

## Reporting

Use a signed-in session. `GET /api/v1/issues?after=0` returns `schema_version`, `records` and `next_cursor`. Substitute `projects`, `plans`, `releases`, `dependencies` or `events`. For JSON Lines request `/api/v1/events.jsonl?after=0` and read `X-Next-Cursor`. Continue with the last cursor until a page is empty. Pages contain up to 500 rows ordered by ID. Cursor pagination reads a changing database. Re-scan mutable collections for updated rows and reconcile event pages with overlapping reads if writes occur during export.

Exports omit descriptions and legacy assignee labels. Titles, IDs and imported history can still be sensitive. Review and redact before using any external reporting or AI tool. Treat text as untrusted data. Keep session cookies out of scripts and third-party services.

# Operating Blueford Server

The supplied Compose stack is a single-host pilot with one web process, one worker and one database. Recreating that web container can interrupt requests. A rolling deployment needs at least two web replicas behind a draining load balancer, shared PostgreSQL, compatible workers and spare capacity. Rehearse with a restored staging database before relying on continuous service.

## Before a release

1. Record the current image digest, configuration and queue counts. Give the candidate a unique image tag. Keep the previous image, secrets and manifests available privately. Set `BLUEFORD_HOST` to the external hostname and `BLUEFORD_TLS=1` behind a trusted TLS proxy. Strip spoofed forwarding headers. Verify HTTPS, secure cookies and health probes. Keep `SECRET_KEY_BASE` stable across replicas.
2. Take a protected backup and verify a restore to an isolated database. Never run staging workers against live providers. Example for the pilot, with `BACKUP_DIR` already pointing to a protected directory outside the repository and `RESTORE_URL` pointing to a new empty scratch database

```sh
umask 077
archive="${BACKUP_DIR:?}/blueford-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T db pg_dump -U blueford -Fc blueford > "$archive"
pg_restore --exit-on-error --no-owner --no-privileges -d "${RESTORE_URL:?}" "$archive"
```

   Check table counts, a test sign-in and issue history against the restored copy. For production configure continuous WAL archiving, point-in-time recovery, encryption and tested recovery objectives. A JSON export omits data and cannot restore a server.
3. Build and test the exact candidate. From `server/` use the following commands against staging, then repeat the checks with the target environment. The first check reports pending versions. Inspect the SQL and lock impact before applying migrations.

```sh
export BLUEFORD_TAG=$(git rev-parse --short=12 HEAD)
docker compose build web
docker compose run --rm -e STAGE=before web bundle exec ruby bin/rails blueford:preflight
```

   Stop on unknown schema versions, invalid manifests or unsupported runtimes. Preflight checks Rails 8.1, PostgreSQL 15+, required secret length, declared extensions and migration history. The post-migration check also verifies selected columns, projects and integration actors. Neither check probes external credentials. Run sandbox contract tests for each enabled connector. Keep a disabled manifest for a paused connection and monitor its backlog.
4. Use expand and contract migrations. Add nullable columns and concurrent indexes first. Run one migrator, dual-write compatible forms, backfill in resumable batches, then compare both reads. Validate constraints separately. Enforce constraints and drop unused fields in a later release after the rollback window. `strong_migrations` checks changes after the initial baseline, with a five-second lock timeout and a 15-minute statement timeout. Review any override. Halt on lock contention.

## Roll out

1. Run once with the candidate image while the old fleet serves requests

```sh
docker compose run --rm web bundle exec ruby bin/rails db:migrate blueford:preflight
```

2. Start a candidate web replica outside the serving pool. `GET /up` checks boot and `GET /ready` reads the workspace table. Require both to return 200 and preflight to succeed. Exercise sign-in, create, move, refresh, stale-write rejection and an export using an isolated test workspace.
3. Route a small share of traffic to the candidate. Compare error rate, latency, DB waits, backlog age, dead letters and sync conflicts to baseline. Stop on a failed readiness probe, unexpected writes, a sustained error increase or queue growth. Increase traffic only after a stable observation interval.
4. Keep producers on compatible event versions. Upgrade consumers first when introducing new events. Drain old workers with TERM and allow in-flight calls to finish. Uncommitted queue work becomes available after a crash. Consumers must deduplicate possible repeats. Drain old web replicas after the new fleet reaches capacity. Keep the old image until the rollback window closes.
5. For the single-host pilot, schedule a maintenance window instead. After migration run `docker compose up -d --wait`, check the login page and queue counts, and repeat the same smoke test. Never use `down -v` on data you intend to keep.

## Roll back

- Before traffic shifts, remove the candidate and continue on the original fleet. After a shift, stop new producers, drain affected workers, route traffic to the last compatible web image and restart compatible workers. Restore its matching configuration. Keep additive schema changes in place. For Compose set `BLUEFORD_TAG` to the retained image tag and run `docker compose up -d --no-build --wait` using the previous Compose definition.
- If a migration failed, check actual migration versions and indexes before retrying. Prefer a forward repair. Never run a blind down migration or restore over active writes. For incompatible changes or data corruption, isolate writes, preserve the failed database, restore to a separate instance, validate and reconcile later changes, then switch connections. Reconcile provider side effects before replaying queued work. A database restore cannot undo an external update.
- Verify readiness, sign-in, counts, recent comments, an issue move and queue progress. Record the affected interval and any manual reconciliation.

## Queue recovery

```sh
docker compose exec web bundle exec ruby bin/rails blueford:queues
docker compose logs --tail=80 worker
# Only after checking the failed job, correcting its cause and verifying the remote state
docker compose exec -e KIND=Delivery -e ID=42 web bundle exec ruby bin/rails blueford:replay
```

Use `KIND=Receipt` for incoming jobs. The task only accepts an existing dead job. Monitor disk use and archive records under a retention policy that preserves delivery deduplication. Protect logs and redact them before sharing.

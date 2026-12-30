# Blueford Server

A self-hosted preview for small teams. Use it to evaluate shared planning in a private environment with synthetic data. [Blueford Local](../README.md) still runs independently with `npm start`. No existing browser data moves automatically.

## Start a private pilot

Use Docker Engine with Compose v2, Git, a POSIX shell and OpenSSL. On Windows use Docker Desktop with Linux containers and run the shell commands in WSL. Start from a checkout containing this directory.

```sh
cd server
sh bin/setup-env
docker compose build web
docker compose run --rm web bundle exec ruby bin/rails db:migrate blueford:preflight
docker compose run --rm -e ADMIN_EMAIL=owner@example.org -e WORKSPACE_NAME="Studio" web bundle exec ruby bin/rails blueford:bootstrap
docker compose up -d --wait
```

Replace the email and workspace name. Bootstrap prompts for a password of at least 12 characters. Run it once per new workspace. Sign in at **[127.0.0.1:3322](http://127.0.0.1:3322/login)**. The initial workspace is empty. For later starts use `docker compose up -d --wait`. Stop with `docker compose stop`. Keep the PostgreSQL volume and back up the generated `.env` securely. Never commit it. The setup script refuses to overwrite an existing file.

## Try a release

1. In **Settings**, create two projects. Give each a short unique key. Expand a project to set column limits. Zero means unlimited.
2. In **Roadmap**, add a release across projects. Add a sprint with capacity or a project milestone. Edit the schedule in the same view.
3. In **Board**, press **C**. Give the issue a project, release, points and owner. Create a second issue in the other project and select the first under **Blocked by**. Parent relationships track hierarchy separately from blockers. Cycles within either graph are rejected.
4. Drag the first card or use its status selector. Return to Roadmap to check progress, blockers and capacity. Progress counts issues with no child in that plan, so a parent and its child don't both earn points. Assign each issue explicitly. A blocker is a warning, a column limit is enforced.
5. Filter **Issues**, apply the filters, then **Save view**. Remove saved views in Settings. Use **Ctrl/⌘ K** for quick actions, **/** to search, **J/K** to focus cards, **B/L/R** for board, list and roadmap, and **Esc** to close. Disable single-key shortcuts in the command menu.
6. Add another member in Settings. Viewers read all projects and can export reports. Editors also change issues, comments and plans. Admins manage projects, work limits, access, imports and linked issues. An email belongs to one workspace on an installation. Refresh to see other people's changes. A stale issue edit is rejected, so keep your draft before reloading.

## Bring over a Local workspace

In Local choose **My workspace → Export workspace**. Review the JSON privately. In Server choose **Settings → Import Blueford Local** as an admin. The file must be a version 1 export up to 5 MiB with unused project keys. Keep a copy and compare project, milestone, issue and comment counts after import. Try this in a separate workspace first. Every member can read the imported data.

The importer creates new numeric IDs and retains issue keys and assignee labels as history. Assign real members manually. Comments and historical activity carry over without creating accounts. Validation failures and duplicate imports roll back the transaction. This is a one-time copy. Future edits stay in the edition where they are made.

## Architecture and limits

- Rails 8.1, Ruby 4.0, PostgreSQL 17, server-rendered ERB, CSS and browser JavaScript. `Work` serializes graph and limit changes per workspace. Issue revisions protect concurrent edits. Large workspaces need load testing, especially for planning and relationship selectors.
- `Plan` models releases, milestones and sprints. `Work` commits events with outbound jobs. A dedicated PostgreSQL-backed worker reconciles provider links and processes signed commands. [Integration contracts and exports](INTEGRATIONS.md) cover the supported fields and conflict rules. No connectors are enabled by default.
- Accounts use bcrypt, signed-in sessions, CSRF protection, a content security policy and a per-process sign-in throttle. The pilot binds to loopback over HTTP. Use a private network and TLS before allowing other machines. Apply shared edge rate limits, request size limits and outbound network restrictions. The pilot database account is privileged. Separate migration and runtime roles for a managed deployment.
- This preview has workspace-wide access, administrator-provisioned passwords and no SSO, MFA, invitation mail, self-service password reset or project-private permissions. Treat events, queues, conflict snapshots, exports, logs, backups and the database as confidential. Define retention before accepting real data. No telemetry or AI service receives exports automatically. The footer links open LinkedIn for enquiries and voluntary support.
- Review [operations and rollback](OPERATIONS.md) before upgrades. CI exercises a fresh Compose installation. Live vendor accounts, HA failover, performance at scale and security accreditation require separate validation.

## Development checks

Install Ruby 4.0, Bundler, PostgreSQL client headers, a C toolchain and Node 24. Provision a disposable PostgreSQL database ending in `_test`. Set its credentials in your own shell. Stop the Compose web service first to free port 3322. From this directory run

```sh
export RAILS_ENV=test
export DATABASE_URL=postgres://localhost/blueford_test
bundle install
bundle exec ruby bin/rails db:migrate
bundle exec ruby bin/rails zeitwerk:check blueford:preflight
bundle exec ruby bin/rails test
cd ..
npm ci
npx playwright install chromium
npx playwright test -c server/playwright.config.js
```

The browser tests create synthetic workspaces. Dispose of the test database when finished. Run `npm test` and `npm run test:e2e` at the repository root for Local. See [the automation](../.github/workflows/server.yml) for the full Linux sequence.

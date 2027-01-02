# Blueford

Blueford is a lightweight, open-source project and issue tracker. Organize work across projects, drag issues between columns, and track progress toward milestones.

**Blueford Local** runs on one computer for one person. It saves your projects in this browser. The instructions and screenshots below cover Local.

**[Blueford Server preview](server/README.md)** adds a self-hosted Rails and PostgreSQL workspace with shared boards, member roles, cross-project releases and optional integrations. [Set up a pilot](server/README.md#start-a-private-pilot) · [Connect tools](server/INTEGRATIONS.md) · [Plan an upgrade](server/OPERATIONS.md). Moving data from Local requires an explicit export and import.

[Open Blueford](https://blueford.vercel.app/) · [Run locally](#run-locally) · [For companies](#for-companies) · [Contact Ankit on LinkedIn](https://www.linkedin.com/in/ankit-kalluraya/)

![Blueford project board](docs/blueford-desktop.png)

[See the phone layout](docs/blueford-mobile.png) · [Open Classic view](https://blueford.vercel.app/classic.html)

## Run locally

Install Node.js 22 or newer (Node 24 recommended) and run these commands.

```sh
git clone https://github.com/kallurayaankit/blueford.git
cd blueford
npm start
```

Open **http://127.0.0.1:4183** in a modern browser. No runtime dependencies, database, build step, API keys, or accounts are required. Keep that exact address and port to return to the same saved workspace. Stop the server with Ctrl+C. If you used a previous port, set `PORT` to that number when launching Blueford with the port free. Each origin has separate browser storage.

On Windows, use `npm.cmd start` if PowerShell blocks `npm.ps1`.

## For companies

Commercial use and customization are permitted under the [MIT License](LICENSE). Keep the copyright and permission notice with copies or substantial portions of the software.

To evaluate Blueford, [run it locally](#run-locally) and choose **For companies → Create a project**. Try tracking one release using sample issues and milestones. Each browser has its own workspace. This edition has no shared accounts, central database or cloud sync.

For setup questions, custom workflows or integration enquiries, [contact Ankit Kalluraya on LinkedIn](https://www.linkedin.com/in/ankit-kalluraya/). Include your company name and what you want to try. Keep confidential project and customer details out of your message. Blueford never attaches workspace data to these links.

## What works

- Start on **All projects** or select a project in the sidebar. On phones, tap **Projects** to see projects, export and Classic view.
- The three blocks show the number of matching issues, completion for the whole selected project scope and the milestone count. Select the last block to open Roadmap.
- Create and edit issues with descriptions, status, priority, type, assignee, and milestone.
- Drag a card to another column on desktop or use the status selector on any card. In **Issues**, choose a status directly in the row.
- Press `/` to search. Combine status, priority, type and assignee above the board. On phones, tap **Filters**. Use **Ctrl/⌘ K** for quick actions and shortcut options.
- Plain-text comments and timestamped change history; project activity feed.
- Milestones with due dates, linked issues, and completion progress.
- Changes save locally. Choose **Export workspace** to download a JSON backup. **Classic view** uses the same data at the same origin.
- Responsive mobile board, native form validation, keyboard controls, focus indicators, and modal dialogs.
- Recovery screen for unreadable storage; save errors are visible and do not silently replace the in-memory workspace.

The first visit creates three synthetic example projects. Assignees are fixed fictional labels. You can create your own projects and ignore the examples. Filters and views reset on reload. Projects and issues persist.

## Data, privacy, and security

All project data lives in `localStorage` under `blueford.workspace.v1`, on the current browser profile and origin. The local Node server serves only the named application assets and favicon. It has no data API and binds to `127.0.0.1`; it does not receive your issue content. The app loads no external fonts, analytics, or remote assets.

- Browser data is **not encrypted by this app**. Anyone with access to your browser profile, or scripts running on the same origin, may access it. Do not store credentials or sensitive records.
- Clearing site data, private browsing, changing browsers, or changing the URL/port can remove or isolate your workspace. Export a JSON copy before clearing data. Exports contain all issue details and comments; keep them private. Use **Import workspace** in the footer to add a version 1 JSON file up to 5 MiB as new projects. Blueford assigns new IDs and adds a number to duplicate project keys. Importing the same file twice creates two copies.
- Storage has browser-dependent limits. A quota or permission error is shown; the failed update is not presented as saved.
- Revision checks prevent ordinary stale-tab overwrites, but `localStorage` is not transactional. Use one editing tab at a time; simultaneous writes can still race.
- No sign-in, permissions, server database, cloud sync, collaborative editing, invitations, notifications, uploads, or time tracking. Assignees and comment attribution are local labels, not verified identities. Activity is an editable local record, not an audit log.
- User text is escaped and rendered as plain text. The server sends a restrictive Content Security Policy and does not serve the repository, dependency directory, or arbitrary files.
- Do not expose the development server to the internet or use it to host a team. That requires authentication, authorization, a durable server database, backups, deployment hardening, and a separate security review.

## Architecture

```text
Browser: index.html + style.css + app.js
                     |
                 model.js
                     |
             browser localStorage

Node server.js: loopback-only static asset allowlist
```

`model.js` owns validation, synthetic fixtures, mutations, filters, and versioned persistence. `app.js` handles rendering and forms, cloning state before each save so failures do not leave an unsaved success state. `style.css` defines the responsive dashboard and board. `classic.html` loads `classic.css` for the older project layout. Both views use the same scripts and browser storage. The deliberately small vanilla JavaScript architecture has no framework or production dependency chain.

## Development and regression tests

```sh
npm ci
npx playwright install chromium
npm test
npm run test:e2e
```

On Linux CI, install browser system dependencies with `npx playwright install --with-deps chromium`. `npm run check` runs both suites. Browser tests start the same `npm start` entry point and use isolated synthetic workspaces. They cover creating/editing issues, status movement, reload persistence, combined filtering, comments and literal HTML text, project isolation, milestones, drag-and-drop, 390-, 960- and 1417-pixel viewports, keyboard actions, import and export, shared data between layouts, corrupt storage, stale tabs, and the static server boundary. Model tests cover validation and storage failures. GitHub Actions runs the checks on pushes and pull requests and retains failure reports for seven days.

The browser suite currently targets Chromium. Safari, Firefox, assistive-technology behavior, large datasets, and production hosting are not certified by this release. See [verification notes](docs/verification.md) for the release evidence.

If Chromium is already installed for automation, `BLUEFORD_BROWSER` may point to that executable for local checks. Leave it unset in CI to use Playwright's pinned browser. Generate fresh synthetic screenshots with `node scripts/capture.mjs` after installing the browser.

## Contributing

See [AGENTS.md](AGENTS.md) for the project conventions. Keep fixtures synthetic, avoid adding external services by default, and run the regression suites before submitting changes.

## License

Blueford is available under the [MIT License](LICENSE). Locally bundled Aileron Latin fonts by Sora Sagano come from [Fontsource 6.0.0](https://www.npmjs.com/package/@fontsource/aileron/v/6.0.0) under [CC0](fonts/LICENSE.txt).

## Support Blueford

If Blueford saves you time, please consider a donation to support development. [Message Ankit on LinkedIn about donating](https://www.linkedin.com/in/ankit-kalluraya/). Donations are optional. Blueford does not collect payment details.

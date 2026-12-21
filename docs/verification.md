# Release verification

Checked using Node.js 24.16.0 on Windows and an isolated Chromium browser. Test data is entirely synthetic.

## Local results

- `npm test`: **9 passed**, no failures.
- `npm run test:e2e`: **10 passed**, no failures.
- A company evaluation test creates a project and checks the licence, contact and donation links. It verifies a 360-pixel layout and confirms no outbound HTTPS requests while using the dialog. It does not send a message or process a payment.
- Browser tests launch the application using `npm start` and interact with `http://127.0.0.1:4183` through rendered controls.
- Verified issue creation, all editable issue fields, status movement, reload persistence, combined filters, comments, literal HTML text rendering, list view, milestone progress, and project isolation.
- A dedicated scenario creates identically named issues in two different projects, moves only one, reloads, and verifies both statuses remain independently correct.
- The desktop drag test moves a card to Done, reloads and checks that its neighbor stayed in Backlog. At 960 pixels, all four columns share one row without horizontal page overflow.
- The 390 × 844 scenario verifies issue creation and status persistence with no document overflow.
- Failure-mode checks cover unreadable saved data, stale tabs, validation, storage quota errors, and the server's static asset allowlist.
- `node --check` passed for the application, model, and server.

The local browser run used the already installed Chromium via the optional `BLUEFORD_BROWSER` executable-path environment variable. [GitHub Actions](https://github.com/kallurayaankit/blueford/actions) installs the browser paired with the locked Playwright dependency and runs both suites on Ubuntu 24.04.

## Visual evidence

- [Desktop board, 1440-pixel viewport](blueford-desktop.png)
- [Mobile board, 390-pixel viewport](blueford-mobile.png)

Screenshots were captured from a fresh isolated browser context using `node scripts/capture.mjs`. They contain only the shipped synthetic fixtures. The board, controls, and responsive stacking were visually inspected.

## Review scope and limits

The release source, model validation, escaping of user text, local persistence, static server, tests, workflow, lockfile, and documentation were reviewed locally. The staged file inventory and diff were checked before publication, excluding local caches, dependency installations, browser profiles, reports, and credentials.

The local review followed Qodo guidance. The CLI was unavailable, so no code was submitted to a separate review service.

Not verified: Firefox, Safari, screen-reader compatibility, large datasets, simultaneous writes at exactly the same time, backup import (not implemented), authentication, or production team hosting. This release is a single-user local edition. See the README for storage and security limitations.

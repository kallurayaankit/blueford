# Release verification

Verified on December 20, 2026, using Node.js 24.16.0 on Windows and an isolated Chromium browser. Test data is entirely synthetic.

## Local results

- `npm test`: **9 passed**, no failures.
- `npm run test:e2e`: **7 passed**, no failures (13.5 seconds).
- Browser tests launch the application using `npm start` and interact with `http://127.0.0.1:4173` through rendered controls.
- Verified issue creation, all editable issue fields, status movement, reload persistence, combined filters, comments, literal HTML text rendering, list view, milestone progress, and project isolation.
- A dedicated scenario creates identically named issues in two different projects, moves only one, reloads, and verifies both statuses remain independently correct.
- The 390 × 844 scenario verifies issue creation and status persistence with no document overflow.
- Failure-mode checks cover unreadable saved data, stale tabs, validation, storage quota errors, and the server's static asset allowlist.
- `node --check` passed for the application, model, and server.

The local browser run used the already installed Chromium via the optional `BLUEFORD_BROWSER` executable-path environment variable. The initial pinned browser download was interrupted by a computer disconnect. CI installs the browser version paired with the locked Playwright dependency and runs both suites on Ubuntu 24.04, pinned to a supported OS for that Playwright version. Its result is reported by the repository's Actions run; local results alone do not establish CI success.

## Visual evidence

- [Desktop board, 1440-pixel viewport](blueford-desktop.png)
- [Mobile board, 390-pixel viewport](blueford-mobile.png)

Screenshots were captured from a fresh isolated browser context using `node scripts/capture.mjs`. They contain only the shipped synthetic fixtures. The board, controls, and responsive stacking were visually inspected.

## Review scope and limits

The release source, model validation, escaping of user text, local persistence, static server, tests, workflow, lockfile, and documentation were reviewed locally. The staged file inventory and diff were checked before publication, excluding local caches, dependency installations, browser profiles, reports, and credentials.

Qodo review guidance informed the review workflow, but no Qodo assessment was submitted: the CLI was not available and this new repository had no existing remote comparison base. No code was disclosed to a separate review service.

Not verified: Firefox, Safari, screen-reader compatibility, large datasets, simultaneous writes at exactly the same time, backup import (not implemented), authentication, or production team hosting. This release is a single-user local edition. See the README for storage and security limitations.

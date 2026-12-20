# Working on Blueford

- Scope changes to this repository. Never add private workspace data, tokens, local paths, exported user workspaces, or unrelated files.
- Keep the runtime dependency-free, local-only, and repeatable with `npm start` unless the requested scope explicitly changes.
- Treat browser data as untrusted: validate its schema and escape every text insertion into HTML.
- Preserve clear UI and README disclosure that this is a single-user local edition without cloud sync or authentication.
- Keep domain and persistence logic in `model.js`; UI in `app.js`; presentation in `style.css`.
- Use only synthetic fixtures and original assets.
- Validate behavior through the served app. Run `npm test` and `npm run test:e2e` for meaningful changes. Keep tests focused on user outcomes and failure modes.
- Do not commit generated test reports, dependencies, browser profiles, caches, or local credentials.

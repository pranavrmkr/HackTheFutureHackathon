# BriefReady

BriefReady is a browser notebook for reviewing project briefs. Drafts are stored in local storage on this browser and origin. Clearing site data removes them.

## Development

Use Node.js 22.12+ or 24 LTS with npm. Run these commands from the repository root.

- `npm ci` installs the locked dependencies.
- `npm run dev` serves the site with live updates.
- `npm test` runs the Node test suite.
- `npm run build` builds the static site in `dist/`.
- `npm run preview` serves the built site locally.
- `npx prettier --check src tests index.html` checks formatting.

The site uses Vite, browser JavaScript, self-hosted fonts and Lucide icons. It needs no API keys or external services.

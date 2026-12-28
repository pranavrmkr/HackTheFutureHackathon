# BriefReady

BriefReady is a browser notebook for reviewing project briefs. Drafts and versions stay in the current browser profile at the same site address, including the port. Clearing site data removes them. Export important work before switching devices.

## Review workflow

1. Paste a brief, import a UTF-8 text or Markdown file up to 512 KB, or select **Load example**.
2. Add any custom requirements. Select **Analyze brief** to check the text against English phrases, amounts, dates and literal topic names. Click a quoted passage to select its source. These rules can miss context, so check every suggestion. Text edits clear automatic findings and keep manual decisions.
3. Use **Follow-ups** to edit and copy open questions. Record each reply and confirm it to make it a decision. Reopen a question to revise the answer.
4. Open **Guided questions** for payments, sign-in, notifications, dashboards or other work. Review answers marked **From brief**. Select a question in the tree to edit it. Switching to offline payments, for example, removes gateway details and online checkout hours.
5. Open **Check feasibility** to see remaining decisions, staffing shortfalls, budget gaps and provider dependencies. Replace the sample feature hours with your team's estimates and select **Recalculate**.
6. Use **Versions** to save a snapshot before editing. Restoring a version also preserves the intervening draft. Versions share the browser’s storage quota. If a different tab already saved a newer revision, BriefReady saves your edits in a separate copy.
7. **Export** previews the current report. Check the guided answers, rates and feasibility breakdown before sharing. Download as plain text or Markdown, or copy the report. Notes and draft answers are opt-in. Past versions stay local.

## How the interview works

The question definitions and answer rules live in `src/interview.js`. Choose **Other** for custom scope. After saving a feature answer, expand **Add a follow-up manually or with local AI**. Choose the parent answer, write or review a question, then add it. Follow-ups can have their own children. Enter zero extra hours when a clarification is already covered.

**Suggest with local AI** loads Qwen2.5-0.5B-Instruct via wllama. The first use downloads roughly 491 MB of model weights from Hugging Face, cached when browser storage permits. Generation runs on the device. Review each suggestion for relevance. The rest of the app works independently of the model.

## Planning assumptions

`src/feasibility.js` adds base effort, active feature hours and custom estimates. Cost equals total person-hours times the blended rate plus fixed costs. Capacity equals team size times productive hours per day times working days. Work is assumed to be divisible across the team. Date ranges count weekdays inclusively without adjusting for holidays. Inferred day counts use working days and a bare dollar sign defaults to USD. Check these assumptions in the tree. Provider access is self-reported. A passing estimate does not guarantee delivery.

## Development

Use Node.js 24.15+ LTS with npm. Run these commands from the repository root.

- `npm ci` installs the locked dependencies.
- `npm run dev` serves the site with live updates.
- `npm test` runs the Node test suite.
- `npm run build` builds the static site in `dist/`.
- `npm run preview` serves the built site locally.
- `npm run format:check` checks formatting.
- `npm run test:browser` checks the current build in headless Chrome on a temporary local server at port 4189. Install Chrome first, or set `BROWSER_CHANNEL=msedge` to use an installed Microsoft Edge.
- `npm run check` runs formatting checks, unit and integration tests, a production build, then Playwright and automated axe accessibility checks.

The site uses Vite, browser JavaScript, self-hosted fonts and Lucide icons. No API keys are required.

## Release

Run `npm ci` and `npm run check` from a clean checkout. Serve the contents of `dist/` at the root of a static HTTPS site. Use `npm run preview` to inspect the build locally. For manual verification, try a brief with a missing budget, confirm an answer, restore a version, and inspect the exported report. Check keyboard focus and small screens as well.

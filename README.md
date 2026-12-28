# BriefReady

BriefReady is a browser notebook for reviewing project briefs. Drafts are stored in local storage on this browser and origin. Clearing site data removes them.

## Review workflow

1. Paste a brief, import a UTF-8 text or Markdown file up to 512 KB, or select **Load example**.
2. Add any custom requirements. Select **Analyze brief** to check the text against English phrases, amounts, dates and literal topic names. Click a quoted passage to select its source. These rules can miss context, so check every suggestion. Text edits clear automatic findings and keep manual decisions.
3. Use **Follow-ups** to edit and copy open questions. Record each reply and confirm it to make it a decision. Reopen a question to revise the answer.
4. Use **Versions** to save a snapshot before editing. Restoring a version also preserves the intervening draft. Versions share the browser’s storage quota.
5. **Export** previews the current report. Download it as plain text or Markdown, or copy it. The report contains the source text, confirmed decisions, requirement states and open questions. Notes and draft answers are opt-in. Past versions stay local.

## Development

Use Node.js 24.15+ LTS with npm. Run these commands from the repository root.

- `npm ci` installs the locked dependencies.
- `npm run dev` serves the site with live updates.
- `npm test` runs the Node test suite.
- `npm run build` builds the static site in `dist/`.
- `npm run preview` serves the built site locally.
- `npx prettier --check src tests index.html` checks formatting.

The site uses Vite, browser JavaScript, self-hosted fonts and Lucide icons. It needs no API keys or external services.

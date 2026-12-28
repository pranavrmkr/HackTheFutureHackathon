# BriefReady

BriefReady is a browser notebook for reviewing project briefs. Drafts and versions are stored in the current browser profile at the same site address, including the port. Clearing site data removes them. Export important work before switching devices.

## Review workflow

For a walkthrough, start a new brief and select **Explore a bike rental project**. The sample includes a pending merchant account, a refund decision and a late-return question. Its 142-hour estimate exceeds the team's 120-hour capacity. Open **View question tree**, change **Reporting**, then compare the revised budget and timeline under **Check feasibility**.

1. Paste a brief, import a UTF-8 text or Markdown file up to 512 KB, or select **Load example**.
2. Add any custom requirements. Select **Analyze brief** to check the text against English phrases, amounts, dates and literal topic names. Click a quoted passage to select its source. These rules can miss context, so check every suggestion. Text edits clear automatic findings and keep manual decisions.
3. Use **Follow-ups** to edit and copy open questions. Record each reply and confirm it to make it a decision. Reopen a question to revise the answer.
4. Select a branch under **Question tree** or open **Guided questions**. Analyzing a website brief adds checks for colours, branding, layouts, pages, content, editing, forms, search visibility, hosting and domain setup. Click a check to answer it. Review answers marked **From brief**. Changing a branch removes obsolete questions and hours.
5. Open **Check feasibility** to see remaining decisions, staffing shortfalls, budget gaps and provider dependencies. Replace the sample feature hours with your team's estimates and select **Recalculate**.
6. Use **Versions** to save a snapshot before editing. Restoring a version also preserves the intervening draft. Versions share the browser’s storage quota. If a different tab already saved a newer revision, BriefReady saves your edits in a separate copy.
7. **Export** previews the current report. Check the guided answers, rates and feasibility breakdown before sharing. Download as plain text or Markdown, or copy the report. Notes and draft answers are opt-in. Past versions stay local.

## Documents

Choose **Export**, pick a document and select PDF, Markdown or plain text. PDF files are generated in the browser with embedded Roboto fonts. The PDF library loads on the first PDF download. Use text or Markdown for scripts the PDF font does not cover.

- **Brief review** includes the source, decisions, open questions and estimates. Only this document offers an option to include internal notes and draft replies.
- **Requirements (SRS)** groups active requirements by feature with numbered references, proposed acceptance checks, constraints and open decisions. Review source text for sensitive details before sharing.
- **Client questionnaire** collects pending decisions and blocked dependencies. It omits internal rates, staffing and effort estimates.
- **Development milestones** allocates base effort across design (15%), core development (65%) and acceptance (20%). It adds each selected feature estimate once. Day ranges use the team's productive capacity and can share a day. Dates skip weekends when a start date is supplied. Incomplete inputs produce partial estimates.

## How the interview works

Use the arrows beside a branch to expand or collapse it. Open items are red, inferred answers and dependencies requiring action are amber, and explicit answers are green. The completeness score counts confirmed checklist items and answered, unblocked questions divided by all checklist items and reachable questions. Completing a branch can reveal more work. A full score can still have a budget gap or conflicting requirements.

Local checks flag potential conflicts such as offline-only operation with live cloud syncing. Review the brief and saved answers to correct them. The feasibility report counts integration drivers, estimates the minimum team size for the available days and tests the same plan with 20% more effort. The extra effort is a scenario and does not change the base estimate.

The question definitions and answer rules live in `src/interview.js`. Choose **Other** for custom scope. After saving a feature answer, expand **Add a follow-up manually or with Gemini Flash**. Choose the parent answer, write or review a question, then add it. Follow-ups can have their own children. Enter zero extra hours when a clarification is already covered.

## Optional Gemini Flash setup

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In the project root next to `package.json`, create `.env.local` from `.env.example` if needed. Set `GEMINI_API_KEY=your_key_here`. Keep this file out of Git. Never prefix the key with `VITE_`.
3. Run `npm run dev` or use the running preview. It reads the key on each request. Select **Ask Gemini Flash** to request a suggestion. This sends a short brief excerpt, related decisions and the chosen answer through `/api/question` to Google. Internal notes and saved versions are excluded. Only send material you have permission to share.

Use **Review with Gemini Flash** and then **Send brief to Gemini** for up to eight additional requirements or conflicts. This sends the first 16,000 characters of the brief. Check the quoted evidence before adding suggestions. Selected checks enter the checklist as unclear. Resolve them using **Follow-ups**.

Within **Guided questions**, enable automatic suggestions to request a follow-up when you save a changed feature answer. The setting resets when the interview closes. Suggestions require review before they enter the tree. Common answers also have local prompts that work without Gemini.

The endpoint uses the [Gemini Flash latest alias](https://ai.google.dev/gemini-api/docs/models) and the [generateContent API](https://ai.google.dev/api/generate-content). Manual questions, analysis and feasibility work without a key.

## Planning assumptions

`src/feasibility.js` adds base effort, active feature hours and custom estimates. Cost equals total person-hours times the blended rate plus fixed costs. Capacity equals team size times productive hours per day times working days. Work is assumed to be divisible across the team. Date ranges count weekdays inclusively without adjusting for holidays. Inferred day counts use working days and a bare dollar sign defaults to USD. Check these assumptions in the tree. Provider access is self-reported. A passing estimate does not guarantee delivery.

## Development

Use Node.js 24.15+ LTS with npm. Run these commands from the repository root.

- `npm ci` installs the locked dependencies.
- `npm run dev` serves the site with live updates.
- `npm test` runs the Node test suite.
- `npm run build` creates the frontend in `dist/`, including a separate PDF download module.
- `npm run preview` serves the built site locally.
- `npm run format:check` checks formatting.
- `npm run test:browser` checks the current build in headless Chrome on a temporary local server at port 4189. Install Chrome first, or set `BROWSER_CHANNEL=msedge` to use an installed Microsoft Edge.
- `npm run check` runs formatting checks, unit and integration tests, a production build, then Playwright and automated axe accessibility checks.

The site uses Vite, browser JavaScript, self-hosted fonts and Lucide icons. Vite runs the same question handler for development and preview.

## Release

Run `npm ci` and `npm run check` from a clean checkout. Deploy the project root to a host supporting Node functions such as Vercel. Configure `GEMINI_API_KEY` in the host environment and deploy `api/question.js` alongside the built site. A static upload of `dist/` alone supports only the non-Gemini features. The demo endpoint limits requests per running instance. Configure access controls and a shared quota before opening it to public traffic.

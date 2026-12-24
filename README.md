# MeetBrief AI

**A session-only meeting decision and execution workspace — experimental project demonstration.**

MeetBrief AI is a browser-based prototype for turning meeting discussions into a structured record of decisions, accountable commitments, risks and dependencies. It is designed to demonstrate an execution workflow, not to operate as a production SaaS product.

> **Experimental-use notice**  
> MeetBrief is a demonstration project, not a production or commercial service. Use fictional information only. Do not enter customer, employee, personal, confidential, regulated or otherwise sensitive information. Records exist in page memory only and are not saved for later use.

---

## What the prototype demonstrates

MeetBrief organises meeting follow-through into six connected areas:

| Area | What it demonstrates |
|---|---|
| **Overview** | A current-session summary of meetings, open commitments, overdue work and decisions needing attention. |
| **Meetings** | Create, view, edit, search and delete meeting records with a date, team, attendees and written notes. |
| **Decision ledger** | Record a decision, its rationale, related meeting, owner, status and review date. |
| **Commitments** | Track action items with an owner, due date, priority, linked meeting and status. |
| **Risk radar** | Surface rule-based flags such as overdue commitments, missing owners, blocked actions and incomplete decision details. |
| **Dependencies** | Manually record which piece of work must happen before another can proceed. |
| **Effectiveness** | Display a transparent, illustrative follow-through index based on completion, owner coverage and decision traceability. |

The prototype also includes workspace switching, current-session clearing, search and filtering, responsive navigation, privacy/help information and a print view for the effectiveness report.

## How session-only workspaces behave

The application has two separate in-memory workspaces:

- **Demo workspace** — a blank workspace for temporary demonstration records.
- **My workspace** — a separate blank workspace for temporary personal testing.

Both start empty. No sample records are generated. Switching between them keeps their records separate only while the current page remains loaded.

**Records are held in JavaScript memory only.** The application does not write meeting records to `localStorage`, `sessionStorage`, IndexedDB, cookies or a database. It does not provide import, export, automatic saving or cross-device synchronisation.

A full page reload starts with empty workspaces. Do not expect records to remain available after reloading or closing the page.

At startup, the application attempts to remove known legacy MeetBrief browser-storage keys left by older versions. The current application does not read those keys or restore their records. If browser settings prevent storage cleanup, an old key may remain in browser storage, but this version does not use it for application data.

## Privacy and data handling

The session-only design is intended to minimise retention during a demonstration:

1. Meeting and workspace records are kept in the active page's JavaScript memory.
2. The frontend does not send meeting notes or record content to the MeetBrief Worker, an AI model, analytics service or an external API.
3. The frontend does not implement account registration, login, collaboration, import, export or persistent record storage.
4. Reloading the page resets the in-memory workspaces to empty.
5. The startup routine attempts to delete known legacy MeetBrief storage keys from older releases; it does not load their contents.

This is **not** a secure vault or a confidentiality guarantee. Information displayed on a device can still be exposed through device access, screenshots, browser extensions, malicious software, developer tools or the surrounding browser environment. Use fictional demonstration data only.

### Backend routes in this demonstration

The Cloudflare Worker is deliberately limited:

- `GET /api/health` performs a basic `SELECT 1` check against the configured D1 binding and returns service status. It does not read or store meeting records.
- `/api/auth` and its subroutes return `503` because account access is disabled.
- `/api/brief` returns `503` because AI brief generation is disabled.
- Other API paths return `404`.

The frontend does not call these routes to save or process meeting records. The D1 binding is used by the health check only in the current Worker implementation.

## What is deliberately not included

This release does not provide:

- AI meeting summaries, automatic decision extraction or AI risk predictions.
- Microphone access, audio/video recording, transcription, speaker identification or diarisation.
- User accounts, authentication, role permissions or organisation/tenant isolation.
- Persistent storage, database-backed meeting records, backups or data recovery.
- Multi-user collaboration, sharing, notifications, email delivery or integrations.
- Import, export or cross-device synchronisation.
- A validated business-performance or industry benchmark score.

The Risk Radar is rule-based and uses the records entered during the current page session. The Effectiveness index is an illustrative calculation, not a validated KPI or an assessment of an employee, team or business.

## Technology and project structure

The application uses vanilla JavaScript, HTML and CSS for the browser interface, with a Cloudflare Worker for the limited API routes and static asset delivery.

The repository uses a **root-level layout**:

```text
meetbrief-ai/
├── index.html
├── styles.css
├── app.js
├── worker.js
├── wrangler.jsonc
├── package.json
├── smoke_test.cjs
├── README.md
└── .github/
    └── workflows/
        └── deploy-meetbrief.yml
```

Do not move the website files into a `public/` directory unless `wrangler.jsonc` is updated to point to that directory. The current Wrangler configuration serves static assets from the repository root.

## Run locally

### Requirements

- Node.js 22 (the GitHub Actions workflow uses Node.js 22).
- npm.
- A terminal opened in the repository root.

### Install dependencies

```bash
npm install
```

### Run the automated smoke test

```bash
npm test
```

The smoke test checks that:

- The application does not read or write meeting records through `localStorage` or `sessionStorage`.
- IndexedDB and sample-data seeding are not used by the application.
- Known legacy MeetBrief storage keys are sent for cleanup.
- Both workspaces start empty and remain separate when switching.
- The eight main views render: Overview, Meetings, New meeting, Decision ledger, Commitments, Risk radar, Dependencies and Effectiveness.

The smoke test is a lightweight automated check. It is not a substitute for manual browser testing across devices, browsers and screen sizes.

### Start the local Cloudflare Worker

```bash
npx wrangler dev
```

Wrangler reads `wrangler.jsonc` in the repository root. The current configuration expects the named Worker and configured D1 binding. The health route can report unavailable if the local D1 binding is not configured or accessible.

## Manual acceptance checklist

Before publishing an update, test the deployed build in a real browser:

- [ ] Open the app and confirm that every workspace is empty.
- [ ] Add a meeting, view it, edit it, search for it and delete it.
- [ ] Add a decision and link it to a meeting.
- [ ] Add a commitment, change its status and test the search and status filter.
- [ ] Add a dependency, edit it and delete it.
- [ ] Confirm that the Risk Radar responds to overdue, blocked and unassigned items.
- [ ] Confirm that the Effectiveness page recalculates from current-session records.
- [ ] Switch between Demo workspace and My workspace and confirm that their temporary records do not mix.
- [ ] Clear each workspace and confirm that the other workspace is unaffected.
- [ ] Reload the page and confirm that both workspaces are empty again.
- [ ] Check the browser's Network panel while adding records; record content should not be sent to an application API.
- [ ] Check browser storage tools and confirm that no meeting records are being written to localStorage, sessionStorage or IndexedDB.
- [ ] Check desktop, tablet and mobile layouts, including the navigation menu, forms, tables, dialogs and horizontal table scrolling.
- [ ] Test keyboard focus, the skip link, Escape-to-close behaviour and reduced-motion preference.

Suggested viewport checks: desktop (1366 × 768), tablet (768 × 1024), mobile (390 × 844) and a narrow phone (320 × 700).

## Deployment

The repository includes `wrangler.jsonc` and a GitHub Actions workflow at `.github/workflows/deploy-meetbrief.yml`.

The workflow is configured to deploy when code is pushed to the `main` branch. It uses the Cloudflare GitHub Actions secrets below:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

The workflow installs dependencies and runs the Wrangler deploy command. Before enabling or relying on automatic deployment:

1. Confirm the repository's root-level layout matches `wrangler.jsonc` (`assets.directory` is `.`).
2. Confirm the Worker name and D1 database binding in `wrangler.jsonc` are the intended Cloudflare resources.
3. Confirm the GitHub Actions secrets are configured with the minimum required permissions.
4. Run `npm test` locally and review the workflow result after a deployment.
5. Open the deployed app and complete the manual acceptance checklist above.
6. Check `/api/health` separately if you need to verify the configured D1 health check. A successful health response does not mean meeting records are being stored.

A push to `main` can publish to the live Worker. Review changes and tests before pushing.

## Security and production-readiness boundary

MeetBrief is a prototype, not a hardened production application. Session-only handling reduces persistence, but it does not provide authentication, authorisation, tenant isolation, encryption at rest, secure collaboration, a backup system or a formal security assurance.

Do not connect real customer or employee data to this version. Before changing the product into a persistent multi-user service, the architecture would need a separately designed and security-tested identity system, server-side authorisation, tenant isolation, data lifecycle controls, secure storage, backups, monitoring, incident handling, privacy documentation and an appropriate legal/compliance review.

Do not describe the current prototype as an AI-powered meeting assistant with active AI features. The product name includes “AI”, but AI generation is disabled in this release.

## Project status

**Current scope:** session-only interactive demonstration.  
**Initial data:** empty; no sample records are seeded.  
**Record persistence:** none.  
**AI processing:** disabled.  
**Account access:** disabled.  
**Production readiness:** not production-ready.


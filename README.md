# MeetBrief AI

**Session-only meeting decision and execution workspace.**

MeetBrief AI is a browser-based experimental prototype designed to organise meeting discussions into decisions, commitments, risks and task dependencies.

It demonstrates how a team can move from meeting discussions to structured execution.

> [!IMPORTANT]
> MeetBrief is an experimental demonstration, not a production or commercial service.
>
> Use fictional information only. Do not enter real customer, employee, personal, confidential or sensitive information.

---

## 1. What MeetBrief demonstrates

| Module | Functionality |
|---|---|
| Overview | Summary of meetings, decisions and commitments |
| Meetings | Meeting details and written notes |
| Decision Ledger | Decisions, rationale, owners and review dates |
| Commitments | Actions, owners, priorities, dates and statuses |
| Risk Radar | Rule-based identification of operational gaps |
| Dependencies | Relationships between tasks |
| Effectiveness | Illustrative execution and follow-through index |

The interface also includes workspace switching, search, filtering, forms, responsive navigation and a print view.

## 2. Workspace behaviour

MeetBrief contains two temporary workspaces:

- Demo workspace
- My workspace

Both workspaces start empty.

Records are held in JavaScript memory only while the page remains open.

Switching workspaces keeps their temporary records separate within that page session.

Refreshing or closing the page clears both workspaces.

### Important: workspace switching is not client security

The workspace selector is not an account login or a security boundary.

Anyone who can interact with the same open browser page can switch between Demo workspace and My workspace and view the temporary records in either workspace.

These workspaces demonstrate separate working areas. They are not separate client accounts and do not provide tenant-level isolation.

Do not use the workspace switcher to separate different customers' confidential information.

## 3. Data handling and privacy

The current application does not persist meeting records.

Meeting records are not written to:

- localStorage
- sessionStorage
- IndexedDB
- Cookies
- A server-side database

There is no automatic saving, import, export, backup or cross-device synchronisation.

A page reload starts both workspaces empty.

The application also attempts to remove known legacy MeetBrief browser-storage keys from earlier releases. It does not read or restore their contents.

### Frontend behaviour

The current frontend:

- Does not send meeting notes to an AI model.
- Does not send meeting records to an application API.
- Does not implement user registration or login.
- Does not provide multi-user collaboration.
- Does not save records for later use.

Session-only memory is not a secure vault or a guarantee of confidentiality. Information displayed on a device may still be exposed through device access, screenshots, browser extensions, malicious software or developer tools.

Use fictional information only.

## 4. Backend API behaviour

The Cloudflare Worker exposes a limited set of routes.

| Endpoint | Behaviour |
|---|---|
| GET /api/health | Checks the configured D1 connection |
| /api/auth | Returns HTTP 503; account access is disabled |
| /api/brief | Returns HTTP 503; AI generation is disabled |
| Other API paths | Return HTTP 404 |

The D1 binding is used for the health check only. Meeting records are not stored in D1.

A successful health check does not mean application records are being saved.

## 5. Features deliberately disabled

This release does not include:

- AI meeting summaries
- Automatic decision extraction
- AI risk predictions
- Audio or video recording
- Transcription or speaker identification
- User accounts and authentication
- Organisation or tenant isolation
- Persistent meeting storage
- Database-backed customer records
- Multi-user collaboration
- Notifications or email delivery
- Import and export
- Cross-device synchronisation

The Risk Radar uses predefined rules. It is not an AI prediction engine.

The Effectiveness index is an illustrative calculation, not a validated industry benchmark or employee-performance assessment.

Although the product name includes AI, AI generation is disabled in this release.

## 6. Technology stack

| Layer | Technology |
|---|---|
| Frontend | HTML |
| Styling | CSS |
| Application logic | Vanilla JavaScript |
| Backend | Cloudflare Workers |
| Static assets | Cloudflare Workers Static Assets |
| Health check | Cloudflare D1 |
| Repository | GitHub |
| Deployment | GitHub Actions and Wrangler |

The frontend does not require a JavaScript framework.

## 7. Repository structure

The project uses a root-level layout.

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

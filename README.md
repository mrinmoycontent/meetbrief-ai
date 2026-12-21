# MeetBrief AI — Decision & Execution Workspace

This repository contains the current browser-based MeetBrief AI product demonstration. It is designed to deploy to the existing Cloudflare Worker named `meetbrief-ai-demo` using Cloudflare Workers Builds.

## Product direction

MeetBrief AI is positioned as a meeting decision and execution workspace. The demo focuses on:

- Meeting records and written notes
- Decision Memory Ledger
- Commitments with owners, due dates and statuses
- Rule-based Risk Radar
- Manually recorded task dependencies
- A transparent, illustrative effectiveness index

There are no microphone controls, audio/video recording uploads, transcription, speaker identification or diarization features in this version.

## Deploy to the existing Cloudflare Worker

1. Create a **private** GitHub repository (for example, `meetbrief-ai`).
2. Upload the contents of this project to the repository root. Keep `wrangler.jsonc` at the root and the website files inside `public/`.
3. In Cloudflare, open **Workers & Pages → meetbrief-ai-demo → Settings → Builds → Connect**.
4. Connect the private GitHub repository and select the production branch (normally `main`).
5. Use a blank build command and the deploy command `npx wrangler deploy`.
6. Confirm the Cloudflare Worker name is `meetbrief-ai-demo`; it must match the `name` in `wrangler.jsonc`.
7. Review the build settings before saving. A push to the configured production branch can deploy to the live Worker.

Cloudflare's current documentation: https://developers.cloudflare.com/workers/ci-cd/builds/ and https://developers.cloudflare.com/workers/static-assets/.

## Run locally (optional)

With Node.js installed, run:

```bash
npx wrangler dev
```

Wrangler will serve the files from `public/` locally.

## Important prototype limitations

This is a front-end demonstration, not a production-ready SaaS application.

- There is no live AI model or automatic extraction. The Risk Radar uses straightforward rules against the demo records.
- Data is stored in the current browser's `localStorage`. It is not shared across users or devices and is not backed up to a server.
- There is no authentication, organisation isolation, server-side database, billing, email sending or audit-grade decision history.
- Sample records and the effectiveness index are illustrative. The score is a transparent demo calculation, not a validated industry metric.
- Do not enter confidential customer or employee information into this demo.

Before accepting real customer data or selling it as a production SaaS, add and test authentication, server-side authorisation, tenant isolation, secure database storage, backups, data deletion/retention controls, privacy and terms documentation, monitoring and security testing.

## Project files

- `public/index.html` — application shell
- `public/styles.css` — responsive interface styling
- `public/app.js` — navigation, sample records, local storage and interactions
- `wrangler.jsonc` — Cloudflare Worker and static asset configuration
- Cloudflare deployment trigger

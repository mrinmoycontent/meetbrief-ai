---
applyTo: "index.html,app.js,styles.css"
---

# MeetBrief AI — Frontend Development Skill

## Product direction
- Preserve the existing vanilla HTML, CSS and JavaScript architecture.
- Extend the current application. Do not rebuild it or migrate frameworks.
- Maintain a restrained, professional enterprise interface.
- Avoid generic AI gradients, chatbot layouts and unnecessary animations.
- Do not add audio recording, microphone access or transcription.

## Core workflow
- Support the workflow: meeting notes → AI brief → human review → approved decisions → assigned commitments → execution tracking.
- Treat AI-generated content as suggestions, never confirmed facts.
- Require user approval before saving AI-generated decisions or commitments.
- Clearly flag missing owners, deadlines and unresolved questions.
- Link records using stable meeting IDs, not meeting titles.
- Ensure every visible button and form performs its advertised action.

## Frontend engineering
- Preserve existing navigation, localStorage keys and import/export compatibility.
- Use reusable functions where appropriate.
- Keep state updates consistent across dashboard and record views.
- Validate form input and imported JSON.
- Escape user-controlled content before rendering HTML.
- Prefer textContent for plain text instead of unsafe innerHTML.

## Security and privacy
- Never expose API keys, authentication secrets or session tokens in frontend files.
- Never log meeting notes, credentials or personal information.
- Do not send meeting notes to external AI services without clear disclosure and user action.
- Keep local-storage and cloud-storage claims accurate.
- Preserve data export, recovery and deletion controls.

## Accessibility and responsive design
- Use semantic HTML and associated form labels.
- Ensure keyboard-accessible navigation and controls.
- Maintain visible focus indicators and adequate contrast.
- Support desktop, tablet and mobile layouts.
- Respect reduced-motion preferences.

## Quality checks
- Test every existing navigation view.
- Test create, edit, delete, import and export.
- Test empty, populated, invalid and long-text states.
- Check browser console errors and network requests.
- Preserve compatibility with existing browser data.
- Do not remove working features without explicit approval.

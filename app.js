/* MeetBrief — local-first meeting decision and execution workspace.
   Privacy: meeting data stays in this browser. This file makes no network calls.
   AI generation is intentionally not connected in this release. */
(() => {
  'use strict';

  // Personal workspace: preserve all existing records.
  const STORAGE_KEY = 'meetbrief-ai-workspace-v3';

  // Demo workspace: separate fictional records.
  const DEMO_STORAGE_KEY = 'meetbrief-ai-demo-workspace-v1';

  // Legacy recovery.
  const LEGACY_KEY = 'meetbrief-ai-workspace-v2';
  const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
  const emptyState = () => ({
    schemaVersion: 3,
    workspaceName: 'My workspace',
    meetings: [],
    decisions: [],
    actions: [],
    deps: [],
    activity: []
  });

  let workspaceMode = 'demo';
  let initialDemoStorageWrite = false;
  let storageUnavailable = false;
  let storageError = false;
  let state = emptyState();
  let currentPage = 'overview';
  let toastTimer = null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clone = value => JSON.parse(JSON.stringify(value));

  const todayISO = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  const makeId = prefix => {
    const random = globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 12)
      || Math.random().toString(36).slice(2, 14).toUpperCase();

    return `${prefix}-${Date.now().toString(36).toUpperCase()}-${random}`;
  };

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

  const dateISO = value => {
    if (!value) return '';

    const text = String(value);

    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return text;
    }

    const date = new Date(text);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  const formatDate = value => {
    const normalized = dateISO(value);

    if (!normalized) return 'Not set';

    const date = new Date(`${normalized}T00:00:00`);

    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const isOverdue = item =>
    item.status !== 'Complete' &&
    Boolean(dateISO(item.due)) &&
    dateISO(item.due) < todayISO();

  const countOpen = () =>
    state.actions.filter(item => item.status !== 'Complete').length;

  const countOverdue = () =>
    state.actions.filter(isOverdue).length;

  const countOwnerMissing = () =>
    state.actions.filter(item =>
      !String(item.owner || '').trim() &&
      item.status !== 'Complete'
    ).length;

  const countDecisionMissing = () =>
    state.decisions.filter(item =>
      !String(item.owner || '').trim() || !item.review
    ).length;

  function normalizeRecord(record, prefix) {
    const item =
      record && typeof record === 'object' && !Array.isArray(record)
        ? { ...record }
        : {};

    item.id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id
        : makeId(prefix);

    return item;
  }

  function normalizeState(raw) {
    const clean = emptyState();

    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return clean;
    }

    clean.workspaceName =
      typeof raw.workspaceName === 'string' && raw.workspaceName.trim()
        ? raw.workspaceName.trim().slice(0, 60)
        : clean.workspaceName;

    const collections = [
      ['meetings', 'MB'],
      ['decisions', 'D'],
      ['actions', 'A'],
      ['deps', 'X'],
      ['activity', 'LOG']
    ];

    for (const [key, prefix] of collections) {
      clean[key] = Array.isArray(raw[key])
        ? raw[key]
            .filter(item =>
              item &&
              typeof item === 'object' &&
              !Array.isArray(item)
            )
            .map(item => normalizeRecord(item, prefix))
        : [];
    }

    // Migrate old title-based links only when the title is unique.
    // Ambiguous duplicate titles are preserved as historical text.
    const meetingGroups = new Map();

    clean.meetings.forEach(meeting => {
      const title = String(meeting.title || '').trim();

      if (!meetingGroups.has(title)) {
        meetingGroups.set(title, []);
      }

      meetingGroups.get(title).push(meeting);
    });

    for (const collection of [clean.decisions, clean.actions]) {
      collection.forEach(record => {
        if (typeof record.meetingId === 'string' && record.meetingId) {
          return;
        }

        const oldTitle = String(record.meeting || '').trim();
        const matches = meetingGroups.get(oldTitle) || [];

        if (oldTitle && matches.length === 1) {
          record.meetingId = matches[0].id;
        }
      });
    }

    clean.schemaVersion = 3;
    return clean;
  }

  function offsetDateISO(offsetDays) {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);

    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function createDemoState() {
    const demo = emptyState();

    demo.workspaceName = 'Demo workspace';
    demo.meetings = [
      {
        id: 'DEMO-MEETING-001',
        title: 'Weekly Operations Review',
        date: offsetDateISO(-1),
        team: 'Customer Operations',
        attendees: 'Aarav Mehta, Priya Sen, Neel Shah',
        notes: 'Example only: Review weekly performance, open handovers and recurring support themes.',
        status: 'Recorded'
      },
      {
        id: 'DEMO-MEETING-002',
        title: 'Service Quality Review',
        date: offsetDateISO(-4),
        team: 'Service Delivery',
        attendees: 'Kavya Rao, Aarav Mehta',
        notes: 'Example only: Review coaching coverage and weekly service exceptions.',
        status: 'Recorded'
      }
    ];

    demo.decisions = [
      {
        id: 'DEMO-DECISION-001',
        title: 'Introduce a standard shift handover checklist',
        meetingId: 'DEMO-MEETING-001',
        meeting: 'Weekly Operations Review',
        owner: 'Priya Sen',
        review: offsetDateISO(7),
        status: 'Approved',
        rationale: 'Illustrative decision for testing: improve handover consistency.'
      }
    ];

    demo.actions = [
      {
        id: 'DEMO-ACTION-001',
        task: 'Prepare the handover checklist',
        owner: 'Operations lead',
        due: offsetDateISO(2),
        priority: 'High',
        status: 'In progress',
        meetingId: 'DEMO-MEETING-001',
        meeting: 'Weekly Operations Review',
        depends: ''
      },
      {
        id: 'DEMO-ACTION-002',
        task: 'Review the weekly SLA exception report',
        owner: 'Aarav Mehta',
        due: offsetDateISO(-1),
        priority: 'Medium',
        status: 'Open',
        meetingId: 'DEMO-MEETING-002',
        meeting: 'Service Quality Review',
        depends: 'Latest weekly report'
      }
    ];

    demo.deps = [
      {
        id: 'DEMO-DEPENDENCY-001',
        from: 'Publish the handover checklist',
        to: 'Start the team briefing',
        owner: 'Operations lead',
        status: 'Open'
      }
    ];

    return demo;
  }

  function activeStorageKey() {
    return workspaceMode === 'demo'
      ? DEMO_STORAGE_KEY
      : STORAGE_KEY;
  }

  function loadState() {
    initialDemoStorageWrite = false;

    try {
      const raw = localStorage.getItem(activeStorageKey());

      if (raw === null) {
        if (workspaceMode === 'demo') {
          initialDemoStorageWrite = true;
          return createDemoState();
        }

        return emptyState();
      }

      const parsed = JSON.parse(raw);

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Stored workspace data has an invalid format.');
      }

      return normalizeState(parsed);
    } catch (error) {
      storageUnavailable = true;
      storageError = true;

      console.error(
        'MeetBrief could not read the active workspace. Existing data was not changed.',
        error
      );

      return workspaceMode === 'demo'
        ? createDemoState()
        : emptyState();
    }
  }

  function persistInitialDemoState() {
    if (
      !initialDemoStorageWrite ||
      storageError ||
      workspaceMode !== 'demo'
    ) {
      return;
    }

    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
      initialDemoStorageWrite = false;
    } catch (error) {
      storageUnavailable = true;
      console.error('MeetBrief could not initialise Demo workspace storage.', error);
    }
  }

  state = loadState();
  persistInitialDemoState();

  function updateNavCounts() {
    const meetingCount = $('#meeting-nav-count');
    const actionCount = $('#action-nav-count');

    if (meetingCount) {
      meetingCount.textContent = state.meetings.length;
    }

    if (actionCount) {
      actionCount.textContent = countOpen();
    }
  }
     function updateWorkspaceLabels() {
    const name = $('#workspace-name');
    const crumb = $('#breadcrumb-workspace');
    const avatar = $('.workspace-avatar');

    if (name) name.textContent = state.workspaceName;
    if (crumb) crumb.textContent = state.workspaceName;

    if (avatar) {
      avatar.textContent =
        (state.workspaceName.trim()[0] || 'M').toUpperCase();
    }

    const modeLabel = $('#workspace-mode-label');
    if (modeLabel) {
      modeLabel.textContent = workspaceMode === 'demo'
        ? 'PROJECT DEMONSTRATION'
        : 'PERSONAL BROWSER DATA';
    }

    const resetDemoButton = $('[data-action="reset-demo"]');
    if (resetDemoButton) {
      resetDemoButton.disabled = workspaceMode !== 'demo';
    }

    const recoverLegacyButton = $('[data-action="import-legacy"]');
    if (recoverLegacyButton) {
      recoverLegacyButton.disabled = workspaceMode !== 'personal';
    }
  }

  function updateSaveIndicator() {
    const indicator = $('.save-indicator');

    if (!indicator) return;

    indicator.classList.toggle('save-error', storageUnavailable);

    const text = indicator.lastChild;

    if (text && text.nodeType === Node.TEXT_NODE) {
      text.textContent = storageUnavailable
        ? 'Not saved in this browser'
        : 'Saved in this browser';
    } else {
      indicator.textContent = storageUnavailable
        ? 'Not saved in this browser'
        : 'Saved in this browser';
    }
  }

  function notify(message) {
    const box = $('#toast');

    if (!box) return;

    box.textContent = message;
    box.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      box.classList.remove('show');
    }, 3200);
  }

  function save() {
    if (storageError) {
      notify(
        'Storage could not be read safely. Export or recover your records before making changes.'
      );

      return false;
    }

    try {
      localStorage.setItem(activeStorageKey(), JSON.stringify(state));

      storageUnavailable = false;

      updateNavCounts();
      updateWorkspaceLabels();
      updateSaveIndicator();

      return true;
    } catch (error) {
      storageUnavailable = true;

      updateSaveIndicator();

      notify(
        'Save failed. Your change was not confirmed. Browser storage may be full or unavailable.'
      );

      console.error('MeetBrief save failed.', error);

      return false;
    }
  }

  const pages = {
    overview: 'Overview',
    meetings: 'Meetings',
    'new-meeting': 'New meeting',
    decisions: 'Decision ledger',
    commitments: 'Commitments',
    risks: 'Risk radar',
    dependencies: 'Dependencies',
    effectiveness: 'Effectiveness'
  };

  function tag(value) {
    const key = String(value || '').toLowerCase();
    let cls = 'neutral';

    if (['approved', 'complete', 'reviewed', 'resolved'].includes(key)) {
      cls = 'done';
    } else if (['under review', 'in progress', 'open'].includes(key)) {
      cls = 'open';
    } else if (['pending owner', 'blocked', 'overdue', 'high'].includes(key)) {
      cls = 'blocked';
    } else if (['pending', 'at risk', 'medium'].includes(key)) {
      cls = 'review';
    }

    return `<span class="status ${cls}">${esc(value || 'Not set')}</span>`;
  }

  function isKnownExampleMeeting(meeting) {
    return String(meeting.notes || '')
      .trim()
      .startsWith('Example only:');
  }

  function isKnownExampleDecision(decision) {
    return String(decision.rationale || '')
      .toLowerCase()
      .includes('illustrative decision for testing');
  }

  function isKnownExampleAction(action) {
    return (
      action.task === 'Prepare the handover checklist' &&
      action.owner === 'Operations lead'
    );
  }

  function recordTag(status, isExample) {
    return workspaceMode === 'demo' || isExample
      ? tag('Example data')
      : tag(status);
  }

  function linkedMeetingTitle(record) {
    if (record.meetingId) {
      const meeting = state.meetings.find(
        item => item.id === record.meetingId
      );

      if (meeting) {
        return meeting.title;
      }
    }

    return record.meeting || 'No linked meeting';
  }

  function meetingOptions(selectedId = '') {
    return `
      <option value="">Not linked</option>
      ${state.meetings.map(meeting => `
        <option
          value="${esc(meeting.id)}"
          ${meeting.id === selectedId ? 'selected' : ''}
        >${esc(meeting.title)} · ${esc(formatDate(meeting.date))}</option>
      `).join('')}
    `;
  }

  function header(eyebrow, title, description, actions = '') {
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">${esc(eyebrow)}</div>
          <h1 class="page-title">${esc(title)}</h1>
          <p class="page-desc">${esc(description)}</p>
        </div>
        <div class="head-actions">${actions}</div>
      </div>
    `;
  }

  function button(label, action, primary = false) {
    return `
      <button
        class="btn ${primary ? 'btn-primary' : ''}"
        type="button"
        data-action="${esc(action)}"
      >${esc(label)}</button>
    `;
  }

  function panelHead(title, action = '') {
    return `
      <div class="panel-heading">
        <h3>${esc(title)}</h3>
        ${action}
      </div>
    `;
  }

  function overview() {
    const actions = state.actions;

    const complete = actions.filter(
      item => item.status === 'Complete'
    ).length;

    const follow = actions.length
      ? Math.round(complete / actions.length * 100)
      : 0;

    const recentMeetings = [...state.meetings]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 4);

    const meetingRows = recentMeetings.map(meeting => `
      <div class="meeting-line">
        <div class="meeting-date">
          <strong>${esc((meeting.date || '').split('-')[2] || '—')}</strong>
          <small>${esc((meeting.date || '').split('-')[1] || '')}</small>
        </div>

        <div class="meeting-line-main">
          <strong>${esc(meeting.title || 'Untitled meeting')}</strong>
          <small>
            ${esc(meeting.team || 'No team')} ·
            ${esc(meeting.attendees || 'Attendees not set')}
          </small>
        </div>

        ${recordTag(
          meeting.status || 'Recorded',
          isKnownExampleMeeting(meeting)
        )}

        <button
          class="table-action"
          type="button"
          data-open-meeting="${esc(meeting.id)}"
        >Open</button>
      </div>
    `).join('');

    const work = actions
      .filter(item => item.status !== 'Complete')
      .slice(0, 4)
      .map(item => `
        <div class="commit-row">
          <span class="commit-check"></span>

          <div class="commit-main">
            <strong>${esc(item.task)}</strong>
            <small>
              ${esc(item.owner || 'Owner not assigned')} ·
              Due ${esc(formatDate(item.due))}
            </small>
          </div>

          ${recordTag(
            isOverdue(item) ? 'Overdue' : item.status,
            isKnownExampleAction(item)
          )}
        </div>
      `).join('');

    const risks = [];

    if (countOverdue()) {
      risks.push(`
        <div class="risk-box">
          <strong>
            ${countOverdue()} overdue commitment${countOverdue() === 1 ? '' : 's'}
          </strong>
          <p>Review the owner and due date.</p>
        </div>
      `);
    }

    if (countOwnerMissing()) {
      risks.push(`
        <div class="risk-box">
          <strong>
            ${countOwnerMissing()} commitment${countOwnerMissing() === 1 ? '' : 's'} without an owner
          </strong>
          <p>Assign an accountable owner.</p>
        </div>
      `);
    }

    if (countDecisionMissing()) {
      risks.push(`
        <div class="risk-box">
          <strong>
            ${countDecisionMissing()} decision record${countDecisionMissing() === 1 ? '' : 's'} need attention
          </strong>
          <p>Add an owner or review date.</p>
        </div>
      `);
    }

    return `
      ${header(
        'WORKSPACE',
        'Execution overview',
        'A live view of your meeting records, decisions and commitments.',
        button('＋ Add meeting', 'new-meeting', true)
      )}

      <div class="grid kpi-grid">
        <section class="card kpi-card">
          <div class="kpi-top">
            <span>Meetings logged</span>
            <span class="kpi-icon">▤</span>
          </div>
          <div class="kpi-value">${state.meetings.length}</div>
          <div class="kpi-note">Your workspace records</div>
        </section>

        <section class="card kpi-card">
          <div class="kpi-top">
            <span>Open commitments</span>
            <span class="kpi-icon">☷</span>
          </div>
          <div class="kpi-value">${countOpen()}</div>
          <div class="kpi-note">${complete} marked complete</div>
        </section>

        <section class="card kpi-card">
          <div class="kpi-top">
            <span>Overdue</span>
            <span class="kpi-icon">◷</span>
          </div>
          <div class="kpi-value">${countOverdue()}</div>
          <div class="kpi-note">Requires follow-up</div>
                  </section>

        <section class="card kpi-card">
          <div class="kpi-top">
            <span>Decisions to review</span>
            <span class="kpi-icon">◇</span>
          </div>
          <div class="kpi-value">
            ${state.decisions.filter(item => item.status !== 'Approved').length}
          </div>
          <div class="kpi-note">Awaiting approval or clarification</div>
        </section>
      </div>

      <div class="grid dashboard-grid">
        <section class="card panel">
          ${panelHead(
            'Recent meetings',
            '<button class="text-link" type="button" data-go="meetings">View all →</button>'
          )}

          <div class="meeting-list">
            ${meetingRows || `
              <div class="empty-state">
                <strong>No meetings yet</strong>
                <p>Add your first meeting to begin building a decision trail.</p>
                <button class="btn btn-primary" type="button" data-action="new-meeting">
                  Add a meeting
                </button>
              </div>
            `}
          </div>
        </section>

        <section class="card panel">
          ${panelHead(
            'Commitments needing attention',
            '<button class="text-link" type="button" data-go="commitments">Open tracker →</button>'
          )}

          <div class="commit-list">
            ${work || `
              <div class="empty-state">
                <strong>No open commitments</strong>
                <p>Action items you add will appear here.</p>
              </div>
            `}
          </div>
        </section>
      </div>

      <div class="split-panels">
        <section class="card panel">
          ${panelHead('Follow-through', '<span class="panel-subtitle">Completed commitments</span>')}

          <div class="mini-stat">
            <strong>${follow}%</strong>
            <span>${complete} of ${actions.length} commitments completed</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill" style="width:${follow}%"></div>
          </div>

          <div class="progress-meta">
            <span>Completion rate</span>
            <b>${follow}%</b>
          </div>
        </section>

        <section class="card panel">
          ${panelHead(
            'Items to review',
            '<button class="text-link" type="button" data-go="risks">Open risk radar →</button>'
          )}

          ${risks.join('') || `
            <div class="empty-state">
              No current flags. Add records to calculate workspace risks.
            </div>
          `}
        </section>
      </div>

      ${
        state.meetings.some(isKnownExampleMeeting) ||
        state.decisions.some(isKnownExampleDecision) ||
        state.actions.some(isKnownExampleAction)
          ? `
            <div class="notice">
              Some existing records match the application's clearly labelled
              sample content. They have not been removed or changed. Review
              them and delete only the records you know are examples.
            </div>
          `
          : ''
      }
    `;
  }

  function meetingRow(meeting) {
    return `
      <tr>
        <td>
          <strong>${esc(meeting.title || 'Untitled meeting')}</strong>
          <div class="muted-cell">
            ${esc(meeting.id)} · ${esc(meeting.team || 'No team')}
          </div>
        </td>

        <td>${esc(formatDate(meeting.date))}</td>
        <td>${esc(meeting.attendees || '—')}</td>

        <td>
          ${recordTag(
            meeting.status || 'Recorded',
            isKnownExampleMeeting(meeting)
          )}
        </td>

        <td class="row-actions">
          <button
            class="table-action"
            type="button"
            data-open-meeting="${esc(meeting.id)}"
          >View</button>

          <button
            class="table-action"
            type="button"
            data-edit-kind="meeting"
            data-edit-id="${esc(meeting.id)}"
          >Edit</button>

          <button
            class="table-action danger-link"
            type="button"
            data-delete-kind="meeting"
            data-delete-id="${esc(meeting.id)}"
          >Delete</button>
        </td>
      </tr>
    `;
  }

  function meetings() {
    const rows = [...state.meetings]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map(meetingRow)
      .join('');

    return `
      ${header(
        'WORKSPACE RECORDS',
        'Meetings',
        'Create and maintain meeting records and written notes.',
        button('＋ Add meeting', 'new-meeting', true)
      )}

      <section class="card panel">
        <div class="toolbar">
          <input
            id="meeting-search"
            placeholder="Search meeting title or team"
            aria-label="Search meetings"
          >
          <span class="panel-subtitle">${state.meetings.length} records</span>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Meeting</th>
                <th>Date</th>
                <th>Attendees</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody id="meeting-rows">
              ${rows || `
                <tr>
                  <td colspan="5">
                    <div class="empty-state">No meetings saved yet.</div>
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </section>

      <div class="notice">
        Meeting notes are stored in this browser only. They are not sent to
        an AI service in this version. Do not enter confidential or sensitive
        information.
      </div>
    `;
  }

  function meetingForm(meeting = {}) {
    return `
      <form id="meeting-form">
        <input
          type="hidden"
          id="meeting-id"
          value="${esc(meeting.id || '')}"
        >

        <div class="field">
          <label for="meeting-title">Meeting title</label>
          <input
            id="meeting-title"
            required
            maxlength="100"
            value="${esc(meeting.title || '')}"
            placeholder="e.g. Weekly operations review"
          >
        </div>

        <div class="form-row">
          <div class="field">
            <label for="meeting-date">Date</label>
            <input
              id="meeting-date"
              type="date"
              value="${esc(dateISO(meeting.date) || todayISO())}"
              required
            >
          </div>

          <div class="field">
            <label for="meeting-team">Team / department</label>
            <input
              id="meeting-team"
              maxlength="70"
              value="${esc(meeting.team || '')}"
              placeholder="e.g. Product & Operations"
            >
          </div>
        </div>

        <div class="field">
          <label for="meeting-attendees">Attendees</label>
          <input
            id="meeting-attendees"
            maxlength="1000"
            value="${esc(meeting.attendees || '')}"
            placeholder="Names or team names"
          >
        </div>

        <div class="field">
          <label for="meeting-notes">Meeting notes</label>
          <textarea
            id="meeting-notes"
            rows="8"
            maxlength="20000"
            placeholder="Write your meeting notes here…"
          >${esc(meeting.notes || '')}</textarea>

          <span class="field-help">
            Text only. No recording, transcription, file upload or AI processing.
          </span>
        </div>

        <div class="form-actions">
          <button class="btn btn-primary" type="submit">
            ${meeting.id ? 'Save changes' : 'Save meeting'}
          </button>

          <button
            class="btn"
            type="button"
            data-action="${meeting.id ? 'close-modal' : 'go-meetings'}"
          >Cancel</button>
        </div>
      </form>
    `;
  }

  function newMeeting() {
    return `
      ${header(
        'ADD A RECORD',
        'New meeting',
        'Add meeting details and written notes.'
      )}

      <div class="form-layout">
        <section class="card form-card">
          <h3>Meeting details</h3>
          ${meetingForm()}
        </section>

        <aside class="card side-info">
          <h3>After you save</h3>

          <p>Use the meeting record to create a decision trail.</p>

          <ul>
            <li>Record decisions and rationale.</li>
            <li>Assign owners and review dates.</li>
            <li>Turn agreed next steps into commitments.</li>
            <li>Link dependent work.</li>
          </ul>

          <div class="notice">
            Your meeting data stays in this browser. AI processing is not
            connected in this release.
          </div>
        </aside>
      </div>
    `;
  }

  function decisionCard(decision) {
    return `
      <div class="decision-card">
        <div class="decision-title">${esc(decision.title)}</div>

        <div class="decision-meta">
          ${esc(decision.id)} · ${esc(linkedMeetingTitle(decision))}
        </div>

        <div class="decision-foot">
          <span>Owner: <b>${esc(decision.owner || 'Not assigned')}</b></span>
          <span>Review: <b>${esc(formatDate(decision.review))}</b></span>
          ${recordTag(decision.status, isKnownExampleDecision(decision))}
        </div>

        ${
          decision.rationale
            ? `<div class="decision-meta">Rationale: ${esc(decision.rationale)}</div>`
            : ''
        }

        <div class="record-actions">
          <button
            class="table-action"
            type="button"
            data-edit-kind="decision"
            data-edit-id="${esc(decision.id)}"
          >Edit</button>

          <button
            class="table-action danger-link"
            type="button"
                        data-delete-kind="decision"
            data-delete-id="${esc(decision.id)}"
          >Delete</button>
        </div>
      </div>
    `;
  }

  function decisions() {
    return `
      ${header(
        'DECISION MEMORY',
        'Decision ledger',
        'Keep a record of what was decided, why and when it should be reviewed.',
        button('＋ Record decision', 'add-decision', true)
      )}

      <section class="card">
        <div class="panel" style="padding-bottom:8px">
          ${panelHead(
            'Recorded decisions',
            `<span class="panel-subtitle">${state.decisions.length} entries</span>`
          )}
        </div>

        <div class="toolbar">
          <input
            id="decision-search"
            placeholder="Search decisions, owner or meeting"
            aria-label="Search decisions"
          >
        </div>

        <div id="decision-list">
          ${
            state.decisions.map(decisionCard).join('') ||
            '<div class="empty-state">No decisions recorded yet.</div>'
          }
        </div>
      </section>

      <div class="notice">
        Decision records are stored locally in this browser. This version
        does not provide multi-user approvals.
      </div>
    `;
  }

  function commitmentRow(action) {
    return `
      <tr>
        <td>
          <strong>${esc(action.task)}</strong>
          <div class="muted-cell">
            ${esc(action.id)} · ${esc(linkedMeetingTitle(action))}
          </div>
        </td>

        <td>${esc(action.owner || 'Not assigned')}</td>

        <td>
          ${esc(formatDate(action.due))}
          ${
            isOverdue(action)
              ? '<div class="muted-cell overdue-text">Overdue</div>'
              : ''
          }
        </td>

        <td>${tag(action.priority || 'Medium')}</td>

        <td>
          <select
            class="status-select"
            data-action-status="${esc(action.id)}"
            aria-label="Update status for ${esc(action.task)}"
          >
            <option ${action.status === 'Open' ? 'selected' : ''}>Open</option>
            <option ${action.status === 'In progress' ? 'selected' : ''}>In progress</option>
            <option ${action.status === 'Blocked' ? 'selected' : ''}>Blocked</option>
            <option ${action.status === 'Complete' ? 'selected' : ''}>Complete</option>
          </select>

          ${
            isKnownExampleAction(action)
              ? '<div class="muted-cell">Example data</div>'
              : ''
          }
        </td>

        <td class="row-actions">
          <button
            class="table-action"
            type="button"
            data-edit-kind="commitment"
            data-edit-id="${esc(action.id)}"
          >Edit</button>

          <button
            class="table-action danger-link"
            type="button"
            data-delete-kind="commitment"
            data-delete-id="${esc(action.id)}"
          >Delete</button>
        </td>
      </tr>
    `;
  }

  function commitments() {
    return `
      ${header(
        'EXECUTION TRACKING',
        'Commitments',
        'Track each agreed action with an owner, due date and visible status.',
        button('＋ Add commitment', 'add-commitment', true)
      )}

      <section class="card panel">
        <div class="toolbar">
          <input
            id="commit-search"
            placeholder="Search task or owner"
            aria-label="Search commitments"
          >

          <select id="commit-filter" aria-label="Filter commitments">
            <option value="all">All statuses</option>
            <option>Open</option>
            <option>In progress</option>
            <option>Blocked</option>
            <option>Complete</option>
          </select>

          <span class="panel-subtitle">
            ${countOpen()} open · ${countOverdue()} overdue
          </span>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Commitment</th>
                <th>Owner</th>
                <th>Due date</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody id="commitment-rows">
              ${
                state.actions.map(commitmentRow).join('') ||
                '<tr><td colspan="6"><div class="empty-state">No commitments yet.</div></td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>

      <div class="notice">
        Status changes are saved locally in this browser. Assignments and
        due dates are only what you enter.
      </div>
    `;
  }

  function buildRisks() {
    const items = [];

    state.actions.forEach(action => {
      if (action.status === 'Complete') return;

      if (!String(action.owner || '').trim()) {
        items.push({
          level: 'High',
          title: `No owner assigned: ${action.task}`,
          detail: `${action.id} · ${linkedMeetingTitle(action)}. Assign one accountable person.`
        });
      }

      if (isOverdue(action)) {
        items.push({
          level: 'High',
          title: `Past due: ${action.task}`,
          detail: `Due ${formatDate(action.due)}. Confirm the reason and revised commitment.`
        });
      }

      if (action.status === 'Blocked') {
        items.push({
          level: 'Medium',
          title: `Blocked commitment: ${action.task}`,
          detail: `Dependency: ${action.depends || 'Not documented'}. Resolve the blocker or revise the plan.`
        });
      }
    });

    state.decisions.forEach(decision => {
      if (!String(decision.owner || '').trim()) {
        items.push({
          level: 'Medium',
          title: `Decision has no owner: ${decision.title}`,
          detail: `${decision.id} · ${linkedMeetingTitle(decision)}. Add an owner.`
        });
      }

      if (!decision.review) {
        items.push({
          level: 'Low',
          title: `Decision review date missing: ${decision.title}`,
          detail: `${decision.id}. Set a review date.`
        });
      }
    });

    return items;
  }

  function risks() {
    const items = buildRisks();

    return `
      ${header(
        'EARLY WARNING',
        'Risk radar',
        'Flags are calculated from your records. Review them with the responsible people.'
      )}

      <div class="grid kpi-grid">
        <section class="card kpi-card">
          <div class="kpi-top">High priority</div>
          <div class="kpi-value">${items.filter(item => item.level === 'High').length}</div>
          <div class="kpi-note">Overdue or unassigned work</div>
        </section>

        <section class="card kpi-card">
          <div class="kpi-top">Medium priority</div>
          <div class="kpi-value">${items.filter(item => item.level === 'Medium').length}</div>
          <div class="kpi-note">Blocked or unclear accountability</div>
        </section>

        <section class="card kpi-card">
          <div class="kpi-top">Low priority</div>
          <div class="kpi-value">${items.filter(item => item.level === 'Low').length}</div>
          <div class="kpi-note">Missing review details</div>
        </section>

        <section class="card kpi-card">
          <div class="kpi-top">Total flags</div>
          <div class="kpi-value">${items.length}</div>
          <div class="kpi-note">Based on saved records</div>
        </section>
      </div>

      <section class="card panel">
        ${panelHead('Items requiring attention', '<span class="panel-subtitle">Rule-based checks</span>')}

        <div class="risk-list">
          ${
            items.map(item => `
              <div class="risk-item">
                <span class="risk-bar ${item.level === 'High' ? 'high' : item.level === 'Low' ? 'low' : ''}"></span>
                <div>
                  <strong>${esc(item.title)}</strong>
                  <p>${esc(item.detail)}</p>
                </div>
                ${tag(item.level)}
              </div>
            `).join('') ||
            '<div class="empty-state">No current flags. Add records to calculate workspace risks.</div>'
          }
        </div>
      </section>

      <div class="notice">
        These are rule-based prompts, not AI predictions or validated risk scores.
      </div>
    `;
  }

  function dependencyCard(dependency) {
    return `
      <div class="dependency-flow">
        <div class="dependency-node">
          <small>HAPPENS FIRST</small>
          <strong>${esc(dependency.from)}</strong>
        </div>

        <div class="dependency-arrow">→</div>

        <div class="dependency-node">
          <small>DEPENDS ON IT</small>
          <strong>${esc(dependency.to)}</strong>
          <small class="dependency-meta">
            Owner: ${esc(dependency.owner || 'Not assigned')} ·
            ${esc(dependency.status || 'Open')}
          </small>
        </div>

        <div class="record-actions">
          <button
            class="table-action"
            type="button"
            data-edit-kind="dependency"
            data-edit-id="${esc(dependency.id)}"
          >Edit</button>

          <button
            class="table-action danger-link"
            type="button"
            data-delete-kind="dependency"
            data-delete-id="${esc(dependency.id)}"
          >Delete</button>
        </div>
      </div>
    `;
  }

  function dependencies() {
    return `
      ${header(
        'WORK THAT CONNECTS',
        'Dependencies',
        'Make upstream requirements visible so teams can see what must happen before work can move.',
        button('＋ Add dependency', 'add-dependency', true)
      )}

      <section class="card panel">
        ${panelHead(
          'Dependency map',
          `<span class="panel-subtitle">${state.deps.length} links</span>`
        )}

        ${
          state.deps.map(dependencyCard).join('') ||
          '<div class="empty-state">No dependencies have been added.</div>'
        }
      </section>

      <div class="notice">
        Dependencies are manually recorded. External project-plan
        synchronisation is not connected.
      </div>
    `;
  }

  function effectiveness() {
         const decisionCount = state.decisions.length;

    const ownedDecisions = state.decisions.filter(
      item => item.owner
    ).length;

    const reviewedDecisions = state.decisions.filter(
      item => item.review
    ).length;

    const done = state.actions.filter(
      item => item.status === 'Complete'
    ).length;

    const total = state.actions.length;

    const ownerRate = total
      ? Math.round(
          state.actions.filter(item => item.owner).length / total * 100
        )
      : 0;

    const completion = total
      ? Math.round(done / total * 100)
      : 0;

    const traceability = decisionCount
      ? Math.round(
          (ownedDecisions + reviewedDecisions) / (2 * decisionCount) * 100
        )
      : 0;

    const score = decisionCount || total
      ? Math.round((completion + ownerRate + traceability) / 3)
      : 0;

    return `
      ${header(
        'MEETING OUTCOMES',
        'Effectiveness',
        'A transparent view of whether discussions are producing owned decisions and completed work.',
        `${button('Export workspace', 'export')} ${button('Print report', 'print')}`
      )}

      <section class="card panel">
        <div class="score-layout">
          <div>
            <div class="eyebrow" style="text-align:center">
              WORKSPACE FOLLOW-THROUGH INDEX
            </div>

            <div class="score-circle">
              <div>
                <strong>${score}</strong>
                <small>OUT OF 100</small>
              </div>
            </div>

            <p class="panel-subtitle" style="text-align:center">
              Illustrative score from current records
            </p>
          </div>

          <div>
            <div class="metric-line">
              <span>Commitments completed</span>
              <strong>${completion}%</strong>
            </div>

            <div class="metric-line">
              <span>Commitments with an owner</span>
              <strong>${ownerRate}%</strong>
            </div>

            <div class="metric-line">
              <span>
                Decision traceability<br>
                <small class="panel-subtitle">Owner and review date recorded</small>
              </span>
              <strong>${traceability}%</strong>
            </div>

            <div class="notice">
              Calculation: average of completion rate, commitment owner
              coverage and decision traceability. This is an illustrative
              metric, not an industry benchmark.
            </div>
          </div>
        </div>
      </section>

      <div class="split-panels">
        <section class="card panel">
          ${panelHead('Decision quality')}

          <div class="metric-line">
            <span>Decisions recorded</span>
            <strong>${decisionCount}</strong>
          </div>

          <div class="metric-line">
            <span>With an accountable owner</span>
            <strong>${ownedDecisions} / ${decisionCount}</strong>
          </div>

          <div class="metric-line">
            <span>With a review date</span>
            <strong>${reviewedDecisions} / ${decisionCount}</strong>
          </div>
        </section>

        <section class="card panel">
          ${panelHead('Execution quality')}

          <div class="metric-line">
            <span>Total commitments</span>
            <strong>${total}</strong>
          </div>

          <div class="metric-line">
            <span>Completed</span>
            <strong>${done}</strong>
          </div>

          <div class="metric-line">
            <span>Overdue</span>
            <strong>${countOverdue()}</strong>
          </div>
        </section>
      </div>
    `;
  }

  function showPage(page) {
    currentPage = pages[page] ? page : 'overview';

    const breadcrumb = $('#breadcrumb-page');

    if (breadcrumb) {
      breadcrumb.textContent = pages[currentPage];
    }

    $('#sidebar')?.classList.remove('open');
    $('#mobile-menu')?.setAttribute('aria-expanded', 'false');

    $$('.nav-item').forEach(item => {
      item.classList.toggle(
        'active',
        item.dataset.page === currentPage
      );
    });

    const views = {
      overview,
      meetings,
      'new-meeting': newMeeting,
      decisions,
      commitments,
      risks,
      dependencies,
      effectiveness
    };

    $('#page-content').innerHTML = views[currentPage]();

    $('#page-content')?.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openModal(title, body) {
    $('#modal-root').innerHTML = `
      <div class="modal-backdrop" data-action="backdrop-close">
        <section
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-label="${esc(title)}"
        >
          <div class="modal-head">
            <h3>${esc(title)}</h3>

            <button
              class="modal-close"
              type="button"
              data-action="close-modal"
              aria-label="Close"
            >×</button>
          </div>

          ${body}
        </section>
      </div>
    `;

    const focus = $('input:not([type=hidden]),textarea,select,button', $('.modal'));

    if (focus) {
      focus.focus();
    }
  }

  function closeModal() {
    $('#modal-root').innerHTML = '';
  }

  function openForm(kind, id = '') {
    const collection = {
      meeting: 'meetings',
      decision: 'decisions',
      commitment: 'actions',
      dependency: 'deps'
    }[kind];

    if (!collection) return;

    const item = id
      ? state[collection].find(record => record.id === id)
      : null;

    if (id && !item) {
      notify('That record could not be found.');
      return;
    }

    if (kind === 'meeting') {
      openModal(
        item ? 'Edit meeting' : 'Add meeting',
        meetingForm(item || {})
      );
      return;
    }

    const linkedId = item?.meetingId || '';

    let body = '';
    let title = '';

    if (kind === 'decision') {
      title = item ? 'Edit decision' : 'Record a decision';

      body = `
        <form id="decision-form">
          <input type="hidden" id="record-id" value="${esc(item?.id || '')}">

          <div class="field">
            <label for="decision-title">Decision</label>
            <textarea id="decision-title" required maxlength="2000" rows="3">${esc(item?.title || '')}</textarea>
          </div>

          <div class="field">
            <label for="decision-meeting">Related meeting</label>
            <select id="decision-meeting">
              ${meetingOptions(linkedId)}
            </select>
          </div>

          <div class="form-row">
            <div class="field">
              <label for="decision-owner">Owner</label>
              <input
                id="decision-owner"
                maxlength="100"
                value="${esc(item?.owner || '')}"
              >
            </div>

            <div class="field">
              <label for="decision-review">Review date</label>
              <input
                id="decision-review"
                type="date"
                value="${esc(dateISO(item?.review))}"
              >
            </div>
          </div>

          <div class="field">
            <label for="decision-status">Status</label>
            <select id="decision-status">
              <option ${item?.status === 'Under review' || !item ? 'selected' : ''}>Under review</option>
              <option ${item?.status === 'Approved' ? 'selected' : ''}>Approved</option>
              <option ${item?.status === 'Pending owner' ? 'selected' : ''}>Pending owner</option>
            </select>
          </div>

          <div class="field">
            <label for="decision-rationale">Rationale</label>
            <textarea
              id="decision-rationale"
              rows="2"
              maxlength="3000"
            >${esc(item?.rationale || '')}</textarea>
          </div>

          <div class="form-actions">
            <button class="btn btn-primary" type="submit">
              ${item ? 'Save changes' : 'Save decision'}
            </button>

            <button class="btn" type="button" data-action="close-modal">
              Cancel
            </button>
          </div>
        </form>
      `;
    } else if (kind === 'commitment') {
      title = item ? 'Edit commitment' : 'Add a commitment';

      body = `
        <form id="commitment-form">
          <input type="hidden" id="record-id" value="${esc(item?.id || '')}">

          <div class="field">
            <label for="action-task">Commitment</label>
            <input
              id="action-task"
              required
              maxlength="500"
              value="${esc(item?.task || '')}"
              placeholder="What needs to happen?"
            >
          </div>

          <div class="form-row">
            <div class="field">
              <label for="action-owner">Owner</label>
              <input
                id="action-owner"
                maxlength="100"
                value="${esc(item?.owner || '')}"
                placeholder="Name or team"
              >
            </div>

            <div class="field">
              <label for="action-due">Due date</label>
              <input
                id="action-due"
                type="date"
                value="${esc(dateISO(item?.due))}"
              >
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label for="action-priority">Priority</label>
              <select id="action-priority">
                <option ${item?.priority === 'Low' ? 'selected' : ''}>Low</option>
                <option ${item?.priority === 'Medium' || !item ? 'selected' : ''}>Medium</option>
                <option ${item?.priority === 'High' ? 'selected' : ''}>High</option>
                              </select>
            </div>

            <div class="field">
              <label for="action-meeting">Related meeting</label>
              <select id="action-meeting">
                ${meetingOptions(linkedId)}
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label for="action-status">Status</label>
              <select id="action-status">
                <option ${item?.status === 'Open' || !item ? 'selected' : ''}>Open</option>
                <option ${item?.status === 'In progress' ? 'selected' : ''}>In progress</option>
                <option ${item?.status === 'Blocked' ? 'selected' : ''}>Blocked</option>
                <option ${item?.status === 'Complete' ? 'selected' : ''}>Complete</option>
              </select>
            </div>

            <div class="field">
              <label for="action-depends">Depends on (optional)</label>
              <input
                id="action-depends"
                maxlength="500"
                value="${esc(item?.depends || '')}"
              >
            </div>
          </div>

          <div class="form-actions">
            <button class="btn btn-primary" type="submit">
              ${item ? 'Save changes' : 'Save commitment'}
            </button>

            <button class="btn" type="button" data-action="close-modal">
              Cancel
            </button>
          </div>
        </form>
      `;
    } else {
      title = item ? 'Edit dependency' : 'Add a dependency';

      body = `
        <form id="dependency-form">
          <input type="hidden" id="record-id" value="${esc(item?.id || '')}">

          <div class="field">
            <label for="dep-from">Work that must happen first</label>
            <input
              id="dep-from"
              required
              maxlength="500"
              value="${esc(item?.from || '')}"
              placeholder="e.g. Finance validation"
            >
          </div>

          <div class="field">
            <label for="dep-to">Work that depends on it</label>
            <input
              id="dep-to"
              required
              maxlength="500"
              value="${esc(item?.to || '')}"
              placeholder="e.g. Send customer proposal"
            >
          </div>

          <div class="form-row">
            <div class="field">
              <label for="dep-owner">Owner / team</label>
              <input
                id="dep-owner"
                maxlength="100"
                value="${esc(item?.owner || '')}"
              >
            </div>

            <div class="field">
              <label for="dep-status">Status</label>
              <select id="dep-status">
                <option ${item?.status === 'Open' || !item ? 'selected' : ''}>Open</option>
                <option ${item?.status === 'In progress' ? 'selected' : ''}>In progress</option>
                <option ${item?.status === 'Blocked' ? 'selected' : ''}>Blocked</option>
              </select>
            </div>
          </div>

          <div class="form-actions">
            <button class="btn btn-primary" type="submit">
              ${item ? 'Save changes' : 'Save dependency'}
            </button>

            <button class="btn" type="button" data-action="close-modal">
              Cancel
            </button>
          </div>
        </form>
      `;
    }

    openModal(title, body);
  }

  function viewMeeting(id) {
    const meeting = state.meetings.find(item => item.id === id);

    if (!meeting) return;

    openModal(
      meeting.title || 'Meeting record',
      `
        <div class="metric-line">
          <span>Meeting ID</span>
          <strong>${esc(meeting.id)}</strong>
        </div>

        <div class="metric-line">
          <span>Date</span>
          <strong>${esc(formatDate(meeting.date))}</strong>
        </div>

        <div class="metric-line">
          <span>Team</span>
          <strong>${esc(meeting.team || 'Not set')}</strong>
        </div>

        <div class="metric-line">
          <span>Attendees</span>
          <strong>${esc(meeting.attendees || 'Not set')}</strong>
        </div>

        <h4 style="margin:18px 0 6px">Meeting notes</h4>

        <div class="meeting-note-content">
          ${esc(meeting.notes || 'No notes added.')}
        </div>

        <div class="notice">
          Your notes remain in this browser. No network request or AI
          processing is performed when you view this meeting.
        </div>

        <div class="form-actions">
          <button class="btn btn-primary" type="button" data-action="close-modal">
            Close
          </button>

          <button
            class="btn"
            type="button"
            data-edit-kind="meeting"
            data-edit-id="${esc(meeting.id)}"
          >Edit meeting</button>
        </div>
      `
    );
  }

  function replaceState(nextState) {
    const previous = state;

    state = nextState;

    if (!save()) {
      state = previous;
      return false;
    }

    return true;
  }

  function deleteRecord(kind, id) {
    const collections = {
      meeting: 'meetings',
      decision: 'decisions',
      commitment: 'actions',
      dependency: 'deps'
    };

    const key = collections[kind];

    if (!key) return;

    const item = state[key].find(record => record.id === id);

    if (!item) return;

    const label = kind === 'commitment' ? 'commitment' : kind;
    const name = item.title || item.task || item.from || label;

    if (!window.confirm(
      `Delete this ${label}?\n\n${name}\n\nThis cannot be undone. Export a workspace backup first if you need one.`
    )) {
      return;
    }

    const next = clone(state);

    next[key] = next[key].filter(record => record.id !== id);

    // Keep the old meeting title as historical context.
    // Do not silently erase linked decisions or commitments.
    if (kind === 'meeting') {
      next.decisions.forEach(record => {
        if (record.meetingId === id) record.meetingId = '';
      });

      next.actions.forEach(record => {
        if (record.meetingId === id) record.meetingId = '';
      });
    }

    if (!replaceState(next)) return;

    closeModal();
    showPage(currentPage);

    notify(
      `${label[0].toUpperCase() + label.slice(1)} deleted.`
    );
  }

  function download(name, content, type = 'application/json') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;

    document.body.append(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportReport() {
    try {
      const report = {
        format: 'meetbrief-workspace',
        schemaVersion: 3,
        workspaceMode,
        exportedAt: new Date().toISOString(),
        ...clone(state)
      };

      const suffix = workspaceMode === 'demo' ? 'Demo' : 'MyWorkspace';
      download(
        'MeetBrief_' + suffix + '_Backup.json',
        JSON.stringify(report, null, 2)
      );

      notify('Current workspace backup exported. Keep the file somewhere secure.');
    } catch (error) {
      notify('The workspace could not be exported.');
      console.error('MeetBrief export failed.', error);
    }
  }

  function importData(file) {
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      notify('This backup is larger than the 5 MB import limit.');
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        const candidate =
          raw?.format === 'meetbrief-workspace' ? raw : raw;

        const hasCollections =
          candidate &&
          Array.isArray(candidate.meetings) &&
          Array.isArray(candidate.decisions) &&
          Array.isArray(candidate.actions || candidate.commitments) &&
          Array.isArray(candidate.deps || candidate.dependencies);

        if (!hasCollections) {
          throw new Error(
            'This file does not contain a valid MeetBrief backup.'
          );
        }

        const activeWorkspaceName = workspaceMode === 'demo'
          ? 'Demo workspace'
          : 'My workspace';

        if (!window.confirm(
          'Replace records in ' + activeWorkspaceName +
          ' only? The other workspace will not be changed. Export a backup first if you may need the current records.'
        )) {
          return;
        }

        const next = normalizeState({
          ...candidate,
          workspaceName: activeWorkspaceName,
          actions: candidate.actions || candidate.commitments,
          deps: candidate.deps || candidate.dependencies
        });

        if (!replaceState(next)) return;

        closeModal();
        showPage('overview');

        notify('Workspace imported successfully.');
      } catch (error) {
        notify(error.message || 'Could not import this file.');
      }
    };

    reader.onerror = () => {
      notify('Could not read the selected backup file.');
    };

    reader.readAsText(file);
  }

  function recoverLegacy() {
    if (workspaceMode !== 'personal') {
      notify('Switch to My workspace before recovering older browser records.');
      return;
    }

    let parsed;

    try {
      const raw = localStorage.getItem(LEGACY_KEY);

      if (!raw) {
        notify('No previous MeetBrief browser data was found.');
        return;
      }

      parsed = JSON.parse(raw);

      if (!parsed || !Array.isArray(parsed.meetings)) {
        throw new Error('Invalid legacy workspace.');
               }
    } catch {
      notify(
        'Previous browser data could not be read. Existing current records were not changed.'
      );
      return;
    }

    if (!window.confirm(
      'Recover the older browser data into this workspace? Current records will be replaced. Export a backup first if you need one.'
    )) {
      return;
    }

    if (!replaceState(normalizeState(parsed))) return;

    showPage('overview');
    notify('Previous browser data recovered.');
  }

  function renameWorkspace() {
    openModal(
      'Rename workspace',
      `
        <form id="rename-form">
          <div class="field">
            <label for="workspace-name-input">Workspace name</label>
            <input
              id="workspace-name-input"
              required
              maxlength="60"
              value="${esc(state.workspaceName)}"
            >
          </div>

          <div class="form-actions">
            <button class="btn btn-primary" type="submit">
              Save name
            </button>

            <button class="btn" type="button" data-action="close-modal">
              Cancel
            </button>
          </div>
        </form>
      `
    );
  }

  function showHelp() {
    const helpContent = [
      '<div class="help-content">',
      '<p><strong>MeetBrief</strong> is a browser-based project demonstration for meeting records, decisions, commitments and dependencies. It is not a production or commercial service.</p>',
      '<ol>',
      '<li>Use Demo workspace to explore fictional example records.</li>',
      '<li>Switch to My workspace to use your separate personal browser workspace.</li>',
      '<li>Import, export and clear operations apply only to the currently selected workspace.</li>',
      '</ol>',
      '<p><strong>Workspace separation:</strong> Demo records use a dedicated browser storage key. My workspace continues to use the original personal browser storage key. Switching workspaces does not move, copy or delete records from the other workspace.</p>',
      '<p><strong>Privacy:</strong> records are stored in this browser profile. The current frontend does not send meeting notes to a server, AI model, analytics service or external API. Data is not encrypted by this app. Anyone with access to this browser profile may be able to access it. Exported JSON backups are readable files.</p>',
      '<p><strong>Limitations:</strong> accounts, shared workspaces and AI processing are disabled. Browser storage does not synchronise between devices and is not a server backup. Use fictional information only; do not enter real, sensitive or confidential records.</p>',
      '</div>'
    ].join('');

    openModal('MeetBrief privacy and help', helpContent);
  }

  function refreshMeetings(query = '') {
    const body = $('#meeting-rows');

    if (!body) return;

    const q = query.toLowerCase();

    const rows = state.meetings
      .filter(item =>
        `${item.title || ''} ${item.team || ''} ${item.id || ''} ${item.attendees || ''}`
          .toLowerCase()
          .includes(q)
      )
      .map(meetingRow)
      .join('');

    body.innerHTML = rows ||
      '<tr><td colspan="5"><div class="empty-state">No matching meetings.</div></td></tr>';
  }

  function refreshDecisions(query = '') {
    const list = $('#decision-list');

    if (!list) return;

    const q = query.toLowerCase();

    const rows = state.decisions
      .filter(item =>
        `${item.title || ''} ${item.owner || ''} ${linkedMeetingTitle(item)}`
          .toLowerCase()
          .includes(q)
      )
      .map(decisionCard)
      .join('');

    list.innerHTML = rows ||
      '<div class="empty-state">No matching decisions.</div>';
  }

  function refreshCommitments() {
    const q = ($('#commit-search')?.value || '').toLowerCase();
    const status = $('#commit-filter')?.value || 'all';

    const rows = state.actions
      .filter(item =>
        `${item.task || ''} ${item.owner || ''} ${linkedMeetingTitle(item)}`
          .toLowerCase()
          .includes(q) &&
        (status === 'all' || item.status === status)
      )
      .map(commitmentRow)
      .join('');

    const body = $('#commitment-rows');

    if (body) {
      body.innerHTML = rows ||
        '<tr><td colspan="6"><div class="empty-state">No matching commitments.</div></td></tr>';
    }
  }

  function closeWorkspaceMenu() {
    const menu = $('#workspace-menu');

    if (menu) menu.hidden = true;

    $('#workspace-switch')?.setAttribute('aria-expanded', 'false');
  }

  function switchWorkspace(nextMode) {
    if (nextMode !== 'demo' && nextMode !== 'personal') return;

    closeWorkspaceMenu();

    if (nextMode === workspaceMode) {
      notify(nextMode === 'demo'
        ? 'Demo workspace is already open.'
        : 'My workspace is already open.');
      return;
    }

    workspaceMode = nextMode;
    storageUnavailable = false;
    storageError = false;

    state = loadState();
    persistInitialDemoState();

    closeModal();
    updateNavCounts();
    updateWorkspaceLabels();
    updateSaveIndicator();
    showPage('overview');

    if (storageError) {
      notify('This workspace could not be read safely. Existing data was not changed.');
    } else if (storageUnavailable) {
      notify('This workspace could not be saved in this browser.');
    } else {
      notify(nextMode === 'demo'
        ? 'Demo workspace opened. These records are fictional examples.'
        : 'My workspace opened. Your existing browser records are preserved.');
    }
  }

  function resetDemoWorkspace() {
    if (workspaceMode !== 'demo') {
      notify('Switch to Demo workspace before restoring example records.');
      return;
    }

    if (!window.confirm(
      'Restore the fictional Demo records? This replaces Demo workspace data only. My workspace will not be changed.'
    )) {
      return;
    }

    if (!replaceState(createDemoState())) return;

    closeModal();
    showPage('overview');
    notify('Demo example records restored.');
  }

  function handleMeetingSubmit() {
    const id = $('#meeting-id').value;
    const existing = state.meetings.find(item => item.id === id);

    const record = {
      ...(existing || {}),
      id: id || makeId('MB'),
      title: $('#meeting-title').value.trim(),
      date: $('#meeting-date').value,
      team: $('#meeting-team').value.trim(),
      attendees: $('#meeting-attendees').value.trim(),
      notes: $('#meeting-notes').value.trim(),
      status: existing?.status || 'Recorded'
    };

    if (!record.title || !record.date) {
      notify('Meeting title and date are required.');
      return;
    }

    const next = clone(state);
    const index = next.meetings.findIndex(item => item.id === id);

    if (index >= 0) {
      next.meetings[index] = record;
    } else {
      next.meetings.unshift(record);
    }

    if (!replaceState(next)) return;

    closeModal();
    showPage('meetings');

    notify(existing ? 'Meeting updated.' : 'Meeting saved.');
  }

  function handleDecisionSubmit() {
    const id = $('#record-id').value;
    const existing = state.decisions.find(item => item.id === id);

    const meetingId = $('#decision-meeting').value;
    const meeting = state.meetings.find(item => item.id === meetingId);

    const record = {
      ...(existing || {}),
      id: id || makeId('D'),
      title: $('#decision-title').value.trim(),
      meetingId: meeting?.id || '',
      meeting: meeting?.title || '',
      owner: $('#decision-owner').value.trim(),
      review: $('#decision-review').value,
      status: $('#decision-status').value,
      rationale: $('#decision-rationale').value.trim()
    };

    if (!record.title) {
      notify('Decision text is required.');
      return;
    }

    const next = clone(state);
    const index = next.decisions.findIndex(item => item.id === id);

    if (index >= 0) {
      next.decisions[index] = record;
    } else {
      next.decisions.unshift(record);
    }

    if (!replaceState(next)) return;

    closeModal();
    showPage('decisions');

    notify(existing ? 'Decision updated.' : 'Decision saved.');
  }

  function handleCommitmentSubmit() {
    const id = $('#record-id').value;
    const existing = state.actions.find(item => item.id === id);

    const meetingId = $('#action-meeting').value;
    const meeting = state.meetings.find(item => item.id === meetingId);

    const record = {
      ...(existing || {}),
      id: id || makeId('A'),
      task: $('#action-task').value.trim(),
      owner: $('#action-owner').value.trim(),
      due: $('#action-due').value,
      priority: $('#action-priority').value,
      status: $('#action-status').value,
      meetingId: meeting?.id || '',
      meeting: meeting?.title || '',
      depends: $('#action-depends').value.trim()
    };

    if (!record.task) {
      notify('Commitment description is required.');
      return;
    }

    const next = clone(state);
    const index = next.actions.findIndex(item => item.id === id);

    if (index >= 0) {
      next.actions[index] = record;
    } else {
      next.actions.unshift(record);
    }

    if (!replaceState(next)) return;

    closeModal();
    showPage('commitments');

    notify(existing ? 'Commitment updated.' : 'Commitment saved.');
  }

  function handleDependencySubmit() {
    const id = $('#record-id').value;
    const existing = state.deps.find(item => item.id === id);

    const record = {
      ...(existing || {}),
      id: id || makeId('X'),
      from: $('#dep-from').value.trim(),
      to: $('#dep-to').value.trim(),
      owner: $('#dep-owner').value.trim(),
      status: $('#dep-status').value
    };

    if (!record.from || !record.to) {
      notify('Both dependency fields are required.');
      return;
    }

    const next = clone(state);
    const index = next.deps.findIndex(item => item.id === id);

    if (index >= 0) {
      next.deps[index] = record;
    } else {
      next.deps.unshift(record);
    }

    if (!replaceState(next)) return;

    closeModal();
    showPage('dependencies');

    notify(existing ? 'Dependency updated.' : 'Dependency saved.');
  }

  function handleSubmit(event) {
    const form = event.target;
         if (
      !form ||
      !form.id ||
      ![
        'meeting-form',
        'decision-form',
        'commitment-form',
        'dependency-form',
        'rename-form'
      ].includes(form.id)
    ) {
      return;
    }

    event.preventDefault();

    if (!form.reportValidity()) {
      return;
    }

    if (form.id === 'meeting-form') {
      return handleMeetingSubmit();
    }

    if (form.id === 'decision-form') {
      return handleDecisionSubmit();
    }

    if (form.id === 'commitment-form') {
      return handleCommitmentSubmit();
    }

    if (form.id === 'dependency-form') {
      return handleDependencySubmit();
    }

    if (form.id === 'rename-form') {
      const name = $('#workspace-name-input').value.trim();

      if (!name) {
        notify('Enter a workspace name.');
        return;
      }

      const next = clone(state);
      next.workspaceName = name.slice(0, 60);

      if (!replaceState(next)) return;

      closeModal();
      showPage(currentPage);
      notify('Workspace renamed.');
    }
  }

  // Delegated click handling keeps controls working after view rendering.
  document.addEventListener('click', event => {
    const target =
      event.target instanceof Element ? event.target : null;

    if (!target) return;

    const nav = target.closest('[data-page]');

    if (nav) {
      showPage(nav.dataset.page);
      return;
    }

    const go = target.closest('[data-go]');

    if (go) {
      showPage(go.dataset.go);
      return;
    }

    const open = target.closest('[data-open-meeting]');

    if (open) {
      viewMeeting(open.dataset.openMeeting);
      return;
    }

    const edit = target.closest('[data-edit-kind]');

    if (edit) {
      const { editKind, editId } = edit.dataset;

      closeModal();
      openForm(editKind, editId);
      return;
    }

    const remove = target.closest('[data-delete-kind]');

    if (remove) {
      deleteRecord(
        remove.dataset.deleteKind,
        remove.dataset.deleteId
      );
      return;
    }

    const actionButton = target.closest('[data-action]');

    if (!actionButton) return;

    const action = actionButton.dataset.action;

    if (action === 'new-meeting') {
      showPage('new-meeting');
    } else if (action === 'add-decision') {
      openForm('decision');
    } else if (action === 'add-commitment') {
      openForm('commitment');
    } else if (action === 'add-dependency') {
      openForm('dependency');
    } else if (action === 'close-modal') {
      closeModal();
    } else if (
      action === 'backdrop-close' &&
      target === actionButton
    ) {
      closeModal();
    } else if (action === 'go-meetings') {
      showPage('meetings');
    } else if (action === 'export') {
      closeWorkspaceMenu();
      exportReport();
    } else if (action === 'print') {
      window.print();
    } else if (action === 'rename-workspace') {
      closeWorkspaceMenu();
      renameWorkspace();
    } else if (action === 'switch-demo') {
      switchWorkspace('demo');
    } else if (action === 'switch-personal') {
      switchWorkspace('personal');
    } else if (action === 'reset-demo') {
      closeWorkspaceMenu();
      resetDemoWorkspace();
    } else if (action === 'import-legacy') {
      closeWorkspaceMenu();
      recoverLegacy();
    } else if (action === 'import') {
      closeWorkspaceMenu();
      $('#import-file')?.click();
    } else if (action === 'clear-data') {
      closeWorkspaceMenu();

      const activeWorkspaceName = workspaceMode === 'demo'
        ? 'Demo workspace'
        : 'My workspace';

      if (!window.confirm(
        'Permanently clear records in ' + activeWorkspaceName +
        ' only? The other workspace will remain unchanged. Export a backup first if needed.'
      )) {
        return;
      }

      if (!window.confirm(
        'Final confirmation: delete all meetings, decisions, commitments and dependencies in ' + activeWorkspaceName + '?'
      )) {
        return;
      }

      const clearedState = emptyState();
      clearedState.workspaceName = activeWorkspaceName;

      if (!replaceState(clearedState)) return;

      closeModal();
      showPage('overview');

      notify(activeWorkspaceName + ' data cleared. The other workspace was not changed.');
    } else if (action === 'help') {
      showHelp();
    }
  });

  $('#workspace-switch')?.addEventListener('click', () => {
    const menu = $('#workspace-menu');

    if (!menu) return;

    menu.hidden = !menu.hidden;

    $('#workspace-switch').setAttribute(
      'aria-expanded',
      String(!menu.hidden)
    );
  });

  document.addEventListener('click', event => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest('.workspace-area')
    ) {
      closeWorkspaceMenu();
    }
  });

  $('#mobile-menu')?.addEventListener('click', () => {
    const open = $('#sidebar').classList.toggle('open');

    $('#mobile-menu').setAttribute(
      'aria-expanded',
      String(open)
    );
  });

  $('#help-button')?.addEventListener('click', showHelp);

  $('#import-file')?.addEventListener('change', event => {
    importData(event.target.files?.[0]);
    event.target.value = '';
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeModal();
      closeWorkspaceMenu();

      $('#sidebar')?.classList.remove('open');
      $('#mobile-menu')?.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('submit', handleSubmit);

  document.addEventListener('change', event => {
    const target = event.target;

    if (target.matches('[data-action-status]')) {
      const id = target.dataset.actionStatus;
      const next = clone(state);
      const item = next.actions.find(record => record.id === id);

      if (!item) return;

      item.status = target.value;

      if (!replaceState(next)) return;

      showPage('commitments');
      notify('Commitment status updated.');
    }

    if (target.id === 'commit-filter') {
      refreshCommitments();
    }
  });

  document.addEventListener('input', event => {
    const target = event.target;

    if (target.id === 'meeting-search') {
      refreshMeetings(target.value);
    }

    if (target.id === 'decision-search') {
      refreshDecisions(target.value);
    }

    if (target.id === 'commit-search') {
      refreshCommitments();
    }
  });

  updateWorkspaceLabels();
  updateNavCounts();
  updateSaveIndicator();

  showPage('overview');

  if (storageError) {
    notify(
      'Browser storage could not be read. No data was deleted. Check the browser profile and export or recover a backup before editing.'
    );
  } else if (storageUnavailable) {
    notify(
      'Browser storage is unavailable. Changes cannot be saved in this browser.'
    );
  }
})();

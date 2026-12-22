
/* MeetBrief — local-first decision and execution workspace.
   No recording, transcription, network calls, analytics or AI service.
   Records remain in this browser's localStorage. */
(() => {
  'use strict';

  const qaMode = new URLSearchParams(window.location.search).get('qa') === '1';
  const STORAGE_KEY = qaMode ? 'meetbrief-ai-workspace-v3-qa' : 'meetbrief-ai-workspace-v3';
  const LEGACY_KEY = qaMode ? 'meetbrief-ai-workspace-v2-qa' : 'meetbrief-ai-workspace-v2';

  const emptyState = () => ({
    schemaVersion: 3,
    workspaceName: 'My workspace',
    meetings: [],
    decisions: [],
    actions: [],
    deps: [],
    activity: []
  });

  const clone = value => JSON.parse(JSON.stringify(value));
  let storageUnavailable = false;

  const normalizeState = raw => {
    const clean = emptyState();
    if (!raw || typeof raw !== 'object') return clean;

    clean.workspaceName =
      typeof raw.workspaceName === 'string' && raw.workspaceName.trim()
        ? raw.workspaceName.trim().slice(0, 60)
        : clean.workspaceName;

    for (const key of ['meetings', 'decisions', 'actions', 'deps', 'activity']) {
      clean[key] = Array.isArray(raw[key])
        ? raw[key].filter(item => item && typeof item === 'object' && !Array.isArray(item))
        : [];
    }
    return clean;
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeState(JSON.parse(raw)) : emptyState();
    } catch {
      storageUnavailable = true;
      return emptyState();
    }
  };

  let state = load();
  let currentPage = 'overview';
  let toastTimer = null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const esc = value =>
    String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);

  const notify = message => {
    const box = $('#toast');
    box.textContent = storageUnavailable
      ? 'Browser storage is unavailable. Changes may not survive a refresh; check browser privacy settings.'
      : message;
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('show'), 2800);
  };

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageUnavailable = false;
      updateNavCounts();
      updateWorkspaceLabels();
      return true;
    } catch (error) {
      storageUnavailable = true;
      notify('Could not save. Browser storage may be full or disabled.');
      console.error(error);
      return false;
    }
  };

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const dateISO = value => {
    if (!value) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);

    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';

    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const formatDate = value => {
    if (!value) return 'Not set';

    const d = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00`)
      : new Date(value);

    return Number.isNaN(d.getTime())
      ? String(value)
      : d.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        });
  };

  const isOverdue = item =>
    item.status !== 'Complete' &&
    item.due &&
    dateISO(item.due) &&
    dateISO(item.due) < todayISO();

  const makeId = prefix =>
    `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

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

  const tag = value => {
    const key = String(value || '').toLowerCase();
    let cls = 'neutral';

    if (['approved', 'complete', 'reviewed', 'resolved'].includes(key)) cls = 'done';
    else if (['under review', 'in progress', 'open'].includes(key)) cls = 'open';
    else if (['pending owner', 'blocked', 'overdue', 'high'].includes(key)) cls = 'blocked';
    else if (['pending', 'at risk', 'medium'].includes(key)) cls = 'review';

    return `<span class="status ${cls}">${esc(value || 'Not set')}</span>`;
  };

  const header = (eyebrow, title, desc, actions = '') =>
    `<div class="page-head">
      <div>
        <div class="eyebrow">${esc(eyebrow)}</div>
        <h1 class="page-title">${esc(title)}</h1>
        <p class="page-desc">${esc(desc)}</p>
      </div>
      <div class="head-actions">${actions}</div>
    </div>`;

  const button = (text, action, primary = false) =>
    `<button class="btn ${primary ? 'btn-primary' : ''}" type="button" data-action="${esc(action)}">${text}</button>`;

  const panelHead = (title, action = '') =>
    `<div class="panel-heading"><h3>${title}</h3>${action}</div>`;

  const countOpen = () =>
    state.actions.filter(a => a.status !== 'Complete').length;

  const countOverdue = () =>
    state.actions.filter(isOverdue).length;

  const countOwnerMissing = () =>
    state.actions.filter(a => !String(a.owner || '').trim() && a.status !== 'Complete').length;

  const countDecisionMissing = () =>
    state.decisions.filter(d => !String(d.owner || '').trim() || !d.review).length;

  function overview() {
    const actions = state.actions;
    const complete = actions.filter(a => a.status === 'Complete').length;
    const follow = actions.length ? Math.round(complete / actions.length * 100) : 0;

    const meetings = state.meetings
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 4);

    const meetingRows = meetings.map(m =>
      `<div class="meeting-line">
        <div class="meeting-date">
          <strong>${esc((m.date || '').split('-')[2] || '—')}</strong>
          <small>${esc((m.date || '').split('-')[1] || '')}</small>
        </div>
        <div class="meeting-line-main">
          <strong>${esc(m.title)}</strong>
          <small>${esc(m.team || 'No team')} · ${esc(m.attendees || 'Attendees not set')}</small>
        </div>
        ${tag(m.status || 'Recorded')}
        <button class="table-action" data-open-meeting="${esc(m.id)}">Open</button>
      </div>`
    ).join('');

    const work = actions
      .filter(a => a.status !== 'Complete')
      .slice(0, 4)
      .map(a =>
        `<div class="commit-row">
          <span class="commit-check"></span>
          <div class="commit-main">
            <strong>${esc(a.task)}</strong>
            <small>${esc(a.owner || 'Owner not assigned')} · Due ${esc(formatDate(a.due))}</small>
          </div>
          ${tag(isOverdue(a) ? 'Overdue' : a.status)}
        </div>`
      ).join('');

    const riskHtml = [
      countOverdue()
        ? `<div class="risk-box"><strong>${countOverdue()} overdue commitment${countOverdue() === 1 ? '' : 's'}</strong><p>Review the owner and due date.</p></div>`
        : '',
      countOwnerMissing()
        ? `<div class="risk-box"><strong>${countOwnerMissing()} commitment${countOwnerMissing() === 1 ? '' : 's'} without an owner</strong><p>Assign an accountable owner.</p></div>`
        : '',
      countDecisionMissing()
        ? `<div class="risk-box"><strong>${countDecisionMissing()} decision record${countDecisionMissing() === 1 ? '' : 's'} need attention</strong><p>Add an owner or review date.</p></div>`
        : ''
    ].filter(Boolean).join('');

    return `${header(
      'WORKSPACE',
      'Execution overview',
      'A live view of your meeting records, decisions and commitments.',
      button('＋ Add meeting', 'new-meeting', true)
    )}
    <div class="grid kpi-grid">
      <section class="card kpi-card">
        <div class="kpi-top"><span>Meetings logged</span><span class="kpi-icon">▤</span></div>
        <div class="kpi-value">${state.meetings.length}</div>
        <div class="kpi-note">Your workspace records</div>
      </section>
      <section class="card kpi-card">
        <div class="kpi-top"><span>Open commitments</span><span class="kpi-icon">☷</span></div>
        <div class="kpi-value">${countOpen()}</div>
        <div class="kpi-note">${complete} marked complete</div>
      </section>
      <section class="card kpi-card">
        <div class="kpi-top"><span>Overdue</span><span class="kpi-icon">◷</span></div>
        <div class="kpi-value">${countOverdue()}</div>
        <div class="kpi-note">Requires follow-up</div>
      </section>
      <section class="card kpi-card">
        <div class="kpi-top"><span>Decisions to review</span><span class="kpi-icon">◇</span></div>
        <div class="kpi-value">${state.decisions.filter(d => d.status !== 'Approved').length}</div>
        <div class="kpi-note">Awaiting approval or clarification</div>
      </section>
    </div>

    <div class="grid dashboard-grid">
      <section class="card panel">
        ${panelHead('Recent meetings', `<button class="text-link" data-go="meetings">View all →</button>`)}
        <div class="meeting-list">
          ${meetingRows || '<div class="empty-state"><strong>No meetings yet</strong><p>Add your first meeting to begin building a decision trail.</p><button class="btn btn-primary" data-action="new-meeting">Add a meeting</button></div>'}
        </div>
      </section>
      <section class="card panel">
        ${panelHead('Commitments needing attention', `<button class="text-link" data-go="commitments">Open tracker →</button>`)}
        <div class="commit-list">
          ${work || '<div class="empty-state"><strong>No open commitments</strong><p>Action items you add will appear here.</p></div>'}
        </div>
      </section>
    </div>

    <div class="split-panels">
      <section class="card panel">
        ${panelHead('Follow-through', '<span class="panel-subtitle">Completed commitments</span>')}
        <div class="mini-stat"><strong>${follow}%</strong><span>${complete} of ${actions.length} commitments completed</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${follow}%"></div></div>
        <div class="progress-meta"><span>Completion rate</span><b>${follow}%</b></div>
      </section>
      <section class="card panel">
        ${panelHead('Items to review', `<button class="text-link" data-go="risks">Open risk radar →</button>`)}
        ${riskHtml || '<div class="empty-state">No current flags. Add records to calculate workspace risks.</div>'}
      </section>
    </div>`;
  }

  const meetingRow = m =>
    `<tr>
      <td><strong>${esc(m.title)}</strong><div class="muted-cell">${esc(m.id)} · ${esc(m.team || 'No team')}</div></td>
      <td>${esc(formatDate(m.date))}</td>
      <td>${esc(m.attendees || '—')}</td>
      <td>${tag(m.status || 'Recorded')}</td>
      <td class="row-actions">
        <button class="table-action" data-open-meeting="${esc(m.id)}">View</button>
        <button class="table-action" data-edit-kind="meeting" data-edit-id="${esc(m.id)}">Edit</button>
        <button class="table-action danger-link" data-delete-kind="meeting" data-delete-id="${esc(m.id)}">Delete</button>
      </td>
    </tr>`;

  function meetings() {
    const rows = state.meetings
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map(meetingRow)
      .join('');

    return `${header(
      'WORKSPACE RECORDS',
      'Meetings',
      'Create and maintain meeting records and written notes.',
      button('＋ Add meeting', 'new-meeting', true)
    )}
    <section class="card panel">
      <div class="toolbar">
        <input id="meeting-search" placeholder="Search meeting title or team" aria-label="Search meetings">
        <span class="panel-subtitle">${state.meetings.length} records</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Meeting</th><th>Date</th><th>Attendees</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="meeting-rows">${rows || '<tr><td colspan="5"><div class="empty-state">No meetings saved yet.</div></td></tr>'}</tbody>
        </table>
      </div>
    </section>
    <div class="notice">Notes are stored locally in this browser. Do not enter confidential personal, customer or employee information.</div>`;
  }

  function newMeeting() {
    return `${header(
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
        <div class="notice">This version does not connect to an AI service or shared database.</div>
      </aside>
    </div>`;
  }

  function meetingForm(m = {}) {
    return `<form id="meeting-form">
      <input type="hidden" id="meeting-id" value="${esc(m.id || '')}">
      <div class="field">
        <label for="meeting-title">Meeting title</label>
        <input id="meeting-title" required maxlength="100" value="${esc(m.title || '')}" placeholder="e.g. Weekly operations review">
      </div>
      <div class="form-row">
        <div class="field">
          <label for="meeting-date">Date</label>
          <input id="meeting-date" type="date" value="${esc(dateISO(m.date) || todayISO())}" required>
        </div>
        <div class="field">
          <label for="meeting-team">Team / department</label>
          <input id="meeting-team" maxlength="70" value="${esc(m.team || '')}" placeholder="e.g. Product & Operations">
        </div>
      </div>
      <div class="field">
        <label for="meeting-attendees">Attendees</label>
        <input id="meeting-attendees" value="${esc(m.attendees || '')}" placeholder="Names or team names">
      </div>
      <div class="field">
        <label for="meeting-notes">Meeting notes</label>
        <textarea id="meeting-notes" rows="8" maxlength="20000" placeholder="Written notes, discussion points, decisions raised and follow-up context…">${esc(m.notes || '')}</textarea>
        <span class="field-help">Text only. No audio recording, upload or transcription.</span>
      </div>
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">${m.id ? 'Save changes' : 'Save meeting'}</button>
        <button class="btn" type="button" data-action="${m.id ? 'close-modal' : 'go-meetings'}">Cancel</button>
      </div>
    </form>`;
  }

  const decisionCard = d =>
    `<div class="decision-card">
      <div class="decision-title">${esc(d.title)}</div>
      <div class="decision-meta">${esc(d.id)} · ${esc(d.meeting || 'No linked meeting')}</div>
      <div class="decision-foot">
        <span>Owner: <b>${esc(d.owner || 'Not assigned')}</b></span>
        <span>Review: <b>${esc(formatDate(d.review))}</b></span>
        <span>${tag(d.status)}</span>
      </div>
      ${d.rationale ? `<div class="decision-meta">Rationale: ${esc(d.rationale)}</div>` : ''}
      <div class="record-actions">
        <button class="table-action" data-edit-kind="decision" data-edit-id="${esc(d.id)}">Edit</button>
        <button class="table-action danger-link" data-delete-kind="decision" data-delete-id="${esc(d.id)}">Delete</button>
      </div>
    </div>`;

  function decisions() {
    return `${header(
      'DECISION MEMORY',
      'Decision ledger',
      'Keep a record of what was decided, why and when it should be reviewed.',
      button('＋ Record decision', 'add-decision', true)
    )}
    <section class="card">
      <div class="panel" style="padding-bottom:8px">
        ${panelHead('Recorded decisions', `<span class="panel-subtitle">${state.decisions.length} entries</span>`)}
      </div>
      <div class="toolbar">
        <input id="decision-search" placeholder="Search decisions, owner or meeting" aria-label="Search decisions">
      </div>
      <div id="decision-list">
        ${state.decisions.map(decisionCard).join('') || '<div class="empty-state">No decisions recorded yet.</div>'}
      </div>
    </section>
    <div class="notice">Decision history and multi-user approvals are not part of this local version.</div>`;
  }

  const commitmentRow = a =>
    `<tr>
      <td><strong>${esc(a.task)}</strong><div class="muted-cell">${esc(a.id)} · ${esc(a.meeting || 'No linked meeting')}</div></td>
      <td>${esc(a.owner || 'Not assigned')}</td>
      <td>${esc(formatDate(a.due))}${isOverdue(a) ? '<div class="muted-cell overdue-text">Overdue</div>' : ''}</td>
      <td>${tag(a.priority)}</td>
      <td>
        <select class="status-select" data-action-status="${esc(a.id)}" aria-label="Update status for ${esc(a.task)}">
          <option ${a.status === 'Open' ? 'selected' : ''}>Open</option>
          <option ${a.status === 'In progress' ? 'selected' : ''}>In progress</option>
          <option ${a.status === 'Blocked' ? 'selected' : ''}>Blocked</option>
          <option ${a.status === 'Complete' ? 'selected' : ''}>Complete</option>
        </select>
      </td>
      <td class="row-actions">
        <button class="table-action" data-edit-kind="commitment" data-edit-id="${esc(a.id)}">Edit</button>
        <button class="table-action danger-link" data-delete-kind="commitment" data-delete-id="${esc(a.id)}">Delete</button>
      </td>
    </tr>`;

  function commitments() {
    const rows = state.actions.map(commitmentRow).join('');

    return `${header(
      'EXECUTION TRACKING',
      'Commitments',
      'Track each agreed action with an owner, due date and visible status.',
      button('＋ Add commitment', 'add-commitment', true)
    )}
    <section class="card panel">
      <div class="toolbar">
        <input id="commit-search" placeholder="Search task or owner" aria-label="Search commitments">
        <select id="commit-filter" aria-label="Filter commitments">
          <option value="all">All statuses</option>
          <option>Open</option>
          <option>In progress</option>
          <option>Blocked</option>
          <option>Complete</option>
        </select>
        <span class="panel-subtitle">${countOpen()} open · ${countOverdue()} overdue</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Commitment</th><th>Owner</th><th>Due date</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="commitment-rows">${rows || '<tr><td colspan="6"><div class="empty-state">No commitments yet.</div></td></tr>'}</tbody>
        </table>
      </div>
    </section>
    <div class="notice">Status changes and records are saved locally in this browser.</div>`;
  }

  function buildRisks() {
    const items = [];

    state.actions.forEach(a => {
      if (a.status === 'Complete') return;

      if (!String(a.owner || '').trim()) {
        items.push({
          level: 'High',
          title: `No owner assigned: ${a.task}`,
          detail: `${a.id} · ${a.meeting || 'No meeting'}. Assign one accountable person.`
        });
      }

      if (isOverdue(a)) {
        items.push({
          level: 'High',
          title: `Past due: ${a.task}`,
          detail: `Due ${formatDate(a.due)}. Confirm the reason and revised commitment.`
        });
      }

      if (a.status === 'Blocked') {
        items.push({
          level: 'Medium',
          title: `Blocked commitment: ${a.task}`,
          detail: `Dependency: ${a.depends || 'Not documented'}. Resolve the blocker or revise the plan.`
        });
      }
    });

    state.decisions.forEach(d => {
      if (!String(d.owner || '').trim()) {
        items.push({
          level: 'Medium',
          title: `Decision has no owner: ${d.title}`,
          detail: `${d.id} · ${d.meeting || 'No meeting'}. Add an owner.`
        });
      }

      if (!d.review) {
        items.push({
          level: 'Low',
          title: `Decision review date missing: ${d.title}`,
          detail: `${d.id}. Set a review date.`
        });
      }
    });

    return items;
  }

  function risks() {
    const items = buildRisks();

    return `${header(
      'EARLY WARNING',
      'Risk radar',
      'Flags are calculated from the records in this workspace. Review them with the responsible people.'
    )}
    <div class="grid kpi-grid">
      <section class="card kpi-card"><div class="kpi-top">High priority</div><div class="kpi-value">${items.filter(x => x.level === 'High').length}</div><div class="kpi-note">Overdue or unassigned work</div></section>
      <section class="card kpi-card"><div class="kpi-top">Medium priority</div><div class="kpi-value">${items.filter(x => x.level === 'Medium').length}</div><div class="kpi-note">Blocked or unclear accountability</div></section>
      <section class="card kpi-card"><div class="kpi-top">Low priority</div><div class="kpi-value">${items.filter(x => x.level === 'Low').length}</div><div class="kpi-note">Missing review details</div></section>
      <section class="card kpi-card"><div class="kpi-top">Total flags</div><div class="kpi-value">${items.length}</div><div class="kpi-note">Based on saved records</div></section>
    </div>
    <section class="card panel">
      ${panelHead('Items requiring attention', '<span class="panel-subtitle">Rule-based checks</span>')}
      <div class="risk-list">
        ${items.map(i =>
          `<div class="risk-item">
            <span class="risk-bar ${i.level === 'High' ? 'high' : i.level === 'Low' ? 'low' : ''}"></span>
            <div><strong>${esc(i.title)}</strong><p>${esc(i.detail)}</p></div>
            ${tag(i.level)}
          </div>`
        ).join('') || '<div class="empty-state">No current flags. Add records to calculate workspace risks.</div>'}
      </div>
    </section>
    <div class="notice">These are rule-based prompts, not AI predictions or validated risk scores.</div>`;
  }

  const dependencyCard = d =>
    `<div class="dependency-flow">
      <div class="dependency-node">
        <small>HAPPENS FIRST</small>
        <strong>${esc(d.from)}</strong>
      </div>
      <div class="dependency-arrow">→</div>
      <div class="dependency-node">
        <small>DEPENDS ON IT</small>
        <strong>${esc(d.to)}</strong>
        <small class="dependency-meta">Owner: ${esc(d.owner || 'Not assigned')} · ${esc(d.status)}</small>
      </div>
      <div class="record-actions">
        <button class="table-action" data-edit-kind="dependency" data-edit-id="${esc(d.id)}">Edit</button>
        <button class="table-action danger-link" data-delete-kind="dependency" data-delete-id="${esc(d.id)}">Delete</button>
      </div>
    </div>`;

  function dependencies() {
    return `${header(
      'WORK THAT CONNECTS',
      'Dependencies',
      'Make upstream requirements visible so teams can see what must happen before work can move.',
      button('＋ Add dependency', 'add-dependency', true)
    )}
    <section class="card panel">
      ${panelHead('Dependency map', `<span class="panel-subtitle">${state.deps.length} links</span>`)}
      ${state.deps.map(dependencyCard).join('') || '<div class="empty-state">No dependencies have been added.</div>'}
    </section>
    <div class="notice">Dependencies are manually recorded. External project-plan synchronisation is not connected.</div>`;
  }

  function effectiveness() {
    const td = state.decisions.length;
    const ownerD = state.decisions.filter(d => d.owner).length;
    const reviewD = state.decisions.filter(d => d.review).length;
    const done = state.actions.filter(a => a.status === 'Complete').length;
    const total = state.actions.length;
    const ownerRate = total ? Math.round(state.actions.filter(a => a.owner).length / total * 100) : 0;
    const completion = total ? Math.round(done / total * 100) : 0;
    const trace = td ? Math.round((ownerD + reviewD) / (2 * td) * 100) : 0;
    const score = td || total ? Math.round((completion + ownerRate + trace) / 3) : 0;

    return `${header(
      'MEETING OUTCOMES',
      'Effectiveness',
      'A transparent view of whether discussions are producing owned decisions and completed work.',
      `${button('Export workspace', 'export')} ${button('Print report', 'print')}`
    )}
    <section class="card panel">
      <div class="score-layout">
        <div>
          <div class="eyebrow" style="text-align:center">WORKSPACE FOLLOW-THROUGH INDEX</div>
          <div class="score-circle"><div><strong>${score}</strong><small>OUT OF 100</small></div></div>
          <p class="panel-subtitle" style="text-align:center">Illustrative score from current records</p>
        </div>
        <div>
          <div class="metric-line"><span>Commitments completed</span><strong>${completion}%</strong></div>
          <div class="metric-line"><span>Commitments with an owner</span><strong>${ownerRate}%</strong></div>
          <div class="metric-line"><span>Decision traceability<br><small class="panel-subtitle">Owner and review date recorded</small></span><strong>${trace}%</strong></div>
          <div class="notice">Calculation: average of completion rate, commitment owner coverage and decision traceability. This is an illustrative metric, not an industry benchmark.</div>
        </div>
      </div>
    </section>
    <div class="split-panels">
      <section class="card panel">
        ${panelHead('Decision quality')}
        <div class="metric-line"><span>Decisions recorded</span><strong>${td}</strong></div>
        <div class="metric-line"><span>With an accountable owner</span><strong>${ownerD} / ${td}</strong></div>
        <div class="metric-line"><span>With a review date</span><strong>${reviewD} / ${td}</strong></div>
      </section>
      <section class="card panel">
        ${panelHead('Execution quality')}
        <div class="metric-line"><span>Total commitments</span><strong>${total}</strong></div>
        <div class="metric-line"><span>Completed</span><strong>${done}</strong></div>
        <div class="metric-line"><span>Overdue</span><strong>${countOverdue()}</strong></div>
      </section>
    </div>`;
  }

  function showPage(page) {
    currentPage = pages[page] ? page : 'overview';
    $('#breadcrumb-page').textContent = pages[currentPage];
    $('#sidebar').classList.remove('open');
    $('#mobile-menu').setAttribute('aria-expanded', 'false');

    $$('.nav-item').forEach(n =>
      n.classList.toggle('active', n.dataset.page === currentPage)
    );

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
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateNavCounts() {
    $('#meeting-nav-count').textContent = state.meetings.length;
    $('#action-nav-count').textContent = countOpen();
  }

  function updateWorkspaceLabels() {
    $('#workspace-name').textContent = state.workspaceName;
    $('#breadcrumb-workspace').textContent = state.workspaceName;
    $('.workspace-avatar').textContent = (state.workspaceName.trim()[0] || 'M').toUpperCase();
  }

  function closeWorkspaceMenu() {
    $('#workspace-menu').hidden = true;
    $('#workspace-switch').setAttribute('aria-expanded', 'false');
  }

  function openModal(title, body) {
    $('#modal-root').innerHTML = `<div class="modal-backdrop" data-action="backdrop-close">
      <section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
        </div>
        ${body}
      </section>
    </div>`;

    const focus = $('input:not([type=hidden]),textarea,select,button', $('.modal'));
    if (focus) focus.focus();
  }

  function closeModal() {
    $('#modal-root').innerHTML = '';
  }

  function meetingOptions(selected = '') {
    return `<option value="">Not linked</option>
      ${state.meetings.map(m =>
        `<option value="${esc(m.title)}" ${m.title === selected ? 'selected' : ''}>${esc(m.title)}</option>`
      ).join('')}`;
  }

  function openForm(kind, id = '') {
    const collection = {
      meeting: 'meetings',
      decision: 'decisions',
      commitment: 'actions',
      dependency: 'deps'
    }[kind];

    const item = id ? state[collection].find(x => x.id === id) : null;
    if (id && !item) {
      notify('That record could not be found.');
      return;
    }

    if (kind === 'meeting') {
      openModal(item ? 'Edit meeting' : 'Add meeting', meetingForm(item || {}));
      return;
    }

    let body = '';
    let title = '';

    if (kind === 'decision') {
      title = item ? 'Edit decision' : 'Record a decision';

      body = `<form id="decision-form">
        <input type="hidden" id="record-id" value="${esc(item?.id || '')}">
        <div class="field">
          <label for="decision-title">Decision</label>
          <textarea id="decision-title" required maxlength="2000" rows="3">${esc(item?.title || '')}</textarea>
        </div>
        <div class="field">
          <label for="decision-meeting">Related meeting</label>
          <select id="decision-meeting">${meetingOptions(item?.meeting || '')}</select>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="decision-owner">Owner</label>
            <input id="decision-owner" maxlength="100" value="${esc(item?.owner || '')}">
          </div>
          <div class="field">
            <label for="decision-review">Review date</label>
            <input id="decision-review" type="date" value="${esc(dateISO(item?.review) || '')}">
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
          <textarea id="decision-rationale" rows="2" maxlength="3000">${esc(item?.rationale || '')}</textarea>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">${item ? 'Save changes' : 'Save decision'}</button>
          <button class="btn" type="button" data-action="close-modal">Cancel</button>
        </div>
      </form>`;
    } else if (kind === 'commitment') {
      title = item ? 'Edit commitment' : 'Add a commitment';

      body = `<form id="commitment-form">
        <input type="hidden" id="record-id" value="${esc(item?.id || '')}">
        <div class="field">
          <label for="action-task">Commitment</label>
          <input id="action-task" required maxlength="500" value="${esc(item?.task || '')}" placeholder="What needs to happen?">
        </div>
        <div class="form-row">
          <div class="field">
            <label for="action-owner">Owner</label>
            <input id="action-owner" maxlength="100" value="${esc(item?.owner || '')}" placeholder="Name or team">
          </div>
          <div class="field">
            <label for="action-due">Due date</label>
            <input id="action-due" type="date" value="${esc(dateISO(item?.due) || '')}">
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
            <select id="action-meeting">${meetingOptions(item?.meeting || '')}</select>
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
            <input id="action-depends" value="${esc(item?.depends || '')}" maxlength="500">
          </div>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">${item ? 'Save changes' : 'Save commitment'}</button>
          <button class="btn" type="button" data-action="close-modal">Cancel</button>
        </div>
      </form>`;
    } else {
      title = item ? 'Edit dependency' : 'Add a dependency';

      body = `<form id="dependency-form">
        <input type="hidden" id="record-id" value="${esc(item?.id || '')}">
        <div class="field">
          <label for="dep-from">Work that must happen first</label>
          <input id="dep-from" required maxlength="500" value="${esc(item?.from || '')}" placeholder="e.g. Finance validation">
        </div>
        <div class="field">
          <label for="dep-to">Work that depends on it</label>
          <input id="dep-to" required maxlength="500" value="${esc(item?.to || '')}" placeholder="e.g. Send customer proposal">
        </div>
        <div class="form-row">
          <div class="field">
            <label for="dep-owner">Owner / team</label>
            <input id="dep-owner" maxlength="100" value="${esc(item?.owner || '')}">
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
          <button class="btn btn-primary" type="submit">${item ? 'Save changes' : 'Save dependency'}</button>
          <button class="btn" type="button" data-action="close-modal">Cancel</button>
        </div>
      </form>`;
    }

    openModal(title, body);
  }

  function viewMeeting(id) {
    const m = state.meetings.find(x => x.id === id);
    if (!m) return;

    openModal(m.title, `
      <div class="metric-line"><span>Meeting ID</span><strong>${esc(m.id)}</strong></div>
      <div class="metric-line"><span>Date</span><strong>${esc(formatDate(m.date))}</strong></div>
      <div class="metric-line"><span>Team</span><strong>${esc(m.team || 'Not set')}</strong></div>
      <div class="metric-line"><span>Attendees</span><strong>${esc(m.attendees || 'Not set')}</strong></div>
      <h4 style="margin:18px 0 6px">Meeting notes</h4>
      <div class="meeting-note-content">${esc(m.notes || 'No notes added.')}</div>
      <div class="form-actions">
        <button class="btn btn-primary" data-action="close-modal">Close</button>
        <button class="btn" data-edit-kind="meeting" data-edit-id="${esc(m.id)}">Edit meeting</button>
      </div>
    `);
  }

  function deleteRecord(kind, id) {
    const map = {
      meeting: ['meetings', 'meeting'],
      decision: ['decisions', 'decision'],
      commitment: ['actions', 'commitment'],
      dependency: ['deps', 'dependency']
    };

    const [key, label] = map[kind] || [];
    if (!key) return;

    const item = state[key].find(x => x.id === id);
    if (!item) return;

    const name = item.title || item.task || item.from || label;

    if (!window.confirm(
      `Delete this ${label}?\n\n${name}\n\nThis cannot be undone. Export your workspace first if you need a backup.`
    )) return;

    state[key] = state[key].filter(x => x.id !== id);

    if (kind === 'meeting') {
      state.decisions.forEach(d => {
        if (d.meeting === item.title) d.meeting = '';
      });
      state.actions.forEach(a => {
        if (a.meeting === item.title) a.meeting = '';
      });
    }

    save();
    closeModal();
    showPage(currentPage);
    notify(`${label[0].toUpperCase() + label.slice(1)} deleted.`);
  }

  function download(name, content, type = 'application/json') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportReport() {
    const report = {
      format: 'meetbrief-workspace',
      schemaVersion: 3,
      exportedAt: new Date().toISOString(),
      ...clone(state)
    };

    download('MeetBrief_Workspace_Backup.json', JSON.stringify(report, null, 2));
    notify('Workspace backup downloaded.');
  }

  function importData(file) {
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        const candidate = raw.format === 'meetbrief-workspace' ? raw : raw;

        if (
          !candidate ||
          !Array.isArray(candidate.meetings) ||
          !Array.isArray(candidate.decisions) ||
          !Array.isArray(candidate.commitments || candidate.actions) ||
          !Array.isArray(candidate.dependencies || candidate.deps)
        ) {
          throw new Error('This file does not contain a valid MeetBrief workspace backup.');
        }

        const next = normalizeState({
          ...candidate,
          actions: candidate.actions || candidate.commitments,
          deps: candidate.deps || candidate.dependencies
        });

        if (!window.confirm(
          'Replace the current workspace with the imported data? Export your current workspace first if you need a backup.'
        )) return;

        state = next;
        save();
        showPage('overview');
        notify('Workspace imported successfully.');
      } catch (e) {
        notify(e.message || 'Could not import this file.');
      }
    };

    reader.onerror = () => notify('Could not read the selected file.');
    reader.readAsText(file);
  }

  function loadSamples() {
    if (state.meetings.length || state.decisions.length || state.actions.length || state.deps.length) {
      notify('Sample data can only be loaded into an empty workspace. Export or clear your current data first.');
      return;
    }

    state.meetings = [{
      id: makeId('MB'),
      title: 'Weekly operations review',
      date: todayISO(),
      team: 'Operations',
      attendees: '4',
      notes: 'Example only: review open operational issues and assign owners.',
      status: 'Recorded'
    }];

    state.decisions = [{
      id: makeId('D'),
      title: 'Review the new handover process after one week',
      meeting: 'Weekly operations review',
      owner: 'Operations lead',
      status: 'Under review',
      review: todayISO(),
      rationale: 'Illustrative decision for testing.'
    }];

    state.actions = [{
      id: makeId('A'),
      task: 'Prepare the handover checklist',
      owner: 'Operations lead',
      due: todayISO(),
      priority: 'Medium',
      status: 'Open',
      meeting: 'Weekly operations review',
      depends: ''
    }];

    state.deps = [];
    save();
    showPage('overview');
    notify('Clearly labelled example records loaded.');
  }

  function recoverLegacy() {
    try {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) {
        notify('No previous MeetBrief browser data was found.');
        return;
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.meetings)) throw new Error();

      if (!window.confirm(
        'Recover the previous browser data into this workspace? Existing current records will be replaced. Export first if needed.'
      )) return;

      state = normalizeState(parsed);
      save();
      showPage('overview');
      notify('Previous browser data recovered.');
    } catch {
      notify('Previous browser data could not be read.');
    }
  }

  function renameWorkspace() {
    openModal('Rename workspace', `
      <form id="rename-form">
        <div class="field">
          <label for="workspace-name-input">Workspace name</label>
          <input id="workspace-name-input" required maxlength="60" value="${esc(state.workspaceName)}">
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">Save name</button>
          <button class="btn" type="button" data-action="close-modal">Cancel</button>
        </div>
      </form>
    `);
  }

  function showHelp() {
    openModal('MeetBrief AI help', `
      <div class="help-content">
        <p><strong>MeetBrief AI</strong> helps you keep written meeting records, decisions, commitments and dependencies together.</p>
        <ol>
          <li>Add a meeting and save written notes.</li>
          <li>Record decisions with an owner and review date.</li>
          <li>Turn agreed work into commitments with an owner, due date and status.</li>
          <li>Link tasks in Dependencies and review rule-based flags in Risk radar.</li>
          <li>Export a JSON backup from the workspace menu.</li>
        </ol>
        <p><strong>Data and privacy:</strong> this version stores information in this browser only. It does not send notes to an AI service, record audio, transcribe speech, sync to a server or provide accounts. Anyone with access to this browser profile may be able to access its stored data. Avoid confidential or sensitive information.</p>
        <p>Use <strong>Recover previous browser data</strong> if you need to restore the older local demo's records.</p>
      </div>
    `);
  }

  function refreshMeetings(q = '') {
    const body = $('#meeting-rows');
    if (!body) return;

    const rows = state.meetings
      .filter(m => (`${m.title} ${m.team || ''} ${m.id}`).toLowerCase().includes(q.toLowerCase()))
      .map(meetingRow)
      .join('');

    body.innerHTML = rows || '<tr><td colspan="5"><div class="empty-state">No matching meetings.</div></td></tr>';
  }

  function refreshDecisions(q = '') {
    const list = $('#decision-list');
    if (!list) return;

    const rows = state.decisions
      .filter(d => (`${d.title} ${d.owner || ''} ${d.meeting || ''}`).toLowerCase().includes(q.toLowerCase()))
      .map(decisionCard)
      .join('');

    list.innerHTML = rows || '<div class="empty-state">No matching decisions.</div>';
  }

  function refreshCommitments() {
    const q = ($('#commit-search')?.value || '').toLowerCase();
    const status = $('#commit-filter')?.value || 'all';

    const rows = state.actions
      .filter(a =>
        (`${a.task} ${a.owner || ''} ${a.meeting || ''}`).toLowerCase().includes(q) &&
        (status === 'all' || a.status === status)
      )
      .map(commitmentRow)
      .join('');

    const body = $('#commitment-rows');
    if (body) body.innerHTML = rows || '<tr><td colspan="6"><div class="empty-state">No matching commitments.</div></td></tr>';
  }

  document.addEventListener('click', event => {
    const nav = event.target.closest('[data-page]');
    if (nav) {
      showPage(nav.dataset.page);
      return;
    }

    const go = event.target.closest('[data-go]');
    if (go) {
      showPage(go.dataset.go);
      return;
    }

    const open = event.target.closest('[data-open-meeting]');
    if (open) {
      viewMeeting(open.dataset.openMeeting);
      return;
    }

    const edit = event.target.closest('[data-edit-kind]');
    if (edit) {
      const { editKind, editId } = edit.dataset;
      closeModal();
      openForm(editKind, editId);
      return;
    }

    const remove = event.target.closest('[data-delete-kind]');
    if (remove) {
      deleteRecord(remove.dataset.deleteKind, remove.dataset.deleteId);
      return;
    }

    const action = event.target.closest('[data-action]');
    if (action) {
      const a = action.dataset.action;

      if (a === 'new-meeting') showPage('new-meeting');
      else if (a === 'add-decision') openForm('decision');
      else if (a === 'add-commitment') openForm('commitment');
      else if (a === 'add-dependency') openForm('dependency');
      else if (a === 'close-modal') closeModal();
      else if (a === 'backdrop-close' && event.target === action) closeModal();
      else if (a === 'go-meetings') showPage('meetings');
      else if (a === 'export') {
        closeWorkspaceMenu();
        exportReport();
      }
      else if (a === 'print') window.print();
      else if (a === 'rename-workspace') {
        closeWorkspaceMenu();
        renameWorkspace();
      }
      else if (a === 'load-samples') {
        closeWorkspaceMenu();
        loadSamples();
      }
      else if (a === 'import-legacy') {
        closeWorkspaceMenu();
        recoverLegacy();
      }
      else if (a === 'import') {
        closeWorkspaceMenu();
        $('#import-file').click();
      }
      else if (a === 'clear-data') {
        closeWorkspaceMenu();

        if (window.confirm(
          'Permanently clear all records in this browser workspace? Export a backup first if you may need the data.'
        )) {
          state = emptyState();
          save();
          showPage('overview');
          notify('Workspace cleared.');
        }
      }
      else if (a === 'help') showHelp();

      return;
    }
  });

  $('#workspace-switch').addEventListener('click', () => {
    const menu = $('#workspace-menu');
    menu.hidden = !menu.hidden;
    $('#workspace-switch').setAttribute('aria-expanded', String(!menu.hidden));
  });

  document.addEventListener('click', event => {
    if (!event.target.closest('.workspace-area')) closeWorkspaceMenu();
  });

  $('#mobile-menu').addEventListener('click', () => {
    const open = $('#sidebar').classList.toggle('open');
    $('#mobile-menu').setAttribute('aria-expanded', String(open));
  });

  $('#help-button').addEventListener('click', showHelp);

  $('#import-file').addEventListener('change', event => {
    importData(event.target.files?.[0]);
    event.target.value = '';
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeModal();
      closeWorkspaceMenu();
      $('#sidebar').classList.remove('open');
      $('#mobile-menu').setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('submit', event => {
    const form = event.target;
    event.preventDefault();

    if (form.id === 'meeting-form') {
      const id = $('#meeting-id').value;
      const existing = state.meetings.find(m => m.id === id);

      const record = {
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

      if (existing) Object.assign(existing, record);
      else state.meetings.unshift(record);

      save();
      closeModal();
      showPage('meetings');
      notify(existing ? 'Meeting updated.' : 'Meeting saved.');
    }

    else if (form.id === 'decision-form') {
      const id = $('#record-id').value;
      const existing = state.decisions.find(d => d.id === id);

      const record = {
        id: id || makeId('D'),
        title: $('#decision-title').value.trim(),
        meeting: $('#decision-meeting').value,
        owner: $('#decision-owner').value.trim(),
        review: $('#decision-review').value,
        status: $('#decision-status').value,
        rationale: $('#decision-rationale').value.trim()
      };

      if (!record.title) {
        notify('Decision text is required.');
        return;
      }

      if (existing) Object.assign(existing, record);
      else state.decisions.unshift(record);

      save();
      closeModal();
      showPage('decisions');
      notify(existing ? 'Decision updated.' : 'Decision saved.');
    }

    else if (form.id === 'commitment-form') {
      const id = $('#record-id').value;
      const existing = state.actions.find(a => a.id === id);

      const record = {
        id: id || makeId('A'),
        task: $('#action-task').value.trim(),
        owner: $('#action-owner').value.trim(),
        due: $('#action-due').value,
        priority: $('#action-priority').value,
        status: $('#action-status').value,
        meeting: $('#action-meeting').value,
        depends: $('#action-depends').value.trim()
      };

      if (!record.task) {
        notify('Commitment description is required.');
        return;
      }

      if (existing) Object.assign(existing, record);
      else state.actions.unshift(record);

      save();
      closeModal();
      showPage('commitments');
      notify(existing ? 'Commitment updated.' : 'Commitment saved.');
    }

    else if (form.id === 'dependency-form') {
      const id = $('#record-id').value;
      const existing = state.deps.find(d => d.id === id);

      const record = {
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

      if (existing) Object.assign(existing, record);
      else state.deps.unshift(record);

      save();
      closeModal();
      showPage('dependencies');
      notify(existing ? 'Dependency updated.' : 'Dependency saved.');
    }

    else if (form.id === 'rename-form') {
      const name = $('#workspace-name-input').value.trim();

      if (!name) {
        notify('Enter a workspace name.');
        return;
      }

      state.workspaceName = name.slice(0, 60);
      save();
      closeModal();
      showPage(currentPage);
      notify('Workspace renamed.');
    }
  });

  document.addEventListener('change', event => {
    if (event.target.matches('[data-action-status]')) {
      const item = state.actions.find(a => a.id === event.target.dataset.actionStatus);

      if (item) {
        item.status = event.target.value;
        save();
        showPage('commitments');
        notify('Commitment status updated.');
      }
    }

    if (event.target.id === 'commit-filter') refreshCommitments();
  });

  document.addEventListener('input', event => {
    if (event.target.id === 'meeting-search') refreshMeetings(event.target.value);
    if (event.target.id === 'decision-search') refreshDecisions(event.target.value);
    if (event.target.id === 'commit-search') refreshCommitments();
  });

  updateWorkspaceLabels();
  updateNavCounts();
  showPage('overview');
})();

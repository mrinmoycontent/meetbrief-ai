/* MeetBrief AI v2 — browser-only product demonstration. No recording or transcription features. */
(() => {
  'use strict';
  const STORAGE_KEY = 'meetbrief-ai-workspace-v2';
  const SAMPLE = {
    meetings: [
      {id:'MB-2084',title:'Q4 Launch Readiness',date:'21 Dec 2026',team:'Product & Marketing',attendees:6,notes:'The launch checklist is nearly complete. Legal review is still open. The team agreed to hold the release until the revised onboarding copy is approved. Priya will confirm the final date with Legal.',status:'In progress'},
      {id:'MB-2083',title:'Client Renewal Review',date:'18 Dec 2026',team:'Customer Success',attendees:4,notes:'Renewal proposal needs updated usage figures. Finance will validate the revised discount before the customer discussion next week.',status:'Reviewed'},
      {id:'MB-2082',title:'Product Operations Weekly',date:'17 Dec 2026',team:'Product',attendees:7,notes:'Support handover remains dependent on the new escalation guide. The team agreed to review the first week of ticket data before changing the process.',status:'Reviewed'},
      {id:'MB-2081',title:'Regional Sales Planning',date:'15 Dec 2026',team:'Sales',attendees:5,notes:'Territory changes were discussed. The updated coverage map needs regional manager approval before it can be shared.',status:'Reviewed'}
    ],
    decisions: [
      {id:'D-041',title:'Hold the Q4 launch until onboarding copy is approved',meeting:'Q4 Launch Readiness',owner:'Priya Nair',status:'Under review',review:'23 Dec 2026',rationale:'Avoid publishing inconsistent onboarding guidance.'},
      {id:'D-040',title:'Use the revised renewal discount only after Finance validation',meeting:'Client Renewal Review',owner:'Daniel Roy',status:'Approved',review:'22 Dec 2026',rationale:'Keep the customer proposal within the agreed margin.'},
      {id:'D-039',title:'Review one week of ticket data before changing support routing',meeting:'Product Operations Weekly',owner:'Maya Das',status:'Approved',review:'24 Dec 2026',rationale:'Base the routing change on an observed support pattern.'},
      {id:'D-038',title:'Regional coverage map requires manager approval',meeting:'Regional Sales Planning',owner:'',status:'Pending owner',review:'21 Dec 2026',rationale:'Approval is required before the new map is circulated.'}
    ],
    actions: [
      {id:'A-121',task:'Get Legal approval for onboarding copy',owner:'Priya Nair',due:'22 Dec 2026',priority:'High',status:'In progress',meeting:'Q4 Launch Readiness',depends:'Revised copy from Marketing'},
      {id:'A-120',task:'Validate renewal discount and margin',owner:'Daniel Roy',due:'22 Dec 2026',priority:'High',status:'Open',meeting:'Client Renewal Review',depends:'Updated usage figures'},
      {id:'A-119',task:'Prepare revised onboarding copy',owner:'Anika Sen',due:'21 Dec 2026',priority:'High',status:'Open',meeting:'Q4 Launch Readiness',depends:''},
      {id:'A-118',task:'Review first-week ticket data',owner:'Maya Das',due:'24 Dec 2026',priority:'Medium',status:'Open',meeting:'Product Operations Weekly',depends:'Support handover'},
      {id:'A-117',task:'Get regional coverage map approved',owner:'',due:'20 Dec 2026',priority:'Medium',status:'Blocked',meeting:'Regional Sales Planning',depends:'Regional manager approval'},
      {id:'A-116',task:'Share renewal proposal with customer',owner:'Daniel Roy',due:'26 Dec 2026',priority:'Medium',status:'Complete',meeting:'Client Renewal Review',depends:'Finance validation'}
    ],
    deps: [
      {id:'X-01',from:'Prepare revised onboarding copy',to:'Get Legal approval for onboarding copy',owner:'Anika Sen',status:'In progress'},
      {id:'X-02',from:'Updated usage figures',to:'Validate renewal discount and margin',owner:'Finance',status:'Open'},
      {id:'X-03',from:'Support handover',to:'Review first-week ticket data',owner:'Product Ops',status:'Blocked'}
    ],
    activity: []
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  const load = () => { try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); return saved && Array.isArray(saved.meetings) ? {...clone(SAMPLE),...saved} : clone(SAMPLE); } catch { return clone(SAMPLE); } };
  let state = load();
  let currentPage = 'overview';
  let toastTimer;
  const $ = (selector, root=document) => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); updateNavCounts(); } catch { notify('Could not save changes in this browser.'); } };
  const notify = message => { const box = $('#toast'); box.textContent = message; box.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => box.classList.remove('show'), 2500); };
  const currentDate = () => new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  const pages = {overview:'Overview',meetings:'Meetings','new-meeting':'New meeting',decisions:'Decision ledger',commitments:'Commitments',risks:'Risk radar',dependencies:'Dependencies',effectiveness:'Effectiveness'};
  const formatDate = value => { if (!value) return ''; const d = new Date(value+'T00:00:00'); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}); };
  const parseDate = value => { if (!value) return null; const d = new Date(value); return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(),d.getMonth(),d.getDate()); };
  const isOverdue = item => item.status !== 'Complete' && item.due && parseDate(item.due) && parseDate(item.due) < new Date(new Date().toDateString());
  const tag = value => { const key = String(value||'').toLowerCase(); let cls = 'neutral'; if (['approved','complete','reviewed'].includes(key)) cls='done'; else if (['under review','in progress','open'].includes(key)) cls='open'; else if (['pending owner','blocked','overdue'].includes(key)) cls='blocked'; else if (['pending','at risk'].includes(key)) cls='review'; return `<span class="status ${cls}">${esc(value||'Not set')}</span>`; };
  const header = (eyebrow,title,desc,actions='') => `<div class="page-head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1 class="page-title">${esc(title)}</h1><p class="page-desc">${esc(desc)}</p></div><div class="head-actions">${actions}</div></div>`;
  const button = (text, action, primary=false) => `<button class="btn ${primary?'btn-primary':''}" data-action="${esc(action)}">${text}</button>`;
  const panelHead = (title, action='') => `<div class="panel-heading"><h3>${title}</h3>${action}</div>`;
  const countOpen = () => state.actions.filter(a=>a.status!=='Complete').length;
  const countOverdue = () => state.actions.filter(isOverdue).length;
  const countOwnerMissing = () => state.actions.filter(a=>!a.owner.trim() && a.status!=='Complete').length;
  const countDecisionMissing = () => state.decisions.filter(d=>!d.owner.trim() || !d.review).length;
  const recentMeetings = () => state.meetings.slice(0,4);

  function overview(){
    const actions=state.actions, complete=actions.filter(a=>a.status==='Complete').length, follow=actions.length?Math.round(complete/actions.length*100):0;
    const meetingRows=recentMeetings().map(m=>`<div class="meeting-line"><div class="meeting-date"><strong>${esc((m.date||'').split(' ')[0]||'—')}</strong><small>${esc((m.date||'').split(' ')[1]||'')}</small></div><div class="meeting-line-main"><strong>${esc(m.title)}</strong><small>${esc(m.team)} · ${m.attendees} attendees</small></div>${tag(m.status)}<button class="table-action" data-open-meeting="${esc(m.id)}">Open</button></div>`).join('');
    const work=actions.filter(a=>a.status!=='Complete').slice(0,4).map(a=>`<div class="commit-row"><span class="commit-check"></span><div class="commit-main"><strong>${esc(a.task)}</strong><small>${esc(a.owner||'Owner not assigned')} · Due ${esc(a.due)}</small></div>${tag(isOverdue(a)?'Overdue':a.status)}</div>`).join('');
    const risks=[]; if(countOverdue()) risks.push(`<div class="risk-box"><strong>${countOverdue()} overdue commitment${countOverdue()===1?'':'s'}</strong><p>Review the owner and revised due date before the next check-in.</p></div>`); if(countOwnerMissing()) risks.push(`<div class="risk-box"><strong>${countOwnerMissing()} commitment${countOwnerMissing()===1?'':'s'} without an owner</strong><p>Unassigned work is difficult to follow through. Confirm accountable owners.</p></div>`); if(countDecisionMissing()) risks.push(`<div class="risk-box"><strong>${countDecisionMissing()} decision record${countDecisionMissing()===1?'':'s'} need attention</strong><p>Add an owner or a review date to keep the decision traceable.</p></div>`);
    return `${header('WORKSPACE','Execution overview','A working view of decisions made, commitments due and issues that could slow delivery.',button('＋ Add meeting','new-meeting',true))}
      <div class="grid kpi-grid">
        <section class="card kpi-card"><div class="kpi-top"><span>Meetings logged</span><span class="kpi-icon">▤</span></div><div class="kpi-value">${state.meetings.length}</div><div class="kpi-note">Records in this workspace</div></section>
        <section class="card kpi-card"><div class="kpi-top"><span>Open commitments</span><span class="kpi-icon">☷</span></div><div class="kpi-value">${countOpen()}</div><div class="kpi-note">${complete} marked complete</div></section>
        <section class="card kpi-card"><div class="kpi-top"><span>Overdue</span><span class="kpi-icon">◷</span></div><div class="kpi-value">${countOverdue()}</div><div class="kpi-note">Requires owner follow-up</div></section>
        <section class="card kpi-card"><div class="kpi-top"><span>Decisions to review</span><span class="kpi-icon">◇</span></div><div class="kpi-value">${state.decisions.filter(d=>d.status!=='Approved').length}</div><div class="kpi-note">Awaiting approval or clarification</div></section>
      </div>
      <div class="grid dashboard-grid">
        <section class="card panel">${panelHead('Recent meetings',`<button class="text-link" data-go="meetings">View all →</button>`)}<div class="meeting-list">${meetingRows||'<div class="empty-state">No meetings have been added.</div>'}</div></section>
        <section class="card panel">${panelHead('Commitments needing attention',`<button class="text-link" data-go="commitments">Open tracker →</button>`)}<div class="commit-list">${work||'<div class="empty-state">No open commitments.</div>'}</div></section>
      </div>
      <div class="split-panels">
        <section class="card panel">${panelHead('Follow-through',`<span class="panel-subtitle">Completed commitments</span>`)}<div class="mini-stat"><strong>${follow}%</strong><span>${complete} of ${actions.length} commitments completed</span></div><div class="progress-track"><div class="progress-fill" style="width:${follow}%"></div></div><div class="progress-meta"><span>Completion rate</span><b>${follow}%</b></div></section>
        <section class="card panel">${panelHead('Items to review',`<button class="text-link" data-go="risks">Open risk radar →</button>`)}${risks.join('')||'<div class="empty-state">No immediate gaps detected in the sample records.</div>'}</section>
      </div>`;
  }

  function meetings(){
    const rows=state.meetings.map(m=>`<tr><td><strong>${esc(m.title)}</strong><div class="muted-cell">${esc(m.id)} · ${esc(m.team)}</div></td><td>${esc(m.date)}</td><td>${m.attendees}</td><td>${tag(m.status)}</td><td><button class="table-action" data-open-meeting="${esc(m.id)}">View notes</button></td></tr>`).join('');
    return `${header('WORKSPACE RECORDS','Meetings','Store meeting context and written notes. Add decisions and follow-up commitments after each discussion.',button('＋ Add meeting','new-meeting',true))}<section class="card panel"><div class="toolbar"><input id="meeting-search" placeholder="Search meeting title or team" aria-label="Search meetings"><span class="panel-subtitle">${state.meetings.length} records</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Meeting</th><th>Date</th><th>Attendees</th><th>Status</th><th></th></tr></thead><tbody id="meeting-rows">${rows||'<tr><td colspan="5"><div class="empty-state">No meetings saved yet.</div></td></tr>'}</tbody></table></div></section><div class="notice">Meeting notes are stored in this browser in the demo. There is no audio capture, recording upload, transcription or speaker identification.</div>`;
  }

  function newMeeting(){
    return `${header('ADD A RECORD','New meeting','Add meeting details and paste written notes or discussion points. No recording is required.')}
      <div class="form-layout"><section class="card form-card"><h3>Meeting details</h3><form id="meeting-form"><div class="field"><label for="meeting-title">Meeting title</label><input id="meeting-title" required maxlength="100" placeholder="e.g. Weekly operations review"></div><div class="form-row"><div class="field"><label for="meeting-date">Date</label><input id="meeting-date" type="date" value="2026-12-21" required></div><div class="field"><label for="meeting-team">Team / department</label><input id="meeting-team" maxlength="70" placeholder="e.g. Product & Operations"></div></div><div class="field"><label for="meeting-attendees">Attendees</label><input id="meeting-attendees" placeholder="Names or team names"></div><div class="field"><label for="meeting-notes">Meeting notes</label><textarea id="meeting-notes" rows="8" placeholder="Paste notes, discussion points, decisions raised and follow-up context…"></textarea><span class="field-help">Use written notes or text prepared elsewhere. This demo stores the text; it does not automatically analyse it.</span></div><div class="form-actions"><button class="btn btn-primary" type="submit">Save meeting</button><button class="btn" type="button" data-go="meetings">Cancel</button></div></form></section>
      <aside class="card side-info"><h3>After you save</h3><p>Use this record as the source for a clear decision and execution trail.</p><ul><li>Record the decision and its rationale.</li><li>Assign an owner and review date.</li><li>Turn agreed next steps into commitments.</li><li>Link work that depends on another task.</li></ul><div class="notice">Prototype limitation: live AI analysis, user accounts and shared cloud storage are not connected yet.</div></aside></div>`;
  }

  function decisionRows(){return state.decisions.map(d=>`<div class="decision-card"><div class="decision-title">${esc(d.title)}</div><div class="decision-meta">${esc(d.id)} · ${esc(d.meeting)}</div><div class="decision-foot"><span>Owner: <b>${esc(d.owner||'Not assigned')}</b></span><span>Review: <b>${esc(d.review||'Not set')}</b></span><span>${tag(d.status)}</span></div>${d.rationale?`<div class="decision-meta">Rationale: ${esc(d.rationale)}</div>`:''}</div>`).join('');}
  function decisions(){return `${header('DECISION MEMORY','Decision ledger','Keep a searchable record of what was decided, why it was decided and when it should be reviewed.',button('＋ Record decision','add-decision',true))}<section class="card"><div class="panel" style="padding-bottom:8px">${panelHead('Recorded decisions',`<span class="panel-subtitle">${state.decisions.length} entries</span>`)}</div><div id="decision-list">${decisionRows()||'<div class="empty-state">No decisions have been recorded.</div>'}</div></section><div class="notice">The ledger is a manual record in this prototype. Decision history and multi-user approvals are not yet connected.</div>`;}

  function commitments(){
    const rows=state.actions.map(a=>`<tr><td><strong>${esc(a.task)}</strong><div class="muted-cell">${esc(a.id)} · ${esc(a.meeting)}</div></td><td>${esc(a.owner||'Not assigned')}</td><td>${esc(a.due||'Not set')}${isOverdue(a)?'<div class="muted-cell" style="color:#a54c4c">Overdue</div>':''}</td><td>${tag(a.priority)}</td><td><select class="status-select" data-action-status="${esc(a.id)}" aria-label="Update status for ${esc(a.task)}"><option ${a.status==='Open'?'selected':''}>Open</option><option ${a.status==='In progress'?'selected':''}>In progress</option><option ${a.status==='Blocked'?'selected':''}>Blocked</option><option ${a.status==='Complete'?'selected':''}>Complete</option></select></td></tr>`).join('');
    return `${header('EXECUTION TRACKING','Commitments','Track each agreed action with a named owner, a due date and a visible status.',button('＋ Add commitment','add-commitment',true))}<section class="card panel"><div class="toolbar"><input id="commit-search" placeholder="Search task or owner"><select id="commit-filter"><option value="all">All statuses</option><option>Open</option><option>In progress</option><option>Blocked</option><option>Complete</option></select><span class="panel-subtitle">${countOpen()} open · ${countOverdue()} overdue</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Commitment</th><th>Owner</th><th>Due date</th><th>Priority</th><th>Status</th></tr></thead><tbody id="commitment-rows">${rows||'<tr><td colspan="5"><div class="empty-state">No commitments yet.</div></td></tr>'}</tbody></table></div></section><div class="notice">Status changes are saved locally in this browser. In a production version, these records need authenticated team access and server-side storage.</div>`;
  }

  function risks(){
    const items=[];
    state.actions.forEach(a=>{if(a.status==='Complete')return;if(!a.owner)items.push({level:'High',title:`No owner assigned: ${a.task}`,detail:`${a.id} · ${a.meeting}. Assign one accountable person.`});if(isOverdue(a))items.push({level:'High',title:`Past due: ${a.task}`,detail:`Due ${a.due}. Confirm the reason and revised commitment.`});if(a.status==='Blocked')items.push({level:'Medium',title:`Blocked commitment: ${a.task}`,detail:`Dependency: ${a.depends||'Not documented'}. Resolve the blocker or revise the plan.`});});
    state.decisions.forEach(d=>{if(!d.owner)items.push({level:'Medium',title:`Decision has no owner: ${d.title}`,detail:`${d.id} · ${d.meeting}. Add an owner to keep the review moving.`});if(!d.review)items.push({level:'Low',title:`Decision review date missing: ${d.title}`,detail:`${d.id}. Set a date to revisit the decision.`});});
    return `${header('EARLY WARNING','Risk radar','Surface gaps that could stop an agreed decision or commitment from moving forward.')}
      <div class="grid kpi-grid"><section class="card kpi-card"><div class="kpi-top">High priority</div><div class="kpi-value">${items.filter(x=>x.level==='High').length}</div><div class="kpi-note">Overdue or unassigned work</div></section><section class="card kpi-card"><div class="kpi-top">Medium priority</div><div class="kpi-value">${items.filter(x=>x.level==='Medium').length}</div><div class="kpi-note">Blocked or unclear accountability</div></section><section class="card kpi-card"><div class="kpi-top">Low priority</div><div class="kpi-value">${items.filter(x=>x.level==='Low').length}</div><div class="kpi-note">Missing review details</div></section><section class="card kpi-card"><div class="kpi-top">Total flags</div><div class="kpi-value">${items.length}</div><div class="kpi-note">Calculated from demo records</div></section></div>
      <section class="card panel">${panelHead('Items requiring attention',`<span class="panel-subtitle">Rule-based checks on current records</span>`)}<div class="risk-list">${items.map(i=>`<div class="risk-item"><span class="risk-bar ${i.level==='High'?'high':i.level==='Low'?'low':''}"></span><div><strong>${esc(i.title)}</strong><p>${esc(i.detail)}</p></div>${tag(i.level)}</div>`).join('')||'<div class="empty-state">No current flags. Check again as records change.</div>'}</div></section><div class="notice">These flags are generated by simple rules in the demo, not by an AI model. They are prompts for review, not predictions.</div>`;
  }

  function dependencies(){
    const list=state.deps.map(d=>`<div class="dependency-flow"><div class="dependency-node"><small>DEPENDENCY</small><strong>${esc(d.from)}</strong></div><div class="dependency-arrow">→</div><div class="dependency-node"><small>BLOCKED / LINKED WORK</small><strong>${esc(d.to)}</strong><small style="margin-top:5px">Owner: ${esc(d.owner||'Not assigned')} · ${esc(d.status)}</small></div></div>`).join('');
    return `${header('WORK THAT CONNECTS','Dependencies','Make upstream requirements visible so teams can see what must happen before another task can move.',button('＋ Add dependency','add-dependency',true))}<section class="card panel">${panelHead('Dependency map',`<span class="panel-subtitle">${state.deps.length} links</span>`)}${list||'<div class="empty-state">No dependencies have been added.</div>'}</section><div class="notice">Dependencies are manually recorded in this prototype. Automatic project-plan synchronisation is not connected.</div>`;
  }

  function effectiveness(){
    const totalD=state.decisions.length, withOwner=state.decisions.filter(d=>d.owner).length, withReview=state.decisions.filter(d=>d.review).length, done=state.actions.filter(a=>a.status==='Complete').length, total=state.actions.length, ownerRate=total?Math.round(state.actions.filter(a=>a.owner).length/total*100):0, completion=total?Math.round(done/total*100):0, trace=totalD?Math.round((withOwner+withReview)/(2*totalD)*100):0, score=Math.round((completion+ownerRate+trace)/3);
    return `${header('MEETING OUTCOMES','Effectiveness','A transparent view of whether discussions are producing owned decisions and completed work.',`${button('Export workspace','export')} ${button('Print report','print')}`)}
      <section class="card panel"><div class="score-layout"><div><div class="eyebrow" style="text-align:center">WORKSPACE FOLLOW-THROUGH INDEX</div><div class="score-circle"><div><strong>${score}</strong><small>OUT OF 100</small></div></div><p class="panel-subtitle" style="text-align:center">Illustrative score from current records</p></div><div><div class="metric-line"><span>Commitments completed</span><strong>${completion}%</strong></div><div class="metric-line"><span>Commitments with an owner</span><strong>${ownerRate}%</strong></div><div class="metric-line"><span>Decision traceability<br><small class="panel-subtitle">Owner and review date recorded</small></span><strong>${trace}%</strong></div><div class="notice">Calculation: average of completion rate, commitment owner coverage and decision traceability. This is a demo metric, not an industry benchmark.</div></div></div></section>
      <div class="split-panels"><section class="card panel">${panelHead('Decision quality')}<div class="metric-line"><span>Decisions recorded</span><strong>${totalD}</strong></div><div class="metric-line"><span>With an accountable owner</span><strong>${withOwner} / ${totalD}</strong></div><div class="metric-line"><span>With a review date</span><strong>${withReview} / ${totalD}</strong></div></section><section class="card panel">${panelHead('Execution quality')}<div class="metric-line"><span>Total commitments</span><strong>${total}</strong></div><div class="metric-line"><span>Completed</span><strong>${done}</strong></div><div class="metric-line"><span>Overdue</span><strong>${countOverdue()}</strong></div></section></div>`;
  }

  function showPage(page){currentPage=pages[page]?page:'overview';$('#breadcrumb-page').textContent=pages[currentPage];$('#sidebar').classList.remove('open');document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.page===currentPage));$('#page-content').innerHTML=({overview,meetings,'new-meeting':newMeeting,decisions,commitments,risks,dependencies,effectiveness})[currentPage]();window.scrollTo({top:0,behavior:'smooth'});}
  function updateNavCounts(){$('#meeting-nav-count').textContent=state.meetings.length;$('#action-nav-count').textContent=countOpen();}
  function closeModal(){$('#modal-root').innerHTML='';}
  function openModal(title,form){$('#modal-root').innerHTML=`<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${esc(title)}</h3><button class="modal-close" data-action="close-modal" aria-label="Close">×</button></div>${form}</section></div>`;}
  function decisionModal(){openModal('Record a decision',`<form id="decision-form"><div class="field"><label for="decision-title">Decision</label><textarea id="decision-title" required rows="3" placeholder="What was agreed?"></textarea></div><div class="field"><label for="decision-meeting">Related meeting</label><select id="decision-meeting">${state.meetings.map(m=>`<option>${esc(m.title)}</option>`).join('')}</select></div><div class="form-row"><div class="field"><label for="decision-owner">Owner</label><input id="decision-owner" placeholder="Name"></div><div class="field"><label for="decision-review">Review date</label><input id="decision-review" type="date"></div></div><div class="field"><label for="decision-status">Status</label><select id="decision-status"><option>Under review</option><option>Approved</option><option>Pending owner</option></select></div><div class="field"><label for="decision-rationale">Rationale</label><textarea id="decision-rationale" rows="2" placeholder="Why was this decision made?"></textarea></div><div class="form-actions"><button class="btn btn-primary" type="submit">Save decision</button><button class="btn" type="button" data-action="close-modal">Cancel</button></div></form>`);}
  function commitmentModal(){openModal('Add a commitment',`<form id="commitment-form"><div class="field"><label for="action-task">Commitment</label><input id="action-task" required placeholder="What needs to happen?"></div><div class="form-row"><div class="field"><label for="action-owner">Owner</label><input id="action-owner" placeholder="Name or team"></div><div class="field"><label for="action-due">Due date</label><input id="action-due" type="date"></div></div><div class="form-row"><div class="field"><label for="action-priority">Priority</label><select id="action-priority"><option>Medium</option><option>High</option><option>Low</option></select></div><div class="field"><label for="action-meeting">Related meeting</label><select id="action-meeting">${state.meetings.map(m=>`<option>${esc(m.title)}</option>`).join('')}</select></div></div><div class="field"><label for="action-depends">Depends on (optional)</label><input id="action-depends" placeholder="Upstream task or approval"></div><div class="form-actions"><button class="btn btn-primary" type="submit">Save commitment</button><button class="btn" type="button" data-action="close-modal">Cancel</button></div></form>`);}
  function dependencyModal(){openModal('Add a dependency',`<form id="dependency-form"><div class="field"><label for="dep-from">Work that must happen first</label><input id="dep-from" required placeholder="e.g. Finance validation"></div><div class="field"><label for="dep-to">Work that depends on it</label><input id="dep-to" required placeholder="e.g. Send customer proposal"></div><div class="form-row"><div class="field"><label for="dep-owner">Owner / team</label><input id="dep-owner" placeholder="Name or team"></div><div class="field"><label for="dep-status">Status</label><select id="dep-status"><option>Open</option><option>In progress</option><option>Blocked</option></select></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Save dependency</button><button class="btn" type="button" data-action="close-modal">Cancel</button></div></form>`);}
  function viewMeeting(id){const m=state.meetings.find(x=>x.id===id);if(!m)return;openModal(m.title,`<div class="metric-line"><span>Meeting ID</span><strong>${esc(m.id)}</strong></div><div class="metric-line"><span>Date</span><strong>${esc(m.date)}</strong></div><div class="metric-line"><span>Team</span><strong>${esc(m.team||'Not set')}</strong></div><div class="metric-line"><span>Attendees</span><strong>${esc(m.attendees)}</strong></div><h4 style="font-size:10px;margin:18px 0 6px">Meeting notes</h4><div style="font-size:10px;line-height:1.7;color:#657383;white-space:pre-wrap">${esc(m.notes||'No notes added.')}</div><div class="form-actions" style="margin-top:18px"><button class="btn btn-primary" data-action="close-modal">Close</button><button class="btn" data-action="go-decisions">Record a decision</button></div>`);}
  function download(name,content,type='text/plain;charset=utf-8'){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);}
  function exportReport(){const report={generatedAt:new Date().toISOString(),workspace:'Northstar Studio',meetings:state.meetings,decisions:state.decisions,commitments:state.actions,dependencies:state.deps};download('MeetBrief_Workspace_Export.json',JSON.stringify(report,null,2),'application/json');notify('Workspace export downloaded.');}

  document.addEventListener('click',event=>{
    const nav=event.target.closest('[data-page]');if(nav){showPage(nav.dataset.page);return;}
    const go=event.target.closest('[data-go]');if(go){showPage(go.dataset.go);return;}
    const open=event.target.closest('[data-open-meeting]');if(open){viewMeeting(open.dataset.openMeeting);return;}
    const action=event.target.closest('[data-action]');if(action){const a=action.dataset.action;
      if(a==='new-meeting')showPage('new-meeting');
      else if(a==='add-decision')decisionModal();
      else if(a==='add-commitment')commitmentModal();
      else if(a==='add-dependency')dependencyModal();
      else if(a==='close-modal')closeModal();
      else if(a==='backdrop-close'&&event.target===action)closeModal();
      else if(a==='go-decisions'){closeModal();showPage('decisions');}
      else if(a==='export')exportReport();
      else if(a==='print')window.print();
      return;
    }
  });
  $('#mobile-menu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
  $('#help-button').addEventListener('click',()=>notify('Demo only: sample records and browser-local storage. No live AI service is connected.'));
  $('#page-content').addEventListener('submit',event=>{
    const form=event.target;event.preventDefault();
    if(form.id==='meeting-form'){
      const title=$('#meeting-title').value.trim();if(!title)return;
      const meeting={id:`MB-${2085+state.meetings.length}`,title,date:formatDate($('#meeting-date').value),team:$('#meeting-team').value.trim(),attendees:$('#meeting-attendees').value.trim()||'Not listed',notes:$('#meeting-notes').value.trim(),status:'In progress'};
      state.meetings.unshift(meeting);state.activity.unshift({type:'Meeting added',text:title,at:new Date().toISOString()});save();notify('Meeting saved in this browser.');showPage('meetings');
    }
  });
  $('#modal-root').addEventListener('submit',event=>{
    const form=event.target;event.preventDefault();
    if(form.id==='decision-form'){
      state.decisions.unshift({id:`D-${String(42+state.decisions.length).padStart(3,'0')}`,title:$('#decision-title').value.trim(),meeting:$('#decision-meeting').value,owner:$('#decision-owner').value.trim(),review:formatDate($('#decision-review').value),status:$('#decision-status').value,rationale:$('#decision-rationale').value.trim()});save();closeModal();showPage('decisions');notify('Decision saved.');
    } else if(form.id==='commitment-form'){
      const due=$('#action-due').value;state.actions.unshift({id:`A-${122+state.actions.length}`,task:$('#action-task').value.trim(),owner:$('#action-owner').value.trim(),due:formatDate(due),priority:$('#action-priority').value,status:'Open',meeting:$('#action-meeting').value,depends:$('#action-depends').value.trim()});save();closeModal();showPage('commitments');notify('Commitment saved.');
    } else if(form.id==='dependency-form'){
      state.deps.unshift({id:`X-${String(state.deps.length+4).padStart(2,'0')}`,from:$('#dep-from').value.trim(),to:$('#dep-to').value.trim(),owner:$('#dep-owner').value.trim(),status:$('#dep-status').value});save();closeModal();showPage('dependencies');notify('Dependency saved.');
    }
  });
  $('#page-content').addEventListener('change',event=>{
    if(event.target.id==='commit-filter')filterCommitments();
    if(event.target.matches('[data-action-status]')){const item=state.actions.find(a=>a.id===event.target.dataset.actionStatus);if(item){item.status=event.target.value;save();showPage('commitments');notify('Commitment status updated.');}}
  });
  $('#page-content').addEventListener('input',event=>{
    if(event.target.id==='meeting-search'){const q=event.target.value.toLowerCase();const rows=$('#meeting-rows');const filtered=state.meetings.filter(m=>(m.title+' '+m.team+' '+m.id).toLowerCase().includes(q));rows.innerHTML=filtered.map(m=>`<tr><td><strong>${esc(m.title)}</strong><div class="muted-cell">${esc(m.id)} · ${esc(m.team)}</div></td><td>${esc(m.date)}</td><td>${m.attendees}</td><td>${tag(m.status)}</td><td><button class="table-action" data-open-meeting="${esc(m.id)}">View notes</button></td></tr>`).join('')||'<tr><td colspan="5"><div class="empty-state">No matching meetings.</div></td></tr>';}
    if(event.target.id==='commit-search'||event.target.id==='commit-filter'){filterCommitments();}
  });
  function filterCommitments(){const q=($('#commit-search')?.value||'').toLowerCase(),status=$('#commit-filter')?.value||'all';const list=state.actions.filter(a=>(a.task+' '+a.owner+' '+a.meeting).toLowerCase().includes(q)&&(status==='all'||a.status===status));const tbody=$('#commitment-rows');if(tbody)tbody.innerHTML=list.map(a=>`<tr><td><strong>${esc(a.task)}</strong><div class="muted-cell">${esc(a.id)} · ${esc(a.meeting)}</div></td><td>${esc(a.owner||'Not assigned')}</td><td>${esc(a.due||'Not set')}${isOverdue(a)?'<div class="muted-cell" style="color:#a54c4c">Overdue</div>':''}</td><td>${tag(a.priority)}</td><td><select class="status-select" data-action-status="${esc(a.id)}"><option ${a.status==='Open'?'selected':''}>Open</option><option ${a.status==='In progress'?'selected':''}>In progress</option><option ${a.status==='Blocked'?'selected':''}>Blocked</option><option ${a.status==='Complete'?'selected':''}>Complete</option></select></td></tr>`).join('')||'<tr><td colspan="5"><div class="empty-state">No matching commitments.</div></td></tr>';}
  updateNavCounts();showPage('overview');
})();

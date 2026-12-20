import { STORAGE_KEY, STATUSES, PRIORITIES, TYPES, MEMBERS, load, save, createIssue, updateIssue, addComment, createProject, createMilestone, filterIssues } from './model.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#editor');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = name => name === 'Unassigned' ? '–' : name.split(' ').map(n => n[0]).join('').slice(0, 2);
const stamp = value => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const date = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date';
const options = (values, current, all) => `${all ? `<option value="">${esc(all)}</option>` : ''}${values.map(v => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;
const icon = name => ({ board: '▦', list: '☷', roadmap: '◷', activity: '↗' }[name]);
let data, projectId, view = 'board', filters = {}, lastFocus;
try {
  data = load(localStorage);
  if (!localStorage.getItem(STORAGE_KEY)) data = save(localStorage, data, 0);
  projectId = data.projects[0].id;
  render();
} catch (error) {
  app.innerHTML = `<main class="fatal"><div class="brand">blueford<span>●</span></div><h1>Your workspace needs attention</h1><p>Browser storage is unavailable, full, or contains data this version cannot read. Your existing data has not been replaced.</p><p>${esc(error.message)}</p><p>Enable site storage or export the saved data before clearing it in your browser settings.</p><button id="recover">Download saved data</button><button id="reload">Try again</button></main>`;
  document.querySelector('#reload').onclick = () => location.reload();
  document.querySelector('#recover').onclick = () => { try { download(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { toast('Browser storage cannot be accessed.'); } };
}
function toast(message) { const node = document.querySelector('#toast'); node.textContent = message; node.classList.add('visible'); clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove('visible'), 5000); }
function commit(action) {
  const draft = structuredClone(data);
  const result = action(draft);
  data = save(localStorage, draft, data.revision);
  return result;
}
function download(content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'blueford-workspace.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function render() {
  const p = data.projects.find(p => p.id === projectId);
  const all = data.issues.filter(i => i.projectId === projectId);
  const issues = filterIssues(data, projectId, filters);
  const complete = all.filter(i => i.status === 'Done').length;
  app.innerHTML = `<aside class="sidebar">
    <a class="brand" href="/" aria-label="Blueford home"><img src="/favicon.svg" alt="">blueford<span>●</span></a>
    <div class="workspace"><div class="workspace-icon">B</div><div>Personal workspace<small>Local edition <span class="online">●</span></small></div></div>
    <div class="nav-label">WORKSPACE</div>
    <nav aria-label="Workspace views">${['board', 'list', 'roadmap', 'activity'].map(v => `<button class="nav-item ${view === v ? 'active' : ''}" data-view="${v}" ${view === v ? 'aria-current="page"' : ''}><span>${icon(v)}</span>${({ board: 'Issue board', list: 'All issues', roadmap: 'Roadmap', activity: 'Activity' })[v]}${v === 'list' ? `<b>${all.length}</b>` : ''}</button>`).join('')}</nav>
    <div class="nav-label projects-label">PROJECTS<button class="icon-button" data-action="project" aria-label="Create project">+</button></div>
    <nav aria-label="Projects">${data.projects.map((x, n) => `<button class="project-item ${x.id === projectId ? 'selected' : ''}" data-project="${esc(x.id)}" ${x.id === projectId ? 'aria-current="true"' : ''}><span class="project-dot dot-${n % 3}"></span>${esc(x.name)}</button>`).join('')}</nav>
    <div class="sidebar-bottom"><div class="local-note"><span>◉</span><strong>A space of your own</strong><p>Saved in this browser.<br>Single-user, no cloud sync.</p><button data-action="export">Export workspace ↗</button></div><div class="profile"><span class="avatar">Y</span><div>You<small>Personal workspace</small></div><span class="version">v1.0</span></div></div>
  </aside>
  <main class="main"><header class="topbar"><div class="breadcrumb">Projects <span>/</span> <strong>${esc(p.name)}</strong></div><span class="storage-badge">● &nbsp; Saved on this device</span></header>
  <div class="content"><section class="project-heading"><div><div class="eyebrow"><span class="project-dot dot-0"></span> ${esc(p.key)} PROJECT</div><h1>${esc(p.name)}</h1><p>${esc(p.description || 'A new space to turn ideas into progress.')}</p></div><button class="primary" data-action="issue" aria-label="New issue"><span aria-hidden="true">+</span> New issue</button></section>
  <section class="stats" aria-label="Project summary"><div><span>Total issues</span><strong>${all.length}<small>Across this project</small></strong></div><div><span>In progress</span><strong>${all.filter(i => i.status === 'In progress').length}<small><span class="mini-dot purple"></span> Moving forward</small></strong></div><div><span>Completed</span><strong>${complete}<small><span class="mini-dot green"></span> Ready to celebrate</small></strong></div><div><span>Project progress</span><strong>${all.length ? Math.round(complete / all.length * 100) : 0}%<progress aria-label="Project completion" value="${complete}" max="${all.length || 1}"></progress></strong></div></section>
  <div class="view-bar"><div class="tabs" role="group" aria-label="Project view">${['board', 'list', 'roadmap', 'activity'].map(v => `<button data-view="${v}" class="${view === v ? 'tab-active' : ''}" aria-pressed="${view === v}">${icon(v)} <span>${v[0].toUpperCase() + v.slice(1)}</span></button>`).join('')}</div><span class="view-caption">${view === 'roadmap' ? 'Every milestone, a step forward' : view === 'activity' ? 'A little progress, every day' : `${issues.length} issues in view`}</span></div>
  ${['board', 'list'].includes(view) ? `<section class="filters" aria-label="Filter issues"><label class="search"><span>⌕</span><input id="search" aria-label="Search issues" placeholder="Search issues…" value="${esc(filters.query || '')}"></label>${[['status', STATUSES], ['priority', PRIORITIES], ['type', TYPES], ['assignee', MEMBERS]].map(([key, values]) => `<select aria-label="Filter by ${key}" data-filter="${key}">${options(values, filters[key], `All ${key === 'priority' ? 'priorities' : key === 'status' ? 'statuses' : key === 'assignee' ? 'assignees' : 'types'}`)}</select>`).join('')}<button class="clear" data-action="clear">Clear</button></section>` : ''}
  <section id="view-content" aria-label="${view} view">${view === 'board' ? board(issues) : view === 'list' ? list(issues) : view === 'roadmap' ? roadmap() : activity()}</section>
  <footer><span class="mini-dot green"></span> A calmer place to move work forward.<span>Blueford · Local edition</span></footer></div></main>`;
}
function key(issue) { return `${data.projects.find(p => p.id === issue.projectId).key}-${issue.number}`; }
function badge(issue) { return `<span class="priority priority-${issue.priority.toLowerCase()}">${({ Low: '↓', Medium: '＝', High: '↑', Urgent: '!' })[issue.priority]} ${issue.priority}</span>`; }
function board(issues) {
  return `<div class="board">${STATUSES.map((status, n) => { const group = issues.filter(i => i.status === status); return `<section class="column"><header><h2><span class="status-dot status-${n}"></span>${status}<span class="count">${group.length}</span></h2><button class="icon-button" data-new-status="${status}" aria-label="Add issue to ${status}">+</button></header><div class="cards">${group.map(i => `<article class="issue-card"><button class="card-open" data-issue="${esc(i.id)}"><span class="card-meta"><span>${esc(key(i))}</span><span class="type">${i.type === 'Bug' ? '◈' : i.type === 'Feature' ? '◇' : '☑'} ${i.type}</span></span><h3>${esc(i.title)}</h3><span class="card-description">${esc(i.description.slice(0, 82))}</span></button><div class="card-bottom">${badge(i)}<div>${i.comments.length ? `<span class="comment-count" aria-label="${i.comments.length} comments">☏ ${i.comments.length}</span>` : ''}<span class="avatar small" title="${esc(i.assignee)}">${initials(i.assignee)}</span></div></div><label class="move-label">Move to<select data-move="${esc(i.id)}" aria-label="Status for ${esc(key(i))}">${options(STATUSES, i.status)}</select></label></article>`).join('') || `<div class="empty-column">Room for your next idea</div>`}</div><button class="add-card" data-new-status="${status}">+ Add issue</button></section>`; }).join('')}</div>`;
}
function list(issues) {
  return issues.length ? `<div class="table-wrap"><table><thead><tr><th>Issue</th><th>Status</th><th>Priority</th><th>Type</th><th>Assignee</th></tr></thead><tbody>${issues.map(i => `<tr><td><button class="issue-link" data-issue="${esc(i.id)}"><small>${esc(key(i))}</small>${esc(i.title)}</button></td><td><select data-move="${esc(i.id)}" aria-label="Status for ${esc(key(i))}">${options(STATUSES, i.status)}</select></td><td>${badge(i)}</td><td>${i.type}</td><td><span class="assignee"><span class="avatar small">${initials(i.assignee)}</span>${esc(i.assignee)}</span></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state"><span>⌕</span><h2>No matching issues</h2><p>Try another search or clear your filters.</p><button data-action="clear">Clear filters</button></div>`;
}
function roadmap() {
  const milestones = data.milestones.filter(m => m.projectId === projectId).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  return `<div class="section-heading"><div><h2>The road ahead</h2><p>Bring related work together around a goal.</p></div><button data-action="milestone">+ New milestone</button></div><div class="milestones">${milestones.map(m => { const issues = data.issues.filter(i => i.milestoneId === m.id); const done = issues.filter(i => i.status === 'Done').length; return `<article class="milestone"><div class="milestone-icon">⚑</div><div class="milestone-body"><div class="milestone-heading"><h3>${esc(m.name)}</h3><span>${date(m.due)}</span></div><p>${esc(m.description)}</p><progress aria-label="${esc(m.name)} completion" value="${done}" max="${issues.length || 1}"></progress><div class="milestone-caption">${done} of ${issues.length} issues complete <span>${issues.length ? Math.round(done / issues.length * 100) : 0}%</span></div><div class="milestone-issues">${issues.map(i => `<button data-issue="${esc(i.id)}"><span class="status-dot status-${STATUSES.indexOf(i.status)}"></span><small>${esc(key(i))}</small>${esc(i.title)}</button>`).join('') || '<p>No issues yet. Assign a milestone when creating or editing an issue.</p>'}</div></div></article>`; }).join('') || '<div class="empty-state"><h2>A fresh roadmap</h2><p>Create your first milestone to start planning.</p></div>'}</div>`;
}
function activity() {
  const events = data.issues.filter(i => i.projectId === projectId).flatMap(i => [...i.activity.map(a => ({ ...a, issue: i })), ...i.comments.map(c => ({ ...c, text: `Comment: ${c.text}`, issue: i }))]).sort((a, b) => b.at.localeCompare(a.at));
  return `<div class="section-heading"><div><h2>Project activity</h2><p>A record of your updates and conversations.</p></div></div><div class="timeline">${events.map(e => `<article><span class="avatar">Y</span><div><button data-issue="${esc(e.issue.id)}">${esc(key(e.issue))} · ${esc(e.issue.title)}</button><p>${esc(e.text)}</p><small>You · ${stamp(e.at)}</small></div></article>`).join('') || '<p>No activity yet. Create an issue to get started.</p>'}</div>`;
}
function openModal(html) {
  lastFocus = document.activeElement;
  dialog.innerHTML = `<div class="dialog-top"><span class="eyebrow">BLUEFORD WORKSPACE</span><button type="button" class="icon-button" data-close aria-label="Close dialog">×</button></div>${html}`;
  dialog.showModal();
}
function closeModal() { dialog.close(); if (lastFocus?.isConnected) lastFocus.focus(); }
function field(label, name, values, value) { return `<label>${label}<select name="${name}">${options(values, value)}</select></label>`; }
function issueModal(issueId, status = 'Backlog') {
  const issue = issueId ? data.issues.find(i => i.id === issueId) : null;
  const values = issue || { title: '', description: '', status, priority: 'Medium', type: 'Task', assignee: 'Unassigned', milestoneId: '' };
  const milestones = data.milestones.filter(m => m.projectId === projectId);
  openModal(`<h2 id="dialog-title">${issue ? esc(key(issue)) : 'Create an issue'}</h2><p class="dialog-subtitle">${issue ? 'Make the next step clear.' : 'Good work starts with a clear next step.'}</p><form id="issue-form" data-id="${esc(issueId || '')}"><label>Title<input name="title" required maxlength="200" placeholder="What needs to happen?" value="${esc(values.title)}" autofocus></label><label>Description<textarea name="description" rows="3" maxlength="10000" placeholder="Add context, details, or acceptance criteria…">${esc(values.description)}</textarea></label><div class="field-grid">${field('Status', 'status', STATUSES, values.status)}${field('Priority', 'priority', PRIORITIES, values.priority)}${field('Type', 'type', TYPES, values.type)}${field('Assignee', 'assignee', MEMBERS, values.assignee)}<label class="full">Milestone<select name="milestoneId"><option value="">No milestone</option>${milestones.map(m => `<option value="${esc(m.id)}" ${m.id === values.milestoneId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">${issue ? 'Save changes' : 'Create issue'}</button></div></form>${issue ? `<section class="discussion"><h3>Comments <span class="count">${issue.comments.length}</span></h3>${issue.comments.map(c => `<article class="comment"><span class="avatar small">Y</span><div><strong>You <small>${stamp(c.at)}</small></strong><p>${esc(c.text)}</p></div></article>`).join('') || '<p class="muted">Add a note, decision, or a little more context.</p>'}<form id="comment-form" data-id="${esc(issue.id)}"><label class="sr-only" for="comment">Comment</label><textarea id="comment" name="comment" required maxlength="4000" placeholder="Write a comment…" rows="2"></textarea><p class="form-error" role="alert"></p><button type="submit">Add comment</button></form><h3>History</h3><div class="history">${issue.activity.map(a => `<p>${esc(a.text)}<small>${stamp(a.at)}</small></p>`).join('')}</div></section>` : ''}`);
}
function projectModal() { openModal('<h2 id="dialog-title">Create a project</h2><p class="dialog-subtitle">Give your next idea a space to grow.</p><form id="project-form"><label>Project name<input name="name" required maxlength="80" placeholder="e.g. Website refresh" autofocus></label><label>Project key<input name="key" required minlength="2" maxlength="6" pattern="[A-Za-z][A-Za-z0-9]{1,5}" placeholder="e.g. WEB"><small>2–6 letters or numbers, starting with a letter.</small></label><label>Description<textarea name="description" maxlength="500" rows="3"></textarea></label><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Create project</button></div></form>'); }
function milestoneModal() { openModal('<h2 id="dialog-title">Create a milestone</h2><p class="dialog-subtitle">Turn a collection of tasks into a shared goal.</p><form id="milestone-form"><label>Milestone name<input name="name" required maxlength="80" placeholder="e.g. First release" autofocus></label><label>Due date<input type="date" name="due"></label><label>Description<textarea name="description" maxlength="500" rows="3"></textarea></label><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Create milestone</button></div></form>'); }
app.addEventListener('click', event => {
  const button = event.target.closest('button'); if (!button) return;
  if (button.dataset.view) { view = button.dataset.view; render(); }
  else if (button.dataset.project) { projectId = button.dataset.project; filters = {}; render(); }
  else if (button.dataset.issue) issueModal(button.dataset.issue);
  else if (button.dataset.newStatus) issueModal(null, button.dataset.newStatus);
  else if (button.dataset.action === 'issue') issueModal();
  else if (button.dataset.action === 'project') projectModal();
  else if (button.dataset.action === 'milestone') milestoneModal();
  else if (button.dataset.action === 'clear') { filters = {}; render(); }
  else if (button.dataset.action === 'export') { download(JSON.stringify(data, null, 2)); toast('Workspace exported. Keep your backup somewhere safe.'); }
});
app.addEventListener('change', event => {
  const target = event.target;
  if (target.dataset.filter) { filters[target.dataset.filter] = target.value; render(); }
  if (target.dataset.move) {
    try { commit(draft => updateIssue(draft, target.dataset.move, { status: target.value })); render(); toast('Issue status updated'); }
    catch (error) { render(); toast(error.message); }
  }
});
app.addEventListener('input', event => {
  if (event.target.id === 'search') {
    const position = event.target.selectionStart; filters.query = event.target.value; render();
    const search = document.querySelector('#search'); search.focus(); search.setSelectionRange(position, position);
  }
});
dialog.addEventListener('click', event => { if (event.target.closest('[data-close]')) closeModal(); });
dialog.addEventListener('cancel', () => { if (lastFocus?.isConnected) lastFocus.focus(); });
dialog.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'issue-form') {
      commit(draft => form.dataset.id ? updateIssue(draft, form.dataset.id, values) : createIssue(draft, { ...values, projectId }));
      closeModal(); render(); toast(form.dataset.id ? 'Issue updated' : 'Issue created');
    } else if (form.id === 'comment-form') {
      commit(draft => addComment(draft, form.dataset.id, values.comment));
      // Preserve unsaved issue fields while refreshing the discussion.
      const savedValues = Object.fromEntries(new FormData(document.querySelector('#issue-form')));
      closeModal(); render(); issueModal(form.dataset.id);
      for (const [name, value] of Object.entries(savedValues)) document.querySelector('#issue-form').elements.namedItem(name).value = value;
      document.querySelector('#comment').focus(); toast('Comment added');
    } else if (form.id === 'project-form') {
      const p = commit(draft => createProject(draft, values)); projectId = p.id; filters = {}; view = 'board'; closeModal(); render(); toast('Project created');
    } else if (form.id === 'milestone-form') {
      commit(draft => createMilestone(draft, { ...values, projectId })); closeModal(); render(); toast('Milestone created');
    }
  } catch (error) { form.querySelector('.form-error').textContent = error.message; }
});
window.addEventListener('storage', event => { if (event.key === STORAGE_KEY) toast('Workspace changed in another tab. Reload to use the latest version.'); });

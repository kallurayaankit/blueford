import { STORAGE_KEY, STATUSES, PRIORITIES, TYPES, MEMBERS, load, save, importWorkspace, createIssue, updateIssue, addComment, createProject, createMilestone, filterIssues } from './model.js';

const contactUrl = 'https://www.linkedin.com/in/ankit-kalluraya/';
const classic = document.body.hasAttribute('data-classic');
const app = document.querySelector('#app');
const dialog = document.querySelector('#editor');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = name => name === 'Unassigned' ? '–' : name.split(' ').map(n => n[0]).join('').slice(0, 2);
const stamp = value => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const date = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date';
const options = (values, current, all) => `${all ? `<option value="">${esc(all)}</option>` : ''}${values.map(v => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;
function icon(name, size = 18) {
  const paths = {
    board: 'M3 4h18v16H3zM9 4v16m6-16v16',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
    roadmap: 'M5 21V4m0 1c6-5 9 4 15-1v11c-6 5-9-4-15 1',
    activity: 'M2 12h5l3-9 4 18 3-9h5',
    add: 'M5 12h14M12 5v14',
    down: 'm6 9 6 6 6-6', close: 'M6 6l12 12m0-12L6 18',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    filter: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zm6 10h4v4h-4z',
    projects: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
    saved: 'M4 4h13l3 3v13H4zM8 4v6h8V4m-7 11 2.5 2L16 13',
    export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    Task: 'M4 4h16v16H4zm4 8 3 3 5-6',
    Bug: 'M7 11a5 5 0 0 1 10 0v4a5 5 0 0 1-10 0zM9 7 7 4m8 3 2-3M7 10 3 8m4 6H3m4 3-3 3m13-10 4-2m-4 6h4m-4 3 3 3M7 11h10m-5 0v9',
    Feature: 'M12 2 22 12 12 22 2 12Z',
    comment: 'M4 5h16v12h-9l-6 4v-4H4z',
    person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
    check: 'm5 12 5 5L20 6', move: 'M4 7h16m-4-4 4 4-4 4m4 6H4m4-4-4 4 4 4',
  };
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 3.6 : 1.85}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
const controls = {status: STATUSES, priority: PRIORITIES, type: TYPES, assignee: MEMBERS};
const labels = {status:'Status', priority:'Priority', type:'Type', assignee:'Assignee'};
const views = ['board', 'list', 'roadmap', 'activity'];
const openPanel = () => app.querySelector('details[open]');
let data, projectId, view = 'board', filters = {}, lastFocus;
try {
  data = load(localStorage);
  if (!localStorage.getItem(STORAGE_KEY)) data = save(localStorage, data, 0);
  projectId = classic ? data.projects[0].id : '';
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
function importModal() {
  openModal(`<h2 id="dialog-title">Import workspace</h2>
    <p>Import a Blueford JSON export as new projects. Existing projects stay untouched.
    Duplicate keys receive a number and imported issues get new IDs.</p>
    <form id="import-form">
      <label>Workspace JSON<input type="file" name="file" accept=".json,application/json" required></label>
      <p class="form-error" role="alert"></p>
      <div class="form-actions"><button type="button" data-close>Cancel</button>
      <button class="primary" type="submit">Import as copies</button></div>
    </form>`, 'Blueford Local');
}
function download(content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'blueford-workspace.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function render() {
  if (classic) return renderClassic();
  const milestones = data.milestones.filter(m => !projectId || m.projectId === projectId).length;
  const scope = data.projects.filter(p => !projectId || p.id === projectId);
  const issues = scope.flatMap(p => filterIssues(data, p.id, filters));
  const all = data.issues.filter(i => !projectId || i.projectId === projectId);
  const done = all.filter(i=>i.status==='Done').length;
  const projectLabel = projectId ? scope[0].name : 'All projects';
  const titles = {board:'Board',list:'Issues',roadmap:'Roadmap',activity:'Activity'};
  const visible = view==='board'||view==='list';
  app.innerHTML = `
    <a class="skip" href="#main">Skip to work</a>
    <aside>
      <div class="brand-line"><a class="brand" href="/"><i aria-hidden="true"></i>Blueford</a>
        <button class="mobile-projects" aria-controls="project-menu" aria-expanded="false" data-action="projects">Projects ${icon('down',14)}</button>
      </div>
      <nav class="tabs" aria-label="Workspace">${views.map(v=>`<button data-view="${v}" aria-pressed="${view===v}">${icon(v)}${titles[v]}</button>`).join('')}</nav>
      <section id="project-menu" class="projects" aria-label="Projects">
        <div class="project-label">Projects</div>
        <button data-project="" aria-pressed="${!projectId}">${icon('projects')}All projects</button>
        ${data.projects.map((p,n)=>`<button data-project="${esc(p.id)}" aria-pressed="${p.id===projectId}"><i class="swatch swatch-${n%3}"></i>${esc(p.name)}</button>`).join('')}
        <button data-action="project">${icon('add')}Create project</button>
      </section>
      <div class="profile">
        <button data-action="companies">For companies</button>
        <button data-action="export">Export workspace</button>
        <a href="/classic.html">Classic view</a>
      </div>
    </aside>
    <main id="main">
      <header><div><small>${esc(projectLabel)} <span>/</span> ${titles[view]}</small>
        <h1>${view==='board' ? esc(projectLabel) : titles[view]}</h1></div>
        <div class="actions">
          <button data-action="shortcuts" aria-label="Keyboard shortcuts">⌘ K</button>
          <button class="primary" data-action="issue" aria-label="New issue">+ New issue</button>
        </div>
      </header>
      ${visible ? `<div class="metrics" aria-label="Project overview">
        <div class="stat"><span>Issues</span><strong class="${issues.length>999?'long':''}">${issues.length}</strong>matching ${issues.length===1?'issue':'issues'}</div>
        <div class="stat"><span>Complete</span><strong>${all.length ? Math.round(done / all.length * 100) : 0}%</strong>${done} of ${all.length} complete</div>
        <button class="stat" data-view="roadmap" aria-label="Milestones on roadmap, ${milestones} milestones"><span>Roadmap</span><strong class="${milestones>999?'long':''}">${milestones}</strong>${milestones===1?'milestone':'milestones'}</button>
      </div>` : ''}
      <div class="pilot"><span><strong>Browser demo</strong> · Changes stay in this browser only.</span>
        <a href="https://github.com/kallurayaankit/blueford/blob/blueford-server-v2/server/README.md" target="_blank" rel="noopener noreferrer">Self-host Blueford <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M3 3h10v10" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></a>
      </div>
      ${visible ? `<div class="toolbar"><div class="filters">
        <label class="search">${icon("search")}<input type="search" aria-label="Search issues" id="search" placeholder="Search issues" value="${esc(filters.query)}"><kbd>/</kbd></label>
        <button class="mobile-filters" data-action="filters" aria-expanded="${!!Object.keys(controls).some(k=>filters[k])}">${icon("filter",16)} Filters${Object.keys(controls).some(k=>filters[k]) ? ' ('+Object.keys(controls).filter(k=>filters[k]).length+')' : ''}</button>
        ${Object.entries(controls).map(([k,values])=>`<select data-filter="${k}" aria-label="Filter by ${k}">${options(values,filters[k],labels[k])}</select>`).join('')}
        <button data-action="clear">Reset</button>
      </div></div>
      <span class="sr-only" role="note" aria-live="polite">${issues.length} matching issues</span>` : ''}
      <section aria-label="${view} view">
        ${visible && !issues.length && Object.values(filters).some(Boolean) ? '<div class="panel"><h2>No matching issues</h2><button data-action="clear">Clear filters</button></div>' :
          view==='board' ? board(issues) : view==='list' ? issueTable(issues) : view==='roadmap' ? roadmap() : activity()}
      </section>
      <footer role="contentinfo">
        <div>Blueford Local · Single user · Saved in this browser only · <button data-action="import">Import workspace</button></div>
        <p>If Blueford helps you, please consider a donation. <a href="${contactUrl}" target="_blank" rel="noopener noreferrer">Ask Ankit about donating on LinkedIn</a></p>
      </footer>
    </main>`;
}
function key(issue) {
  return `${data.projects.find(p=>p.id===issue.projectId).key}-${issue.number}`;
}
function card(issue) {
  const milestone = data.milestones.find(m=>m.id===issue.milestoneId);
  return `<article class="card issue-card" data-card="${esc(issue.id)}" draggable="true">
    <small>${esc(key(issue))} · ${esc(issue.type)}</small>
    <button class="title" data-issue="${esc(issue.id)}"><span role="heading" aria-level="3">${esc(issue.title)}</span></button>
    <div class="meta"><b class="${esc(issue.priority)}">${esc(issue.priority)}</b><span>${esc(issue.assignee)}</span></div>
    ${milestone ? `<p>${esc(milestone.name)}</p>` : ''}
    <select data-move="${esc(issue.id)}" aria-label="Status for ${esc(key(issue))}">${options(STATUSES,issue.status)}</select>
  </article>`;
}
function board(issues) {
  return `<div class="board">${STATUSES.map((status,n)=>{
    const group = issues.filter(i=>i.status===status);
    return `<section class="column lane state-${n}" data-lane="${status}" aria-label="${status}">
      <div class="lane-heading"><h2>${status}</h2><span>${group.length}</span></div>
      ${group.map(card).join('')}
      <button data-new-status="${status}" class="add" aria-label="Add issue to ${status}">+ Add issue</button>
    </section>`;
  }).join('')}</div>`;
}
function renderClassic() {
  const p = data.projects.find(p => p.id === projectId);
  const all = data.issues.filter(i => i.projectId === projectId);
  const issues = filterIssues(data, projectId, filters);
  const complete = all.filter(i => i.status === 'Done').length;
  const visible = view === 'list' || view === 'board';
  const pct = all.length ? Math.round(complete / all.length * 100) : 0;
  const nFilters = Object.keys(controls).filter(k => filters[k]).length;
  app.innerHTML = `
    <header class="topbar row">
      <a class="brand row" href="/" aria-label="Blueford home"><img src="/favicon.svg" width="34" height="34" alt="">Blueford</a>
      <div class="divider"></div>
      <details class="projects">
        <summary>${icon('projects',17)} Projects ${icon('down',15)}</summary>
        <nav class="panel" aria-label="Projects">
          ${data.projects.map(x => `<button data-project="${esc(x.id)}" aria-label="${esc(x.name)}" ${x.id===projectId?'aria-current="true"':''}>
            <span class="proj-key">${esc(x.key)}</span>${esc(x.name)} ${x.id===projectId?icon('check',16):''}</button>`).join('')}
          <button data-action="project">${icon('add')} Create project</button>
        </nav>
      </details>
      <button class="companies" data-action="companies" aria-haspopup="dialog">For companies</button>
      <span class="saved row">${icon('saved',16)} Saved locally</span>
      <details class="account">
        <summary aria-label="Workspace menu">${icon('person',16)}<span>My workspace</span>${icon('down',15)}</summary>
        <div class="panel"><strong>Personal workspace</strong><p>Single user · Saved in this browser only. No sign-in or cloud sync.</p>
          <button data-action="export">${icon('export')} Export workspace</button><button data-action="import">Import workspace</button></div>
      </details>
    </header>
    <main>
      <section class="cover">
        <div class="project-image" aria-hidden="true"></div>
        <div class="project-title"><h1>${esc(p.name)}</h1>
          <span>Project key <strong>${esc(p.key)}</strong></span>
          <span class="project-info"> &nbsp;|&nbsp; ${all.length-complete} open &nbsp;|&nbsp; ${complete} closed</span>
        </div>
        <div class="progress-info"><span>Project progress</span><b>${pct}%</b>
          <progress aria-label="Project completion" value="${complete}" max="${all.length || 1}"></progress>
        </div>
      </section>
      <div class="toolbar row">
        <nav class="tabs row" aria-label="Project view">${views.map(v => `
          <button data-view="${v}" aria-pressed="${view===v}">${icon(v)}${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}
        </nav>
        <div class="actions row">
          ${visible ? `<label class="search row">${icon('search')}<input type="search" id="search" aria-label="Search issues" placeholder="Search issues" value="${esc(filters.query)}"></label>
            <details class="filters">
              <summary aria-label="Filters">${icon('filter')}<span>Filters</span>${nFilters ? `<b>${nFilters}</b>`:''}</summary>
              <div class="panel"><div class="row"><strong>Filter issues</strong><button data-action="clear">Clear</button></div>
                ${Object.entries(controls).map(([k,values])=>`<label>${labels[k]}<select aria-label="Filter by ${k}" data-filter="${k}">${options(values,filters[k],'Any')}</select></label>`).join('')}
                <button data-action="dismiss">Show ${issues.length} ${issues.length===1?'issue':'issues'}</button>
              </div>
            </details>`:''}
          <button class="primary" data-action="issue" aria-label="New issue">${icon('add',19)} New issue</button>
        </div>
      </div>
      ${visible && nFilters ? `<div class="applied row">${Object.keys(controls).filter(k=>filters[k]).map(k=>`<button data-remove="${k}" aria-label="Remove ${k} filter">${esc(filters[k])} ${icon('close',14)}</button>`).join('')}<button data-action="clear">Clear all</button></div>`:''}
      <section id="view-content" aria-label="${view} view">
        ${visible && !issues.length && (filters.query || nFilters) ? `<div class="empty-state">${icon('search',28)}<h2>No matching issues</h2><button data-action="clear">Clear filters</button></div>`
          : view==='board' ? classicBoard(issues) : view==='list' ? issueTable(issues) : view==='roadmap' ? roadmap() : activity()}
      </section>
    </main>
    <footer>
      <span><a href="/">All projects board</a> &middot; Saved in this browser only</span>
      <span class="support">If Blueford helps you, please consider a donation.
        <a href="${contactUrl}" target="_blank" rel="noopener noreferrer">Ask Ankit about donating on LinkedIn</a>
      </span>
    </footer>`;
}
function badge(issue) {
  return `<span class="priority ${issue.priority}"><i></i><i></i><i></i>${issue.priority}</span>`;
}
function avatar(name) {
  return `<span class="avatar user-${MEMBERS.indexOf(name)}" title="${esc(name)}" aria-label="${esc(name)}">${name==='Unassigned'?icon('person',16):initials(name)}</span>`;
}
function typeTag(i) {
  return `<span class="type ${i.type}">${icon(i.type,15)} ${i.type}</span>`;
}
function classicCard(i) {
  const milestone = data.milestones.find(m => m.id===i.milestoneId);
  return `<article class="issue-card" data-card="${esc(i.id)}" draggable="true">
    <button class="card-open" data-issue="${esc(i.id)}">
      <span class="meta row"><span class="key">${esc(key(i))}</span>${typeTag(i)}</span>
      <h3>${esc(i.title)}</h3>
      <span class="owner row">${avatar(i.assignee)}${esc(i.assignee)}</span>
      <span class="card-bottom row">
        ${badge(i)}
        ${i.comments.length ? `<span class="comments row">${icon('comment',15)} ${i.comments.length}</span>` : ''}
        ${milestone ? `<span class="goal row" title="${esc(milestone.name)}">${icon('roadmap',14)}<span>${esc(milestone.name)}</span></span>`:''}
      </span>
    </button>
    <label class="move" title="Change status">Move ${icon('down',12)}
      <select data-move="${esc(i.id)}" aria-label="Status for ${esc(key(i))}">${options(STATUSES,i.status)}</select>
    </label>
  </article>`;
}
function classicBoard(issues) {
  return `<div class="board">${STATUSES.map((status, n) => {
    const group = issues.filter(i => i.status === status);
    return `<section class="column" data-lane="${status}" aria-label="${status}">
      <header class="row">
        <span class="status-dot status-${n}">${n===3?icon('check',13):''}</span>
        <h2>${status}</h2><span class="count">${group.length}</span>
        <button class="icon-button" data-new-status="${status}" aria-label="Add issue to ${status}">${icon('add',19)}</button>
      </header>
      <div class="cards">${group.map(classicCard).join('')}</div>
      <button class="add-card" data-new-status="${status}">${icon('add',16)} Add issue</button>
    </section>`;
  }).join('')}</div>`;
}
function issueTable(issues) {
  return issues.length ? `<div class="table-wrap"><table><thead><tr><th>Issue</th><th>Status</th><th>Priority</th><th>Type</th><th>Assignee</th></tr></thead><tbody>${issues.map(i => `<tr><td><button class="issue-link" data-issue="${esc(i.id)}"><small>${esc(key(i))}</small>${esc(i.title)}</button></td><td><select data-move="${esc(i.id)}" aria-label="Status for ${esc(key(i))}">${options(STATUSES, i.status)}</select></td><td>${badge(i)}</td><td>${typeTag(i)}</td><td><span class="assignee">${avatar(i.assignee)}${esc(i.assignee)}</span></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state"><h2>No issues yet</h2><button data-action="issue">Create your first issue</button></div>`;
}

function projectPicker(id) {
  return `<label>Project<select name="projectId">${data.projects.map(p=>`<option value="${esc(p.id)}" ${p.id===id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`;
}
function shortcuts() {
  openModal(`<h2 id="dialog-title">Quick actions</h2><div class="commands">
    <button data-command="c">C · New issue</button><button data-command="b">B · Board</button>
    <button data-command="l">L · Issues</button><button data-command="r">R · Roadmap</button>
    <p>Press / to search, J or K to move through issues and Escape to close.</p>
    <label><input id="letters" type="checkbox" ${localStorage.getItem('blueford.keys')==='off'?'':'checked'}> Enable single-key shortcuts</label>
  </div>`, 'Blueford');
}
function quick(action) {
  if (action==='c') return issueModal();
  if (['b','l','r'].includes(action)) { view=({b:'board',l:'list',r:'roadmap'})[action];render();return; }
  const items = Array.from(app.querySelectorAll('.card .title, .issue-link, .card-open'));
  if (action==='j'||action==='k') {
    const idx=items.indexOf(document.activeElement)+(action==='j'?1:-1);
    items[Math.max(0,Math.min(items.length-1,idx))]?.focus();
  }
}
dialog.addEventListener('click', e=>{
  const cmd=e.target.closest('[data-command]');
  if (cmd) {closeModal();quick(cmd.dataset.command);}
});
dialog.addEventListener('change', e=>{
  if (e.target.id==='letters') localStorage.setItem('blueford.keys', e.target.checked?'on':'off');
  if (e.target.name==='projectId' && e.target.form.id==='issue-form') {
    const select = e.target.form.elements.milestoneId;
    select.replaceChildren(new Option('No milestone',''));
    data.milestones.filter(m=>m.projectId===e.target.value).forEach(m=>select.add(new Option(m.name,m.id)));
  }
});
function roadmap() {
  const milestones = data.milestones.filter(m => !projectId || m.projectId === projectId).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  return `<div class="section-heading"><div><h2>Milestones</h2><p>${esc(data.projects.find(p=>p.id===projectId)?.description || 'Across all projects')}</p></div><button data-action="milestone">+ New milestone</button></div><div class="milestones">${milestones.map(m => { const issues = data.issues.filter(i => i.milestoneId === m.id); const done = issues.filter(i => i.status === 'Done').length; return `<article class="milestone"><div class="milestone-icon">${icon('roadmap',22)}</div><div class="milestone-body"><div class="milestone-heading"><h3>${esc(m.name)} · ${esc(data.projects.find(p=>p.id===m.projectId).key)}</h3><span>${date(m.due)}</span></div><p>${esc(m.description)}</p><progress aria-label="${esc(m.name)} completion" value="${done}" max="${issues.length || 1}"></progress><div class="milestone-caption">${done} of ${issues.length} issues complete <span>${issues.length ? Math.round(done / issues.length * 100) : 0}%</span></div><div class="milestone-issues">${issues.map(i => `<button data-issue="${esc(i.id)}"><span class="status-dot status-${STATUSES.indexOf(i.status)}"></span><small>${esc(key(i))}</small>${esc(i.title)}</button>`).join('') || '<p>No issues yet. Assign a milestone when creating or editing an issue.</p>'}</div></div></article>`; }).join('') || '<div class="empty-state"><h2>A fresh roadmap</h2><p>Create your first milestone to start planning.</p></div>'}</div>`;
}
function activity() {
  const events = data.issues.filter(i => !projectId || i.projectId === projectId).flatMap(i => [...i.activity.map(a => ({ ...a, issue: i })), ...i.comments.map(c => ({ ...c, text: `Comment: ${c.text}`, issue: i }))]).sort((a, b) => b.at.localeCompare(a.at));
  return `<div class="section-heading"><div><h2>Project activity</h2></div></div><div class="timeline">${events.map(e => `<article><span class="avatar">Y</span><div><button data-issue="${esc(e.issue.id)}">${esc(key(e.issue))} · ${esc(e.issue.title)}</button><p>${esc(e.text)}</p><small>You · ${stamp(e.at)}</small></div></article>`).join('') || '<p>No activity yet. Create an issue to get started.</p>'}</div>`;
}
function openModal(html, caption = data.projects.find(p=>p.id===projectId)?.name || "All projects") {
  lastFocus = document.activeElement;
  dialog.innerHTML = `<div class="dialog-top"><span class="eyebrow">${esc(caption)}</span><button type="button" class="icon-button" data-close aria-label="Close dialog">${icon('close')}</button></div>${html}`;
  dialog.showModal(); dialog.scrollTop = 0;
}
function closeModal() { dialog.close(); if (lastFocus?.isConnected) lastFocus.focus(); }
function field(label, name, values, value) { return `<label>${label}<select name="${name}">${options(values, value)}</select></label>`; }
function issueModal(issueId, status = 'Backlog') {
  const issue = issueId ? data.issues.find(i => i.id === issueId) : null;
  const values = issue || { title: '', description: '', status, priority: 'Medium', type: 'Task', assignee: 'Unassigned', milestoneId: '' };
  const selectedProject = issue?.projectId || projectId || data.projects[0].id;
  const milestones = data.milestones.filter(m => m.projectId === selectedProject);
  openModal(`<h2 id="dialog-title">${issue ? esc(key(issue)) : 'Create an issue'}</h2><form id="issue-form" data-id="${esc(issueId || '')}"><label>Title<input name="title" required maxlength="200" placeholder="What needs to happen?" value="${esc(values.title)}" autofocus></label><label>Description<textarea name="description" rows="3" maxlength="10000" placeholder="Add context, details, or acceptance criteria…">${esc(values.description)}</textarea></label>${issue ? "" : projectPicker(selectedProject)}<div class="field-grid">${field('Status', 'status', STATUSES, values.status)}${field('Priority', 'priority', PRIORITIES, values.priority)}${field('Type', 'type', TYPES, values.type)}${field('Assignee', 'assignee', MEMBERS, values.assignee)}<label class="full">Milestone<select name="milestoneId"><option value="">No milestone</option>${milestones.map(m => `<option value="${esc(m.id)}" ${m.id === values.milestoneId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">${issue ? 'Save changes' : 'Create issue'}</button></div></form>${issue ? `<section class="discussion"><h3>Comments <span class="count">${issue.comments.length}</span></h3>${issue.comments.map(c => `<article class="comment"><span class="avatar small">Y</span><div><strong>You <small>${stamp(c.at)}</small></strong><p>${esc(c.text)}</p></div></article>`).join('') || '<p class="muted">Add a note, decision, or a little more context.</p>'}<form id="comment-form" data-id="${esc(issue.id)}"><label class="sr-only" for="comment">Comment</label><textarea id="comment" name="comment" required maxlength="4000" placeholder="Write a comment…" rows="2"></textarea><p class="form-error" role="alert"></p><button type="submit">Add comment</button></form><h3>History</h3><div class="history">${issue.activity.map(a => `<p>${esc(a.text)}<small>${stamp(a.at)}</small></p>`).join('')}</div></section>` : ''}`);
}
function projectModal() { openModal('<h2 id="dialog-title">Create a project</h2><form id="project-form"><label>Project name<input name="name" required maxlength="80" placeholder="e.g. Website refresh" autofocus></label><label>Project key<input name="key" required minlength="2" maxlength="6" pattern="[A-Za-z][A-Za-z0-9]{1,5}" placeholder="e.g. WEB"><small>2–6 letters or numbers, starting with a letter.</small></label><label>Description<textarea name="description" maxlength="500" rows="3"></textarea></label><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Create project</button></div></form>', 'Personal workspace'); }
function milestoneModal() { openModal('<h2 id="dialog-title">Create a milestone</h2><form id="milestone-form">'+projectPicker(projectId || data.projects[0].id)+'<label>Milestone name<input name="name" required maxlength="80" placeholder="e.g. First release" autofocus></label><label>Due date<input type="date" name="due"></label><label>Description<textarea name="description" maxlength="500" rows="3"></textarea></label><p class="form-error" role="alert"></p><div class="form-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Create milestone</button></div></form>'); }
function companyModal() {
  openModal(`<section class="company-info">
    <h2 id="dialog-title">Try Blueford at work</h2>
    <p>Companies can use and adapt Blueford under the
      <a href="https://github.com/kallurayaankit/blueford/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">MIT License</a>.</p>
    <h3>Start a local project</h3>
    <p>Try a release checklist or track bugs for one product. This edition saves work in one browser for one person. It has no shared accounts or cloud sync.</p>
    <button class="primary" type="button" data-start-project>${icon('add',15)} Create a project</button>
    <h3>Discuss your company’s needs</h3>
    <p>Message Ankit Kalluraya with your company name, the workflow you want to try and any integrations you need. Leave out confidential information.</p>
    <a class="contact-link" href="${contactUrl}" target="_blank" rel="noopener noreferrer">Contact Ankit on LinkedIn</a>
    <p class="privacy-note">LinkedIn opens in a new tab. Blueford sends no workspace data.</p>
  </section>`, 'Blueford for companies');
}
function dismiss() {
  const panel = openPanel();
  if (panel) { panel.open = false; panel.querySelector('summary').focus(); }
}
document.addEventListener('click', e => {
  const panel = openPanel();
  if (panel && !panel.contains(e.target)) panel.open = false;
}, true);
document.addEventListener('keydown', e => {
  if (dialog.open || !data || !app.querySelector("main:not(.fatal)")) return;
  if (e.key === 'Escape') dismiss();
  if (e.target.matches('input,select,textarea,[contenteditable]') || e.altKey) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key==='k') { e.preventDefault(); shortcuts(); }
    return;
  }
  if (localStorage.getItem('blueford.keys')==='off') return;
  if (['c','b','l','r','j','k'].includes(e.key)) {e.preventDefault();quick(e.key);return;}
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !e.target.matches('input, select, textarea') && document.querySelector('#search')) {
    e.preventDefault(); dismiss(); document.querySelector('#search').focus();
  }
});
app.addEventListener('click', event => {
  const button = event.target.closest('button'); if (!button) return;
  if (['filters','projects'].includes(button.dataset.action)) {
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
    return;
  }
  if (button.dataset.action === 'dismiss') return dismiss();
  if (button.dataset.remove) { delete filters[button.dataset.remove]; render(); return; }
  if (button.closest('details')) dismiss();
  if (button.dataset.view) { view = button.dataset.view; render(); }
  else if (button.hasAttribute('data-project')) { projectId = button.dataset.project; filters = {}; render(); }
  else if (button.dataset.issue) issueModal(button.dataset.issue);
  else if (button.dataset.newStatus) issueModal(null, button.dataset.newStatus);
  else if (button.dataset.action === 'issue') issueModal();
  else if (button.dataset.action === 'project') projectModal();
  else if (button.dataset.action === 'companies') companyModal();
  else if (button.dataset.action==='shortcuts') shortcuts();
  else if (button.dataset.action === 'milestone') milestoneModal();
  else if (button.dataset.action === 'clear') { filters = {}; render(); }
  else if (button.dataset.action === 'import') importModal();
  else if (button.dataset.action === 'export') { download(JSON.stringify(data, null, 2)); toast('Workspace exported. Keep your backup somewhere safe.'); }
});
function moveIssue(id, status) {
  const issue = data.issues.find(i => i.id === id && (!projectId || i.projectId === projectId));
  if (!issue || issue.status === status) return;
  try {
    commit(draft => updateIssue(draft, id, {status}));
    render();
    Array.from(app.querySelectorAll('[data-move]')).find(el => el.dataset.move === id)?.focus({ preventScroll: true });
    toast(key(issue) + ' moved to ' + status);
  } catch(error) { render(); toast(error.message); }
}
let dragged;
app.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-card]');
  if (!card) return;
  dragged = card.dataset.card;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', key(data.issues.find(i=>i.id===dragged)));
  card.classList.add('dragging');
});
function endDrag() {
  dragged = undefined;
  app.querySelectorAll('.dragging,.over').forEach(el=>el.classList.remove('dragging','over'));
}
app.addEventListener('dragover', event => {
  const lane = event.target.closest('[data-lane]');
  if (!dragged || !lane) return;
  event.preventDefault();
  app.querySelectorAll('.over').forEach(el=>el.classList.remove('over'));
  lane.classList.add('over');
});
app.addEventListener('dragend', endDrag);
app.addEventListener('drop', event => {
  const lane = event.target.closest('[data-lane]');
  if (!dragged || !lane) return;
  event.preventDefault();
  moveIssue(dragged, lane.dataset.lane);
  endDrag();
});
app.addEventListener('change', event => {
  const target = event.target;
  if (target.dataset.filter) {
    filters[target.dataset.filter] = target.value;
    render();

    if (classic) app.querySelector('.filters').open = true;
    else app.querySelector('.mobile-filters').setAttribute('aria-expanded','true');
    app.querySelector('[data-filter="' + target.dataset.filter + '"]').focus();
  }
  if (target.dataset.move) moveIssue(target.dataset.move, target.value);
});
app.addEventListener('input', event => {
  if (event.target.id === 'search') {
    const position = event.target.selectionStart; filters.query = event.target.value; render();
    const search = document.querySelector('#search'); search.focus(); search.setSelectionRange(position, position);
  }
});
dialog.addEventListener('click', event => {
  if (event.target.closest('[data-close]')) closeModal();
  if (event.target.closest('[data-start-project]')) {
    closeModal();
    projectModal();
  }
});
dialog.addEventListener('cancel', () => { if (lastFocus?.isConnected) lastFocus.focus(); });
dialog.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'import-form') {
      if (values.file.size > 5 * 1024 * 1024) throw new Error('Choose a JSON file smaller than 5 MiB.');
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        const raw = await values.file.text();
        if (!form.isConnected || !dialog.open) return;
        projectId = commit(draft => importWorkspace(draft, raw));
        filters = {};
        view = 'board';
        closeModal(); render(); toast('Imported projects as copies');
      } finally { submit.disabled = false; }
    } else if (form.id === 'issue-form') {
      const saved = commit(draft => form.dataset.id ? updateIssue(draft, form.dataset.id, values) : createIssue(draft, values));
      if (!form.dataset.id && projectId) projectId = saved.projectId;
      if (!form.dataset.id && ['board','list'].includes(view) &&
          !filterIssues(data, saved.projectId, filters).some(i => i.id === saved.id)) filters = {};
      closeModal(); render(); toast(key(saved) + (form.dataset.id ? ' updated' : ' created'));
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
      commit(draft => createMilestone(draft, values));if(projectId) projectId=values.projectId; closeModal(); render(); toast('Milestone created');
    }
  } catch (error) { form.querySelector('.form-error').textContent = error.message; }
});
window.addEventListener('storage', event => { if (event.key === STORAGE_KEY) toast('Workspace changed in another tab. Reload to use the latest version.'); });

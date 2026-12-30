const find = selector => document.querySelector(selector);
const closeDialog = dialog => {
  const exit = dialog.querySelector('[data-exit]');
  if (exit) location.assign(exit.href);
  else dialog.close();
};
const show = (name, state) => {
  const modal = document.getElementById(name);
  if (!modal) return;
  find('dialog[open]')?.close();
  if (name === 'new-issue') modal.querySelector('[name=status]').value = state || 'Backlog';
  modal.showModal();
};
find('[data-start]')?.showModal();
document.addEventListener('click', e => {
  const opener = e.target.closest('[data-open]');
  if (opener) show(opener.dataset.open, opener.dataset.state);
  if (e.target.closest('[data-close]')) closeDialog(e.target.closest('dialog'));
});
find('#detail')?.addEventListener('cancel', e => { e.preventDefault(); closeDialog(e.currentTarget); });
const shortcuts = find('#shortcuts');
if (shortcuts) {
  try { shortcuts.checked = localStorage.getItem('blueford.shortcuts') !== 'off'; } catch { shortcuts.checked = true; }
  shortcuts.onchange = () => { try { localStorage.setItem('blueford.shortcuts', shortcuts.checked ? 'on' : 'off'); } catch {} };
  document.addEventListener('keydown', e => {
    if (find('dialog[open]') || e.target.matches('input,textarea,select,[contenteditable]') || e.altKey) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'k') { e.preventDefault(); show('commands'); }
      return;
    }
    if (!shortcuts.checked) return;
    if (e.key === '/') { e.preventDefault(); find('[name=q]')?.focus(); }
    if (e.key === 'c') show('new-issue');
    const view = { b:'board', l:'list', r:'roadmap' }[e.key];
    if (view) location.assign('/?view=' + view);
    if (['j','k'].includes(e.key)) {
      const links = Array.from(document.querySelectorAll('.card .title'));
      const next = links.indexOf(document.activeElement) + (e.key === 'j' ? 1 : -1);
      links[Math.max(0,Math.min(next,links.length-1))]?.focus();
    }
  });
}
for (const dialog of document.querySelectorAll('dialog:has([data-plans])')) {
  const project = dialog.querySelector('[name=project_id]');
  const refresh = () => {
    for (const option of dialog.querySelectorAll('[data-plans] option[data-project]')) {
      option.hidden = !!option.dataset.project && option.dataset.project !== project.value;
      option.disabled = option.hidden;
      if (option.hidden && option.selected) option.parentElement.value = '';
    }
  };
  project.addEventListener('change', refresh);
  refresh();
}
let dragging;
async function move(card, status) {
  const { id, version, project } = card.dataset;
  try {
    const res = await fetch('/issues/' + id, {
      method:'PATCH', headers:{'X-CSRF-Token':find('meta[name=csrf-token]').content, 'Content-Type':'application/json', Accept:'application/json'},
      body:JSON.stringify({status, lock_version:version, project_id:project})
    });
    if (!res.ok) throw new Error((await res.json()).error || 'Unable to move issue.');
    location.reload();
  } catch (error) {
    card.querySelector('select').selectedIndex = Array.from(card.querySelector('select').options).findIndex(o => o.defaultSelected);
    const notice = document.createElement('p');
    notice.setAttribute('role','alert');
    notice.className = 'flash alert';
    notice.textContent = error.message;
    card.prepend(notice);
  }
}
for (const card of document.querySelectorAll('[draggable=true]')) {
  card.querySelector('select').onchange = e => move(card,e.target.value);
  card.ondragstart = e => { dragging = card; e.dataTransfer.setData('text/plain',card.dataset.id); };
  card.ondragend = () => { dragging = null; document.querySelectorAll('.over').forEach(l => l.classList.remove('over')); };
}
for (const lane of document.querySelectorAll('[data-lane]')) {
  lane.ondragover = e => { if (dragging) { e.preventDefault(); lane.classList.add('over'); } };
  lane.ondragleave = () => lane.classList.remove('over');
  lane.ondrop = e => { e.preventDefault(); if (dragging) move(dragging, lane.dataset.lane); };
}

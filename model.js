export const STORAGE_KEY = 'blueford.workspace.v1';
export const STATUSES = ['Backlog', 'In progress', 'In review', 'Done'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
export const TYPES = ['Task', 'Bug', 'Feature'];
export const MEMBERS = ['Unassigned', 'Alex Morgan', 'Jamie Chen', 'Sam Rivera'];
const now = () => new Date().toISOString();
const id = () => globalThis.crypto.randomUUID();
const clean = (value, name, max = 200) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${name} must contain 1–${max} characters.`);
  return value.trim();
};
export function seed() {
  const projects = [
    { id: 'atlas', name: 'Atlas website', key: 'ATL', description: 'A thoughtful new home for our product. From first impression to the final detail.' },
    { id: 'orbit', name: 'Orbit mobile', key: 'ORB', description: 'Small screens. Big possibilities. Build a simpler mobile experience.' },
    { id: 'studio', name: 'Design system', key: 'DSN', description: 'Shared foundations for a consistent, accessible product.' },
  ];
  const milestones = [
    { id: 'm1', projectId: 'atlas', name: 'Foundation', due: '2027-01-15', description: 'The essentials for a confident first release.' },
    { id: 'm2', projectId: 'atlas', name: 'Public launch', due: '2027-02-12', description: 'Bring the new experience to the world.' },
  ];
  const rows = [
    ['atlas', 'Design the new homepage', 'In progress', 'High', 'Feature', 'Alex Morgan', 'm1'],
    ['atlas', 'Fix navigation on smaller screens', 'Backlog', 'High', 'Bug', 'Jamie Chen', 'm1'],
    ['atlas', 'Build the customer stories page', 'Backlog', 'Medium', 'Feature', 'Sam Rivera', 'm2'],
    ['atlas', 'Audit keyboard navigation', 'In review', 'High', 'Task', 'Jamie Chen', 'm1'],
    ['atlas', 'Write the getting started guide', 'In progress', 'Medium', 'Task', 'Sam Rivera', 'm2'],
    ['atlas', 'Set up the color foundations', 'Done', 'Low', 'Task', 'Alex Morgan', 'm1'],
    ['atlas', 'Add a helpful empty state', 'Backlog', 'Low', 'Feature', 'Unassigned', 'm2'],
    ['atlas', 'Improve image loading', 'In review', 'Medium', 'Bug', 'Alex Morgan', 'm2'],
    ['orbit', 'Sketch the welcome flow', 'In progress', 'Medium', 'Feature', 'Sam Rivera', ''],
    ['studio', 'Document button states', 'Backlog', 'Low', 'Task', 'Jamie Chen', ''],
  ];
  const issues = rows.map((r, i) => ({ id: `sample-${i}`, number: i + 1, projectId: r[0], title: r[1], status: r[2], priority: r[3], type: r[4], assignee: r[5], milestoneId: r[6], description: 'Synthetic example issue. Replace this with your own plan, context, and acceptance criteria.', createdAt: now(), updatedAt: now(), comments: [], activity: [{ id: `a${i}`, text: 'Created this issue', at: now() }] }));
  return { version: 1, revision: 0, projects, milestones, issues };
}
export function validate(data) {
  if (!data || data.version !== 1 || !Number.isInteger(data.revision) || data.revision < 0 || !Array.isArray(data.projects) || !data.projects.length || !Array.isArray(data.issues) || !Array.isArray(data.milestones)) throw new Error('The saved workspace format is not supported.');
  for (const collection of [data.projects, data.issues, data.milestones]) {
    if (new Set(collection.map(x => x.id)).size !== collection.length || collection.some(x => typeof x.id !== 'string' || !x.id)) throw new Error('Invalid or duplicate record IDs.');
  }
  for (const p of data.projects) { clean(p.name, 'Project name', 80); clean(p.key, 'Project key', 6); if (typeof p.description !== 'string') throw new Error('Invalid project description.'); }
  if (new Set(data.projects.map(p => p.key)).size !== data.projects.length) throw new Error('Duplicate project keys.');
  for (const m of data.milestones) {
    clean(m.name, 'Milestone name', 80);
    if (!data.projects.some(p => p.id === m.projectId) || typeof m.description !== 'string' || !validDate(m.due)) throw new Error('Invalid milestone.');
  }
  for (const issue of data.issues) {
    issueFields(data, issue);
    if (!Number.isInteger(issue.number) || issue.number < 1 || !Array.isArray(issue.comments) || !Array.isArray(issue.activity) || !validTime(issue.createdAt) || !validTime(issue.updatedAt)) throw new Error('Invalid issue history.');
    for (const c of issue.comments) { clean(c.text, 'Comment', 4000); if (typeof c.id !== 'string' || !validTime(c.at)) throw new Error('Invalid comment.'); }
    for (const a of issue.activity) { clean(a.text, 'Activity', 2000); if (typeof a.id !== 'string' || !validTime(a.at)) throw new Error('Invalid activity.'); }
  }
  if (new Set(data.issues.map(i => i.number)).size !== data.issues.length) throw new Error('Duplicate issue numbers.');
  return data;
}
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
function validDate(value) { return value === '' || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && validTime(value) && new Date(value).toISOString().slice(0, 10) === value); }
function issueFields(data, input) {
  const title = clean(input.title, 'Title');
  if (!data.projects.some(p => p.id === input.projectId)) throw new Error('Choose an existing project.');
  if (!STATUSES.includes(input.status) || !PRIORITIES.includes(input.priority) || !TYPES.includes(input.type) || !MEMBERS.includes(input.assignee)) throw new Error('Choose valid issue fields.');
  if (input.milestoneId && !data.milestones.some(m => m.id === input.milestoneId && m.projectId === input.projectId)) throw new Error('Choose a milestone from this project.');
  if (typeof input.description !== 'string' || input.description.length > 10000 || typeof input.milestoneId !== 'string') throw new Error('Description must be at most 10,000 characters.');
  return { title, projectId: input.projectId, status: input.status, priority: input.priority, type: input.type, assignee: input.assignee, milestoneId: input.milestoneId, description: input.description.trim() };
}
export function createIssue(data, input) {
  const fields = issueFields(data, input);
  const issue = { ...fields, id: id(), number: Math.max(0, ...data.issues.map(i => i.number)) + 1, createdAt: now(), updatedAt: now(), comments: [], activity: [{ id: id(), text: 'Created this issue', at: now() }] };
  data.issues.unshift(issue); return issue;
}
export function updateIssue(data, issueId, input) {
  const issue = data.issues.find(i => i.id === issueId);
  if (!issue) throw new Error('Issue not found.');
  const fields = issueFields(data, { ...issue, ...input });
  const changes = Object.entries(fields).filter(([key, value]) => issue[key] !== value);
  if (changes.length) {
    const text = changes.map(([key, value]) => key === 'status' ? `Status: ${issue.status} → ${value}` : `Updated ${key === 'milestoneId' ? 'milestone' : key}`).join(' · ');
    Object.assign(issue, fields, { updatedAt: now() });
    issue.activity.unshift({ id: id(), text, at: now() });
  }
  return issue;
}
export function addComment(data, issueId, value) {
  const issue = data.issues.find(i => i.id === issueId);
  if (!issue) throw new Error('Issue not found.');
  issue.comments.push({ id: id(), text: clean(value, 'Comment', 4000), at: now() });
  issue.updatedAt = now();
}
export function createProject(data, input) {
  const name = clean(input.name, 'Project name', 80);
  const key = clean(input.key, 'Project key', 6).toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(key)) throw new Error('Project key must be 2–6 letters or numbers, starting with a letter.');
  if (data.projects.some(p => p.key === key)) throw new Error('That project key is already in use.');
  const project = { id: id(), name, key, description: String(input.description || '').trim().slice(0, 500) };
  data.projects.push(project); return project;
}
export function createMilestone(data, input) {
  if (!data.projects.some(p => p.id === input.projectId) || !validDate(input.due)) throw new Error('Choose a project and a valid due date.');
  const milestone = { id: id(), projectId: input.projectId, name: clean(input.name, 'Milestone name', 80), due: input.due, description: String(input.description || '').trim().slice(0, 500) };
  data.milestones.push(milestone); return milestone;
}
export function filterIssues(data, projectId, filters = {}) {
  return data.issues.filter(i => i.projectId === projectId && ['status', 'priority', 'type', 'assignee'].every(key => !filters[key] || i[key] === filters[key]) && (!filters.query || `${i.title} ${i.description} ${data.projects.find(p => p.id === i.projectId).key}-${i.number}`.toLowerCase().includes(filters.query.toLowerCase())));
}
export function load(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null ? seed() : validate(JSON.parse(raw));
}
export function save(storage, data, expectedRevision) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw !== null && validate(JSON.parse(raw)).revision !== expectedRevision) throw new Error('This workspace changed in another tab. Reload before saving.');
  validate(data);
  const next = { ...data, revision: expectedRevision + 1 };
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

// Imports append distinct records. Never use an imported ID to update a local issue.
export function importWorkspace(data, raw) {
  const incoming = validate(JSON.parse(raw));
  const projects = new Map(), milestones = new Map();
  for (const p of incoming.projects) {
    const key = p.key.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9]{1,5}$/.test(key)) throw new Error('Invalid project key.');
    let next = key;
    for (let i = 2; data.projects.some(saved => saved.key === next); i++) {
      if (i > 99999) throw new Error('Too many duplicate project keys.');
      next = key.slice(0, 6 - String(i).length) + i;
    }
    const project = createProject(data, { name: p.name, key: next, description: p.description });
    projects.set(p.id, project.id);
  }
  for (const m of incoming.milestones) {
    const milestone = createMilestone(data, { name: m.name, description: m.description,
      due: m.due, projectId: projects.get(m.projectId) });
    milestones.set(m.id, milestone.id);
  }
  let number = data.issues.reduce((max, issue) => Math.max(max, issue.number), 0);
  for (const issue of incoming.issues) {
    const fields = issueFields(data, { ...issue, projectId: projects.get(issue.projectId),
      milestoneId: milestones.get(issue.milestoneId) || '' });
    data.issues.push({ ...fields, id: id(), number: ++number, createdAt: issue.createdAt,
      updatedAt: issue.updatedAt, comments: issue.comments.map(({at,text}) => ({id:id(),at,text})),
      activity: issue.activity.map(({at,text}) => ({id:id(),at,text})) });
  }
  return projects.values().next().value;
}

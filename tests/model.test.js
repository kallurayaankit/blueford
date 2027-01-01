import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, validate, importWorkspace, createIssue, updateIssue, addComment, createProject, createMilestone, filterIssues, load, save, STORAGE_KEY } from '../model.js';
const input = { projectId: 'atlas', title: 'A real next step', description: 'Details', status: 'Backlog', priority: 'High', type: 'Bug', assignee: 'Jamie Chen', milestoneId: 'm1' };
const storage = () => { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }; };
test('synthetic workspace validates and has isolated projects', () => {
  const data = validate(seed());
  assert.equal(data.projects.length, 3);
  assert.equal(filterIssues(data, 'orbit').length, 1);
});
test('create and edit issue; meaningful history; monotonic numbers', () => {
  const data = seed(); const issue = createIssue(data, input);
  assert.equal(issue.number, 11);
  updateIssue(data, issue.id, { status: 'In progress', title: 'Updated title' });
  assert.equal(issue.status, 'In progress'); assert.equal(issue.title, 'Updated title');
  assert.match(issue.activity[0].text, /Backlog → In progress/);
  updateIssue(data, issue.id, { status: 'In progress' }); assert.equal(issue.activity.length, 2);
  assert.equal(createIssue(data, input).number, 12);
});
test('reject invalid fields, empty titles, missing records and foreign milestones', () => {
  const data = seed();
  for (const patch of [{ title: ' ' }, { status: 'invalid' }, { priority: 'invalid' }, { assignee: 'invalid' }, { type: 'invalid' }, { projectId: 'orbit' }, { description: 'x'.repeat(10001) }]) assert.throws(() => createIssue(data, { ...input, ...patch }));
  assert.throws(() => updateIssue(data, 'missing', {}));
});
test('combine text, status, priority, type and assignee filters', () => {
  const data = seed(); createIssue(data, input);
  const filters = { query: 'REAL next', status: 'Backlog', priority: 'High', type: 'Bug', assignee: 'Jamie Chen' };
  assert.equal(filterIssues(data, 'atlas', filters).length, 1);
  assert.equal(filterIssues(data, 'orbit', filters).length, 0);
  assert.equal(filterIssues(data, 'atlas', { query: 'ATL-11' }).length, 1);
});
test('comments and milestones persist through a full storage round trip', () => {
  const store = storage(); const data = seed(); const p = createProject(data, { name: 'New project', key: 'NEW' });
  const m = createMilestone(data, { projectId: p.id, name: 'Release', due: '2027-03-10' });
  const issue = createIssue(data, { ...input, projectId: p.id, milestoneId: m.id });
  addComment(data, issue.id, ' Keep this decision. ');
  save(store, data, 0);
  const loaded = load(store); assert.equal(loaded.issues[0].comments[0].text, 'Keep this decision.');
  assert.equal(loaded.milestones.at(-1).due, '2027-03-10');
});
test('project keys must be unique; reject invalid dates and blank comments', () => {
  const data = seed();
  assert.throws(() => createProject(data, { name: 'Duplicate', key: 'atl' }));
  assert.throws(() => createProject(data, { name: 'Bad key', key: '1x' }));
  assert.throws(() => createMilestone(data, { projectId: 'atlas', name: 'Invalid', due: '2027-02-30' }));
  assert.throws(() => addComment(data, data.issues[0].id, ' '));
});
test('corrupt or unsupported storage is never silently overwritten', () => {
  const store = storage(); store.setItem(STORAGE_KEY, '{bad'); assert.throws(() => load(store));
  store.setItem(STORAGE_KEY, JSON.stringify({ version: 99 })); assert.throws(() => load(store));
  const data = seed(); data.issues[0].comments = [{ text: 'x', at: 'bad' }]; assert.throws(() => validate(data));
});
test('stale tabs cannot overwrite newer revisions', () => {
  const store = storage(); const original = seed(); const fresh = save(store, original, 0);
  assert.equal(fresh.revision, 1); assert.throws(() => save(store, original, 0), /another tab/);
});
test('storage quota failure is surfaced without changing source state', () => {
  const data = seed(); const store = { getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); } };
  assert.throws(() => save(store, data, 0), /Quota/); assert.equal(data.revision, 0);
});

test('copying a backup preserves links, comments and original IDs', () => {
  const original = seed();
  original.issues[0].comments.push({ id: 'c', text: 'Ready', at: original.issues[0].updatedAt });
  const workspace = structuredClone(original);
  importWorkspace(workspace, JSON.stringify(original));
  validate(workspace);
  assert.deepEqual(workspace.issues.slice(0,10), original.issues);
  assert.equal(workspace.issues[10].projectId, workspace.projects[3].id);
  assert.equal(workspace.issues[10].milestoneId, workspace.milestones[2].id);
  assert.equal(workspace.issues[10].comments[0].text, 'Ready');
  assert.equal(workspace.projects[3].key, 'ATL2');
});

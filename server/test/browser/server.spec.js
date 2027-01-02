import { test, expect } from '@playwright/test';
import { seed } from '../../../model.js';
const email = role => role + '-' + process.env.BLUEFORD_RUN + '@example.test';

test('from sign in to shared board, roadmap and read-only access', async ({ page }) => {
  const button = name => page.getByRole('button', {name, exact:true});
  const field = name => page.getByLabel(name, {exact:true});
  const nav = name => page.getByRole('navigation').getByText(name,{exact:true});
  const login = async role => {
    await field('Email').fill(email(role));
    await field('Password').fill('synthetic-test-pass');
    await button('Sign in').click();
  };
  await page.goto('/');
  await login('admin');
  await nav('Settings').click();
  await field('Project name').fill('New site');
  await field('Project key').fill('NEW');
  await button('Create project').click();
  await nav('Roadmap').click();
  await page.locator('summary').filter({hasText:'Add release'}).click();
  await field('Plan name').fill('Spring');
  await button('Add to roadmap').click();
  await expect(page.getByRole('link',{name:'Spring'})).toBeVisible();
  await page.getByText('Edit Spring', {exact:true}).click();
  await field('Capacity').fill('5');
  await button('Save plan').click();
  await expect(page.getByText(/0 of 0 leaf issues complete/)).toContainText('0 / 5 points');
  await nav('Board').click();
  await expect(page.locator('[data-lane="Backlog"]')).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.keyboard.press('c');
  await expect(page.getByRole('dialog',{name:'New issue'})).toBeVisible();
  await field('Title').fill('Review the design');
  await page.getByRole('combobox',{name:'Release', exact:true}).selectOption({ label:'Spring' });
  await button('Create issue').click();
  await field('Comment').fill('Approved');
  await button('Add comment').click();
  await expect(page.getByText('Approved',{exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  const status = page.getByLabel(/Status for NEW-/);
  await status.selectOption('Done');
  await expect(page.locator('[data-lane="Done"] .title')).toHaveText('Review the design');
  await page.reload();
  await expect(status).toHaveValue('Done');
  await nav('Roadmap').click();
  await expect(page.getByText(/1 of 1 leaf issues complete/)).toBeVisible();
  await button('Sign out').click();
  await login('viewer');
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('.card .title')).toHaveText('Review the design');
  await expect(button('+ New issue')).toHaveCount(0);
  const size = await page.evaluate(()=>({
    fits: document.documentElement.scrollWidth <= innerWidth,
    offenders: Array.from(document.querySelectorAll('body *')).filter(el=>el.getBoundingClientRect().right > innerWidth && !el.closest('nav')).map(el=>el.outerHTML.slice(0,50))
  }));
  expect(size.fits, JSON.stringify(size)).toBe(true);
  const result = await page.evaluate(async () => {
    const headers = { 'X-CSRF-Token':document.querySelector('meta[name=csrf-token]').content, Accept:'application/json' };
    return (await fetch('/projects', {method:'POST', headers})).status;
  });
  expect(result).toBe(403);
  const report = await page.request.get('/api/v1/issues');
  expect((await report.json()).records.map(r=>r.title)).toEqual(['Review the design']);
});

test('import the Local sample, combine filters and reuse a saved view', async ({page})=>{
  const data = seed();
  await page.goto('/');
  await page.getByLabel('Email').fill(email('importer'));
  await page.getByLabel('Password').fill('synthetic-test-pass');
  await page.getByRole('button',{name:'Sign in'}).click();
  await page.getByRole('navigation').getByText('Settings').click();
  await page.getByLabel('Workspace JSON').setInputFiles({
    name:'sample.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))
  });
  await page.getByRole('button',{name:'Import workspace'}).click();
  await expect(page.locator('.card .title')).toHaveCount(data.issues.length);
  if (process.env.CI) {
    await page.setViewportSize({width:1440,height:1024});
    await page.screenshot({path:'test-results/preview/board.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:'test-results/preview/phone.png',fullPage:true});
    await page.setViewportSize({width:1280,height:800});
  }
  await page.getByLabel('Filter by priority').selectOption('High');
  await page.getByLabel('Filter by kind').selectOption('Bug');
  await page.getByRole('button',{name:'Apply'}).click();
  await expect(page.locator('.card .title')).toHaveText('Fix navigation on smaller screens');
  await page.getByText('Save view',{exact:true}).click();
  await page.getByLabel('View name').fill('Triage');
  await page.getByRole('button',{name:'Save current filters'}).click();
  await page.getByText('Reset',{exact:true}).click();
  await expect(page.locator('.card .title')).toHaveCount(data.issues.length);
  await page.getByRole('link',{name:'Triage'}).click();
  await expect(page.locator('.card .title')).toHaveText('Fix navigation on smaller screens');
});

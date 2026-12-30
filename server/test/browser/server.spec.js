import { test, expect } from '@playwright/test';
test('from sign in to shared board, roadmap and read-only access', async ({ page }) => {
  const button = name => page.getByRole('button', {name, exact:true});
  const field = name => page.getByLabel(name, {exact:true});
  const nav = name => page.getByRole('navigation').getByText(name,{exact:true});
  const login = async role => {
    await field('Email').fill(role + '@example.test');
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
  await nav('Board').click();
  await page.keyboard.press('c');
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

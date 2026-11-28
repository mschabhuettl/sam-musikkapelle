import { test, expect } from '@playwright/test';
test('member creates a sheet with PDFs and exactly five difficulty choices', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const failedRequests = [];
  page.on('requestfailed', r => failedRequests.push(r.url()));
  let submitted = '';
  await page.route('**/api/**', async route => {
    const request = route.request();
    if (request.url().endsWith('/sheets/contributions') && request.method() === 'POST') {
      submitted = request.postData() ?? '';
      await route.fulfill({ json: { id: 'test-sheet', title: 'Mitglieder-Marsch' } });
    } else { await route.fulfill({ json: { data: [], totalCount: 0 } }); }
  });
  await page.goto('/');
  const save = page.getByRole('button', { name: 'Speichern', exact: true });
  await expect(save).toBeDisabled();
  await page.locator('#sheet-title').fill('Mitglieder-Marsch');
  await expect(page.locator('#sheet-collection')).toHaveCount(0);
  await page.locator('#sheet-difficulty').click();
  await expect(page.getByRole('option').filter({ hasText: /\S/ })).toHaveText(['A', 'B', 'C', 'D', 'E']);
  await page.getByRole('option', { name: 'C', exact: true }).click();
  await page.locator('#initial-pdfs').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(save).toBeDisabled();
  await page.locator('#initial-pdfs').setInputFiles([
    { name: 'score.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mock score') },
    { name: 'part.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mock part') },
  ]);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await save.click();
  await expect(page.getByLabel('Gespeichert', { exact: true })).toHaveText('Mitglieder-Marsch');
  expect(submitted).toContain('score.pdf');
  expect(submitted).toContain('part.pdf');
  expect(submitted).toContain('"difficultyLevel":4');
  expect(submitted).not.toContain('collectionId');
  await page.screenshot({ path: testInfo.outputPath('member-form.png'), fullPage: true });
  expect(errors).toEqual([]);
  expect(failedRequests).toEqual([]);
});

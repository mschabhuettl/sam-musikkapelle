import { test, expect } from '@playwright/test';

test('linked member recovers from failed save, retries and closes without reloading', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let member = { id: 'member-1', name: 'Bernhard Test', status: 'ACTIVE', instruments: [] };
  const user = { id: 'user-1', username: 'b.thiebet', firstName: 'Bernhard', lastName: 'Test' };
  let saves = 0;
  let releaseLink;
  const linkGate = new Promise(resolve => { releaseLink = resolve; });
  let releaseFailure;
  const failureGate = new Promise(resolve => { releaseFailure = resolve; });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && path === '/api/members') {
      return route.fulfill({ json: { data: [member], totalCount: 1 } });
    }
    if (path === '/api/admin/users/directory') {
      return route.fulfill({ json: { provider: 'keycloak', searchable: true } });
    }
    if (path === '/api/admin/users') return route.fulfill({ json: [user] });
    if (path === '/api/admin/users/user-1') return route.fulfill({ json: user });
    if (request.method() === 'PUT' && path === '/api/members/member-1/user/user-1') {
      await linkGate;
      member = { ...member, userId: user.id };
      return route.fulfill({ status: 204 });
    }
    if (request.method() === 'DELETE' && path === '/api/members/member-1/user') {
      delete member.userId;
      return route.fulfill({ status: 204 });
    }
    if (request.method() === 'PUT' && path === '/api/members/member-1') {
      saves++;
      if (saves === 1) {
        await failureGate;
        return route.fulfill({ status: 500, json: { message: 'Simulated save failure' } });
      }
      member = { ...member, ...request.postDataJSON(), id: 'member-1', userId: user.id };
      return route.fulfill({ status: 204 });
    }
    throw new Error(`Unexpected request: ${request.method()} ${path}`);
  });

  await page.goto('/?view=members&write=true');
  const openEditor = async () => {
    const row = page.getByTestId('member-row-member-1');
    await expect(row).toBeVisible();
    if (testInfo.project.name === 'mobile') {
      await row.locator('.actions-narrow button').click();
      await page.getByRole('menuitem', { name: 'Mitglied bearbeiten' }).click();
    } else {
      await page.getByTestId('btn-edit-member-member-1').locator('button').click();
    }
  };
  await openEditor();
  const dialog = page.getByRole('dialog', { name: 'Mitglied bearbeiten', exact: true });
  const save = dialog.getByRole('button', { name: 'Speichern', exact: true });
  await dialog.locator('#member-name').fill('Bernhard bearbeitet');
  await dialog.getByPlaceholder('Nach Name oder E-Mail suchen…').fill('b.thiebet');
  await page.getByRole('option').filter({ hasText: 'b.thiebet' }).click();
  await expect(save).toBeDisabled();
  await dialog.locator('#member-name').press('Enter');
  expect(saves).toBe(0);
  releaseLink();
  await expect(page.getByTestId('member-linked-member-1')).toHaveCount(1);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('#member-name')).toHaveValue('Bernhard bearbeitet');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(save).toBeDisabled();
  releaseFailure();
  await expect(page.getByText('Anfrage fehlgeschlagen', { exact: true })).toBeVisible();
  // No click, focus or reload after the failed response: the UI must recover by itself.
  await expect(save).toBeEnabled();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('#member-name')).toHaveValue('Bernhard bearbeitet');
  await save.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByTestId('member-row-member-1')).toContainText('Bernhard bearbeitet');
  await expect(page.getByTestId('member-linked-member-1')).toHaveCount(1);
  expect(saves).toBe(2);

  await openEditor();
  await dialog.getByRole('button', { name: 'Verknüpfung aufheben', exact: true }).click();
  await expect(page.getByTestId('member-linked-member-1')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(errors).toEqual([]);
});

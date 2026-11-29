import { test, expect } from '@playwright/test';

for (const canWrite of [false, true]) {
  test(`collection shows note metadata once for ${canWrite ? 'librarian' : 'member'}`, async ({ page }, testInfo) => {
    const errors = [];
    const requests = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/api/**', async route => {
      requests.push(new URL(route.request().url()).pathname);
      await route.fulfill({ json: { data: [
        {
          id: 'sheet-item', sheetId: 'colors', type: 'SHEET', identifier: 'K1',
          title: 'Colors of the Wind', composer: { name: 'Alan Menken' },
          arranger: { name: 'John Higgins' }, difficultyLevel: 4,
          genre: 'FILM_MUSIC', style: 'MODERN', yearOfComposition: 1995,
          sheetAttachmentCount: 2, instrumentationAttachmentCount: 3,
        },
        { id: 'empty-item', sheetId: 'empty', type: 'SHEET', identifier: 'K2', title: 'Ohne Angaben' },
        { id: 'text-item', type: 'TEXT', identifier: 'Pause', textContent: 'Kurze Pause' },
      ], totalCount: 3 } });
    });
    await page.goto(`/?view=collection&write=${canWrite}`);
    const table = page.getByTestId('collection-items-table');
    const headers = ['Nr.', 'Titel', 'Komponist', 'Arrangeur', 'Schwierigkeitsgrad', 'Genre', 'Stil', 'Jahr', '', 'Typ'];
    await expect(table.locator('thead th')).toHaveText(canWrite ? ['', ...headers, 'Aktionen'] : headers);
    await expect(table.getByRole('columnheader', { name: 'Anhänge', exact: true })).toHaveCount(1);
    const row = page.getByTestId('collection-item-row-sheet-item');
    await expect(row.getByRole('link', { name: 'Colors of the Wind' })).toHaveAttribute('href', '/sheets/colors');
    await expect(row.locator('td')).toHaveText([
      ...(canWrite ? [''] : []), '1', /Colors of the Wind\s*K1/, 'Alan Menken', 'John Higgins', 'C',
      'Filmmusik', 'Moderne', '1995', '5', 'Notenblatt', ...(canWrite ? [''] : []),
    ]);
    const empty = page.getByTestId('collection-item-row-empty-item');
    await expect(empty.locator('td')).toHaveText([
      ...(canWrite ? [''] : []), '2', /Ohne Angaben\s*K2/,
      '—', '—', '—', '—', '—', '—', '—', 'Notenblatt', ...(canWrite ? [''] : []),
    ]);
    await expect(page.getByTestId('text-content-text-item')).toHaveText('Kurze Pause');
    await expect(page.getByTestId('btn-edit-item-sheet-item')).toHaveCount(canWrite ? 1 : 0);
    await row.getByRole('cell', { name: '5', exact: true }).scrollIntoViewIfNeeded();
    await expect(row.getByRole('cell', { name: '5', exact: true })).toBeInViewport();
    expect(requests).toEqual(['/api/sheet-collections/test-collection/items']);
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('collection-columns.png'), fullPage: true });
  });
}

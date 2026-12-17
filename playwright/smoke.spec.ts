import { expect, test } from '@playwright/test';

test('opens demo repo, searches, and previews a matching file', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'CodeScope' })).toBeVisible();

  await page.getByRole('button', { name: 'Open demo repository' }).click();
  await expect(page.getByTestId('repo-stats')).toContainText('mini-repo');

  await page.getByLabel('Search query').fill('needle');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(page.getByTestId('results')).toBeVisible();
  const firstResult = page.getByTestId('result-item').first();
  await expect(firstResult).toBeVisible();
  await firstResult.click();

  await expect(page.getByTestId('file-preview')).toBeVisible();
  await expect(page.locator('.file-line.active')).toBeVisible();
  await expect(page.locator('.file-line.active .match-highlight')).toContainText(/needle/i);
});

test('browses local folders in the picker and opens the selected folder', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open demo repository' }).click();
  await expect(page.getByTestId('repo-stats')).toContainText('mini-repo');

  await page.getByRole('button', { name: 'Browse…' }).click();
  const picker = page.getByTestId('folder-picker');
  await expect(picker).toBeVisible();
  await expect(picker.locator('.folder-path')).toContainText('mini-repo');

  await picker.getByRole('button', { name: 'src', exact: true }).click();
  await expect(picker.locator('.folder-path')).toContainText('/src');
  await picker.getByRole('button', { name: '↑ Up' }).click();
  await expect(picker.getByRole('button', { name: 'docs', exact: true })).toBeVisible();

  await picker.getByRole('button', { name: 'Open this folder' }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByTestId('repo-stats')).toContainText('mini-repo');
});

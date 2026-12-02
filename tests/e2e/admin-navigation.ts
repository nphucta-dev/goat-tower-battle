import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function adminNav(page: Page, name: string) {
  if ((page.viewportSize()?.width ?? 1440) <= 700) {
    await page.getByRole('button', { name: 'Mở menu quản trị', exact: true }).click();
    await page.getByRole('dialog', { name: 'Menu quản trị', exact: true }).getByRole('button', { name, exact: true }).click();
  } else await page.getByRole('navigation', { name: 'Điều hướng quản trị' }).getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
}

import {expect, test} from '@playwright/test';
import {setupGedcomRoute} from './helpers';

// In test.ged, Bonifacy Gibbs (I1) and Jarmila Valenta have children Asim
// and Marie; Marie and Tom Matsumoto have a child Gandalf. Bonifacy's parents
// are Mervyn and (grand)parents Radobod.
const URL = '/#/view?url=https://example.org/family.ged&indi=I1';

test.describe('Selection behavior', () => {
  test.beforeEach(async ({context}) => {
    await setupGedcomRoute(context);
  });

  test('reorders and trims the tree by default', async ({page}) => {
    await page.goto(URL);
    const chart = page.getByTestId('chart');
    await expect(chart).toContainText('Radobod');
    await chart.getByText('Marie').click({force: true});
    await expect(page).toHaveURL(/indi=I4/);
    await expect(chart).not.toContainText('Asim');
    await expect(chart.locator('.focus-dim')).toHaveCount(0);
  });

  test('dims unrelated branches and keeps the tree', async ({page}) => {
    await page.goto(`${URL}&sb=d`);
    const chart = page.getByTestId('chart');
    await expect(chart).toContainText('Asim');
    await expect(chart.locator('.focus-selected')).not.toHaveCount(0);

    await chart.getByText('Marie').click({force: true});
    await expect(page).toHaveURL(/indi=I4/);
    for (const name of ['Radobod', 'Asim', 'Marie', 'Gandalf']) {
      await expect(chart).toContainText(name);
    }
    await expect(chart.locator('.focus-dim').first()).toBeVisible();
    await expect(
      chart.locator('.focus-dim').filter({hasText: 'Asim'}).first(),
    ).toBeVisible();
    await expect(
      chart.locator('.focus-dim').filter({hasText: 'Gandalf'}),
    ).toHaveCount(0);
    await expect(
      chart.locator('.focus-selected').filter({hasText: 'Marie'}).first(),
    ).toBeVisible();
  });

  test('keeps the tree unchanged without dimming', async ({page}) => {
    await page.goto(`${URL}&sb=l`);
    const chart = page.getByTestId('chart');
    await chart.getByText('Marie').click({force: true});
    await expect(page).toHaveURL(/indi=I4/);
    for (const name of ['Radobod', 'Asim', 'Marie', 'Gandalf']) {
      await expect(chart).toContainText(name);
    }
    await expect(chart.locator('.focus-dim')).toHaveCount(0);
    await expect(
      chart.locator('.focus-selected').filter({hasText: 'Marie'}).first(),
    ).toBeVisible();
  });

  test('is chosen in the settings', async ({page}) => {
    await page.goto(URL);
    await page.getByText('Settings', {exact: true}).click();
    await page.getByText('keep the tree, dim unrelated branches').click();
    await expect(page).toHaveURL(/[?&]sb=d(&|$)/);
    await page.getByText('reorder and trim the tree').click();
    await expect(page).not.toHaveURL(/[?&]sb=/);
  });

  test('re-roots when the selection is not in the chart', async ({page}) => {
    await page.goto(`${URL}&sb=l&gu=0`);
    const chart = page.getByTestId('chart');
    await expect(chart).not.toContainText('Mervyn');
    await page.goto(
      `/#/view?url=https://example.org/family.ged&indi=I7&sb=l&gu=0`,
    );
    await expect(chart).toContainText('Mervyn');
  });

  test.describe('switching the setting', () => {
    const DIM = 'keep the tree, dim unrelated branches';
    const LOCK = 'keep the tree unchanged';
    const REORDER = 'reorder and trim the tree';
    const ALL = ['Radobod', 'Asim', 'Marie', 'Gandalf'];

    test('dim to lock keeps the tree', async ({page}) => {
      await page.goto(`${URL}&sb=d`);
      const chart = page.getByTestId('chart');
      await expect(chart.getByText('Marie')).toBeVisible();
      await chart.getByText('Marie').click({force: true});
      await expect(page).toHaveURL(/indi=I4/);
      await page.getByText('Settings', {exact: true}).click();
      await page.getByText(LOCK).click();
      await expect(page).toHaveURL(/[?&]sb=l(&|$)/);
      for (const name of ALL) {
        await expect(chart).toContainText(name);
      }
      await expect(chart.locator('.focus-dim')).toHaveCount(0);
      await expect(
        chart.locator('.focus-selected').filter({hasText: 'Marie'}).first(),
      ).toBeVisible();
    });

    test('lock to dim keeps the tree and dims around the selection', async ({
      page,
    }) => {
      await page.goto(`${URL}&sb=l`);
      const chart = page.getByTestId('chart');
      await expect(chart.getByText('Marie')).toBeVisible();
      await chart.getByText('Marie').click({force: true});
      await page.getByText('Settings', {exact: true}).click();
      await page.getByText(DIM).click();
      for (const name of ALL) {
        await expect(chart).toContainText(name);
      }
      await expect(
        chart.locator('.focus-dim').filter({hasText: 'Asim'}).first(),
      ).toBeVisible();
    });

    test('locked to reorder rebuilds around the selection, and back', async ({
      page,
    }) => {
      await page.goto(`${URL}&sb=d`);
      const chart = page.getByTestId('chart');
      await expect(chart.getByText('Marie')).toBeVisible();
      await chart.getByText('Marie').click({force: true});
      await page.getByText('Settings', {exact: true}).click();
      await page.getByText(REORDER).click();
      await expect(chart).not.toContainText('Asim');
      await expect(chart).toContainText('Gandalf');
      await expect(chart.locator('.focus-dim')).toHaveCount(0);
      await expect(chart.locator('.focus-selected')).toHaveCount(0);

      // Locking again keeps the tree as it is now.
      await page.getByText(LOCK).click();
      await expect(chart).not.toContainText('Asim');
      await expect(chart).toContainText('Gandalf');
    });

    test('other settings keep the locked tree', async ({page}) => {
      await page.goto(`${URL}&sb=l`);
      const chart = page.getByTestId('chart');
      await expect(chart.getByText('Marie')).toBeVisible();
      await chart.getByText('Marie').click({force: true});
      await page.getByText('Settings', {exact: true}).click();
      await page.getByText('by sex', {exact: true}).click();
      await page.getByText('hide', {exact: true}).first().click();
      for (const name of ALL) {
        await expect(chart).toContainText(name);
      }
      const above = page
        .locator('form.details .item')
        .filter({hasText: 'Generations above'});
      await above.getByText('limit to', {exact: true}).click();
      await above.locator('input[type="number"]').fill('1');
      await expect(chart).not.toContainText('Radobod');
      for (const name of ['Mervyn', 'Asim', 'Marie', 'Gandalf']) {
        await expect(chart).toContainText(name);
      }
      await expect(
        chart.locator('.focus-selected').filter({hasText: 'Marie'}).first(),
      ).toBeVisible();
    });
  });
});

test('keeps the dimmed tree after a reload', async ({context, page}) => {
  await setupGedcomRoute(context);
  await page.goto(`${URL}&sb=d`);
  const chart = page.getByTestId('chart');
  await chart.getByText('Marie').click({force: true});
  await expect(page).toHaveURL(/indi=I4/);
  await page.reload();
  for (const name of ['Radobod', 'Asim', 'Marie', 'Gandalf']) {
    await expect(chart).toContainText(name);
  }
  await expect(chart.locator('.focus-dim').first()).toBeVisible();
});

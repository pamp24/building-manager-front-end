const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const en = JSON.parse(fs.readFileSync('src/assets/i18n/en.json', 'utf8'));
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const path of ['/statement/list', '/statement/dashboard']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const user = { id: 5, role: 'BuildingManager', currentBuildingId: 7, buildingMember: true, firstName: 'Test', lastName: 'Manager' };
      await context.addInitScript((user) => {
        localStorage.setItem('oikio.language', 'en');
        localStorage.setItem('currentUser', JSON.stringify(user));
        localStorage.setItem('token', 'test-token');
        localStorage.setItem('buildingId', '7');
      }, user);
      let canImport = false;
      let paid = 20,
        cash = 150,
        failed = false;
      const posts = [];
      const building = {
        id: 7,
        name: 'Athena',
        buildingCode: 'OIK-7',
        street1: 'Test street',
        city: 'Athens',
        apartmentCount: 1,
        managerId: 5
      };
      const statement = {
        id: 9,
        buildingId: 7,
        code: 'NOV-26',
        month: 'November 2026',
        status: 'ISSUED',
        isPaid: false,
        total: 100,
        startDate: '2026-11-01T00:00:00',
        endDate: '2026-11-30T00:00:00',
        description: 'Test',
        hasPayments: true
      };
      await context.route('**/api/**', async (route) => {
        const req = route.request(),
          p = new URL(req.url()).pathname;
        let body = [];
        if (p.endsWith('/auth/me')) body = user;
        if (p.includes('/buildings/my-managed-buildings') || p.endsWith('/buildings/my-buildings') || p.endsWith('/finance/buildings'))
          body = [building];
        if (p === '/api/v1/buildings/7') body = building;
        if (p.includes('/expenses/statements/building/7/')) body = [statement];
        if (p.includes('/payments/statement/9/users'))
          body = [
            {
              userId: 6,
              userFirstName: 'Alice',
              userLastName: 'Resident',
              apartmentId: 11,
              apartmentNumber: 'A1',
              apartmentFloor: '1',
              amountToPay: 100,
              paidAmount: paid,
              status: 'PARTIALLY_PAID'
            }
          ];
        if (p.includes('/dashboard'))
          body = {
            buildingId: 7,
            totalIssued: 1,
            totalPaid: 0,
            totalPending: 1,
            totalExpired: 0,
            totalIncome: paid,
            totalDebt: 100 - paid,
            totalCancelled: 0,
            totalDraft: 0,
            monthlyStats: [],
            monthlyAmountStats: []
          };
        if (p.endsWith('/unrecorded-cash'))
          body = canImport ? [{ id: 42, apartment: 'A1', bill: 'NOV-26', amount: 15, paymentDate: '2026-11-27T09:00:00' }] : [];
        if (p.endsWith('/payments/42/import') && req.method() === 'POST') {
          cash += 15;
          canImport = false;
          return route.fulfill({ status: 204 });
        }
        if (p.endsWith('/summary'))
          body = { totalAmount: 100, totalPaid: paid, totalPending: 100 - paid, paidPercent: paid, percentPaid: paid };
        if (p.endsWith('/payments') && req.method() === 'POST') {
          const data = req.postDataJSON();
          posts.push(data);
          if (!failed) {
            failed = true;
            return route.fulfill({
              status: 409,
              contentType: 'application/json',
              body: JSON.stringify({ message: 'Record the opening balances first.' })
            });
          }
          paid += data.amount;
          cash += data.amount;
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ id: 100, amount: data.amount, paymentMethod: 'CASH' })
          });
        }
        if (p.endsWith('/treasury'))
          body = {
            buildingId: 7,
            buildingName: 'Athena',
            buildingCode: 'OIK-7',
            canManage: true,
            initialized: true,
            version: 0,
            openingDate: '2026-11-01',
            reserveTarget: 500,
            bankName: 'Test',
            beneficiary: 'Building',
            iban: null,
            bankBalance: 1200,
            cashBalance: cash,
            totalBalance: 1200 + cash,
            availableAboveReserve: 700 + cash,
            reserveShortfall: 0,
            monthIncome: cash - 150,
            monthExpenses: 0,
            lastRecordedAt: null,
            transactions: [],
            page: 0,
            totalPages: 0,
            totalElements: 0
          };
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (d) => d.accept());
      await page.goto('http://127.0.0.1:4303' + path);
      if (path.endsWith('/list')) {
        await expect(page.locator('app-statement-list-table a.btn-link-success').first()).toBeVisible({ timeout: 60000 });
        await page.locator('app-statement-list-table a.btn-link-success').first().click();
        await page.locator('app-statement-list-table a.btn-link-primary').first().click();
      } else {
        await expect(page.locator('app-user-payments-table a.btn-link-primary').first()).toBeVisible({ timeout: 60000 });
        await page.locator('app-user-payments-table a.btn-link-primary').first().click();
      }
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.locator('input[type=checkbox]').uncheck();
      await dialog.locator('input[type=number]').fill('30');
      await dialog.getByRole('button', { name: en.Save, exact: true }).click();
      await expect(dialog.locator('[role=alert]')).toContainText(en['Record the opening balances first.']);
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: en.Save, exact: true }).click();
      await expect(dialog).not.toBeVisible();
      assert.equal(posts.length, 2);
      assert.equal(posts[0].requestKey, posts[1].requestKey);
      assert.equal(posts[1].amount, 30);
      assert.equal(posts[1].apartmentId, 11);
      assert.equal(posts[1].statementId, 9);
      assert.equal(posts[1].paymentMethod, 'CASH');
      await page.goto('http://127.0.0.1:4303/dashboard/finance');
      await expect(page.locator('.balance-card').nth(2)).toContainText('180.00');
      canImport = true;
      await page.reload();
      await expect(page.getByRole('button', { name: en['Record in treasury'], exact: true })).toBeVisible();
      await page.getByRole('button', { name: en['Record in treasury'], exact: true }).click();
      await expect(page.locator('.balance-card').nth(2)).toContainText('195.00');
      await expect(page.getByRole('button', { name: en['Record in treasury'], exact: true })).toHaveCount(0);
      assert.equal(paid, 50);
      assert.equal(posts.length, 2);
      assert.deepEqual(errors, [], path + ' runtime errors');
      console.log('PASS ' + path + ': cash receipt, visible error, stable retry, finance balance');
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

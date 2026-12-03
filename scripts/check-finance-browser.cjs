const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const dictionaries = Object.fromEntries(
  ['gr', 'en', 'fr', 'cn', 'de', 'es', 'he'].map((l) => [l, JSON.parse(fs.readFileSync('src/assets/i18n/' + l + '.json', 'utf8'))])
);
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const lang of ['gr', 'en', 'fr', 'cn', 'de', 'es', 'he']) {
      const dict = dictionaries[lang];
      const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
      const user = { id: 5, role: 'BuildingManager', currentBuildingId: 7, buildingMember: true, firstName: 'Test', lastName: 'Manager' };
      await context.addInitScript(
        ({ lang, user }) => {
          localStorage.setItem('oikio.language', lang);
          localStorage.setItem('currentUser', JSON.stringify(user));
          localStorage.setItem('token', 'test-token');
          localStorage.setItem('buildingId', '7');
        },
        { lang, user }
      );
      let initialized = true,
        canManage = true,
        cash = 150,
        paid = 20,
        receiptCount = 0;
      const posts = [];
      await context.route('**/api/**', async (route) => {
        const request = route.request(),
          path = new URL(request.url()).pathname;
        let body = [];
        if (path.endsWith('/auth/me')) body = user;
        if (path.endsWith('/finance/buildings')) body = [{ id: 7, name: 'Πολυκατοικία Αθηνά', buildingCode: 'OIK-007' }];
        if (path.endsWith('/treasury'))
          body = {
            buildingId: 7,
            buildingName: 'Πολυκατοικία Αθηνά',
            buildingCode: 'OIK-007',
            canManage,
            initialized,
            version: 0,
            openingDate: '2026-11-01',
            reserveTarget: 500,
            bankName: 'Test Bank',
            beneficiary: 'Building',
            iban: 'GR1601101250000000012300695',
            bankBalance: 1200,
            cashBalance: cash,
            totalBalance: 1200 + cash,
            availableAboveReserve: 700 + cash,
            reserveShortfall: 0,
            monthIncome: cash - 150,
            monthExpenses: 0,
            lastRecordedAt: null,
            transactions: receiptCount
              ? [
                  {
                    id: 22,
                    kind: 'INCOME',
                    account: 'CASH',
                    amount: 30,
                    bankDelta: 0,
                    cashDelta: 30,
                    category: 'COMMON_CHARGES',
                    description: 'Πληρωμή χρήστη',
                    reference: 'R-12',
                    occurredOn: '2026-11-27',
                    createdAt: '2026-11-27T12:00:00',
                    createdByName: 'Test Manager',
                    reversed: false,
                    reversalOfId: null,
                    debtId: 11
                  }
                ]
              : [],
            page: 0,
            totalPages: receiptCount ? 1 : 0,
            totalElements: receiptCount
          };
        if (path.endsWith('/grouped-debts'))
          body = [{ id: 11, apartment: 'A1', bill: 'November', amountDue: 100, amountPaid: paid, remaining: 100 - paid }];
        if (request.method() === 'POST' && path.endsWith('/grouped-receipts')) {
          const data = request.postDataJSON();
          posts.push(data);
          cash += data.amount;
          paid += data.amount;
          receiptCount++;
          return route.fulfill({ status: 204 });
        }
        if (request.method() === 'POST' && path.endsWith('/setup')) {
          initialized = true;
          return route.fulfill({ status: 204 });
        }
        if (request.method() === 'POST' && path.endsWith('/reverse')) {
          cash -= 30;
          paid -= 30;
          receiptCount = 0;
          return route.fulfill({ status: 204 });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto((process.env.FINANCE_BASE_URL || 'http://localhost:4200') + '/dashboard/finance');
      const root = page.locator('app-finance');
      await expect(root.locator('h2')).toHaveText(dict['Building finances'], { timeout: 60000 });
      await expect(root.locator('.balance-card')).toHaveCount(3);
      await expect(root).not.toContainText(dict['Reserve target']);

      await expect(root.locator('.table-empty')).toContainText(dict['No transactions found.']);
      if (lang === 'gr') {
        await root.getByRole('button', { name: dict['Record cash payment'] }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await dialog.locator('select').selectOption({ index: 1 });
        await dialog.locator('input[formControlName="amount"]').fill('30');
        await dialog.locator('input[formControlName="reference"]').fill('R-12');
        await dialog.getByRole('button', { name: dict['Confirm receipt'] }).click();
        await expect(dialog).not.toBeVisible();
        await expect(root.locator('.ledger')).toContainText('Πληρωμή χρήστη');
        assert.equal(posts.length, 1);
        assert.equal(posts[0].account, 'CASH');
        assert.equal(posts[0].debtId, 11);
        assert.equal(posts[0].amount, 30);
        assert.match(posts[0].requestKey, /^[0-9a-f-]{36}$/);
        await root.getByRole('button', { name: dict['Common Expenses'], exact: true }).click();
        await expect(root.locator('tbody tr').first()).toContainText('50');
        await root.getByRole('button', { name: dict['Transactions'], exact: true }).click();
        await root.getByRole('button', { name: dict['Reverse'], exact: true }).click();
        await page.getByRole('dialog').locator('textarea').fill('Correction');
        await page.getByRole('dialog').getByRole('button', { name: dict['Reverse'], exact: true }).click();
        await expect(root.locator('.table-empty')).toContainText(dict['No transactions found.']);
        await expect(page.locator('ngb-modal-window')).toHaveCount(0);
        assert.ok(
          await page.evaluate(
            () =>
              document.querySelector('.finance-page').getBoundingClientRect().left >=
              document.querySelector('.pc-sidebar').getBoundingClientRect().right
          ),
          'Sidebar overlaps finance content'
        );
        await page.screenshot({ path: 'tmp/finance-final-desktop.png', fullPage: false });
        await page.setViewportSize({ width: 390, height: 844 });
        assert.ok(await root.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Finance overflows mobile');
        assert.ok(await root.locator('.filter-grid').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Filters overflow mobile');
        await page.screenshot({ path: 'tmp/finance-mobile.png', fullPage: true });
        await page.setViewportSize({ width: 1440, height: 1100 });
        initialized = false;
        await page.reload();
        await expect(root.getByRole('button', { name: dict['Set up treasury'] })).toBeVisible();
        await root.getByRole('button', { name: dict['Set up treasury'] }).click();
        await expect(page.getByRole('dialog').locator('input[formControlName="cashBalance"]')).toBeVisible();
        await page.getByRole('dialog').getByRole('button', { name: dict['Close'], exact: true }).click();
        initialized = true;
        canManage = false;
        await page.reload();
        await expect(root.locator('.balance-card')).toHaveCount(3);
        await expect(root).not.toContainText(dict['Reserve target']);
        await expect(root.getByRole('button', { name: dict['Record cash payment'] })).toHaveCount(0);
      }
      assert.deepEqual(errors, [], lang + ': runtime errors');
      console.log('PASS finance ' + lang);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const dict = JSON.parse(fs.readFileSync('src/assets/i18n/en.json', 'utf8'));
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const account of ['CASH', 'BANK', 'MIXED']) {
      const context = await browser.newContext({ viewport: { width: 1536, height: 1050 } });
      const user = { id: 5, role: 'BuildingManager', buildingMember: true, currentBuildingId: 7, firstName: 'Test', lastName: 'Manager' };
      await context.addInitScript((user) => {
        localStorage.setItem('oikio.language', 'en');
        localStorage.setItem('currentUser', JSON.stringify(user));
        localStorage.setItem('token', 'test-token');
        localStorage.setItem('buildingId', '7');
      }, user);
      let issued = false,
        uploads = 0,
        downloadRequests = 0;
      const issues = [];
      const receiptId = 'b3c2d3e4-2222-4333-8444-123456789012';
      const building = {
        id: 7,
        name: 'Athena',
        buildingCode: 'OIK-7',
        street1: 'Athens street',
        city: 'Athens',
        managerId: 5,
        managerFullName: 'Test Manager'
      };
      const payment = {
        id: 1,
        kind: 'INCOME',
        account: 'CASH',
        amount: 17,
        bankDelta: 0,
        cashDelta: 17,
        category: 'COMMON_CHARGES',
        description: 'Cash receipt NOV-26',
        occurredOn: '2026-11-28',
        createdAt: '2026-11-28T10:00:00',
        createdByName: 'Manager',
        reversed: false,
        paymentId: 100,
        debtId: null,
        allocations: [
          { debtId: 11, category: 'COMMON', description: 'Cleaning', amount: 9.5 },
          { debtId: 12, category: 'HEATING', description: 'Heating', amount: 7.5 }
        ]
      };
      await context.route('**/api/**', async (route) => {
        const r = route.request(),
          p = new URL(r.url()).pathname;
        let body = [];
        if (p.endsWith('/auth/me')) body = user;
        if (p.endsWith('/my-managed-buildings') || p.endsWith('/finance/buildings')) body = [building];
        if (p.endsWith('/buildings/7')) body = building;
        if (p.endsWith('/apartments/building/7/list'))
          body = [{ id: 10, number: 'A1', floor: '1', commonPercent: 1000, elevatorPercent: 1000, heatingPercent: 1000 }];
        if (p.includes('/expenses/statements/next-code/7'))
          return route.fulfill({ status: 200, contentType: 'text/plain', body: 'NOV-26' });
        if (p.endsWith('/expenses/receipts/building/7') && r.method() === 'POST') {
          uploads++;
          assert.match(r.headers()['content-type'], /multipart\/form-data/);
          assert.ok(r.postDataBuffer().includes(Buffer.from('proof.pdf')));
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ id: receiptId, name: 'proof.pdf', contentType: 'application/pdf', size: 20 })
          });
        }
        if (p.endsWith('/expenses/receipts/' + receiptId)) {
          downloadRequests++;
          assert.equal(r.headers().authorization, 'Bearer test-token');
          return route.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.7\nreceipt') });
        }
        if (p.endsWith('/expenses/statements/7/createAndSend') && r.method() === 'POST') {
          const data = r.postDataJSON();
          issues.push(data);
          issued = true;
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ...data, id: 23, buildingId: 7, items: data.items.map((i, n) => ({ ...i, id: 100 + n })) })
          });
        }
        if (p.endsWith('/treasury')) {
          const transactions = [payment];
          if (issued)
            transactions.push(
              ...issues[0].items.map((i, n) => ({
                id: 10 + n,
                kind: 'EXPENSE',
                account: i.expenseAccount,
                amount: i.price,
                bankDelta: i.expenseAccount === 'BANK' ? -i.price : 0,
                cashDelta: i.expenseAccount === 'CASH' ? -i.price : 0,
                category: i.category,
                description: i.descriptionItem,
                reference: 'NOV-26',
                occurredOn: '2026-11-28',
                createdAt: '2026-11-28T11:00:00',
                createdByName: 'Manager',
                reversed: false,
                expenseStatementId: 23,
                receiptId: i.receiptId,
                receiptName: i.receiptId ? 'proof.pdf' : null,
                allocations: []
              }))
            );
          body = {
            buildingId: 7,
            buildingName: 'Athena',
            buildingCode: 'OIK-7',
            canManage: true,
            initialized: true,
            version: 0,
            openingDate: '2026-11-01',
            bankName: 'Bank',
            beneficiary: 'Building',
            iban: null,
            bankBalance:
              300 - (issued ? issues[0].items.filter((i) => i.expenseAccount === 'BANK').reduce((sum, i) => sum + i.price, 0) : 0),
            cashBalance:
              117 - (issued ? issues[0].items.filter((i) => i.expenseAccount === 'CASH').reduce((sum, i) => sum + i.price, 0) : 0),
            totalBalance: issued ? 400 : 417,
            monthIncome: 17,
            monthExpenses: issued ? 17 : 0,
            lastRecordedAt: null,
            transactions,
            page: 0,
            totalPages: 1,
            totalElements: transactions.length
          };
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (d) => d.accept());
      await page.goto('http://127.0.0.1:4303/dashboard/finance');
      const finance = page.locator('app-finance');
      await expect(finance.locator('tbody tr')).toHaveCount(1, { timeout: 60000 });
      await expect(finance.locator('tbody tr').first().locator('td').nth(4)).toContainText('17.00');
      await finance.locator('summary').click();
      await expect(finance.locator('details')).toContainText('9.50');
      await expect(finance.locator('details')).toContainText('7.50');
      await finance.getByRole('button', { name: dict['Other movement'], exact: true }).click();
      const financeCategories = await page
        .getByRole('dialog')
        .locator('select[formControlName=category] option')
        .evaluateAll((options) => options.map((o) => o.value));
      await page.getByRole('dialog').getByRole('button', { name: dict.Close, exact: true }).click();
      await page.goto('http://127.0.0.1:4303/statement/create');
      const form = page.locator('app-statement-create');
      await expect(form.locator('input[formControlName=code]')).toHaveValue('NOV-26', { timeout: 60000 });
      await form.locator('select[formControlName=type]').selectOption({ label: dict.New });
      for (let i = 0; i < 2; i++) {
        await form.locator('.input-group button').nth(i).click();
        await page.locator('.ngb-dp-day:not(.disabled)').filter({ hasText: /^28$/ }).first().click();
      }
      await form.locator('select[formControlName=expenseAccount]').selectOption(account === 'MIXED' ? 'CASH' : account);
      const createCategories = await form
        .locator('select[formControlName=category]')
        .first()
        .locator('option')
        .evaluateAll((options) => options.map((o) => o.value).filter(Boolean));
      assert.deepEqual(createCategories, financeCategories);
      assert.equal(createCategories.length, 9);
      assert.ok(createCategories.includes('BOILER') && createCategories.includes('OWNERS') && createCategories.includes('OTHER'));
      await form.locator('select[formControlName=category]').first().selectOption('COMMON');
      await form.locator('input[formControlName=descriptionItem]').first().fill('Cleaning');
      await form.locator('input[formControlName=price]').first().fill('9.50');
      await form
        .locator('input[type=file]')
        .first()
        .setInputFiles({ name: 'proof.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nreceipt') });
      await expect(form.getByRole('button', { name: 'proof.pdf', exact: true })).toBeVisible();
      await form.getByRole('button', { name: dict.Addition, exact: true }).click();
      await form.locator('select[formControlName=category]').nth(1).selectOption('HEATING');
      await form.locator('input[formControlName=descriptionItem]').nth(1).fill('Heating');
      await form.locator('input[formControlName=price]').nth(1).fill('7.50');
      await form
        .locator('select[formControlName=expenseAccount]')
        .nth(1)
        .selectOption(account === 'MIXED' ? 'BANK' : account);
      await expect(form.locator('select[formControlName=expenseAccount]')).toHaveCount(2);
      assert.equal(
        await form
          .locator('select[formControlName=expenseAccount]')
          .first()
          .evaluate((el) => el.closest('tr') !== null),
        true
      );
      const attachBox = await form.locator('app-expense-receipt-field .receipt-action').first().boundingBox();
      const deleteBox = await form.locator('a.btn-link-danger').first().boundingBox();
      assert.ok(
        Math.abs(attachBox.width - deleteBox.width) <= 1 && Math.abs(attachBox.height - deleteBox.height) <= 1,
        'Receipt button should match delete size'
      );

      if (account === 'MIXED') await page.screenshot({ path: 'tmp/expense-row-accounts.png', fullPage: true });
      await form.getByRole('button', { name: dict['Create & Send'] || 'Create & Send', exact: true }).click();
      await expect.poll(() => issues.length).toBe(1);
      assert.equal(uploads, 1);
      assert.equal(issues[0].expenseAccount, undefined);
      assert.deepEqual(
        issues[0].items.map((i) => i.expenseAccount),
        account === 'MIXED' ? ['CASH', 'BANK'] : [account, account]
      );
      assert.equal(issues[0].items[0].receiptId, receiptId);
      assert.match(issues[0].issueRequestKey, /^[0-9a-f-]{36}$/);
      await page.goto('http://127.0.0.1:4303/dashboard/finance');
      await expect(page.locator('app-finance tbody tr')).toHaveCount(3);
      await expect(page.locator('.balance-card').nth(1)).toContainText(
        account === 'BANK' ? '283.00' : account === 'MIXED' ? '292.50' : '300.00'
      );
      await expect(page.locator('.balance-card').nth(2)).toContainText(
        account === 'CASH' ? '100.00' : account === 'MIXED' ? '107.50' : '117.00'
      );
      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: dict.Receipt + ': proof.pdf', exact: true }).click();
      const download = await downloadPromise;
      assert.equal(download.suggestedFilename(), 'proof.pdf');
      assert.equal(downloadRequests, 1);
      assert.deepEqual(errors, [], account + ' runtime errors');
      console.log(
        'PASS ' + account + ': full 17 EUR history, nine matching categories, receipt upload, issue paid expenses, private receipt download'
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

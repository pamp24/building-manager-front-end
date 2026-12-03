const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1080 } });
      const user = { id: 1, role: 'Admin', buildingMember: true, firstName: 'Test', lastName: 'Admin' };
      await context.addInitScript((user) => {
        localStorage.setItem('oikio.language', 'en');
        localStorage.setItem('currentUser', JSON.stringify(user));
        localStorage.setItem('token', 'test-token');
      }, user);
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' }),
        year = Number(today.slice(0, 4));
      const catalog = {
        currency: 'EUR',
        annualDiscountBasisPoints: 1500,
        businessVatBasisPoints: 2400,
        plans: [
          {
            id: 'INDIVIDUAL_FREE',
            taxTreatment: 'INCLUSIVE',
            quoteOnly: false,
            maxBuildings: 1,
            maxApartments: 5,
            includedApartments: 5,
            monthlyBaseCents: 0,
            extraApartmentMonthlyCents: 0
          },
          {
            id: 'INDIVIDUAL_PLUS',
            taxTreatment: 'INCLUSIVE',
            quoteOnly: false,
            maxBuildings: 1,
            maxApartments: null,
            includedApartments: 5,
            monthlyBaseCents: 990,
            extraApartmentMonthlyCents: 100
          },
          {
            id: 'INDIVIDUAL_EXTENDED',
            taxTreatment: 'INCLUSIVE',
            quoteOnly: true,
            maxBuildings: null,
            maxApartments: null,
            includedApartments: null,
            monthlyBaseCents: null,
            extraApartmentMonthlyCents: null
          },
          {
            id: 'BUSINESS_STARTER',
            taxTreatment: 'EXCLUSIVE',
            quoteOnly: false,
            maxBuildings: 5,
            maxApartments: 50,
            includedApartments: 50,
            monthlyBaseCents: 2990,
            extraApartmentMonthlyCents: 0
          },
          {
            id: 'BUSINESS_GROWTH',
            taxTreatment: 'EXCLUSIVE',
            quoteOnly: false,
            maxBuildings: 20,
            maxApartments: 250,
            includedApartments: 250,
            monthlyBaseCents: 7990,
            extraApartmentMonthlyCents: 0
          },
          {
            id: 'BUSINESS_ENTERPRISE',
            taxTreatment: 'EXCLUSIVE',
            quoteOnly: true,
            maxBuildings: null,
            maxApartments: null,
            includedApartments: null,
            monthlyBaseCents: null,
            extraApartmentMonthlyCents: null
          }
        ]
      };
      let rows = [],
        receipts = [],
        fail = false;
      const posts = [];
      const overview = () => ({
        asOf: today,
        year,
        currency: 'EUR',
        totalSubscriptions: rows.length,
        activeSubscriptions: rows.filter((s) => s.status === 'ACTIVE').length,
        paidSubscriptions: rows.filter((s) => s.status === 'ACTIVE').length,
        freeSubscriptions: 0,
        pendingSubscriptions: rows.filter((s) => s.status === 'PENDING').length,
        scheduledSubscriptions: 0,
        expiredSubscriptions: 0,
        cancelledSubscriptions: rows.filter((s) => s.status === 'CANCELLED').length,
        expiringSoon: 0,
        monthlyEquivalentCents: rows.filter((s) => s.status === 'ACTIVE').reduce((sum, s) => sum + s.grossCents, 0),
        collectedThisMonthCents: receipts.reduce((sum, r) => sum + r.amountCents, 0),
        collectedYearCents: receipts.reduce((sum, r) => sum + r.amountCents, 0),
        months: Array.from({ length: 12 }, (_, i) => ({
          month: year + '-' + String(i + 1).padStart(2, '0'),
          collectedCents: i === Number(today.slice(5, 7)) - 1 ? receipts.reduce((s, r) => s + r.amountCents, 0) : 0,
          newSubscriptions: 0
        })),
        plans: catalog.plans.map((p) => ({
          planId: p.id,
          active: rows.filter((s) => s.planId === p.id && s.status === 'ACTIVE').length,
          paying: 0,
          monthlyEquivalentCents: 0
        }))
      });
      await context.route('**/api/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          p = url.pathname;
        if (p.endsWith('/auth/me')) return route.fulfill({ json: user });
        if (p.endsWith('/pricing')) return route.fulfill({ json: catalog });
        if (p === '/api/v1/users')
          return route.fulfill({ json: [{ id: 6, fullName: 'Test Customer', email: 'customer@example.test', deleted: false }] });
        if (p.endsWith('/admin/finance/overview')) {
          if (fail) {
            fail = false;
            return route.fulfill({ status: 500, json: { error: 'Temporary outage' } });
          }
          return route.fulfill({ json: overview() });
        }
        if (p.endsWith('/admin/finance/subscriptions') && req.method() === 'POST') {
          const d = req.postDataJSON();
          posts.push(d);
          const row = {
            id: 1,
            ...d,
            customer: 'Test Customer',
            email: 'customer@example.test',
            endDate: today,
            grossCents: 990,
            paidCents: 0,
            balanceCents: 990,
            status: 'PENDING',
            currency: 'EUR'
          };
          rows.push(row);
          return route.fulfill({ status: 201, json: row });
        }
        if (p.endsWith('/admin/finance/subscriptions')) {
          let filtered = rows;
          if (url.searchParams.get('search')) filtered = rows.filter((s) => s.customer.includes(url.searchParams.get('search')));
          return route.fulfill({ json: { content: filtered, totalElements: filtered.length, number: 0, size: 15 } });
        }
        if (/\/subscriptions\/\d+\/receipts$/.test(p) && req.method() === 'POST') {
          const d = req.postDataJSON();
          posts.push(d);
          rows[0].paidCents += d.amountCents;
          rows[0].balanceCents -= d.amountCents;
          rows[0].status = rows[0].balanceCents ? 'PENDING' : 'ACTIVE';
          const receipt = {
            id: receipts.length + 1,
            subscriptionId: 1,
            customer: rows[0].customer,
            email: rows[0].email,
            planId: rows[0].planId,
            ...d,
            recordedAt: new Date().toISOString()
          };
          receipts.push(receipt);
          return route.fulfill({ status: 201, json: receipt });
        }
        if (p.endsWith('/admin/finance/receipts'))
          return route.fulfill({ json: { content: receipts, totalElements: receipts.length, number: 0, size: 15 } });
        if (p.endsWith('/cancel') && req.method() === 'POST') {
          rows[0].status = 'CANCELLED';
          return route.fulfill({ json: rows[0] });
        }
        if (p.endsWith('/admin/dashboard')) return route.fulfill({ json: {} });
        return route.fulfill({ json: [] });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('http://127.0.0.1:4303/admin/finance');
      const app = page.locator('app-admin-finance-panel');
      await expect(app.getByText('No subscriptions found.', { exact: true })).toBeVisible();
      await expect(app.locator('.revenue-chart .chart-column')).toHaveCount(12);
      await app.getByRole('button', { name: 'New subscription', exact: true }).click();
      let dialog = page.locator('.modal.show');
      await dialog.locator('[formControlName="customerId"]').selectOption({ label: 'Test Customer · customer@example.test' });
      await dialog.locator('[formControlName="apartments"]').fill('7');
      await dialog.locator('[formControlName="cycle"]').selectOption('ANNUAL');
      await expect(dialog).toContainText('€121.38');
      await dialog.locator('[formControlName="apartments"]').fill('5');
      await dialog.locator('[formControlName="cycle"]').selectOption('MONTHLY');
      await dialog.getByRole('button', { name: 'Save subscription', exact: true }).click();
      await expect(page.locator('.modal')).toHaveCount(0);
      assert.equal(posts[0].planId, 'INDIVIDUAL_PLUS');
      assert.ok(posts[0].requestKey);
      assert.ok(!('grossCents' in posts[0]));
      await expect(app.locator('.subscription-table')).toContainText('Awaiting payment');
      await app.getByRole('button', { name: 'Record receipt', exact: true }).click();
      dialog = page.locator('.modal.show');
      const submit = dialog.getByRole('button', { name: 'Record receipt', exact: true });
      await expect(submit).toBeDisabled();
      await dialog.locator('[formControlName="amount"]').fill('10');
      await dialog.locator('[formControlName="reference"]').fill('BANK-001');
      await dialog.getByRole('checkbox').check();
      await expect(submit).toBeDisabled();
      await dialog.locator('[formControlName="amount"]').fill('9.9');
      await submit.click();
      await expect(page.locator('.modal')).toHaveCount(0);
      assert.equal(posts[1].amountCents, 990);
      await expect(app.locator('.subscription-table .status-badge')).toHaveText('Active');
      await expect(app.locator('.summary-grid .metric').first()).toContainText('€9.90');
      await expect(app).toContainText('BANK-001');
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: 'tmp/admin-finance-' + (mobile ? 'mobile' : 'desktop') + '.png', fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'Page horizontal overflow');
      await page.goto('http://127.0.0.1:4303/admin/dashboard');
      await expect(page.locator('app-subscription-summary')).toContainText('€9.90');
      await page.locator('app-subscription-summary').getByRole('link', { name: 'View subscription finances', exact: true }).click();
      await expect(app.getByRole('heading', { name: 'Subscriptions and revenue', exact: true })).toBeVisible();
      await app.locator('.subscription-table').getByRole('button', { name: 'Cancel', exact: true }).click();
      dialog = page.locator('.modal.show');
      await expect(dialog).toContainText('This does not issue a refund.');
      await dialog.getByRole('button', { name: 'Cancel subscription', exact: true }).click();
      await expect(app.locator('.subscription-table .status-badge')).toHaveText('Cancelled');
      await expect(app.locator('.summary-grid .metric').first()).toContainText('€9.90');
      fail = true;
      await page.reload();
      await expect(app.getByRole('alert').filter({ hasText: 'Temporary outage' })).toBeVisible();
      await app.getByRole('button', { name: 'Retry', exact: true }).first().click();
      await expect(app.locator('.summary-grid')).toBeVisible();
      assert.deepEqual(errors, []);
      console.log(
        'PASS ' +
          (mobile ? 'mobile' : 'desktop') +
          ': empty state, public pricing, create, receipt validation, revenue, dashboard, cancellation, retry, responsive layout'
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

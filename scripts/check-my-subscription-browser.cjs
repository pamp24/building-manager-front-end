const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const scenario of [
      { role: 'BuildingManager', lang: 'en', mobile: false },
      { role: 'BuildingManager', lang: 'gr', mobile: true },
      { role: 'PropertyManager', lang: 'en', mobile: false }
    ]) {
      const { role, lang, mobile } = scenario,
        dict = JSON.parse(fs.readFileSync('src/assets/i18n/' + lang + '.json', 'utf8')),
        t = (k) => dict[k] || k;
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1050 } });
      const user = { id: 6, role, firstName: 'Test', lastName: 'Manager', buildingMember: true, currentBuildingId: 7 };
      await context.addInitScript(
        ({ user, lang }) => {
          localStorage.setItem('currentUser', JSON.stringify(user));
          localStorage.setItem('token', 'test-token');
          localStorage.setItem('buildingId', '7');
          localStorage.setItem('oikio.language', lang);
        },
        { user, lang }
      );
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });
      let periods = [],
        receipts = [],
        outage = false;
      const orders = [],
        writes = [];
      await context.route('**/api/**', async (route) => {
        const req = route.request(),
          p = new URL(req.url()).pathname;
        if (req.method() !== 'GET') writes.push(p);
        if (p.endsWith('/auth/me')) return route.fulfill({ json: user });
        if (p.endsWith('/pricing')) return route.fulfill({ json: catalog });
        if (p.endsWith('/subscriptions/me')) {
          if (outage) {
            outage = false;
            return route.fulfill({ status: 500, json: { error: 'Temporary outage' } });
          }
          return route.fulfill({
            json: {
              asOf: today,
              audience: role === 'PropertyManager' ? 'business' : 'individual',
              onlineAvailable: false,
              current: periods.find((x) => x.startDate === today && x.status !== 'CANCELLED') || null,
              upcoming: periods.find((x) => x.startDate > today && x.status !== 'CANCELLED') || null
            }
          });
        }
        if (p.endsWith('/subscriptions/me/periods')) return route.fulfill({ json: { content: periods, totalElements: periods.length } });
        if (p.endsWith('/subscriptions/me/receipts')) return route.fulfill({ json: { content: receipts, totalElements: receipts.length } });
        if (p.endsWith('/subscriptions/me/orders') && req.method() === 'POST') {
          const data = req.postDataJSON();
          orders.push(data);
          const plan = catalog.plans.find((x) => x.id === data.planId),
            monthly = plan.monthlyBaseCents + Math.max(0, data.apartments - plan.includedApartments) * plan.extraApartmentMonthlyCents,
            net = data.cycle === 'ANNUAL' ? Math.round(monthly * 12 * 0.85) : monthly,
            gross = net + (plan.taxTreatment === 'EXCLUSIVE' ? Math.round(net * 0.24) : 0),
            current = periods.find((x) => x.startDate === today && x.status === 'ACTIVE');
          const start = current?.endDate || today,
            end = new Date(start + 'T12:00:00Z');
          end.setUTCMonth(end.getUTCMonth() + (data.cycle === 'ANNUAL' ? 12 : 1));
          const row = {
            id: periods.length + 1,
            ...data,
            startDate: start,
            endDate: end.toISOString().slice(0, 10),
            grossCents: gross,
            paidCents: 0,
            balanceCents: gross,
            status: start > today ? 'SCHEDULED' : gross ? 'PENDING' : 'ACTIVE',
            currency: 'EUR',
            cancellable: gross > 0
          };
          periods.push(row);
          return route.fulfill({ status: 201, json: row });
        }
        if (/\/orders\/\d+\/cancel$/.test(p)) {
          const id = Number(p.split('/').at(-2)),
            row = periods.find((x) => x.id === id);
          row.status = 'CANCELLED';
          row.cancellable = false;
          return route.fulfill({ json: row });
        }
        return route.fulfill({ json: [] });
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('http://127.0.0.1:4303/subscription');
      const app = page.locator('app-my-subscription');
      await expect(app.getByRole('heading', { name: t('No current subscription'), exact: true })).toBeVisible();
      await expect(app.locator('.plan-options button')).toHaveCount(3);
      await page.goto('http://127.0.0.1:4303/price');
      const pricing = page.locator('app-price');
      await expect(pricing.locator('.price-card')).toHaveCount(3);
      await pricing.locator('.segmented button').nth(1).click();
      const wanted = role === 'PropertyManager' ? 'Starter' : 'Plus';
      await pricing.getByRole('button', { name: t('Choice') + ' ' + wanted, exact: true }).click();
      await expect(app).toBeVisible();
      await expect(app.locator('[formControlName="cycle"]')).toHaveValue('ANNUAL');
      await app.getByRole('button', { name: t('Review selection'), exact: true }).click();
      let modal = page.locator('.modal');
      await expect(modal).toContainText(wanted);
      await modal.getByRole('button', { name: t('Confirm selection'), exact: true }).click();
      await expect(modal).toHaveCount(0);
      assert.equal(orders[0].cycle, 'ANNUAL');
      for (const forbidden of ['customerId', 'grossCents', 'startDate', 'paidCents']) assert.ok(!(forbidden in orders[0]));
      await expect(app.locator('.current-plan')).toContainText(t('Awaiting payment'));
      await expect(app.getByRole('button', { name: t('Online payment coming soon'), exact: true })).toBeDisabled();
      await expect(app.getByRole('button', { name: t('Review selection'), exact: true })).toBeDisabled();
      await app
        .locator('.current-plan')
        .getByRole('button', { name: t('Cancel request'), exact: true })
        .click();
      await page
        .locator('.modal')
        .getByRole('button', { name: t('Cancel request'), exact: true })
        .click();
      await expect(page.locator('.modal')).toHaveCount(0);
      await expect(app.getByRole('heading', { name: t('No current subscription'), exact: true })).toBeVisible();
      await app.getByRole('button', { name: t('Review selection'), exact: true }).click();
      await page
        .locator('.modal')
        .getByRole('button', { name: t('Confirm selection'), exact: true })
        .click();
      await expect(page.locator('.modal')).toHaveCount(0);
      const paid = periods.at(-1);
      paid.paidCents = paid.grossCents;
      paid.balanceCents = 0;
      paid.status = 'ACTIVE';
      paid.cancellable = false;
      receipts = [
        {
          id: 1,
          subscriptionId: paid.id,
          planId: paid.planId,
          amountCents: paid.grossCents,
          paidOn: today,
          method: 'BANK',
          reference: 'CONFIRMED-OIKIO-1'
        }
      ];
      await page.reload();
      await expect(app.locator('.current-plan')).toContainText(t('Active'));
      await expect(app).toContainText('CONFIRMED-OIKIO-1');
      await app.getByRole('button', { name: t('Review selection'), exact: true }).click();
      await page
        .locator('.modal')
        .getByRole('button', { name: t('Confirm selection'), exact: true })
        .click();
      await expect(page.locator('.modal')).toHaveCount(0);
      await expect(app.locator('.upcoming-plan')).toBeVisible();
      assert.equal(periods.at(-1).startDate, paid.endDate);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'Horizontal page overflow');
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: 'tmp/my-subscription-' + role + '-' + lang + '.png', fullPage: true });
      outage = true;
      await page.reload();
      await expect(app.getByRole('alert').filter({ hasText: 'Temporary outage' })).toBeVisible();
      await app
        .getByRole('button', { name: t('Retry'), exact: true })
        .first()
        .click();
      await expect(app.locator('.current-plan')).toBeVisible();
      assert.ok(
        writes.every((p) => p.startsWith('/api/v1/subscriptions/me/orders')),
        'No treasury, statement, receipt or provider writes'
      );
      assert.deepEqual(errors, []);
      console.log(
        'PASS ' +
          role +
          '/' +
          lang +
          ': own data, pricing link, pending plan, cancellation, confirmed receipt, renewal, retry, responsive layout'
      );
      await context.close();
    }
    const context = await browser.newContext();
    await context.addInitScript(() => {
      localStorage.setItem('token', 'test-token');
      localStorage.setItem('currentUser', JSON.stringify({ id: 9, role: 'Resident', buildingMember: true }));
    });
    let subscriptionCalls = 0;
    await context.route('**/api/**', (route) => {
      if (route.request().url().includes('/subscriptions/me')) subscriptionCalls++;
      return route.fulfill({ json: route.request().url().includes('/auth/me') ? { id: 9, role: 'Resident', buildingMember: true } : [] });
    });
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4303/subscription');
    await expect(page).toHaveURL(/dashboard\/default/);
    assert.equal(subscriptionCalls, 0);
    console.log('PASS resident: guarded route, no subscription API access');
    await context.close();
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

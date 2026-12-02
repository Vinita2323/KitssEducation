import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
test('plain-language notices keep existing restrictions and filter values (mocked HTTP)', { skip: !existsSync(chrome) ? 'Chrome unavailable' : false, timeout: 240000 }, async t => {
  const server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen(); const browser = await chromium.launch({ executablePath: chrome, headless: true });
  t.after(async () => { await browser.close(); await server.close(); });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); page.setDefaultTimeout(20000);
  const base = 'http://127.0.0.1:' + server.httpServer.address().port;
  const errors = [], reads = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== base) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const path = url.pathname.slice('/api/v1'.length); reads.push(path + url.search);
    let data = [], meta = { page: 1, total: 0, totalPages: 1 };
    if (path === '/auth/me') data = { user: { id: 'reviewer', name: 'Reviewer', roles: ['admin'], status: 'active', emailVerified: true, permissions: ['commerce.read', 'media.read', 'content.read'] } };
    else if (path === '/admin/media') return route.fulfill({ json: { data: [], meta, scannerConfigured: false } });
    else if (path === '/admin/orders') data = [];
    else if (path === '/public/franchise-fees') data = { state: 'configuration_required' };
    else if (path === '/public/franchise-policy') data = { available: false, message: 'Configuration required: franchise applications are blocked.' };
    else if (path === '/auth/csrf') data = { csrfToken: 'mock' };
    return route.fulfill({ json: { data, meta, requestId: 'copy-test' } });
  });
  const go = path => page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await t.test('media warns about security checks without exposing quarantine terminology', async () => {
    await go('/admin/media');
    await page.getByText(/File security checks are unavailable/).waitFor();
    const selector = page.getByLabel('Media status', { exact: true });
    const request = page.waitForRequest(r => r.url().includes('/admin/media?') && r.url().includes('status=quarantined'));
    await selector.selectOption('quarantined'); await request;
    assert.equal(await selector.inputValue(), 'quarantined');
    assert.equal(await selector.locator('option[value="quarantined"]').textContent(), 'Awaiting security check');
    assert.equal(await page.getByRole('button', { name: 'Upload Media file', exact: true }).count(), 0, 'No upload rights added');
    assert.equal(await page.getByLabel('Filter by purpose', { exact: true }).locator('option[value="franchise_document"]').count(), 0);
  });
  await t.test('media library shows usage status, protects linked files, and omits submission docs from upload choices', async () => {
    const mediaRows = [
      { id: '507f1f77bcf86cd799439011', originalName: 'linked-cover.png', purpose: 'book_cover', mime: 'image/png', bytes: 2048, status: 'ready', scan: { status: 'clean' }, revision: 1, inUse: true, referenceCount: 1, referenceKinds: ['Book'] },
      { id: '507f1f77bcf86cd799439012', originalName: 'unused-banner.png', purpose: 'banner', mime: 'image/png', bytes: 1024, status: 'ready', scan: { status: 'clean' }, revision: 1, inUse: false, referenceCount: 0, referenceKinds: [] },
    ];
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') return route.fulfill({ json: { data: { user: { id: 'editor', name: 'Editor', roles: ['admin'], status: 'active', emailVerified: true, permissions: ['media.read', 'media.write'] } } } });
      if (url.pathname === '/api/v1/admin/media') {
        assert.equal(url.searchParams.get('includeRefs'), '1');
        return route.fulfill({ json: { data: mediaRows, meta: { page: 1, total: 2, totalPages: 1 }, scannerConfigured: true, scannerAvailable: true } });
      }
      return route.fallback();
    };
    await page.route('**/api/v1/**', override);
    try {
      await go('/admin/media');
      const linkedRow = page.getByRole('row').filter({ hasText: 'linked-cover.png' });
      await linkedRow.getByText('In use (Book)', { exact: true }).waitFor();
      assert.equal(await linkedRow.getByRole('button', { name: 'In use', exact: true }).isDisabled(), true);
      const unusedRow = page.getByRole('row').filter({ hasText: 'unused-banner.png' });
      await unusedRow.getByText('Unused', { exact: true }).waitFor();
      assert.equal(await unusedRow.getByRole('button', { name: 'Delete', exact: true }).isEnabled(), true);
      assert.equal(await page.getByLabel('Media purpose', { exact: true }).locator('option[value="franchise_document"]').count(), 0);
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  await t.test('payment filters keep raw query values and show Test Mode', async () => {
    await go('/admin/orders');
    await page.getByText(/Test Mode only/).waitFor();
    await page.getByLabel('Payment status filter', { exact: true }).selectOption('captured');
    await page.getByLabel('Payment check filter', { exact: true }).selectOption('dead');
    await page.waitForFunction(() => new URLSearchParams(location.search).size === 0);
    assert.equal(await page.getByLabel('Payment status filter', { exact: true }).inputValue(), 'captured');
    assert.equal(await page.getByLabel('Payment check filter', { exact: true }).inputValue(), 'dead');
    assert.equal(await page.getByLabel('Payment status filter', { exact: true }).locator('option[value="captured"]').textContent(), 'Payment confirmed');
    assert.ok(reads.some(url => url.includes('status=captured')));
  });
  await t.test('application closure stays truthful on a mobile screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await go('/register?type=franchise');
    await page.getByText('Not available yet. franchise applications are unavailable.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Submit application', exact: true }).count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
  await t.test('job monitoring is removed from the admin sidebar and redirects safely', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') return route.fulfill({ json: { data: { user: { id: 'ops', name: 'Ops', roles: ['admin'], status: 'active', emailVerified: true, permissions: ['dashboard.read', 'audit.read', 'operations.read'] } } } });
      if (url.pathname === '/api/v1/admin/audit-logs') return route.fulfill({ json: { data: [], meta: { page: 1, total: 0, totalPages: 1 } } });
      if (url.pathname === '/api/v1/admin/dashboard') return route.fulfill({ json: { data: { period: { from: '2026-01-01', to: '2026-01-01', timeZone: 'Asia/Kolkata' }, payments: { environment: { mode: 'test', simulated: true }, collected: { amountMinor: 0, orders: 0, buyers: 0 }, byProduct: [], unpaidCheckouts: 0, failedPayments: 0, needsAction: 0, pendingRefunds: 0, recentOrders: [] }, overview: null } } });
      return route.fallback();
    };
    const prevReads = reads.length;
    await page.route('**/api/v1/**', override);
    try {
      await go('/admin/audit-logs');
      await page.getByRole('heading', { name: 'Audit logs', exact: true }).waitFor();
      assert.equal(await page.getByRole('navigation', { name: 'Admin sections', exact: true }).getByRole('link', { name: 'Job monitoring', exact: true }).count(), 0);
      await go('/admin/operations');
      await page.waitForURL('**/admin');
      assert.equal(reads.slice(prevReads).some(r => r.includes('/admin/operations/health') || r.includes('/admin/jobs')), false);
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  await t.test('footer settings keep description without custom links and omit unfinished fallback text', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    let publicSettings = { footer: { links: [{ type: 'internal', target: '/about' }] } };
    let savedFooter = null;
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') return route.fulfill({ json: { data: { user: { id: 'settings-admin', name: 'Admin', roles: ['super_admin'], status: 'active', emailVerified: true, permissions: ['settings.read', 'settings.write'] } } } });
      if (url.pathname === '/api/v1/admin/business-policies') return route.fulfill({ json: { data: { revision: 1, value: { registrations: {}, refunds: { enabled: false, approved: false, courseWindowDays: 7, categories: {} }, invoice: {}, manualAccess: {} }, history: [] } } });
      if (url.pathname === '/api/v1/admin/franchise-policy') return route.fulfill({ json: { data: { revision: 1, published: null, hasSavedDraft: false, draft: { acceptingApplications: true, documents: [], joining: { enabled: false, amountMinor: 0 }, renewal: { enabled: false, amountMinor: 0, months: 12 }, agreement: { text: '' } } } } });
      if (url.pathname === '/api/v1/admin/settings') return route.fulfill({ json: { data: { footer: { key: 'footer', revision: 1, value: { description: '', links: [{ type: 'internal', target: '/about' }] } } } } });
      if (url.pathname === '/api/v1/admin/settings/footer' && route.request().method() === 'PATCH') {
        savedFooter = route.request().postDataJSON();
        publicSettings = { footer: savedFooter.value };
        return route.fulfill({ json: { data: { key: 'footer', revision: 2, value: savedFooter.value } } });
      }
      if (url.pathname === '/api/v1/public/settings') return route.fulfill({ json: { data: publicSettings } });
      if (url.pathname === '/api/v1/public/content/home') return route.fulfill({ json: { data: { key: 'home', sections: [] } } });
      if (url.pathname === '/api/v1/public/banners') return route.fulfill({ json: { data: [] } });
      return route.fallback();
    };
    await page.route('**/api/v1/**', override);
    try {
      await go('/home');
      assert.equal(await page.getByText('More information will be available soon.', { exact: true }).count(), 0);
      assert.equal(await page.getByRole('navigation', { name: 'Published footer links', exact: true }).count(), 0);
      await go('/admin/settings');
      const footerForm = page.getByRole('form', { name: 'Footer settings' });
      await footerForm.waitFor();
      assert.equal(await footerForm.getByRole('button', { name: 'Add footer link', exact: true }).count(), 0);
      await footerForm.getByLabel('Footer description', { exact: true }).fill('Trusted digital study portal.');
      await footerForm.getByRole('button', { name: 'Save footer', exact: true }).click();
      await footerForm.getByText('Footer saved.', { exact: true }).waitFor();
      assert.deepEqual(savedFooter.value, { description: 'Trusted digital study portal.' });
      await go('/home');
      await page.getByText('Trusted digital study portal.', { exact: true }).waitFor();
      assert.equal(await page.getByRole('navigation', { name: 'Published footer links', exact: true }).count(), 0);
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  assert.deepEqual(errors, []);
});

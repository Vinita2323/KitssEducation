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
  await t.test('coaching expiry badges, filter reset, admin plans shortcut and course login return work cleanly', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const pastIso = new Date(Date.now() - 86400000 * 5).toISOString();
    const futureIso = new Date(Date.now() + 86400000 * 30).toISOString();
    let guestMode = false;
    const baseCourse = {
      id: 'c-exp',
      title: 'Expired Physics Course',
      description: 'Physics revision course',
      category: 'JEE',
      board: 'CBSE',
      class: '12',
      subjects: ['Physics'],
      teacher: 'Mentor One',
      lessonCount: 2,
      linkedBookIds: [],
      syllabus: [{ key: 'mod-1', title: 'Module 1', sortOrder: 0 }]
    };
    const revokedCourse = {
      id: 'c-rev',
      title: 'Revoked Chem Course',
      category: 'JEE',
      board: 'CBSE',
      class: '12',
      subjects: ['Chemistry'],
      lessonCount: 1,
      linkedBookIds: []
    };
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') {
        if (guestMode) return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Not signed in' } } });
        return route.fulfill({ json: { data: { user: { id: 'coach-user', name: 'Learner', roles: ['admin'], status: 'active', emailVerified: true, permissions: ['coaching.read', 'commerce.read', 'commerce.plans.write', 'media.read'] } } } });
      }
      if (url.pathname === '/api/v1/me/enrollments') {
        return route.fulfill({
          json: {
            data: [
              { id: 'e-exp', state: 'expired', expiresAt: pastIso, progressPercentage: 50, completedLectures: 1, lastLessonId: 'l1', course: baseCourse },
              { id: 'e-rev', state: 'revoked', expiresAt: futureIso, progressPercentage: 25, completedLectures: 1, lastLessonId: 'l2', course: revokedCourse }
            ],
            meta: { page: 1, totalPages: 1, total: 2 }
          }
        });
      }
      if (url.pathname === '/api/v1/coaching/facets') {
        return route.fulfill({
          json: {
            data: {
              categories: [{ id: 'JEE', name: 'JEE' }],
              boards: [],
              states: [],
              classes: [],
              subjects: [{ id: 'sub-phys', name: 'Physics' }],
              languages: [{ id: 'lang-en', name: 'English' }]
            }
          }
        });
      }
      if (url.pathname === '/api/v1/coaching/courses') {
        const filtered = url.searchParams.get('subjectId') === 'sub-phys';
        const rows = filtered ? [] : [{ ...baseCourse, lowestPlan: { id: 'p1', name: '6 Months', priceMinor: 14900, durationMonths: 6 } }];
        return route.fulfill({ json: { data: rows, meta: { page: 1, totalPages: 1, total: rows.length } } });
      }
      if (url.pathname === '/api/v1/coaching/courses/c-exp') return route.fulfill({ json: { data: baseCourse } });
      if (url.pathname === '/api/v1/coaching/courses/c-exp/syllabus') {
        return route.fulfill({
          json: {
            data: {
              sections: [{ key: 'mod-1', title: 'Module 1', sortOrder: 0 }],
              lessons: [{ id: 'l1', title: 'Kinematics', subjectKey: 'mod-1', locked: !guestMode && true, previewAllowed: false }],
              enrollment: { id: 'e-exp', state: 'expired', expiresAt: pastIso, canAccess: false },
              completionPercentage: 50
            }
          }
        });
      }
      if (url.pathname === '/api/v1/coaching/courses/c-exp/plans') {
        return route.fulfill({
          json: {
            data: [{ id: 'p1', name: '6 Months Pass', priceMinor: 14900, durationMonths: 6, features: ['Recorded HD lectures'], popular: true }]
          }
        });
      }
      if (url.pathname === '/api/v1/public/payment-config') return route.fulfill({ json: { data: { available: true } } });
      if (url.pathname === '/api/v1/admin/coaching/courses') {
        return route.fulfill({ json: { data: [{ ...baseCourse, status: 'draft', revision: 1, stats: { lessons: { total: 1, published: 0 }, activePlans: [], activeStudents: 0 } }], meta: { page: 1, totalPages: 1, total: 1 } } });
      }
      if (url.pathname === '/api/v1/admin/coaching/courses/c-exp') return route.fulfill({ json: { data: { ...baseCourse, status: 'draft', revision: 1, stats: { lessons: { total: 1, published: 0 }, activePlans: [], activeStudents: 0 } } } });
      if (url.pathname === '/api/v1/admin/coaching/courses/c-exp/plans') return route.fulfill({ json: { data: [], meta: { page: 1, totalPages: 1, total: 0 } } });
      return route.fallback();
    };
    await page.route('**/api/v1/**', override);
    try {
      await go('/coaching/my-courses');
      await page.getByText('Expired Physics Course', { exact: true }).waitFor();
      await page.getByText(/Expired •/).first().waitFor();
      await page.getByText('Access revoked', { exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Resume Lesson', exact: true }).count(), 0);
      await page.getByRole('link', { name: 'Renew Plan', exact: true }).waitFor();
      await page.getByRole('link', { name: 'View Course', exact: true }).waitFor();

      await go('/coaching/c-exp/dashboard');
      await page.getByRole('button', { name: 'Overview', exact: true }).first().click();
      await page.getByText('Course Access: Expired', { exact: true }).first().waitFor();
      assert.equal(await page.getByText('Course Access: Active', { exact: true }).count(), 0);

      await go('/coaching');
      await page.getByText('Expired Physics Course', { exact: true }).waitFor();
      await page.getByRole('button', { name: /More filters/ }).click();
      await page.getByRole('button', { name: /^Filter by Subject/ }).click();
      await page.getByRole('option', { name: 'Physics', exact: true }).click();
      await page.getByRole('heading', { name: 'No Courses Match Your Criteria', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Reset Filters', exact: true }).click();
      await page.getByText('Expired Physics Course', { exact: true }).waitFor();

      await go('/admin/coaching');
      const row = page.getByRole('row').filter({ hasText: 'Expired Physics Course' });
      await row.getByRole('button', { name: 'Manage lessons', exact: true }).waitFor();
      await row.getByRole('button', { name: 'Manage plans', exact: true }).click();
      await page.getByRole('button', { name: 'Add plan', exact: true }).waitFor();

      guestMode = true;
      await go('/coaching/c-exp');
      await page.getByLabel('Selected plan benefits', { exact: true }).getByText('Recorded HD lectures', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'View approved plans', exact: true }).count(), 0);
      await page.getByRole('link', { name: 'Sign in to access or purchase this course', exact: true }).click();
      await page.waitForURL('**/login');
      assert.equal(await page.evaluate(() => window.history.state?.usr?.returnTo), '/coaching/c-exp');
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  await t.test('books library labels, My Books shortcut, sample visibility, login return and PDF Enter jump work cleanly', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    let guestMode = false;
    let emptyLibrary = false;
    let currentPage = 1;
    let pageJumpPayloads = [];
    const freeBook = { id: 'b-free', title: 'Free Study Guide', author: 'KITSS', priceMinor: 0, pageCount: 12, previewAssetIds: [], onSale: true, canReadFull: true };
    const paidBook = { id: 'b-paid', title: 'Paid Physics Handbook', author: 'KITSS', priceMinor: 19900, pageCount: 40, previewAssetIds: ['507f1f77bcf86cd799439099'], onSale: true, canReadFull: true };
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') {
        if (guestMode) return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Not signed in' } } });
        return route.fulfill({ json: { data: { user: { id: 'book-user', name: 'Reader', roles: ['student'], status: 'active', emailVerified: true, permissions: [] } } } });
      }
      if (url.pathname === '/api/v1/books/facets') return route.fulfill({ json: { data: { boards: [], classes: [], subjects: [], languages: [] } } });
      if (url.pathname === '/api/v1/books') return route.fulfill({ json: { data: [freeBook, paidBook], meta: { page: 1, totalPages: 1, total: 2 } } });
      if (url.pathname === '/api/v1/books/b-free') return route.fulfill({ json: { data: freeBook } });
      if (url.pathname === '/api/v1/books/b-paid') return route.fulfill({ json: { data: paidBook } });
      if (url.pathname === '/api/v1/public/payment-config') return route.fulfill({ json: { data: { available: true } } });
      if (url.pathname === '/api/v1/me/books') return route.fulfill({ json: { data: emptyLibrary ? [] : [freeBook, paidBook] } });
      if (url.pathname === '/api/v1/me/wishlist') return route.fulfill({ json: { data: [] } });
      if (url.pathname === '/api/v1/me/enrollments') return route.fulfill({ json: { data: [], meta: { page: 1, totalPages: 1, total: 0 } } });
      if (url.pathname === '/api/v1/me/books/b-paid/state') {
        return route.fulfill({ json: { data: { title: paidBook.title, contentUrl: '/api/v1/media/507f1f77bcf86cd799439088/content', pageCount: 40, currentPage, percentage: Math.round((currentPage / 40) * 100), toc: [], bookmarkPages: [], revision: 1 } } });
      }
      if (url.pathname === '/api/v1/me/books/b-paid/progress' && route.request().method() === 'PUT') {
        const body = route.request().postDataJSON();
        pageJumpPayloads.push(body);
        currentPage = body.currentPage;
        return route.fulfill({ json: { data: { title: paidBook.title, contentUrl: '/api/v1/media/507f1f77bcf86cd799439088/content', pageCount: 40, currentPage, percentage: Math.round((currentPage / 40) * 100), toc: [], bookmarkPages: [], revision: 2 } } });
      }
      return route.fallback();
    };
    await page.route('**/api/v1/**', override);
    try {
      await go('/books');
      await page.getByRole('link', { name: 'My Books', exact: true }).waitFor();

      await go('/my-books');
      await page.getByText('Free Study Guide', { exact: true }).waitFor();
      await page.getByText('Free E-Book', { exact: true }).waitFor();
      await page.getByText('Paid Physics Handbook', { exact: true }).waitFor();
      await page.getByText('Purchased', { exact: true }).waitFor();

      emptyLibrary = true;
      await go('/my-books');
      await page.getByRole('heading', { name: 'No books in your library yet', exact: true }).waitFor();
      emptyLibrary = false;

      await go('/books/b-paid/read');
      const pageInput = page.getByRole('spinbutton', { name: 'PDF page', exact: true });
      await pageInput.waitFor();
      await pageInput.fill('5');
      const jumpReq = page.waitForResponse(r => r.url().includes('/me/books/b-paid/progress') && r.request().method() === 'PUT');
      await pageInput.press('Enter');
      assert.equal((await jumpReq).status(), 200);
      assert.equal(pageJumpPayloads[0].currentPage, 5);
      assert.equal(await pageInput.inputValue(), '5');

      guestMode = true;
      await go('/books/b-free');
      await page.getByRole('heading', { name: 'Free Study Guide', exact: true, level: 1 }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Preview Sample Pages', exact: true }).count(), 0);

      await go('/books/b-paid');
      await page.getByRole('button', { name: 'Preview Sample Pages', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Sign in to Buy', exact: true }).click();
      await page.waitForURL('**/login');
      assert.equal(await page.evaluate(() => window.history.state?.usr?.returnTo), '/books/b-paid');
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  await t.test('colleges directory reset, admission modal cleanup and admin college copy stay clear', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    let guestMode = true;
    const collegeId = '507f1f77bcf86cd799439111';
    const courseId = '507f1f77bcf86cd799439222';
    const collegeRow = { id: collegeId, directoryKey: 'college:' + collegeId, name: 'Alpha Science College', category: 'College', city: 'Indore', state: 'Madhya Pradesh', district: 'Indore', kitssFranchise: false, franchiseOnly: false, admissionsAvailable: true, popularCourses: ['B.Tech CSE'] };
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') {
        if (guestMode) return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Not signed in' } } });
        return route.fulfill({ json: { data: { user: { id: 'inst-admin', name: 'Admin', roles: ['admin'], status: 'active', emailVerified: true, permissions: ['institutions.read', 'institutions.write'] } } } });
      }
      if (url.pathname === '/api/v1/public/institutions') {
        const q = url.searchParams.get('q') || '';
        const cat = url.searchParams.get('category') || '';
        const rows = [collegeRow, { ...collegeRow, id: '507f1f77bcf86cd799439112', directoryKey: 'college:2', name: 'Beta Arts Institute', category: 'Institute', admissionsAvailable: false }]
          .filter(r => (!q || r.name.toLowerCase().includes(q.toLowerCase())) && (!cat || r.category === cat));
        return route.fulfill({ json: { data: rows, meta: { page: 1, totalPages: 1, total: rows.length }, facets: { categories: ['College', 'Institute'], states: [{ id: 's1', label: 'Madhya Pradesh' }], districts: ['Indore'] } } });
      }
      if (url.pathname === '/api/v1/colleges') return route.fulfill({ json: { data: [collegeRow], meta: { page: 1, totalPages: 1, total: 1 } } });
      if (url.pathname === '/api/v1/colleges/' + collegeId) return route.fulfill({ json: { data: { ...collegeRow, courses: [] } } });
      if (url.pathname === '/api/v1/colleges/' + collegeId + '/programs') {
        return route.fulfill({ json: { data: [{ id: courseId, name: 'B.Tech CSE', degreeType: 'Undergraduate', duration: '4 Years', eligibility: '12th PCM', feeMinor: 5000000, availableSeats: 60, admissionStatus: 'open', status: 'active' }], meta: { page: 1, totalPages: 1, total: 1 } } });
      }
      if (url.pathname === '/api/v1/taxonomies') return route.fulfill({ json: { data: [], meta: { page: 1, totalPages: 1, total: 0 } } });
      if (url.pathname === '/api/v1/universities') return route.fulfill({ json: { data: [{ id: 'u1', name: 'Demo Univ', shortName: 'DU', status: 'active' }], meta: { page: 1, totalPages: 1, total: 1 } } });
      if (url.pathname === '/api/v1/admin/colleges') return route.fulfill({ json: { data: [], meta: { page: 1, totalPages: 1, total: 0 } } });
      return route.fallback();
    };
    await page.route('**/api/v1/**', override);
    try {
      await go('/colleges');
      await page.getByRole('heading', { name: 'Alpha Science College', exact: true }).waitFor();
      await page.getByRole('button', { name: /^Filter by Institution Type:/ }).click();
      await page.getByRole('option', { name: 'College', exact: true }).click();
      await page.getByRole('heading', { name: 'Beta Arts Institute', exact: true }).waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Reset All Filters', exact: true }).click();
      await page.getByRole('heading', { name: 'Beta Arts Institute', exact: true }).waitFor();

      await page.getByLabel('Search colleges and institutes', { exact: true }).fill('Alpha');
      await page.getByRole('button', { name: 'Clear search', exact: true }).click();
      assert.equal(await page.getByLabel('Search colleges and institutes', { exact: true }).inputValue(), '');

      await page.getByRole('button', { name: 'Apply Now', exact: true }).click();
      const modal = page.getByRole('dialog', { name: 'Admission application', exact: true });
      await modal.getByText(/you will sign in or verify your account on the final step/i).waitFor();
      await modal.getByText('B.Tech CSE', { exact: true }).click();
      assert.equal(await modal.locator('input[name="partnerCourse"]').isChecked(), true);
      await page.locator('[aria-label="Admission application"]').getByRole('button').first().click();
      await modal.waitFor({ state: 'hidden' });

      await page.getByRole('button', { name: 'Apply Now', exact: true }).click();
      await modal.waitFor();
      assert.equal(await modal.locator('input[name="partnerCourse"]').isChecked(), false);
      await modal.getByText('B.Tech CSE', { exact: true }).click();
      await modal.getByRole('button', { name: 'Continue', exact: true }).click();
      await modal.getByLabel('Admission fullName', { exact: true }).fill('Asha Student');
      await modal.getByLabel('Admission mobileNumber', { exact: true }).fill('9876543210');
      await modal.getByLabel('Admission email', { exact: true }).fill('asha@example.invalid');
      await modal.getByRole('button', { name: 'Continue', exact: true }).click();
      await modal.getByText(/the institution's admission desk/i).waitFor();

      guestMode = false;
      await go('/admin/colleges');
      await page.getByRole('button', { name: 'Add College / Institute', exact: true }).first().click();
      const collegeDialog = page.getByRole('dialog', { name: 'College editor', exact: true });
      await collegeDialog.getByText(/To show this college publicly on \/colleges/).waitFor();
      assert.equal(await collegeDialog.getByLabel('College status', { exact: true }).locator('option[value="active"]').textContent(), 'Active (Public when verified)');
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  await t.test('results guest guard, My results order, login return and admin bulk shortcut work cleanly', async () => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    let guestMode = true;
    const issuerId = '507f1f77bcf86cd799439311';
    const examId = '507f1f77bcf86cd799439322';
    const override = async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/me') {
        if (guestMode) return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'Not signed in' } } });
        return route.fulfill({ json: { data: { user: { id: 'res-admin', name: 'Results Admin', roles: ['admin'], status: 'active', emailVerified: true, permissions: ['results.read', 'results.manage'] } } } });
      }
      if (url.pathname === '/api/v1/public/banners') return route.fulfill({ json: { data: [] } });
      if (url.pathname === '/api/v1/results/config') {
        return route.fulfill({ json: { data: { types: ['school', 'university', 'institute'], boardAvailable: false, issuers: [{ id: issuerId, code: 'DEMO', name: 'Demo Univ', fullName: 'Demo Result University', type: 'university' }] } } });
      }
      if (url.pathname === '/api/v1/results/issuers/' + issuerId) {
        return route.fulfill({ json: { data: { id: issuerId, code: 'DEMO', name: 'Demo Univ', fullName: 'Demo Result University', type: 'university', fieldSchema: [{ id: 'dob', label: 'Date of birth', type: 'date', required: true }], exams: [{ id: examId, title: 'Annual Exam', year: 2026, session: 'Spring' }] } } });
      }
      if (url.pathname === '/api/v1/me/results') {
        return route.fulfill({ json: { data: [{ id: 'rec-1', issuerId, issuerType: 'university', issuerName: 'Demo Univ', examId, examTitle: 'Annual Exam', rollNormalized: '2026-0001', totals: { obtained: 85, max: 100, percentage: 85, status: 'PASS' } }], meta: { page: 1, pageSize: 20, hasMore: false } } });
      }
      if (url.pathname === '/api/v1/admin/result-issuers') {
        return route.fulfill({ json: { data: [{ id: issuerId, fullName: 'Demo Result University', name: 'Demo Univ', type: 'university', status: 'active' }], meta: { page: 1, totalPages: 1, total: 1 } } });
      }
      if (url.pathname === '/api/v1/admin/exams') {
        return route.fulfill({ json: { data: [{ id: examId, issuerId, title: 'Annual Exam', year: 2026, session: 'Spring', status: 'published' }], meta: { page: 1, totalPages: 1, total: 1 } } });
      }
      if (url.pathname === '/api/v1/admin/results/records') return route.fulfill({ json: { data: [], meta: { page: 1, totalPages: 1, total: 0 } } });
      return route.fallback();
    };
    await page.route('**/api/v1/**', override);
    try {
      await go('/results');
      await page.getByRole('button', { name: 'University Result' }).click();
      await page.getByRole('button', { name: /Demo Result University/ }).click();
      await page.getByLabel(/^Roll number/).waitFor();
      assert.equal(await page.getByLabel(/^Roll number/).isDisabled(), true);
      assert.equal(await page.getByLabel(/^Date of birth/).isDisabled(), true);
      await page.getByRole('link', { name: 'Sign in with a verified account', exact: true }).click();
      await page.waitForURL('**/login');
      assert.equal(await page.evaluate(() => window.history.state?.usr?.returnTo), '/results');

      guestMode = false;
      await go('/results');
      await page.getByRole('heading', { name: 'My results', exact: true }).waitFor();
      const myResultsBeforeBooksBanner = await page.evaluate(() => {
        const heading = [...document.querySelectorAll('h2')].find(h => h.textContent === 'My results');
        const banner = [...document.querySelectorAll('img')].find(i => i.alt === 'Explore books and study materials');
        return Boolean(heading && banner && (heading.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING));
      });
      assert.equal(myResultsBeforeBooksBanner, true);

      await go('/admin/results');
      await page.getByRole('button', { name: 'Student results', exact: true }).click();
      await page.getByLabel('Filter results by examination', { exact: true }).selectOption(examId);
      await page.getByRole('button', { name: 'Bulk upload CSV / JSON', exact: true }).click();
      await page.getByRole('button', { name: 'Download CSV template', exact: true }).waitFor();
      assert.equal(await page.getByLabel('Import examination', { exact: true }).inputValue(), examId);
    } finally {
      await page.unroute('**/api/v1/**', override);
    }
  });
  assert.deepEqual(errors, []);
});

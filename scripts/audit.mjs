import { chromium } from 'playwright';

async function runAudit() {
  const browser = await chromium.launch({ headless: true });
  const results = {
    pagesChecked: [],
    consoleErrors: [],
    networkErrors: [],
  };

  const routes = [
    '/',
    '/browse',
    '/settings',
    '/list',
    '/movie/550',
    '/tv/1399',
    '/robots.txt',
    '/sitemap.xml',
    '/404-nonexistent-page'
  ];

  for (const route of routes) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    const netFails = [];

    page.on('console', msg => {
      if (msg.type() === 'error') {
        errors.push({ route, text: msg.text() });
      }
    });

    page.on('pageerror', err => {
      errors.push({ route, text: err.message });
    });

    page.on('response', res => {
      if (res.status() >= 400 && !res.url().includes('favicon.ico') && !route.includes('nonexistent')) {
        netFails.push({ route, url: res.url(), status: res.status() });
      }
    });

    try {
      const res = await page.goto('https://4movie.in' + route, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(2000);
      const status = res ? res.status() : 'unknown';
      
      let title = '';
      let metaDesc = '';
      let ogImage = '';
      let canonical = '';
      if (!route.endsWith('.txt') && !route.endsWith('.xml')) {
        title = await page.title();
        const descEl = page.locator('meta[name="description"]').first();
        metaDesc = (await descEl.count()) ? await descEl.getAttribute('content') : 'NONE';

        const ogEl = page.locator('meta[property="og:image"]').first();
        ogImage = (await ogEl.count()) ? await ogEl.getAttribute('content') : 'NONE';

        const canEl = page.locator('link[rel="canonical"]').first();
        canonical = (await canEl.count()) ? await canEl.getAttribute('href') : 'NONE';
      }

      results.pagesChecked.push({ route, status, title, metaDesc, ogImage, canonical });
      if (errors.length) results.consoleErrors.push(...errors);
      if (netFails.length) results.networkErrors.push(...netFails);
    } catch (e) {
      results.pagesChecked.push({ route, error: e.message });
    } finally {
      await page.close();
    }
  }

  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}

runAudit().catch(err => {
  console.error('Audit failed:', err);
  process.exit(1);
});

const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });

  const testServer = async (name, url, isMobile) => {
    console.log(`\nTesting ${name} (${url}) [isMobile: ${isMobile}]...`);
    const ctx = await browser.newContext(
      isMobile
        ? {
            viewport: { width: 390, height: 844 },
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
            isMobile: true,
            hasTouch: true
          }
        : {
            viewport: { width: 1440, height: 900 },
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
    );
    const page = await ctx.newPage();
    const reqErrors = [];
    page.on('requestfailed', req => {
      reqErrors.push({ url: req.url().slice(0, 80), failure: req.failure()?.errorText });
    });
    page.on('console', msg => {
      if (msg.type() === 'error') console.log(`  [${name} Error]:`, msg.text().slice(0, 100));
    });

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(3000);
      const title = await page.title();
      const bodyHtml = await page.evaluate(() => document.body ? document.body.innerHTML.slice(0, 300) : 'no body');
      const videoCount = await page.$$eval('video', v => v.length);
      const iframeCount = await page.$$eval('iframe', f => f.length);
      console.log(`  Result for ${name} [${isMobile ? 'MOBILE' : 'DESKTOP'}]: Title="${title}", Videos=${videoCount}, Iframes=${iframeCount}`);
      console.log(`  Body preview: ${bodyHtml.replace(/\s+/g, ' ').slice(0, 150)}`);
      if (reqErrors.length) console.log(`  Failed requests count: ${reqErrors.length}`);
      await page.screenshot({ path: `/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/srv-${name}-${isMobile ? 'mob' : 'desk'}.png` });
    } catch (e) {
      console.log(`  Failed to load ${name}:`, e.message);
    }
    await ctx.close();
  };

  const servers = [
    { name: 'Vidy', url: 'https://www.vidy.st/movie/550' },
    { name: 'VidRift', url: 'https://embed.vidrift.in/embed/movie/550' },
    { name: 'VidSrcPM', url: 'https://vidsrc.pm/embed/movie/550' },
    { name: 'VidLink', url: 'https://vidlink.pro/movie/550' },
    { name: 'AutoEmbed', url: 'https://autoembed.co/movie/tmdb/550' }
  ];

  for (const s of servers) {
    await testServer(s.name, s.url, false); // desktop
    await testServer(s.name, s.url, true);  // mobile
  }

  await browser.close();
})();

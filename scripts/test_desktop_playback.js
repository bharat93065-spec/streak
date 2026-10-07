const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  
  // Test Desktop
  console.log('--- Testing Desktop (1440x900 macOS Chrome) ---');
  const desktopContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await desktopContext.newPage();
  
  const consoleMessages = [];
  page.on('console', msg => {
    console.log('DESKTOP CONSOLE:', msg.type(), msg.text());
    consoleMessages.push({ type: msg.type(), text: msg.text() });
  });
  
  page.on('pageerror', err => {
    console.log('DESKTOP PAGE ERROR:', err);
  });
  
  await page.goto('https://4movie.in/movie/550', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);
  
  // Click Play button
  const playBtn = await page.$('.titlePlay');
  if (playBtn) {
    console.log('Clicking .titlePlay button on Desktop...');
    await playBtn.click();
  } else {
    console.log('No .titlePlay button found!');
  }
  
  await page.waitForTimeout(4000);
  
  // Check if player opened
  const playerOpen = await page.$('.Player.is-open, .WatchPlayer, .watchWrap');
  console.log('Player container found:', !!playerOpen);
  
  // Check iframe
  const iframes = await page.$$('iframe');
  console.log(`Found ${iframes.length} iframes on Desktop:`);
  for (let i = 0; i < iframes.length; i++) {
    const src = await iframes[i].getAttribute('src');
    const box = await iframes[i].boundingBox();
    console.log(`  iframe #${i} src:`, src, 'BoundingBox:', box);
  }
  
  // Check overlay / blocker elements on top of iframe
  const overlayInfo = await page.evaluate(() => {
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    return {
      centerElement: el ? el.outerHTML.slice(0, 200) : 'none',
      tag: el?.tagName,
      className: el?.className,
      id: el?.id,
      style: el?.getAttribute('style'),
      pointerEvents: window.getComputedStyle(el).pointerEvents
    };
  });
  console.log('Element at center of screen:', JSON.stringify(overlayInfo, null, 2));
  
  await page.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/desktop-movie-play.png' });
  
  // Check with ?play=1 directly
  console.log('\n--- Testing Desktop direct ?play=1 ---');
  await page.goto('https://4movie.in/movie/550?play=1', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/desktop-movie-direct.png' });
  
  const directOverlay = await page.evaluate(() => {
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    return {
      centerElement: el ? el.outerHTML.slice(0, 200) : 'none',
      tag: el?.tagName,
      className: el?.className,
      pointerEvents: window.getComputedStyle(el).pointerEvents
    };
  });
  console.log('Direct center element:', JSON.stringify(directOverlay, null, 2));

  await browser.close();
})();

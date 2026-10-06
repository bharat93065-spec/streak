const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err));
  
  await page.goto('https://4movie.in', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);
  
  // Find Global Hits button and click it
  const globalBtn = await page.$('.regionalChip:has-text("Global")');
  if (globalBtn) {
    console.log('Clicking Global Hits chip...');
    await globalBtn.click();
    await page.waitForTimeout(3000);
  }
  
  // Inspect the regional cards
  const cards = await page.$$eval('.regionalCard', els => els.map(el => ({
    title: el.querySelector('.regionalTitle')?.innerText,
    imgSrc: el.querySelector('.regionalPosterImg')?.src,
    imgNaturalWidth: el.querySelector('.regionalPosterImg')?.naturalWidth,
    imgNaturalHeight: el.querySelector('.regionalPosterImg')?.naturalHeight,
    cardWidth: el.getBoundingClientRect().width,
    cardHeight: el.getBoundingClientRect().height,
    isSkel: el.classList.contains('is-skel'),
    className: el.className
  })));
  
  console.log('Cards found (' + cards.length + '):', JSON.stringify(cards, null, 2));
  
  const regionalScroll = await page.$('.regionalRail');
  if (regionalScroll) {
    await regionalScroll.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/global-hits-check.png' });
  } else {
    await page.screenshot({ path: '/Users/mac/.gemini/antigravity/brain/e044da1d-a128-459e-82e3-813850b71a3d/global-hits-check.png' });
  }
  
  await browser.close();
})();

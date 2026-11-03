const fs = require('fs');
const path = require('path');

// 1. Patch node_modules/@cloudflare/next-on-pages/dist/index.js
const nopDistPath = path.join(__dirname, '../node_modules/@cloudflare/next-on-pages/dist/index.js');
if (fs.existsSync(nopDistPath)) {
  let content = fs.readFileSync(nopDistPath, 'utf8');
  const targetRegex = `/^\\/_worker\\.js\\/__next-on-pages-dist__\\//`;
  const replacementRegex = `/^(?:\\/|_worker\\.js\\/|\\/_worker\\.js\\/)?__next-on-pages-dist__\\//`;
  if (content.includes(targetRegex)) {
    content = content.replace(targetRegex, replacementRegex);
    fs.writeFileSync(nopDistPath, content, 'utf8');
    console.log('[patch-nop] Successfully patched @cloudflare/next-on-pages dist/index.js');
  }
}

// 2. Patch generated _worker.js/index.js if it exists
const workerIndexPath = path.join(__dirname, '../.vercel/output/static/_worker.js/index.js');
if (fs.existsSync(workerIndexPath)) {
  let workerContent = fs.readFileSync(workerIndexPath, 'utf8');
  let modified = false;

  // Replace any entrypoint:"__next-on-pages-dist__/ or entrypoint:"/__next-on-pages-dist__/ with entrypoint:"./__next-on-pages-dist__/
  if (workerContent.includes('entrypoint:"__next-on-pages-dist__/') || workerContent.includes('entrypoint:"/__next-on-pages-dist__/')) {
    workerContent = workerContent.replace(/entrypoint:"\/?__next-on-pages-dist__\//g, 'entrypoint:"./__next-on-pages-dist__/');
    modified = true;
  }

  // Remove the catch-all resource 404 that breaks static Edge API routes (/api/castle, /api/hubcloud, /api/mars, etc.)
  if (workerContent.includes('resource:[{src:"^/.*$",status:404}]')) {
    workerContent = workerContent.replace('resource:[{src:"^/.*$",status:404}]', 'resource:[]');
    modified = true;
  }

  if (modified) {
    fs.writeFileSync(workerIndexPath, workerContent, 'utf8');
    console.log('[patch-nop] Successfully patched .vercel/output/static/_worker.js/index.js');
  }
}

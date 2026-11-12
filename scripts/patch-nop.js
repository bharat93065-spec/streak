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

  // Direct Edge API route execution for /api/* functions in x
  const fetchRegex = /let o=B\(e\);return ee\(\{request:o,ctx:(\w+),assetsFetcher:t\.ASSETS\},_,x,f\)/;
  if (fetchRegex.test(workerContent)) {
    workerContent = workerContent.replace(
      fetchRegex,
      'let o=B(e);let _u=new URL(e.url);if(x[_u.pathname]){return w(x[_u.pathname],{request:o,ctx:$1,assetsFetcher:t.ASSETS},{path:_u.pathname,searchParams:_u.searchParams})}return ee({request:o,ctx:$1,assetsFetcher:t.ASSETS},_,x,f)'
    );
    modified = true;
  }

  if (modified) {
    fs.writeFileSync(workerIndexPath, workerContent, 'utf8');
    console.log('[patch-nop] Successfully patched .vercel/output/static/_worker.js/index.js');
  }
}

// 3. Patch functions/**/*.func.js so that Next.js App Router recognizes API routes and doesn't return 404
const functionsDir = path.join(__dirname, '../.vercel/output/static/_worker.js/__next-on-pages-dist__/functions');
function patchFuncFiles(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      patchFuncFiles(fullPath);
    } else if (entry.name.endsWith('.func.js')) {
      let code = fs.readFileSync(fullPath, 'utf8');
      const pageMatch = code.match(/page:([\w$]+),body:/);
      const reg = /(let\s+[\w$]+=await\s+[\w$]+\(\{waitUntil:[\w$]+\.waitUntil\},\(\)=>[\w$]+\._ENTRIES\[`middleware_\$\{([\w$]+)\.name\}`\])/;
      if (pageMatch && reg.test(code) && !code.includes(".replace(/^app\\//")) {
        const pageVar = pageMatch[1];
        code = code.replace(reg, (_, m1, m2) => `if(!${pageVar}.name)${pageVar}.name="/" + ${m2}.name.replace(/^app\\//,"");${m1}`);
        fs.writeFileSync(fullPath, code, 'utf8');
        console.log(`[patch-nop] Successfully patched ${entry.name} (pageVar: ${pageVar})`);
      }
    }
  }
}
patchFuncFiles(functionsDir);


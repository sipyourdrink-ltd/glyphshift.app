import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const sourceScript = fileURLToPath(new URL('./sync-seo.mjs', import.meta.url));
const config = {
  "site": "glyphshift.app",
  "publicDir": "site",
  "html": "site/index.html",
  "shared": "site/shared-seo.json",
  "managedLlms": true,
  "renderOg": false
};
const generator = `
import fs from 'node:fs';
import path from 'node:path';
export function buildSiteBundle(site, {seoRoot}) {
  if (fs.existsSync(path.join(seoRoot, 'private'))) throw new Error('Private source copied into renderer');
  const doc = JSON.parse(fs.readFileSync(path.join(seoRoot, 'v1/sites', site+'.json')));
  return {site:doc, entities:{}, robotsTxt:'Sitemap: '+doc.origin+'/sitemap.xml\\n',
    sitemapXml:'<urlset><url><loc>'+doc.origin+'/</loc></url></urlset>\\n',
    aiTxt:doc.title+'\\n', llmsTxt:doc.title+' guide\\n'};
}
export function injectStaticHeadBlock(html, doc) {
  const a='<!-- SYD-SEO:START -->', b='<!-- SYD-SEO:END -->';
  const graph={'@context':'https://schema.org','@graph':[{'@type':'WebSite',url:doc.origin,description:doc.description}]};
  const text=a+'\\n<title>'+doc.title+'</title>\\n<meta name="description" content="'+doc.description+'">\\n'
    +'<meta property="og:title" content="'+doc.title+'">\\n<meta property="og:description" content="'+doc.description+'">\\n'
    +'<meta property="og:url" content="'+doc.origin+'/">\\n<meta property="og:image" content="'+doc.ogImage.url+'">\\n'
    +'<link rel="canonical" href="'+doc.origin+'/">\\n<script type="application/ld+json">'+JSON.stringify(graph)+'</script>\\n'+b;
  const start=html.indexOf(a),end=html.indexOf(b);
  return start<0 ? html.replace('</head>',text+'\\n</head>') : html.slice(0,start)+text+html.slice(end+b.length);
}
export function injectCfHeadersBlock(headers, _doc, {includeGlobal}) {
  const a='# SYD-SEO:START',b='# SYD-SEO:END';
  const text=a+'\\n'+(includeGlobal?'/*\\n  X-Frame-Options: DENY\\n':'')+'/ai.txt\\n  X-Robots-Tag: noindex, nofollow\\n'+b;
  const start=headers.indexOf(a),end=headers.indexOf(b);
  return start<0 ? headers+text+'\\n' : headers.slice(0,start)+text+headers.slice(end+b.length);
}
export function renderOgSvg(doc) { return '<svg xmlns="http://www.w3.org/2000/svg"><text>'+doc.title+'</text></svg>'; }
`;

function fixture(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-sync-test-'));
  const consumer = path.join(tmp, 'consumer'), hub = path.join(tmp, 'hub'), bin = path.join(tmp, 'bin');
  const write = (root, file, value) => {
    const dest = path.join(root, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, value);
  };
  fs.mkdirSync(bin, { recursive: true });
  write(consumer, 'scripts/sync-seo.mjs', fs.readFileSync(sourceScript));
  write(consumer, config.html, '<!doctype html><html lang="en"><head></head><body>Fixture</body></html>\n');
  const strictHeaders = "/*\n  Content-Security-Policy: default-src 'none'\n  Referrer-Policy: no-referrer\n\n/install.sh\n  Cache-Control: no-cache\n\n";
  write(consumer, `${config.publicDir}/_headers`, strictHeaders);
  write(consumer, `${config.publicDir}/llms.txt`, 'Application-owned release guide with reviewed checksum\n');
  const site = { site:config.site, origin:`https://${config.site}`, title:'Pinned title', description:'Pinned description', routes:[{path:'/'}], ogImage:{url:`https://${config.site}/og.png`} };
  write(hub, `v1/sites/${config.site}.json`, JSON.stringify(site));
  write(hub, 'v1/entities.json', '{}');
  write(hub, 'v1/ai-bots.json', '{}');
  write(hub, 'generators/index.mjs', generator);
  write(hub, 'private/ignored.txt', 'Synthetic private fixture; not a credential');
  const git = (...args) => execFileSync('git', ['-C', hub, '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
    '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', ...args], { stdio:['ignore','pipe','pipe'] }).toString().trim();
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'Reviewed fixture');
  const pinned = git('rev-parse', 'HEAD');
  write(hub, `v1/sites/${config.site}.json`, JSON.stringify({...site,title:'Different HEAD title'}));
  git('add', '.'); git('commit', '-qm', 'Newer unrelated fixture');
  write(hub, 'generators/index.mjs', "throw new Error('Dirty generator must never execute');\n");
  // The unit fixture checks byte provenance, not a system rasterizer or image quality.
  write(bin, 'rsvg-convert', `#!${process.execPath}\nprocess.stdin.pipe(process.stdout);\n`);
  fs.chmodSync(path.join(bin, 'rsvg-convert'), 0o755);
  const run = (args=[], env={}) => spawnSync(process.execPath, [path.join(consumer, 'scripts/sync-seo.mjs'), ...args], {
    cwd:consumer, encoding:'utf8', env:{...process.env, PATH:bin+path.delimiter+process.env.PATH,
      SYNC_SEO:'1', SEO_LOCAL_DIR:hub, SEO_REF:pinned, ...env},
  });
  const refresh = () => { const result=run(); assert.equal(result.status,0,result.stderr); return result; };
  try { return fn({consumer,hub,site,pinned,run,refresh,write,strictHeaders}); }
  finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}

test('refresh uses the exact commit, ignores dirty HEAD and excludes private inputs', () => fixture(({consumer,pinned,refresh}) => {
  refresh();
  const shared=JSON.parse(fs.readFileSync(path.join(consumer,config.shared)));
  assert.equal(shared.ref,pinned); assert.equal(shared.title,'Pinned title');
  assert.equal(fs.existsSync(path.join(consumer,'private')),false);
}));

test('refresh is idempotent and preserves application headers and release-owned guide', () => fixture(({consumer,refresh,strictHeaders}) => {
  refresh();
  const before=fs.readFileSync(path.join(consumer,'seo.lock.json'),'utf8');
  refresh(); assert.equal(fs.readFileSync(path.join(consumer,'seo.lock.json'),'utf8'),before);
  const headers=fs.readFileSync(path.join(consumer,config.publicDir,'_headers'),'utf8');
  assert(headers.startsWith(strictHeaders));
  assert.equal((headers.match(/^\/\*$/gm)||[]).length,1);
  if(!config.managedLlms) assert.equal(fs.readFileSync(path.join(consumer,config.publicDir,'llms.txt'),'utf8'),
    'Application-owned release guide with reviewed checksum\n');
}));

test('normal builds check committed files without the source repository or credentials', () => fixture(({consumer,refresh,run}) => {
  refresh();
  const result=run(['--check'],{SYNC_SEO:'0',SEO_LOCAL_DIR:'/does/not/exist',SEO_REF:''});
  assert.equal(result.status,0,result.stderr); assert.match(result.stdout,/verified offline/);
  fs.unlinkSync(path.join(consumer,config.html));
  const missing=run(['--check'],{SYNC_SEO:'0',SEO_LOCAL_DIR:'/does/not/exist',SEO_REF:''});
  assert.notEqual(missing.status,0); assert.doesNotMatch(missing.stdout,/verified offline/);
}));

test('offline verification rejects artifact drift and relabelled source pins', () => fixture(({consumer,refresh,run}) => {
  refresh();
  const p=path.join(consumer,config.publicDir,'robots.txt'),before=fs.readFileSync(p);
  fs.appendFileSync(p,'Disallow: /\n');
  assert.notEqual(run(['--check']).status,0);
  fs.writeFileSync(p,before);
  const file=path.join(consumer,'seo.lock.json'),lock=JSON.parse(fs.readFileSync(file));
  lock.ref='a'.repeat(40); fs.writeFileSync(file,JSON.stringify(lock));
  assert.notEqual(run(['--check'],{SEO_REF:''}).status,0);
}));

test('duplicate unmanaged canonical cannot pass managed-block hashes', () => fixture(({consumer,refresh,run}) => {
  refresh(); const file=path.join(consumer,config.html),html=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,html.replace('</head>','<link rel="canonical" href="https://wrong.example/">\n</head>'));
  const result=run(['--check']); assert.notEqual(result.status,0); assert.match(result.stderr,/canonical/i);
}));

test('refresh rejects branch names and short refs before changing output', () => fixture(({consumer,refresh,run,pinned}) => {
  refresh(); const before=fs.readFileSync(path.join(consumer,'seo.lock.json'),'utf8');
  for(const ref of ['main',pinned.slice(0,8)]) assert.notEqual(run([],{SEO_REF:ref}).status,0);
  assert.equal(fs.readFileSync(path.join(consumer,'seo.lock.json'),'utf8'),before);
}));

test('missing committed lock never silently falls back to a stale snapshot', () => fixture(({run}) => {
  const result=run(['--check']); assert.notEqual(result.status,0); assert.doesNotMatch(result.stdout,/verified/);
}));

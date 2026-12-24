#!/usr/bin/env node
/** Refresh reviewed public Git blobs; normal builds verify the committed snapshot offline. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const config = {
  "site": "glyphshift.app",
  "publicDir": "site",
  "html": "site/index.html",
  "shared": "site/shared-seo.json",
  "managedLlms": true,
  "renderOg": false
};
const source = 'sipyourdrink-ltd/seo';
const lockPath = path.join(root, 'seo.lock.json');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const markers = {
  html: ['<!-- SYD-SEO:START -->', '<!-- SYD-SEO:END -->'],
  headers: ['# SYD-SEO:START', '# SYD-SEO:END'],
};
const artifacts = [
  ...['robots.txt', 'sitemap.xml', 'ai.txt'].map(name => `${config.publicDir}/${name}`),
  ...(config.managedLlms ? [`${config.publicDir}/llms.txt`] : []),
  ...(config.renderOg ? [`${config.publicDir}/og.png`] : []),
  config.html, `${config.publicDir}/_headers`, config.shared,
].sort();

function block(text, kind, required = true) {
  const [start, end] = markers[kind];
  const a = text.indexOf(start), b = text.indexOf(end);
  if (a < 0 && b < 0 && !required) return null;
  assert(a >= 0 && b > a && text.indexOf(start, a + start.length) < 0
    && text.indexOf(end, b + end.length) < 0, `Missing or ambiguous ${kind} managed block`);
  return { start: a, end: b + end.length, value: text.slice(a, b + end.length) };
}

function read(relative) {
  const file = path.join(root, relative);
  assert(fs.lstatSync(file).isFile(), `Expected a regular snapshot file: ${relative}`);
  assert(fs.realpathSync(file).startsWith(fs.realpathSync(root) + path.sep), `Snapshot escaped consumer root: ${relative}`);
  return fs.readFileSync(file);
}

function snapshotBytes(relative) {
  const bytes = read(relative);
  const kind = relative === config.html ? 'html' : relative.endsWith('/_headers') ? 'headers' : null;
  return kind ? Buffer.from(block(bytes.toString('utf8'), kind).value) : bytes;
}

function digestSnapshot(ref) {
  return { schemaVersion: 1, source, ref, site: config.site,
    files: Object.fromEntries(artifacts.map(file => [file, sha(snapshotBytes(file))])) };
}

function clean(value) {
  return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp);/g, entity => ({
    '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ',
  })[entity]).replace(/\s+/g, ' ').trim();
}

function attrs(tag) {
  const values = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const name = match[1].toLowerCase();
    assert(!(name in values), `Duplicate metadata attribute: ${name}`);
    values[name] = clean(match[2] ?? match[3]);
  }
  return values;
}

function checkHead(shared) {
  const html = read(config.html).toString('utf8');
  const heads = [...html.matchAll(/<head\b[^>]*>([\s\S]*?)<\/head>/gi)];
  assert.equal(heads.length, 1, 'Expected one complete HTML head');
  const head = heads[0][1];
  const titles = [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)];
  assert.equal(titles.length, 1, 'Expected one title');
  assert.equal(clean(titles[0][1]), clean(shared.title), 'Title differs from the pinned page contract');
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => attrs(tag));
  function meta(key, name, expected) {
    const values = metas.filter(item => item[key]?.toLowerCase() === name);
    assert.equal(values.length, 1, `Expected one ${name}`);
    assert.equal(values[0].content, clean(expected), `${name} differs from the pinned page contract`);
  }
  meta('name', 'description', shared.description);
  meta('property', 'og:title', shared.title);
  meta('property', 'og:description', shared.description);
  meta('property', 'og:url', `${shared.origin}/`);
  meta('property', 'og:image', shared.ogImage.url);
  const canonicals = [...head.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => attrs(tag))
    .filter(item => item.rel?.toLowerCase() === 'canonical');
  assert.equal(canonicals.length, 1, 'Expected one canonical');
  assert.equal(canonicals[0].href, `${shared.origin}/`, 'Canonical differs from the pinned origin');
  const data = [...head.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(data.length, 1, 'Expected one JSON-LD graph');
  const graph = JSON.parse(data[0][1]);
  assert.equal(graph['@context'], 'https://schema.org');
  const website = graph['@graph']?.find(node => node['@type'] === 'WebSite');
  assert.equal(website?.url, shared.origin, 'Structured website origin differs');
  assert.equal(clean(website?.description), clean(shared.description), 'Structured description differs');
}

export function verifySnapshot() {
  const stored = JSON.parse(read('seo.lock.json').toString('utf8'));
  assert.match(stored.ref ?? '', /^[a-f0-9]{40}$/, 'The snapshot needs an exact 40-character source SHA');
  if (process.env.SEO_REF) assert.equal(stored.ref, process.env.SEO_REF, 'Snapshot does not match SEO_REF');
  assert.deepEqual(digestSnapshot(stored.ref), stored, 'Committed metadata snapshot changed; review and refresh it');
  const shared = JSON.parse(read(config.shared).toString('utf8'));
  assert.equal(shared.source, source);
  assert.equal(shared.ref, stored.ref);
  assert.equal(shared.site, config.site);
  assert.equal(shared.origin, `https://${config.site}`);
  checkHead(shared);
  return stored.ref;
}

export async function refreshSnapshot() {
  assert.equal(process.env.SYNC_SEO, '1', 'Refresh requires SYNC_SEO=1');
  const ref = process.env.SEO_REF;
  assert.match(ref ?? '', /^[a-f0-9]{40}$/, 'Refresh requires the full reviewed SEO_REF commit SHA');
  const hub = process.env.SEO_LOCAL_DIR;
  assert(hub, 'Refresh requires SEO_LOCAL_DIR pointing to the local source repository');
  const git = (...args) => execFileSync('git', ['-C', hub, ...args], { maxBuffer: 8 * 1024 * 1024 });
  assert.equal(git('cat-file', '-t', ref).toString().trim(), 'commit', 'SEO_REF must identify a commit');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-snapshot-'));
  try {
    // Only public inputs at this commit enter the renderer. Dirty files and private/ are ignored.
    const files = ['v1/entities.json', 'v1/ai-bots.json', `v1/sites/${config.site}.json`,
      ...git('ls-tree', '-r', '--name-only', ref, '--', 'generators').toString().split('\n')
        .filter(file => /^generators\/[a-z0-9-]+\.mjs$/.test(file))];
    assert(files.includes('generators/index.mjs'), 'The source commit has no public generator entrypoint');
    for (const file of files) {
      const target = path.join(tmp, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, git('show', `${ref}:${file}`));
    }
    const { buildSiteBundle, injectStaticHeadBlock, injectCfHeadersBlock, renderOgSvg } =
      await import(pathToFileURL(path.join(tmp, 'generators/index.mjs')).href);
    const bundle = buildSiteBundle(config.site, { seoRoot: tmp });
    assert.equal(bundle.site.site, config.site);
    assert.equal(bundle.site.origin, `https://${config.site}`);
    const shared = { source, ref, site: bundle.site.site, origin: bundle.site.origin,
      title: bundle.site.title, description: bundle.site.description,
      routes: bundle.site.routes, ogImage: bundle.site.ogImage };
    const headerPath = `${config.publicDir}/_headers`;
    const existingHeaders = fs.existsSync(path.join(root, headerPath)) ? read(headerPath).toString('utf8') : '';
    const managedHeaders = block(existingHeaders, 'headers', false);
    const outsideHeaders = managedHeaders
      ? existingHeaders.slice(0, managedHeaders.start) + existingHeaders.slice(managedHeaders.end) : existingHeaders;
    const generated = new Map([
      [`${config.publicDir}/robots.txt`, bundle.robotsTxt],
      [`${config.publicDir}/sitemap.xml`, bundle.sitemapXml],
      [`${config.publicDir}/ai.txt`, bundle.aiTxt],
      [config.shared, JSON.stringify(shared, null, 2) + '\n'],
      [config.html, injectStaticHeadBlock(read(config.html).toString('utf8'), bundle.site, bundle.entities, { indent: '  ' })],
      [headerPath, injectCfHeadersBlock(existingHeaders, bundle.site, { includeGlobal: !/^\/\*\s*$/m.test(outsideHeaders) })],
    ]);
    if (config.managedLlms) generated.set(`${config.publicDir}/llms.txt`, bundle.llmsTxt);
    // Refresh-only dependency already used for the public site artwork; CI just checks its committed bytes.
    if (config.renderOg) generated.set(`${config.publicDir}/og.png`,
      execFileSync('rsvg-convert', ['--format=png'], { input: renderOgSvg(bundle.site), maxBuffer: 8 * 1024 * 1024 }));
    for (const [relative, value] of generated) {
      assert(artifacts.includes(relative));
      const target = path.join(root, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      assert(fs.realpathSync(path.dirname(target)).startsWith(fs.realpathSync(root) + path.sep));
      if (fs.existsSync(target)) assert(fs.lstatSync(target).isFile(), `Refusing non-file snapshot target: ${relative}`);
      fs.writeFileSync(target, value);
    }
    checkHead(shared);
    fs.writeFileSync(lockPath, JSON.stringify(digestSnapshot(ref), null, 2) + '\n');
    return verifySnapshot();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  assert(args.length === 0 || args.length === 1 && args[0] === '--check', 'Usage: sync-seo.mjs [--check]');
  const refresh = !args.length && process.env.SYNC_SEO === '1';
  const ref = refresh ? await refreshSnapshot() : verifySnapshot();
  console.log(`sync-seo: ${refresh ? 'refreshed' : 'verified offline'} ${config.site} at ${ref}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(`sync-seo: ${error.message}`); process.exitCode = 1; });
}

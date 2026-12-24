# Committed page metadata snapshot

Normal checks and builds use the committed public files and `seo.lock.json`. They do not fetch the source repository, need its credentials, or execute a local source checkout.

```sh
node scripts/sync-seo.mjs --check
node --test scripts/sync-seo.test.mjs
```

The offline check verifies an exact source SHA, the expected artifact set, SHA-256 digests, a single canonical, page title and description, Open Graph values, and the structured website origin. HTML and `_headers` digests cover their managed blocks; ordinary page content and application headers remain independently editable.

## Refresh after reviewing a source revision

Use a local `sipyourdrink-ltd/seo` Git checkout containing the reviewed commit:

```sh
SYNC_SEO=1 SEO_LOCAL_DIR=/path/to/seo SEO_REF='full-40-character-commit-sha' node scripts/sync-seo.mjs
node scripts/sync-seo.mjs --check
```

Replace the placeholder with the full SHA. The refresh reads exact Git blobs for the selected public passport, entities, crawler policy and generators. The checkout's current branch and uncommitted files do not influence the result. Private operational material is never copied. A source SHA and file hashes establish reproducibility, not remote review approval; review the chosen revision and resulting diff through the normal repository gates.

Existing application headers are preserved. The shared block supplies no duplicate global header rules where the application already has its own `/*` rule.

## Rollback

Revert the consumer change as a unit, including its lock and generated artifacts, then use the existing deployment workflow for that revision. Do not change the lock alone to relabel generated files.

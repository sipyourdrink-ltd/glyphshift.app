import assert from 'node:assert/strict';
import test from 'node:test';

import { sign } from '../functions/_lib.js';
import { onRequestPost as subscribe } from '../functions/api/subscribe.js';
import * as confirm from '../functions/api/confirm.js';
import * as unsubscribe from '../functions/api/unsubscribe.js';
import { onRequestGet as count } from '../functions/api/count.js';

const SECRET = 'test-secret';
const SITE = 'https://site.example';

// In-memory stand-in for the KV namespace; `reads` counts get() calls.
function kv() {
    const rows = new Map();
    const parse = (row) => (row ? JSON.parse(row.value) : null);
    return {
        rows,
        reads: 0,
        async get(key) {
            this.reads += 1;
            if (Array.isArray(key)) return new Map(key.map((k) => [k, parse(rows.get(k))]));
            if (new TextEncoder().encode(key).length > 512) throw new Error('414 key too long');
            return parse(rows.get(key));
        },
        async put(key, value, options = {}) {
            rows.set(key, { value, ...options });
        },
        async delete(key) {
            rows.delete(key);
        },
        async list() {
            return { keys: [...rows].map(([name, row]) => ({ name, metadata: row.metadata })), list_complete: true };
        },
    };
}

function setup(t, mailStatus = 200) {
    const sent = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        sent.push(JSON.parse(init.body));
        return new Response('{}', { status: mailStatus });
    });
    t.mock.method(console, 'error', () => {});
    return { sent, env: { WAITLIST: kv(), CONFIRM_SECRET: SECRET, RESEND_API_KEY: 'k', MAIL_FROM: 'a@site.example', SITE_URL: SITE } };
}

const post = (env, body, headers = { 'Content-Type': 'application/json' }) =>
    subscribe({ env, request: new Request(`${SITE}/api/subscribe`, { method: 'POST', headers, body: JSON.stringify(body) }) });

async function call(handler, env, api, method, email, sig) {
    const query = new URLSearchParams({ e: email, s: sig ?? (await sign(email, SECRET)) });
    return handler({ env, request: new Request(`${SITE}/api/${api}?${query}`, { method }) });
}

test('a repeated signup sends no second mail and keeps the first record', async (t) => {
    const { env, sent } = setup(t);
    await post(env, { email: 'a@example.com' });
    const first = env.WAITLIST.rows.get('a@example.com');
    const again = await post(env, { email: 'A@example.com', lang: 'ru' });
    assert.equal(sent.length, 1);
    assert.equal(env.WAITLIST.rows.get('a@example.com'), first);
    assert.deepEqual(await again.json(), { ok: true, pending: true });
});

test('the answer does not say whether an address is confirmed', async (t) => {
    const { env } = setup(t);
    await env.WAITLIST.put('a@example.com', JSON.stringify({ confirmed: true }));
    assert.deepEqual(await (await post(env, { email: 'a@example.com' })).json(), { ok: true, pending: true });
});

test('a failed mail leaves no record, so the signup can be retried', async (t) => {
    const { env } = setup(t, 500);
    assert.equal((await post(env, { email: 'a@example.com' })).status, 500);
    assert.equal(env.WAITLIST.rows.size, 0);
});

test('cross-site and non-JSON signups are refused', async (t) => {
    const { env, sent } = setup(t);
    const type = 'application/json';
    assert.equal((await post(env, { email: 'a@example.com' }, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await post(env, { email: 'a@example.com' }, { 'Content-Type': type, Origin: 'https://evil.example' })).status, 403);
    assert.equal(sent.length, 0);
    assert.equal((await post(env, { email: 'a@example.com' }, { 'Content-Type': type, Origin: SITE })).status, 200);
    assert.equal(sent.length, 1);
});

test('address variants and oversized addresses are invalid', async (t) => {
    const { env, sent } = setup(t);
    for (const email of ['<a@example.com>', 'a@example.com,', 'a@example.com;', `${'\u4e00'.repeat(200)}@example.com`]) {
        assert.equal((await post(env, { email })).status, 400, email);
    }
    assert.equal((await post(env, null)).status, 400);
    assert.equal(sent.length, 0);
});

test('a malformed signature is rejected, not a server error', async (t) => {
    const { env } = setup(t);
    const good = await sign('a@example.com', SECRET);
    for (const sig of ['\n', 'zz', good.slice(2), `${good}00`]) {
        assert.equal((await call(confirm.onRequestGet, env, 'confirm', 'GET', 'a@example.com', sig)).status, 400, JSON.stringify(sig));
    }
});

test('opening a link changes nothing; submitting the page does', async (t) => {
    const { env } = setup(t);
    await post(env, { email: 'a@example.com' });

    const page = await call(confirm.onRequestGet, env, 'confirm', 'GET', 'a@example.com');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<form method="post">/);
    assert.equal((await env.WAITLIST.get('a@example.com')).confirmed, false);

    const done = await call(confirm.onRequestPost, env, 'confirm', 'POST', 'a@example.com');
    assert.equal(done.headers.get('Location'), `${SITE}/en/?confirmed=1`);
    assert.equal((await env.WAITLIST.get('a@example.com')).confirmed, true);

    const ask = await call(unsubscribe.onRequestGet, env, 'unsubscribe', 'GET', 'a@example.com');
    assert.equal(ask.status, 200);
    assert.equal(env.WAITLIST.rows.size, 1);

    const gone = await call(unsubscribe.onRequestPost, env, 'unsubscribe', 'POST', 'a@example.com');
    assert.equal(gone.headers.get('Location'), `${SITE}/en/?unsubscribed=1`);
    assert.equal(env.WAITLIST.rows.size, 0);
});

test('confirming and deleting return to the page in the language of the record', async (t) => {
    const { env } = setup(t);
    for (const [lang, home] of [['ru', '/'], ['en', '/en/'], ['he', '/he/'], ['hi', '/en/']]) {
        const email = `${lang}@example.com`;
        await post(env, { email, lang });
        const done = await call(confirm.onRequestPost, env, 'confirm', 'POST', email);
        assert.equal(done.headers.get('Location'), `${SITE}${home}?confirmed=1`);
        const gone = await call(unsubscribe.onRequestPost, env, 'unsubscribe', 'POST', email);
        assert.equal(gone.headers.get('Location'), `${SITE}${home}?unsubscribed=1`);
        // The record is gone, so a second click cannot know the language.
        const again = await call(unsubscribe.onRequestPost, env, 'unsubscribe', 'POST', email);
        assert.equal(again.headers.get('Location'), `${SITE}/en/?unsubscribed=1`);
    }
});

test('an old confirmation link does not re-add a deleted address', async (t) => {
    const { env } = setup(t);
    for (const [handler, method] of [[confirm.onRequestGet, 'GET'], [confirm.onRequestPost, 'POST']]) {
        if (!handler) continue;
        assert.equal((await call(handler, env, 'confirm', method, 'a@example.com')).status, 400, method);
    }
    assert.equal(env.WAITLIST.rows.size, 0);
});

test('the count is taken from key metadata, reading only records without it', async (t) => {
    const { env } = setup(t);
    for (let i = 0; i < 150; i++) {
        await env.WAITLIST.put(`p${i}@example.com`, JSON.stringify({ confirmed: false }), { metadata: { confirmed: false } });
    }
    await env.WAITLIST.put('new@example.com', JSON.stringify({ confirmed: true }), { metadata: { confirmed: true } });
    await env.WAITLIST.put('old@example.com', JSON.stringify({ confirmed: true }));
    const res = await count({ env, request: new Request(`${SITE}/api/count`), waitUntil() {} });
    assert.deepEqual(await res.json(), { count: 2 });
    assert.equal(env.WAITLIST.reads, 1);
});

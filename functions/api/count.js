import { json } from '../_lib.js';

// Confirmed signups. The flag is read from key metadata, which list() returns with the keys.
// Records written without metadata are read in bulk (100 keys per operation).
async function countConfirmed(kv) {
    let count = 0;
    let cursor;
    do {
        const page = await kv.list({ cursor, limit: 1000 });
        const bare = [];
        for (const key of page.keys) {
            if (!key.metadata) bare.push(key.name);
            else if (key.metadata.confirmed) count += 1;
        }
        for (let i = 0; i < bare.length; i += 100) {
            const rows = await kv.get(bare.slice(i, i + 100), 'json');
            count += [...rows.values()].filter((r) => r && r.confirmed).length;
        }
        cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return count;
}

export async function onRequestGet({ request, env, waitUntil }) {
    // The edge cache holds the answer for a minute; the key ignores any query string.
    const cache = globalThis.caches?.default;
    const key = new Request(new URL('/api/count', request.url));
    const hit = cache && (await cache.match(key));
    if (hit) return hit;
    const response = json({ count: await countConfirmed(env.WAITLIST) }, 200, { 'Cache-Control': 'public, max-age=60' });
    if (cache) waitUntil(cache.put(key, response.clone()));
    return response;
}

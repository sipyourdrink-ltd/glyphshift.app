import { sign, json } from '../_lib.js';

// No whitespace, second @, or the punctuation of address lists and display names.
const PART = String.raw`[^\s@<>(),;:"\[\]\\]+`;
const EMAIL = new RegExp(`^${PART}@${PART}\\.${PART}$`);

// Confirmation mail per language: [subject, html]. `link` confirms, `drop` deletes the address.
function mail(lang, link, drop) {
    const L = {
        en: [
            'Confirm your GlyphShift waitlist signup',
            `<p>Click to confirm you want launch updates from GlyphShift:</p><p><a href="${link}">${link}</a></p>` +
            `<p>If you did not request this, ignore this email or <a href="${drop}">delete the address</a>.</p>`,
        ],
        ru: [
            'Подтвердите подписку — GlyphShift',
            `<p>Нажмите, чтобы подтвердить подписку на новости о запуске GlyphShift:</p><p><a href="${link}">${link}</a></p>` +
            `<p>Если это не вы, просто проигнорируйте письмо или <a href="${drop}">удалите адрес</a>.</p>`,
        ],
        he: [
            'אישור הרשמה — GlyphShift',
            `<div dir="rtl"><p>לחצו כדי לאשר שתרצו לקבל עדכונים על השקת GlyphShift:</p><p><a href="${link}">${link}</a></p>` +
            `<p>אם לא ביקשתם זאת, התעלמו מהמייל או <a href="${drop}">מחקו את הכתובת</a>.</p></div>`,
        ],
    };
    return L[lang] || L.en;
}

// Drop the record of a mail that was not sent, so the person can retry.
// KV accepts one write per second per key, hence the second attempt.
async function forget(kv, email) {
    try {
        await kv.delete(email);
    } catch {
        await new Promise((resolve) => setTimeout(resolve, 1100));
        await kv.delete(email).catch((error) => console.error('kv delete failed', error.message));
    }
}

// A browser sends Origin with every cross-site POST.
function sameSite(request, env) {
    const origin = request.headers.get('Origin');
    return !origin || origin === new URL(request.url).origin || origin === env.SITE_URL;
}

export async function onRequestPost({ request, env }) {
    if (!sameSite(request, env)) return json({ ok: false, error: 'forbidden' }, 403);
    // Another site cannot send this type without a CORS preflight, which is not answered.
    if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) {
        return json({ ok: false, error: 'unsupported_type' }, 415);
    }
    const body = (await request.json().catch(() => null)) || {};
    // Honeypot: a filled "website" field is a bot; answer ok and drop it.
    if (typeof body.website === 'string' && body.website.trim() !== '') return json({ ok: true });

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const lang = ['ru', 'en', 'he'].includes(body.lang) ? body.lang : 'en';
    if (new TextEncoder().encode(email).length > 254 || !EMAIL.test(email)) return json({ ok: false, error: 'invalid_email' }, 400);

    // One mail per record: a repeat signup sends nothing and leaves the expiry as it was.
    // The answer is the same whether or not the address is confirmed.
    if (await env.WAITLIST.get(email, 'json')) return json({ ok: true, pending: true });

    // Unconfirmed until the link is clicked; the KV TTL deletes stale unconfirmed addresses (privacy policy §1).
    await env.WAITLIST.put(email, JSON.stringify({ lang, confirmed: false, ts: Date.now() }), {
        expirationTtl: 30 * 24 * 3600,
        metadata: { confirmed: false },
    });

    const sig = await sign(email, env.CONFIRM_SECRET);
    const q = `e=${encodeURIComponent(email)}&s=${sig}`;
    const [subject, html] = mail(lang, `${env.SITE_URL}/api/confirm?${q}`, `${env.SITE_URL}/api/unsubscribe?${q}`);
    const sent = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${env.RESEND_API_KEY}` },
        body: JSON.stringify({ from: env.MAIL_FROM, to: email, subject, html }),
    }).catch(() => null);
    if (!sent || !sent.ok) {
        console.error('resend error', sent?.status);
        await forget(env.WAITLIST, email);
        // Not 502: Cloudflare replaces a 502 body with its own "error code: 502" page, hiding this JSON.
        return json({ ok: false, error: 'mail_failed' }, 500);
    }
    return json({ ok: true, pending: true });
}

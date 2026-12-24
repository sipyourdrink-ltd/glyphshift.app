import { actionPage, homeUrl, signedEmail } from '../_lib.js';

const TEXT = {
    en: ['Confirm your GlyphShift waitlist signup', 'Confirm'],
    ru: ['Подтвердите подписку на новости GlyphShift', 'Подтвердить'],
    he: ['אישור הרשמה לרשימת ההמתנה של GlyphShift', 'אישור'],
};

// A link works only while its record exists: after deletion or expiry it cannot bring the address back.
async function find({ request, env }) {
    const email = await signedEmail(request, env.CONFIRM_SECRET);
    const row = email && (await env.WAITLIST.get(email, 'json'));
    return row ? { email, row } : null;
}

const invalid = () => new Response('Invalid or expired link', { status: 400 });

export async function onRequestGet(context) {
    const found = await find(context);
    if (!found) return invalid();
    const lang = TEXT[found.row.lang] ? found.row.lang : 'en';
    return actionPage(lang, ...TEXT[lang]);
}

export async function onRequestPost(context) {
    const found = await find(context);
    if (!found) return invalid();
    const { env } = context;
    // Confirmed rows have no TTL: they stay until the person unsubscribes or we delete them after launch + 12 months.
    await env.WAITLIST.put(found.email, JSON.stringify({ ...found.row, confirmed: true, confirmedAt: Date.now() }), {
        metadata: { confirmed: true },
    });
    return Response.redirect(`${homeUrl(env, found.row.lang)}?confirmed=1`, 303);
}

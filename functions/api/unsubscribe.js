import { actionPage, homeUrl, signedEmail } from '../_lib.js';

const TEXT = {
    en: ['Delete your address from the GlyphShift waitlist', 'Delete address'],
    ru: ['Удалить адрес из списка ожидания GlyphShift', 'Удалить адрес'],
    he: ['מחיקת הכתובת מרשימת ההמתנה של GlyphShift', 'מחיקת הכתובת'],
};

const invalid = () => new Response('Invalid or expired link', { status: 400 });

export async function onRequestGet({ request, env }) {
    const email = await signedEmail(request, env.CONFIRM_SECRET);
    if (!email) return invalid();
    const row = await env.WAITLIST.get(email, 'json');
    const lang = TEXT[row?.lang] ? row.lang : 'en';
    return actionPage(lang, ...TEXT[lang]);
}

// Removes the address entirely (confirmed or not).
export async function onRequestPost({ request, env }) {
    const email = await signedEmail(request, env.CONFIRM_SECRET);
    if (!email) return invalid();
    const row = await env.WAITLIST.get(email, 'json');
    await env.WAITLIST.delete(email);
    return Response.redirect(`${homeUrl(env, row?.lang)}?unsubscribed=1`, 303);
}

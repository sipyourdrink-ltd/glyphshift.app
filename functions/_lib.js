export async function sign(message, secret) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const signature = await crypto.subtle.sign(
        'HMAC',
        key,
        enc.encode(message.toLowerCase())
    );
    return Array.from(new Uint8Array(signature)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function verify(message, signature, secret) {
    if (!/^[0-9a-f]{64}$/.test(signature)) return false;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify']
    );
    const signatureBytes = new Uint8Array(signature.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
    return crypto.subtle.verify(
        'HMAC',
        key,
        signatureBytes,
        enc.encode(message.toLowerCase())
    );
}

export function json(body, status = 200, extra = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
            ...extra,
        },
    });
}

// The address from a signed mail link, or null if the signature does not match.
export async function signedEmail(request, secret) {
    const url = new URL(request.url);
    const email = (url.searchParams.get('e') || '').toLowerCase();
    const sig = url.searchParams.get('s') || '';
    return email && (await verify(email, sig, secret)) ? email : null;
}

// Page behind a mail link. Only its button (a POST to the same URL) changes anything,
// so a mail scanner that opens links confirms and deletes nothing.
export function actionPage(lang, title, button) {
    const dir = lang === 'he' ? ' dir="rtl"' : '';
    return new Response(
        `<!doctype html><html lang="${lang}"${dir}><head><meta charset="utf-8">` +
        `<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">` +
        `<title>${title}</title></head><body><main><h1>${title}</h1>` +
        `<form method="post"><button type="submit">${button}</button></form></main></body></html>`,
        { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }
    );
}

// The home page in the language of a waitlist record. Without a record the language is unknown: English.
export const homeUrl = (env, lang) => env.SITE_URL + ({ ru: '/', he: '/he/' }[lang] || '/en/');

/* Auto-generated from sipyourdrink-ltd/design (v1/blocks/*). */
import { sydIconSvg } from './syd-icons.js';

export const SYD_PATEFONA_STRIP = {
  "schemaVersion": 1,
  "updatedAt": "2026-12-01",
  "streams": {
    "valve": "https://patefona.com/radio-world-warm.mp3",
    "clean": "https://patefona.com/radio-world.mp3"
  },
  "nowPlayingUrl": "https://patefona.com/nowplaying-world.json",
  "icecastStatusUrl": "https://patefona.com/status-json.xsl",
  "siteUrl": "https://patefona.com",
  "creditsUrl": "https://patefona.com/#credits",
  "pollIntervalMs": 20000,
  "defaultMount": "valve",
  "fallbackTrack": "24/7 Literary & Classical Radio · −17 LUFS",
  "labels": {
    "station": "Patefona",
    "listenValve": "Listen live · 1926 Valve",
    "listenClean": "Listen live · Clean",
    "pause": "Pause",
    "mountValve": "Valve",
    "mountClean": "Clean",
    "credits": "AI IDs · Credits"
  },
  "icons": {
    "play": "play-fill",
    "pause": "pause-fill",
    "external": "arrow-up-right"
  }
};

export const SYD_COLOPHON = {
  "schemaVersion": 1,
  "updatedAt": "2026-12-01",
  "separator": "·",
  "credit": {
    "href": "https://alexchernysh.com",
    "label": "alexchernysh.com"
  },
  "routes": {
    "terms": "/terms",
    "privacy": "/privacy",
    "notFound": "/404"
  },
  "locales": {
    "en": {
      "dir": "ltr",
      "navLabel": "Site legal and status links",
      "creditPrefix": "Made by one person",
      "creditSuffix": "Please be kind.",
      "terms": "Terms",
      "privacy": "Privacy",
      "notFound": "404"
    },
    "ru": {
      "dir": "ltr",
      "navLabel": "Правовые документы и статус сайта",
      "creditPrefix": "Сделано одним человеком",
      "creditSuffix": "Пожалуйста, будьте снисходительны.",
      "terms": "Условия",
      "privacy": "Конфиденциальность",
      "notFound": "404"
    },
    "he": {
      "dir": "rtl",
      "navLabel": "קישורים משפטיים וסטטוס האתר",
      "creditPrefix": "נבנה על ידי אדם אחד",
      "creditSuffix": "אנא נהגו בסבלנות.",
      "terms": "תנאי שימוש",
      "privacy": "פרטיות",
      "notFound": "404"
    }
  }
};

export const SYD_NOT_FOUND = {
  "schemaVersion": 1,
  "updatedAt": "2026-12-01",
  "layout": {
    "svgSizePx": 152,
    "maxWidthRem": 32,
    "boulderFillOpacity": 0.07,
    "boulderStrokeWidth": 3.2,
    "facetsStrokeWidth": 1.8
  },
  "palette": {
    "light": {
      "bg": "#f6f4ef",
      "fg": "#181816",
      "muted": "#66645e"
    },
    "dark": {
      "bg": "#121214",
      "fg": "#eceae4",
      "muted": "#9b9890"
    }
  },
  "supportedLocales": [
    "en",
    "ru",
    "he"
  ]
};

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
}

export function renderPatefonaStripHtml(mount = 'valve', playing = false) {
  const safeMount = mount === 'clean' ? 'clean' : 'valve';
  const btnIcon = sydIconSvg(playing ? SYD_PATEFONA_STRIP.icons.pause : SYD_PATEFONA_STRIP.icons.play, 11);
  const extIcon = sydIconSvg(SYD_PATEFONA_STRIP.icons.external, 11);
  const label = playing
    ? `${SYD_PATEFONA_STRIP.labels.pause} · ${SYD_PATEFONA_STRIP.labels.station}`
    : safeMount === 'valve'
      ? SYD_PATEFONA_STRIP.labels.listenValve
      : SYD_PATEFONA_STRIP.labels.listenClean;
  const hostLabel = new URL(SYD_PATEFONA_STRIP.siteUrl).host;
  return (
    `<div class="syd-patefona-strip" dir="ltr" lang="en">` +
    `<button type="button" class="syd-patefona-play" data-syd-play>[ ${btnIcon} ${escHtml(label)} ]</button>` +
    `<span aria-hidden="true">${escHtml(SYD_COLOPHON.separator)}</span>` +
    `<span class="syd-patefona-mounts">` +
    `<button type="button" data-syd-mount="valve" aria-pressed="${safeMount === 'valve'}">${escHtml(SYD_PATEFONA_STRIP.labels.mountValve)}</button>` +
    `<span aria-hidden="true"> / </span>` +
    `<button type="button" data-syd-mount="clean" aria-pressed="${safeMount === 'clean'}">${escHtml(SYD_PATEFONA_STRIP.labels.mountClean)}</button>` +
    `</span>` +
    `<span aria-hidden="true">${escHtml(SYD_COLOPHON.separator)}</span>` +
    `<a href="${escHtml(SYD_PATEFONA_STRIP.siteUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(hostLabel)} ${extIcon}</a>` +
    `</div>`
  );
}

export function renderColophonHtml(locale = 'en') {
  const resolvedLocale = Object.prototype.hasOwnProperty.call(SYD_COLOPHON.locales, locale)
    ? locale
    : 'en';
  const loc = SYD_COLOPHON.locales[resolvedLocale];
  const sep = escHtml(SYD_COLOPHON.separator);
  return (
    `<nav class="syd-colophon" dir="${escHtml(loc.dir)}" lang="${resolvedLocale}" aria-label="${escHtml(loc.navLabel)}">` +
    `<span>${escHtml(loc.creditPrefix)} <a href="${escHtml(SYD_COLOPHON.credit.href)}">${escHtml(SYD_COLOPHON.credit.label)}</a>. ${escHtml(loc.creditSuffix)}</span>` +
    `<span aria-hidden="true">${sep}</span>` +
    `<span class="syd-colophon-links" dir="ltr">` +
    `<a href="${escHtml(SYD_COLOPHON.routes.terms)}">${escHtml(loc.terms)}</a>` +
    `<span aria-hidden="true">${sep}</span>` +
    `<a href="${escHtml(SYD_COLOPHON.routes.privacy)}">${escHtml(loc.privacy)}</a>` +
    `<span aria-hidden="true">${sep}</span>` +
    `<a href="${escHtml(SYD_COLOPHON.routes.notFound)}">${escHtml(loc.notFound)}</a>` +
    `</span>` +
    `</nav>`
  );
}

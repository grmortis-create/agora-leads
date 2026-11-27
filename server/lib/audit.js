// Website audit: is the site dead, parked, social-only, outdated, weak or good? Findings in EN + natural Greek.
//   const audit = await auditUrl('http://x.gr');
//   const lead = await auditLead(12);   // saves audit, website_status, score, activity, contacts
import * as cheerio from 'cheerio';
import { fetchPage, fetchWithTimeout } from './http.js';
import { emit } from '../events.js';
import { getSettings } from '../settings.js';
import { getLead, updateLead, mergeLeadFields, refreshScore, logActivity, normalizeUrl, nowIso } from '../db.js';
import { socialFromUrl, isRealSite } from './sources/common.js';
import { extractContacts, bestEmail } from './enrich.js';
import { isSiteProven } from './identity.js';

const YEAR = () => new Date().getFullYear();

// key -> [severity, weight for oldness, EN label, Greek label for the pitch]
const F = {
  dead: ['high', 100, 'Website does not open', 'Η ιστοσελίδα σας δεν ανοίγει αυτή τη στιγμή'],
  http_error: ['high', 100, 'Website returns an error page', 'Η ιστοσελίδα σας εμφανίζει σελίδα σφάλματος'],
  parked: ['high', 100, 'Parked / for sale / under construction page', 'Στη διεύθυνσή σας εμφανίζεται σελίδα «υπό κατασκευή» ή στάθμευσης domain'],
  social_redirect: ['high', 90, 'Website only redirects to a social page', 'Η διεύθυνση της ιστοσελίδας σας οδηγεί μόνο σε σελίδα κοινωνικού δικτύου'],
  no_viewport: ['high', 35, 'Not mobile friendly (no viewport)', 'Δεν προσαρμόζεται σωστά σε κινητά'],
  flash: ['high', 30, 'Uses Flash (does not work in any browser today)', 'Χρησιμοποιεί Flash, που δεν λειτουργεί πλέον σε κανέναν browser'],
  frameset: ['high', 25, 'Built with frames (very old technique)', 'Είναι φτιαγμένη με frames, μια πολύ παλιά τεχνική'],
  no_https: ['high', 15, 'No HTTPS (browsers show "Not secure")', 'Δεν έχει HTTPS, οπότε ο browser τη δείχνει ως «Μη ασφαλή»'],
  old_copyright: ['medium', 15, 'Old copyright year', 'Το έτος στο κάτω μέρος της σελίδας δείχνει ότι δεν έχει ανανεωθεί εδώ και χρόνια'],
  very_old_copyright: ['high', 25, 'Very old copyright year', 'Το έτος στο κάτω μέρος της σελίδας δείχνει ότι δεν έχει ανανεωθεί εδώ και πολλά χρόνια'],
  obsolete_tags: ['medium', 15, 'Obsolete HTML tags (font, center, marquee)', 'Ο κώδικας είναι παλιάς γενιάς (παρωχημένα στοιχεία HTML)'],
  table_layout: ['medium', 15, 'Table-based layout', 'Η διάταξη είναι φτιαγμένη με πίνακες, όπως γίνονταν οι σελίδες πριν από 15 χρόνια'],
  old_cms: ['medium', 12, 'Old CMS version', 'Τρέχει παλιά έκδοση πλατφόρμας, κάτι που επηρεάζει ασφάλεια και ταχύτητα'],
  very_old_cms: ['high', 20, 'Very old CMS version', 'Τρέχει πολύ παλιά έκδοση πλατφόρμας χωρίς ενημερώσεις ασφαλείας'],
  old_jquery: ['medium', 10, 'Old jQuery version', 'Χρησιμοποιεί παλιές βιβλιοθήκες κώδικα'],
  old_doctype: ['low', 10, 'Old HTML4 / XHTML doctype', 'Είναι γραμμένη σε παλιά έκδοση HTML'],
  mixed_content: ['medium', 8, 'Loads insecure http:// resources on https', 'Φορτώνει μη ασφαλή αρχεία, κάτι που μπορεί να βγάζει προειδοποιήσεις'],
  slow: ['medium', 8, 'Slow response (> 3 s)', 'Αργεί να ανοίξει, και πολλοί επισκέπτες φεύγουν πριν φορτώσει'],
  very_slow: ['high', 14, 'Very slow response (> 7 s)', 'Αργεί πολύ να ανοίξει (πάνω από 7 δευτερόλεπτα)'],
  heavy: ['medium', 6, 'Heavy page (> 3 MB)', 'Η σελίδα είναι πολύ «βαριά» και αργεί στα κινητά δεδομένα'],
  old_analytics: ['low', 8, 'Old Google Analytics code (ga.js / urchin)', 'Έχει παλιό κώδικα στατιστικών που δεν καταγράφει πια επισκέψεις'],
  builder: ['low', 10, 'Generic site builder template', 'Είναι φτιαγμένη με έτοιμο πρότυπο, χωρίς δική της ταυτότητα'],
  no_description: ['low', 4, 'No meta description (weak Google listing)', 'Δεν έχει περιγραφή για τα αποτελέσματα της Google'],
  no_og_image: ['low', 3, 'No preview image when shared (og:image)', 'Όταν κάποιος τη μοιράζεται σε Viber ή Facebook, δεν εμφανίζεται εικόνα'],
  no_favicon: ['low', 3, 'No favicon', 'Δεν έχει εικονίδιο στην καρτέλα του browser'],
  no_lang: ['low', 3, 'No language declared', 'Δεν δηλώνει γλώσσα, κάτι που βοηθά τη Google'],
  no_structured_data: ['low', 3, 'No structured data for Google', 'Δεν έχει δομημένα στοιχεία, ώστε η Google να δείχνει ωράριο, τηλέφωνο και αξιολογήσεις'],
  no_title: ['medium', 6, 'No page title', 'Η σελίδα δεν έχει τίτλο για τη Google'],
  no_h1: ['medium', 6, 'No main heading (H1) on the page', 'Η αρχική σελίδα δεν έχει κύριο τίτλο (H1), που η Google χρησιμοποιεί για να καταλάβει τι πουλάτε'],
  og_image_logo: ['low', 4, 'Share preview image is only a logo / favicon', 'Όταν κάποιος τη μοιράζεται σε Viber ή Facebook, εμφανίζεται μόνο ένα μικρό εικονίδιο αντί για φωτογραφία'],
  dead_links: ['medium', 6, 'Links in the menu / footer that go nowhere', 'Κάποιοι σύνδεσμοι στο μενού ή στο κάτω μέρος δεν οδηγούν πουθενά'],
  bloated: ['medium', 12, 'Loads too many scripts and stylesheets', 'Φορτώνει πάρα πολλά αρχεία κώδικα, οπότε στο κινητό αργεί και «κολλάει»'],
  many_plugins: ['low', 8, 'Many plugins: more updates, more things that break', 'Χρησιμοποιεί πολλά πρόσθετα, που κάνουν τη σελίδα πιο αργή και πιο εύθραυστη'],
  untranslated_urls: ['low', 4, 'Translated pages keep Greek addresses', 'Οι ξενόγλωσσες σελίδες κρατούν ελληνικές διευθύνσεις (π.χ. /en/epikoinonia), κάτι που αδυνατίζει τη Google στο εξωτερικό'],
  slow_mobile: ['medium', 10, 'Slow on mobile (Google PageSpeed)', 'Στο κινητό η σελίδα παίρνει χαμηλό βαθμό ταχύτητας από τη Google, και αυτό τη ρίχνει στα αποτελέσματα'],
  images_no_alt: ['low', 3, 'Images without a description (alt)', 'Πολλές φωτογραφίες δεν έχουν περιγραφή, που βοηθά τη Google Εικόνες'],
  no_shop: ['low', 0, 'No online shop / orders', 'Δεν έχει δυνατότητα online παραγγελιών'],
  no_booking: ['low', 0, 'No online booking', 'Δεν έχει δυνατότητα online κρατήσεων ή ραντεβού'],
};

const finding = (key, extra = {}) => {
  const [severity, weight, label, label_el] = F[key];
  return { key, severity, label, label_el, weight, ...extra };
};

const PARKED_RE = /(domain (?:name )?(?:is |may be )?for sale|buy this domain|this domain (?:is|has been) (?:parked|registered)|parked (?:free|domain)|domain parking|coming soon|under construction|website (?:is )?coming soon|site en construction|we'?ll be back soon|maintenance mode|under maintenance|site (?:is )?(?:currently )?(?:down|under) (?:for )?maintenance|σε συντήρηση|υπό συντήρηση|υπό κατασκευή|υπο κατασκευη|σύντομα κοντά σας|συντομα κοντα σας|έρχεται σύντομα|ερχεται συντομα|σε λίγο κοντά σας|η σελίδα (?:μας )?(?:βρίσκεται|είναι) υπό|default web ?site page|apache2? (?:ubuntu|debian|centos)? ?default page|welcome to nginx|it works!|index of \/|account (?:has been )?suspended|this account has been suspended|future home of|plesk default|cpanel default|web hosting provider)/i;
const PARKED_HOSTS = /(sedoparking|parkingcrew|bodis|dan\.com|afternic|hugedomains|undeveloped|parklogic|above\.com)/i;
const SHOP_RE = /woocommerce|wc-cart|add[-_]to[-_]cart|\/cart\b|\/checkout\b|καλάθι|ολοκλήρωση παραγγελίας|cdn\.shopify|shopify\.com|prestashop|opencart|magento|ecwid|e-shop|eshop/i;
const BOOKING_RE = /book(?:ing)? now|online booking|κράτηση|κρατήσεις|κλείστε ραντεβού|κλείσε ραντεβού|online ραντεβού|appointment|calendly|setmore|booksy|fresha|simplybook|reservation|mybooking|bookeo|hotelrunner|webhotelier/i;

const cmp = (a, b) => {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};

function detectTech($, html, headers) {
  const tech = { generator: null, cms: null, jquery: null, server: headers.server || null, builder: null };
  const gen = $('meta[name="generator" i]').map((_, m) => $(m).attr('content')).get().filter(Boolean)[0] || null;
  tech.generator = gen;
  const g = String(gen || '').toLowerCase();
  const h = html.slice(0, 600000);
  if (g.includes('wordpress') || /wp-content\/|wp-includes\//.test(h)) tech.cms = 'wordpress';
  else if (g.includes('joomla') || /\/media\/jui\/|\/components\/com_|joomla/i.test(h)) tech.cms = 'joomla';
  else if (g.includes('drupal') || /drupal\.settings|\/sites\/default\/files/i.test(h)) tech.cms = 'drupal';
  else if (/prestashop/i.test(g + h.slice(0, 200000))) tech.cms = 'prestashop';
  else if (/catalog\/view\/theme|opencart/i.test(h)) tech.cms = 'opencart';
  else if (/mage\/cookies|magento/i.test(h)) tech.cms = 'magento';
  if (/wix\.com|wixstatic\.com|x-wix/i.test(g + h) || headers['x-wix-request-id']) tech.builder = 'wix';
  else if (/squarespace/i.test(g + h.slice(0, 200000))) tech.builder = 'squarespace';
  else if (/cdn\.shopify\.com|shopify/i.test(g) || /cdn\.shopify\.com/.test(h)) tech.builder = 'shopify';
  else if (/weebly/i.test(g + h.slice(0, 100000))) tech.builder = 'weebly';
  else if (/jimdo/i.test(g + h.slice(0, 100000))) tech.builder = 'jimdo';
  else if (/webnode/i.test(g + h.slice(0, 100000))) tech.builder = 'webnode';
  else if (/img1\.wsimg\.com|godaddy website builder/i.test(g + h.slice(0, 200000))) tech.builder = 'godaddy';
  else if (/site123|im-creator/i.test(h.slice(0, 200000))) tech.builder = 'site123';
  if (tech.builder && !tech.cms) tech.cms = tech.builder;

  // CMS version from the generator, or from WordPress ?ver= on core files.
  let ver = g.match(/(?:wordpress|joomla!?|drupal)\s*v?(\d+(?:\.\d+){0,2})/i)?.[1] || null;
  // Only core files carry the WordPress version (bundled libraries like mediaelement have their own).
  if (!ver && tech.cms === 'wordpress') ver = h.match(/(?:wp-emoji-release\.min\.js|block-library\/style(?:\.min)?\.css|wp-embed(?:\.min)?\.js)\?ver=(\d+\.\d+(?:\.\d+)?)/)?.[1] || null;
  tech.cms_version = ver;

  // jQuery from script src: jquery-1.11.3.min.js, jquery.min.js?ver=1.12.4, /jquery/1.8.3/
  for (const src of $('script[src]').map((_, s) => $(s).attr('src')).get()) {
    const m = src.match(/jquery[.-](\d+\.\d+(?:\.\d+)?)(?:\.min|\.slim)?\.js/i) || src.match(/jquery(?:\.min)?\.js\?ver=(\d+\.\d+(?:\.\d+)?)/i) || src.match(/jquery\/(\d+\.\d+(?:\.\d+)?)\//i);
    if (m) { tech.jquery = m[1]; break; }
  }
  return tech;
}

function copyrightYear(text) {
  const yr = YEAR();
  let best = null;
  for (const m of text.matchAll(/(?:©|&copy;|\(c\)|copyright|πνευματικά δικαιώματα)\s*(?:[^\d]{0,40}?)((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}))?/gi)) {
    const y = Number(m[2] || m[1]);
    if (y >= 1995 && y <= yr && (best == null || y > best)) best = y;
  }
  return best;
}

// Fetch with a fallback to https / www when the first try fails.
async function fetchSite(url, signal) {
  const t0 = Date.now();
  let page = await fetchPage(url, { timeout: 12000, signal });
  if (page.status !== 0) return page;
  const u = new URL(url);
  const www = u.hostname.startsWith('www.') ? u.hostname.slice(4) : 'www.' + u.hostname;
  const alts = [
    u.protocol === 'http:' && url.replace(/^http:/, 'https:'),
    `${u.protocol}//${www}${u.pathname}${u.search}`,
  ].filter(Boolean);
  for (const alt of alts) {
    const left = 22000 - (Date.now() - t0); // stay inside the 25 s budget of the audit route
    if (signal?.aborted || left < 2000) break;
    const p2 = await fetchPage(alt, { timeout: Math.min(10000, left), signal });
    if (p2.status) return p2;
  }
  return page;
}

function verdictOf(oldness) {
  if (oldness >= 55) return 'outdated';
  if (oldness >= 30) return 'weak';
  return 'good';
}

function finish(audit, findings) {
  const oldness = Math.min(100, Math.round(findings.reduce((s, f) => s + (f.weight || 0), 0)));
  audit.oldness = oldness;
  audit.verdict ||= verdictOf(oldness);
  const order = { high: 0, medium: 1, low: 2 };
  audit.findings = findings
    .sort((a, b) => order[a.severity] - order[b.severity] || (b.weight || 0) - (a.weight || 0))
    .map(({ weight, ...f }) => f);
  return audit;
}

// Full audit of one page + the contacts found on it. -> { audit, contacts }
export async function auditPage(rawUrl, { signal } = {}) {
  const url = normalizeUrl(rawUrl);
  if (!url) throw Object.assign(new Error(`Not a valid website address: "${rawUrl}"`), { status: 400 });
  const audit = {
    url, final_url: url, status: 0, ok: false, https: url.startsWith('https:'), ms: 0, bytes: 0, checked_at: nowIso(),
    oldness: 0, verdict: null, tech: {}, copyright_year: null, findings: [], has_shop: false, has_booking: false,
    title: null, description: null, screenshot: null,
  };
  const social = socialFromUrl(url);
  if (social || !isRealSite(url)) {
    audit.verdict = 'social_only';
    return { audit: finish(audit, [finding('social_redirect')]), contacts: null, social };
  }

  const page = await fetchSite(url, signal);
  Object.assign(audit, { final_url: page.url || url, status: page.status, ok: page.ok, ms: page.ms, bytes: page.bytes, https: String(page.url || url).startsWith('https:') });
  if (page.status === 0) {
    audit.verdict = 'dead';
    audit.error = page.error;
    return { audit: finish(audit, [finding('dead', { detail: page.error })]), contacts: null };
  }
  const redirectedSocial = socialFromUrl(page.url) || (!isRealSite(page.url) ? { url: page.url } : null);
  if (redirectedSocial) {
    audit.verdict = 'social_only';
    return { audit: finish(audit, [finding('social_redirect', { detail: page.url })]), contacts: null, social: socialFromUrl(page.url) };
  }
  // A bot-protection wall (Cloudflare etc.) means the site is alive but cannot be checked automatically.
  if ([401, 403, 429, 503].includes(page.status) && (/cloudflare|sucuri|imperva/i.test(page.headers?.server || '') || page.headers?.['cf-mitigated'] || /just a moment|cf-chl|challenge-platform|captcha/i.test((page.html || '').slice(0, 20000)))) {
    audit.verdict = 'unknown';
    audit.error = `Blocked by bot protection (HTTP ${page.status}); open it in a browser to check`;
    return { audit: finish(audit, []), contacts: null };
  }
  if (!page.ok) {
    audit.verdict = 'dead';
    return { audit: finish(audit, [finding('http_error', { detail: `HTTP ${page.status}` })]), contacts: null };
  }

  const html = page.html || '';
  const $ = cheerio.load(html);
  const headers = page.headers || {};
  audit.title = $('title').first().text().trim().slice(0, 200) || null;
  audit.description = $('meta[name="description" i]').attr('content')?.trim().slice(0, 300) || null;
  const contacts = extractContacts(cheerio.load(html), page.url);

  const bodyText = $('body').clone().find('script,style,noscript').remove().end().text().replace(/\s+/g, ' ').trim();
  const findings = [];

  // Parked / for sale / under construction: a short page with one of the tell-tale phrases.
  const head = `${audit.title || ''} ${bodyText.slice(0, 3000)}`;
  if ((bodyText.length < 2500 && PARKED_RE.test(head)) || PARKED_HOSTS.test(html.slice(0, 50000)) || (bodyText.length < 40 && !$('iframe, frameset, script[src]').length)) {
    audit.verdict = 'dead';
    return { audit: finish(audit, [finding('parked', { detail: (head.match(PARKED_RE)?.[0]) || 'empty page' })]), contacts };
  }

  const tech = detectTech($, html, headers);
  audit.tech = tech;

  if (!$('meta[name="viewport" i]').length) findings.push(finding('no_viewport'));
  if (!audit.https) findings.push(finding('no_https'));
  if ($('embed[src$=".swf" i], object[data$=".swf" i], param[value$=".swf" i], [type="application/x-shockwave-flash"]').length || /\.swf["'?]/i.test(html)) findings.push(finding('flash'));
  if ($('frameset, frame').length) findings.push(finding('frameset'));
  const obsolete = $('font, center, marquee, blink, big, tt, strike').length;
  if (obsolete >= 3) findings.push(finding('obsolete_tags', { detail: `${obsolete} tags` }));
  const layoutTables = $('table[width], table[bgcolor], table[cellpadding], td[bgcolor], td[background]').length;
  const tables = $('table').length;
  if ((layoutTables >= 3 || $('table table').length >= 2) && $('main, section, article, nav, header, footer').length < 2 && tables >= 2) findings.push(finding('table_layout'));
  const doctype = html.slice(0, 300).match(/<!doctype[^>]*>/i)?.[0] || '';
  if (/html 4|xhtml/i.test(doctype)) findings.push(finding('old_doctype'));

  const year = copyrightYear(bodyText.slice(-4000) + ' ' + bodyText.slice(0, 1000));
  audit.copyright_year = year;
  if (year && YEAR() - year >= 6) findings.push(finding('very_old_copyright', { detail: String(year) }));
  else if (year && YEAR() - year >= 3) findings.push(finding('old_copyright', { detail: String(year) }));

  if (tech.cms_version) {
    const v = tech.cms_version;
    const veryOld = (tech.cms === 'wordpress' && cmp(v, '5.0') < 0) || (tech.cms === 'joomla' && cmp(v, '3.0') < 0) || (tech.cms === 'drupal' && cmp(v, '8.0') < 0);
    const old = (tech.cms === 'wordpress' && cmp(v, '6.2') < 0) || (tech.cms === 'joomla' && cmp(v, '4.0') < 0) || (tech.cms === 'drupal' && cmp(v, '9.0') < 0);
    if (veryOld) findings.push(finding('very_old_cms', { detail: `${tech.cms} ${v}` }));
    else if (old) findings.push(finding('old_cms', { detail: `${tech.cms} ${v}` }));
  } else if (tech.cms === 'joomla' && /\/media\/system\/js\/mootools/i.test(html)) {
    findings.push(finding('very_old_cms', { detail: 'joomla 1.x/2.5' }));
  }
  if (tech.jquery && cmp(tech.jquery, '1.12') < 0) findings.push(finding('old_jquery', { detail: tech.jquery }));
  else if (tech.jquery && cmp(tech.jquery, '3.0') < 0) findings.push({ ...finding('old_jquery', { detail: tech.jquery }), severity: 'low', weight: 5 });
  if (['wix', 'weebly', 'jimdo', 'webnode', 'godaddy', 'site123'].includes(tech.builder)) findings.push(finding('builder', { detail: tech.builder }));

  if (audit.https) {
    const insecure = $('script[src^="http:"], link[rel="stylesheet"][href^="http:"], img[src^="http:"], iframe[src^="http:"]').length;
    if (insecure) findings.push(finding('mixed_content', { detail: `${insecure} resources` }));
  }
  if (page.ms > 7000) findings.push(finding('very_slow', { detail: `${(page.ms / 1000).toFixed(1)} s` }));
  else if (page.ms > 3000) findings.push(finding('slow', { detail: `${(page.ms / 1000).toFixed(1)} s` }));
  if (page.bytes > 3_000_000) findings.push(finding('heavy', { detail: `${(page.bytes / 1e6).toFixed(1)} MB` }));
  if (!audit.title) findings.push(finding('no_title'));
  if (!audit.description) findings.push(finding('no_description'));
  if (!$('meta[property="og:image" i], meta[name="og:image" i]').length) findings.push(finding('no_og_image'));
  if (!$('link[rel~="icon" i], link[rel="shortcut icon" i], link[rel="apple-touch-icon" i]').length) findings.push(finding('no_favicon'));
  if (!$('html').attr('lang')) findings.push(finding('no_lang'));
  if (/google-analytics\.com\/(ga|urchin)\.js|urchinTracker|_gaq\.push/i.test(html)) findings.push(finding('old_analytics'));
  if (!$('script[type="application/ld+json"]').length && !$('[itemscope]').length) findings.push(finding('no_structured_data'));

  // Quality of a modern-looking site: a current CMS can still be badly built.
  if (audit.title && !$('h1').length) findings.push(finding('no_h1'));
  const ogImage = $('meta[property="og:image" i]').attr('content') || '';
  if (/favicon|logo|icon|apple-touch/i.test(ogImage)) findings.push(finding('og_image_logo'));
  const deadLinks = $('header a:not([href]), footer a:not([href]), nav a:not([href])').filter((_, a) => ($(a).text().trim() || $(a).attr('aria-label') || $(a).find('svg, i, img').length) && !$(a).attr('role')).length;
  if (deadLinks) findings.push(finding('dead_links', { detail: `${deadLinks} links` }));
  const nScripts = $('script[src]').length;
  const nStyles = $('link[rel="stylesheet" i]').length;
  if (nScripts >= 40 || nStyles >= 30) findings.push(finding('bloated', { detail: `${nScripts} scripts, ${nStyles} stylesheets` }));
  const plugins = new Set([...html.matchAll(/wp-content\/plugins\/([a-z0-9_-]+)/gi)].map((m) => m[1].toLowerCase()));
  if (plugins.size >= 15) findings.push(finding('many_plugins', { detail: `${plugins.size} plugins` }));
  const lang = String($('html').attr('lang') || '').toLowerCase();
  if (/^(en|de|fr|it)/.test(lang) && $('a[href]').filter((_, a) => /\/(en|de|fr|it)\/(epikoinonia|sxetika|politiki|oroi|genikoi|xondriki|katastima|proionta|apostol|epistrof)/i.test($(a).attr('href'))).length) {
    findings.push(finding('untranslated_urls'));
  }
  const noAlt = $('img').filter((_, i) => !$(i).attr('alt')).length;
  if (noAlt >= 5) findings.push(finding('images_no_alt', { detail: `${noAlt} images` }));

  const linkText =$('a').map((_, a) => `${$(a).attr('href') || ''} ${$(a).text()}`).get().join(' ');
  audit.has_shop = SHOP_RE.test(html.slice(0, 400000)) || ['shopify', 'prestashop', 'opencart', 'magento'].includes(tech.cms);
  audit.has_booking = BOOKING_RE.test(linkText + ' ' + bodyText.slice(0, 20000));
  return { audit: finish(audit, findings), contacts };
}

export async function auditUrl(url, { signal } = {}) {
  return (await auditPage(url, { signal })).audit;
}

const SHOP_CATEGORIES = ['bakery', 'clothes', 'shoes', 'jewelry', 'gifts', 'deli', 'wine', 'florist', 'kids', 'books', 'pets', 'butcher', 'electronics', 'furniture', 'crafts', 'optician'];
const BOOKING_CATEGORIES = ['hairdresser', 'beauty', 'tattoo', 'dentist', 'doctor', 'physio', 'hotel', 'gym', 'restaurant', 'school', 'events', 'car'];

// Google PageSpeed Insights (mobile performance 0..100). Needs a Google API key with the PageSpeed Insights API enabled
// (the Places key works when that API is enabled in the same Google Cloud project). Returns null on any problem.
export async function pageSpeed(url, { signal } = {}) {
  const key = getSettings().google?.places_api_key;
  if (!key) return null;
  try {
    const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance&key=${encodeURIComponent(key)}`;
    const r = await fetchWithTimeout(api, { timeout: 70000, signal });
    if (!r.ok) return null;
    const d = await r.json();
    const score = d?.lighthouseResult?.categories?.performance?.score;
    return typeof score === 'number' ? Math.round(score * 100) : null;
  } catch {
    return null;
  }
}

export async function auditLead(leadId, { signal } = {}) {
  const lead = getLead(leadId);
  if (!lead) throw Object.assign(new Error('Lead not found'), { status: 404 });
  if (!lead.website) throw Object.assign(new Error('This lead has no website to check. Add one, or run "Find contacts" first.'), { status: 400 });

  const { audit, contacts, social } = await auditPage(lead.website, { signal });
  if (!['dead', 'social_only', 'parked'].includes(audit.verdict)) {
    const ps = await pageSpeed(audit.final_url || lead.website, { signal });
    if (ps != null) {
      audit.pagespeed = ps;
      if (ps < 50) {
        audit.findings.push({ key: 'slow_mobile', severity: 'medium', label: `${F.slow_mobile[2]}: ${ps}/100`, label_el: `Στο κινητό η σελίδα παίρνει μόλις ${ps}/100 στην ταχύτητα από τη Google, και αυτό τη ρίχνει στα αποτελέσματα`, detail: `${ps}/100` });
        audit.oldness = Math.min(100, (audit.oldness || 0) + F.slow_mobile[1]);
        if (['good', 'weak'].includes(audit.verdict)) audit.verdict = verdictOf(audit.oldness);
      }
    }
  }
  // Missing shop / booking matters for businesses that sell products or take appointments.
  if (!['dead', 'social_only'].includes(audit.verdict)) {
    if (!audit.has_shop && SHOP_CATEGORIES.includes(lead.category)) audit.findings.push({ key: 'no_shop', severity: 'low', label: F.no_shop[2], label_el: F.no_shop[3] });
    if (!audit.has_booking && BOOKING_CATEGORIES.includes(lead.category)) audit.findings.push({ key: 'no_booking', severity: 'low', label: F.no_booking[2], label_el: F.no_booking[3] });
  }
  updateLead(leadId, { audit, website_status: audit.verdict });

  // Contacts seen on the page (and a social profile the site redirects to).
  const fields = {};
  if (social?.platform === 'instagram') fields.instagram = social.handle;
  if (social?.platform === 'tiktok') fields.tiktok = social.handle;
  if (social?.platform === 'facebook') fields.facebook = social.url;
  if (contacts) {
    const email = bestEmail(contacts.emails, lead.website);
    if (email) fields.email = email;
    if (contacts.phones[0]) fields.phone = contacts.phones[0];
    if (contacts.instagram[0]) fields.instagram ||= contacts.instagram[0];
    if (contacts.facebook[0]) fields.facebook ||= contacts.facebook[0];
    if (contacts.tiktok[0]) fields.tiktok ||= contacts.tiktok[0];
    if (contacts.whatsapp[0]) fields.whatsapp = contacts.whatsapp[0];
  }
  let filled = [];
  if (Object.keys(fields).length) {
    const proven = isSiteProven(getLead(leadId));
    const m = mergeLeadFields(leadId, fields, 'website', { proven });
    filled = m.filled;
    if (proven && contacts && (contacts.emails.length > 1 || contacts.phones.length > 1)) {
      const extra = { ...(m.lead.extra || {}) };
      extra.emails = [...new Set([...(extra.emails || []), ...contacts.emails])];
      extra.phones = [...new Set([...(extra.phones || []), ...contacts.phones])];
      updateLead(leadId, { extra });
    }
  }
  const updated = refreshScore(leadId);
  const top = audit.findings.slice(0, 3).map((f) => f.label).join('; ');
  logActivity(leadId, {
    type: 'audit',
    body: `Website ${audit.verdict} (oldness ${audit.oldness}/100)${top ? `: ${top}` : ''}${filled.length ? `. Found: ${filled.join(', ')}` : ''}`,
    meta: { url: audit.url, final_url: audit.final_url, verdict: audit.verdict, oldness: audit.oldness, findings: audit.findings.length, filled },
  });
  emit('lead', { id: leadId, action: 'updated', lead: updated });
  return updated;
}

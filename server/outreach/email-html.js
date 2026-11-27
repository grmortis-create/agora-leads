// The HTML copy of an e-mail, in the Sitecraft look (the colours and the word mark of sitecraft-studio.pages.dev).
// The plain text stays the source: the HTML is built from it, so an e-mail edited in the Outbox still looks right.
// Known blocks of our pitches get their own design: the demo links become buttons, and the signature a footer.
// Anything else becomes plain paragraphs, so a reply or a follow-up also works.

const C = {
  paper: '#EEEAE2',
  card: '#FFFFFF',
  ink: '#121212',
  ink2: '#3A3833',
  mute: '#67635C',
  line: '#DDD8CE',
  signal: '#2D3BFF',
  lilac: '#E7E9FF',
};
const FONT = "Commissioner,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const MONO = "'JetBrains Mono',Consolas,'Courier New',monospace";

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?»"'])/g;
const linkStyle = `color:${C.signal};text-decoration:underline`;

// Escaped text with links and bold prices ("290 €").
function inline(text) {
  return esc(text)
    .replace(URL_RE, (u) => `<a href="${u}" style="${linkStyle}">${u.replace(/^https?:\/\//, '')}</a>`)
    .replace(/(\d[\d.,]*\s?€)/g, `<strong style="color:${C.ink}">$1</strong>`);
}

const para = (html) => `<p style="margin:0 0 16px;font:15px/1.65 ${FONT};color:${C.ink2}">${html}</p>`;

function button(href, label, bg) {
  return `<a href="${esc(href)}" style="display:inline-block;background:${bg};color:#FFFFFF;font:600 14px/1 ${FONT};text-decoration:none;padding:13px 20px;border-radius:999px;margin:0 8px 8px 0">${esc(label)}&nbsp;&rarr;</a>`;
}

// "Δείτε ένα site με admin που φτιάξαμε (δείγμα):\nSite: URL (κωδικός: X)\nAdmin: URL (πατήστε «Ιδιοκτήτης»)\nΜπορεί..."
// or "Δείτε ένα e-shop που φτιάξαμε (δείγμα): URL\nΜπορεί..."
function demoBlock(lines) {
  let title = '';
  let site = null;
  let pass = null;
  let admin = null;
  let adminNote = null;
  let shop = null;
  const rest = [];
  for (const raw of lines) {
    const l = raw.trim();
    let m;
    if ((m = /^site:\s*(https?:\/\/\S+)(?:\s*\((?:κωδικός|password)\s*:\s*([^)]+)\))?/i.exec(l))) { site = m[1]; pass = m[2]?.trim() || null; continue; }
    if ((m = /^admin:\s*(https?:\/\/\S+)(?:\s*\(([^)]+)\))?/i.exec(l))) { admin = m[1]; adminNote = m[2]?.trim() || null; continue; }
    if ((m = /^(Δείτε ένα e-shop[^:]*):\s*(https?:\/\/\S+)/i.exec(l))) { title = m[1]; shop = m[2]; continue; }
    if ((m = /^(see (?:our|some of our) work|our work|portfolio)[^:]*:\s*(https?:\/\/\S+)/i.exec(l))) { title = 'en'; shop = m[2]; continue; }
    if (/^Δείτε ένα /i.test(l)) { title = l.replace(/:$/, ''); continue; }
    if (l) rest.push(l);
  }
  if (!site && !shop) return null;
  const en = title === 'en';
  const label = en ? 'Websites and admin panels we built' : (title.replace(/^Δείτε\s+/i, '').replace(/\s*\(δείγμα\)\s*/i, '') || 'Δουλειά που φτιάξαμε').replace(/^./, (c) => c.toUpperCase());
  const buttons = shop
    ? button(shop, en ? 'See our work' : 'Δείτε το e-shop', C.ink)
    : `${button(site, 'Δείτε το site', C.ink)}${admin ? button(admin, 'Δείτε το admin', C.signal) : ''}`;
  const facts = [];
  if (pass) facts.push(`Κωδικός για το site: <span style="font:600 13px/1 ${MONO};color:${C.ink};background:#FFFFFF;border:1px solid ${C.line};border-radius:8px;padding:4px 8px;white-space:nowrap">${esc(pass)}</span>`);
  if (admin && adminNote) facts.push(`Στο admin: ${esc(adminNote.replace(/^./, (c) => c.toLowerCase()))}`);
  const factHtml = facts.map((f) => `<p style="margin:0 0 8px;font:14px/1.6 ${FONT};color:${C.ink2}">${f}</p>`).join('');
  const restHtml = rest.map((r) => `<p style="margin:10px 0 0;font:600 14px/1.5 ${FONT};color:${C.ink}">${inline(r)}</p>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:${C.lilac};border-radius:16px">
<tr><td style="padding:20px 22px 14px">
<p style="margin:0 0 6px;font:600 11px/1 ${MONO};letter-spacing:.08em;text-transform:uppercase;color:${C.signal}">${en ? 'Portfolio' : 'Δείγμα'}</p>
<p style="margin:0 0 14px;font:700 17px/1.35 ${FONT};color:${C.ink}">${esc(label)}</p>
<div style="margin:0 0 6px">${buttons}</div>
${factHtml}${restHtml}
</td></tr></table>`;
}

// "Με εκτίμηση,\nName\nSitecraft web studio · 697 819 8352\nhttps://..."
function signatureBlock(lines) {
  const [closing, name, ...more] = lines.map((l) => l.trim()).filter(Boolean);
  let phone = null;
  let url = null;
  const other = [];
  for (const l of more) {
    for (const part of l.split(/\s+·\s+/)) {
      if (!phone && /^\+?[\d\s]{10,16}$/.test(part)) phone = part.trim();
      else if (!url && /^https?:\/\//.test(part)) url = part.trim();
      else if (!/^(sitecraft( web studio)?|web studio)$/i.test(part)) other.push(part);
    }
  }
  const tel = phone ? `<a href="tel:+30${phone.replace(/\D/g, '').replace(/^30/, '')}" style="color:${C.ink};text-decoration:none">${esc(phone)}</a>` : '';
  const site = url ? `<a href="${esc(url)}" style="${linkStyle}">${esc(url.replace(/^https?:\/\//, ''))}</a>` : '';
  return `<p style="margin:8px 0 14px;font:15px/1.6 ${FONT};color:${C.ink2}">${esc(closing)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.line};width:100%"><tr><td style="padding:16px 0 0">
<p style="margin:0;font:700 16px/1.3 ${FONT};color:${C.ink}">${esc(name || '')}</p>
<p style="margin:3px 0 0;font:13px/1.5 ${FONT};color:${C.mute}">Sitecraft · web studio${other.length ? ` · ${esc(other.join(' · '))}` : ''}</p>
<p style="margin:8px 0 0;font:14px/1.6 ${FONT};color:${C.ink2}">${[tel, site].filter(Boolean).join(`&nbsp;&nbsp;<span style="color:${C.line}">|</span>&nbsp;&nbsp;`)}</p>
</td></tr></table>`;
}

const isSignature = (lines) => /^(με εκτίμηση|φιλικά|ευχαριστώ|best|best regards|kind regards|warm regards|regards|many thanks|thanks|cheers)[,!.]?$/i.test(lines[0].trim()) && lines.length >= 2;
const isDemo = (lines) => lines.some((l) => /^(site|admin):\s*https?:\/\//i.test(l.trim()) || /^Δείτε ένα e-shop[^:]*:\s*https?:\/\//i.test(l.trim()) || /^(see (?:our|some of our) work|our work|portfolio)[^:]*:\s*https?:\/\//i.test(l.trim()));
const isOptOut = (lines) => lines.length === 1 && /^(not interested\?|αν δεν σας ενδιαφέρει)/i.test(lines[0].trim());

export function sitecraftHtml(text, { subject = '' } = {}) {
  const blocks = String(text || '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
  const parts = [];
  for (const b of blocks) {
    const lines = b.split('\n');
    if (isSignature(lines)) { parts.push(signatureBlock(lines)); continue; }
    if (isDemo(lines)) { const d = demoBlock(lines); if (d) { parts.push(d); continue; } }
    if (isOptOut(lines)) { parts.push(`<p style="margin:18px 0 0;font:12px/1.5 ${FONT};color:${C.mute}">${inline(lines[0])}</p>`); continue; }
    parts.push(para(lines.map(inline).join('<br>')));
  }
  const en = !/[\u0370-\u03FF]/.test(String(text || ''));
  const preheader = esc(String(text || '').split('\n').find((l) => l.trim() && !/,$/.test(l.trim()))?.slice(0, 140) || '');
  return `<!doctype html>
<html lang="${en ? 'en' : 'el'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.paper}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.paper}">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 6px 14px">
<span style="font:800 24px/1 ${FONT};letter-spacing:-.035em;color:${C.ink}">Sitecraft</span><span style="font:11px/1 ${MONO};color:${C.mute};padding-left:10px">web studio</span>
</td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:30px 30px 26px">
${parts.join('\n')}
</td></tr>
<tr><td style="padding:16px 6px 0;font:12px/1.6 ${FONT};color:${C.mute}">${en ? 'Sitecraft · custom websites, online shops and admin panels' : 'Sitecraft · ιστοσελίδες, e-shop και admin για επιχειρήσεις'} · <a href="https://sitecraft-studio.pages.dev" style="color:${C.mute}">sitecraft-studio.pages.dev</a></td></tr>
</table>
</td></tr></table>
</body></html>`;
}

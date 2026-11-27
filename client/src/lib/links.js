// Contact links for Greek numbers and social handles.
import { toast } from 'sonner';

export const digits = (s = '') => String(s || '').replace(/\D/g, '');

/** Greek number -> international digits (30...). */
export function intlNumber(phone) {
  let d = digits(phone);
  if (!d) return '';
  if (d.startsWith('0030')) d = d.slice(2);
  if (d.startsWith('30') && d.length >= 12) return d;
  if (d.length === 10) return `30${d}`;
  return d;
}
export const isMobile = (phone) => /^(30)?69\d{8}$/.test(intlNumber(phone));

export const telLink = (phone) => (phone ? `tel:${String(phone).replace(/[^\d+]/g, '')}` : null);
export function whatsappNumber(lead) {
  if (lead?.whatsapp) return digits(lead.whatsapp);
  if (lead?.phone && isMobile(lead.phone)) return intlNumber(lead.phone);
  return '';
}
export const waLink = (lead, text) => {
  const n = whatsappNumber(lead);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};
export const viberLink = (lead) => {
  const n = whatsappNumber(lead) || (lead?.phone ? intlNumber(lead.phone) : '');
  return n ? `viber://chat?number=%2B${n}` : null;
};
export const cleanHandle = (h = '') =>
  String(h || '')
    .trim()
    .replace(/^@/, '')
    .replace(/^https?:\/\/(www\.)?(instagram\.com|tiktok\.com)\/@?/i, '')
    .replace(/[/?#].*$/, '');
export const igLink = (h) => (h ? `https://instagram.com/${cleanHandle(h)}` : null);
export const igDmLink = (h) => (h ? `https://ig.me/m/${cleanHandle(h)}` : null);
export const ttLink = (h) => (h ? `https://www.tiktok.com/@${cleanHandle(h)}` : null);
export function fbUrl(fb) {
  if (!fb) return null;
  if (/^https?:\/\//i.test(fb)) return fb;
  return `https://facebook.com/${fb.replace(/^@/, '')}`;
}
/** Messenger link from a facebook page URL or slug. */
export function fbDmLink(fb) {
  if (!fb) return null;
  let slug = String(fb).trim();
  const m = slug.match(/facebook\.com\/(?:pg\/)?([^/?#]+)/i);
  if (m) slug = m[1];
  if (slug === 'profile.php') {
    const id = String(fb).match(/[?&]id=(\d+)/)?.[1];
    if (id) slug = id;
  }
  return `https://m.me/${slug.replace(/^@/, '')}`;
}
export function webUrl(w) {
  if (!w) return null;
  return /^https?:\/\//i.test(w) ? w : `https://${w}`;
}
export function mapsLink(lead) {
  if (lead?.google_maps_url) return lead.google_maps_url;
  if (lead?.lat && lead?.lon) return `https://www.google.com/maps/search/?api=1&query=${lead.lat},${lead.lon}`;
  const q = [lead?.name, lead?.address, lead?.city].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

/** Which outreach channels this lead can be reached on. */
export function leadChannels(lead) {
  if (!lead) return [];
  const out = [];
  if (lead.email) out.push('email');
  if (lead.instagram) out.push('instagram');
  if (lead.facebook) out.push('facebook');
  if (lead.tiktok) out.push('tiktok');
  if (whatsappNumber(lead)) out.push('whatsapp');
  if (lead.phone || lead.whatsapp) out.push('viber');
  if (lead.phone) out.push('phone');
  return out;
}

/** Address used for a message on a channel. */
export function channelAddress(lead, channel) {
  switch (channel) {
    case 'email': return lead?.email || '';
    case 'instagram': return lead?.instagram ? `@${cleanHandle(lead.instagram)}` : '';
    case 'facebook': return lead?.facebook || '';
    case 'tiktok': return lead?.tiktok ? `@${cleanHandle(lead.tiktok)}` : '';
    case 'whatsapp': return whatsappNumber(lead) ? `+${whatsappNumber(lead)}` : '';
    case 'viber': return lead?.phone || lead?.whatsapp || '';
    case 'phone': return lead?.phone || '';
    default: return '';
  }
}

/** URL to open for sending a DM by hand. `lead` may be a Message row with lead_* fields. */
export function dmOpenUrl(channel, lead, text = '') {
  switch (channel) {
    case 'instagram': return igDmLink(lead?.instagram);
    case 'facebook': return fbDmLink(lead?.facebook);
    case 'tiktok': return ttLink(lead?.tiktok);
    case 'whatsapp': return waLink(lead, text);
    case 'viber': return viberLink(lead);
    case 'email': return lead?.email ? `mailto:${lead.email}` : null;
    case 'phone': return telLink(lead?.phone);
    default: return null;
  }
}

/** Message list rows carry lead_* fields; turn them into a lead-like object. */
export const leadFromMessage = (m) => ({
  id: m.lead_id,
  name: m.lead_name,
  instagram: m.lead_instagram,
  facebook: m.lead_facebook,
  tiktok: m.lead_tiktok,
  phone: m.lead_phone,
  whatsapp: m.lead_whatsapp,
  email: m.lead_email,
});

export async function copyText(text, label = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (label) toast.success(label);
  return true;
}

export const DM_APP_LABEL = {
  instagram: 'Instagram',
  facebook: 'Messenger',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
};

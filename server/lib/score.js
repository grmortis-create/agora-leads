// Opportunity score 0..100: how likely this business needs (and can buy) a website of its own.
//   website status     up to 55  (no site / social only / dead site = the biggest gap)
//   need of the trade  0..40     (hotels, health, high-value trades high; restaurants, cafés low)
//   small signals      about ±10 (contacts, reviews / followers, new business, commission platforms)
import { CATEGORY_NEED, SEGMENT_OF } from '../../shared/constants.js';

const BASE = { none: 50, social_only: 55, dead: 55, outdated: 45, weak: 30, good: 5, unknown: 35 };

export function computeScore(lead) {
  const ws = lead.website_status || (lead.website ? 'unknown' : 'none');
  let s = BASE[ws] ?? 35;

  // For an existing site, the audit "oldness" (0..100) moves the score inside its band.
  if (lead.audit && typeof lead.audit.oldness === 'number' && ['outdated', 'weak', 'good'].includes(ws)) {
    s = Math.round(s * 0.5 + lead.audit.oldness * 0.3);
  }

  // Real need of the trade (0..5).
  const need = Number.isFinite(lead.extra?.need?.score) ? lead.extra.need.score : CATEGORY_NEED[lead.category] ?? 3;
  s += need * 8;

  // A business we can reach is worth more.
  if (lead.email) s += 3;
  if (lead.instagram || lead.facebook) s += 2;
  if (lead.phone) s += 1;
  // No way to reach it: not a lead yet.
  if (!lead.email && !lead.phone && !lead.instagram && !lead.facebook && !lead.tiktok) s -= 45;
  // A site that is probably theirs: do not rank it with the businesses that really have none.
  if (lead.extra?.identity?.possible_site && !lead.website) s -= 25;

  // Signs of an active business with customers.
  const reviews = Number(lead.reviews) || 0;
  if (reviews >= 100) s += 4;
  else if (reviews >= 20) s += 2;
  const followers = Number(lead.followers) || 0;
  if (followers >= 5000) s += 4;
  else if (followers >= 1000) s += 2;
  if (lead.rating && lead.rating >= 4.5) s += 1;

  // New businesses (ΓΕΜΗ founding date) need a website soonest.
  const founded = Date.parse(lead.extra?.founded || '');
  if (Number.isFinite(founded)) {
    const ageDays = (Date.now() - founded) / 86400000;
    if (ageDays <= 120) s += 8;
    else if (ageDays <= 365) s += 5;
  }

  // Platforms they pay commission to (found by the web check): a strong reason for a site of their own.
  const platforms = lead.extra?.platforms || [];
  const seg = SEGMENT_OF[lead.category];
  // A platform that already takes their bookings makes a site of their own a harder sale.
  if (seg === 'health' && platforms.includes('doctoranytime')) s -= 8;
  if (platforms.some((p) => ['fresha', 'booksy'].includes(p))) s -= 8;
  if (seg === 'hospitality' && platforms.some((p) => ['booking', 'airbnb'].includes(p))) s -= 3;
  if (platforms.some((p) => ['efood', 'wolt', 'box'].includes(p))) s -= 6;

  return Math.max(0, Math.min(100, Math.round(s)));
}

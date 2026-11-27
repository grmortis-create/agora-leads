// "Does this business really have no website?" Map data often has no website field for shops that do have one.
// The check is in identity.js: a website counts only with proof. A site that only looks like theirs
// comes back as `possible_site`, so the business is not called "no website", and it is not written as theirs either.
import { verifyLead, identityOf, foundOf } from './identity.js';

export async function checkWebPresence(c, { signal, log, claude = false, provider } = {}) {
  const r = await verifyLead(c, { signal, log, quick: true, claude, provider });
  const value = (f) => r.fields[f]?.value || null;
  return {
    website: value('website'),
    how: r.fields.website?.proof || null,
    possible_site: r.possible_site,
    instagram: value('instagram'),
    facebook: value('facebook'),
    tiktok: value('tiktok'),
    phone: value('phone'),
    email: value('email'),
    platforms: r.platforms,
    searched: r.searched,
    need: r.need,
    real_business: r.real_business,
    identity: identityOf(r),
    found: foundOf(r),
  };
}

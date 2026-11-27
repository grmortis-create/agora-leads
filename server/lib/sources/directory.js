// Doctors and therapists from the doctoranytime.gr directory, found through web search (public profile pages).
// Many of them have only this profile and no website of their own.
import { webSearch } from '../search.js';
import { DOCTOR_SPECIALTIES } from '../../../shared/constants.js';
import { sleep } from '../http.js';

const PROFILE = /doctoranytime\.gr\/(?:en\/)?d\/([^/?#]+)\/([^/?#]+)/i;
const SPECIALTY_WORD = /(λόγος|λογος|λόγοι|ίατρος|ιατρος|ικός|ικος|θεραπευτής|θεραπευτης|θεραπεύτρια|θεραπευτρια|χειρουργός|χειρουργος|ψυχολόγος|διαιτολόγος|αφροδισιολόγος)$/i;
const CATEGORY_OF_SEGMENT = (seg) => (/odont|orthodon/i.test(seg) ? 'dentist' : /physic|fysik|physio/i.test(seg) ? 'physio' : 'doctor');

// "ΡΑΛΛΗΣ ΜΑΡΚΟΣ Οδοντίατρος | doctoranytime" -> "ΡΑΛΛΗΣ ΜΑΡΚΟΣ"
export function doctorName(title) {
  const words = String(title || '').split('|')[0].trim().split(/\s+/);
  while (words.length > 1 && (SPECIALTY_WORD.test(words.at(-1)) || /^[-–&]$/.test(words.at(-1)))) words.pop();
  return words.join(' ').replace(/[-–,]\s*$/, '').trim();
}

// "… Καρδιολόγος στο Νέο Ψυχικό. Δες …" -> "Νέο Ψυχικό"
// (No \b: it does not work with Greek letters.)
const areaOf = (snippet) => (String(snippet || '').match(/(?:^|\s)στ(?:ην?|ο|α|ις|ους)\s+([^.,]{3,40})[.,]/) || [])[1]?.trim() || null;

// { area, categories, keyword } -> Candidate[]
export async function searchDirectory({ area = '', categories = [], keyword = '' }, { signal, log, limit = 100 } = {}) {
  const city = String(area || '').split(',')[0].trim();
  const health = categories.filter((c) => DOCTOR_SPECIALTIES[c]);
  const words = keyword ? [keyword] : (health.length ? health : ['doctor', 'dentist', 'physio']).flatMap((c) => DOCTOR_SPECIALTIES[c]);
  const out = new Map();
  for (const w of words) {
    if (signal?.aborted || out.size >= limit) break;
    const q = `site:doctoranytime.gr/d ${w} ${city}`.trim();
    let results = [];
    try {
      results = await webSearch(q, { signal, limit: 10 });
    } catch (e) {
      log?.(`Search "${q}" failed: ${e.message}`, 'warn');
      if (/No web search provider/.test(e.message)) break;
      continue;
    }
    let added = 0;
    for (const r of results) {
      const m = String(r.url).match(PROFILE);
      if (!m) continue;
      const slug = m[2].toLowerCase();
      if (out.has(slug)) continue;
      const name = doctorName(r.title);
      if (!name || name.length < 4) continue;
      out.set(slug, {
        key: `doctoranytime:${slug}`,
        name,
        category: CATEGORY_OF_SEGMENT(m[1]),
        city: city || null,
        area: areaOf(r.snippet),
        source: 'directory',
        source_ref: `doctoranytime/${m[1]}/${m[2]}`,
        url: `https://www.doctoranytime.gr/d/${m[1]}/${m[2]}`,
        snippet: `${w} · ${String(r.snippet || '').slice(0, 160)}`,
        website_status: 'none',
        extra: { directory: 'doctoranytime', directory_url: `https://www.doctoranytime.gr/d/${m[1]}/${m[2]}`, specialty: w },
      });
      added++;
    }
    log?.(`"${w}": ${results.length} results, ${added} new profiles`);
    await sleep(400, signal);
  }
  return [...out.values()];
}

// The customer brief: an A4 document in Greek (three pages with a portfolio), built from Settings (profile, pricing, brief texts)
// and, optionally, one lead (personal observations + the package that fits them).
// Styles are plain CSS in BRIEF_CSS (not Tailwind) so the same markup prints and exports as a standalone HTML file.
import { DEFAULT_BRIEF } from '@shared/constants.js';

export const BRIEF_CSS = `
.br{--a:#7c3aed;--a2:#db2777;font-family:Inter,"Segoe UI",Roboto,Arial,sans-serif;color:#1f2937;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.br *{box-sizing:border-box}
.br-sheet{width:794px;min-height:1123px;background:#fff;margin:0 auto 28px;padding:52px 58px 46px;position:relative;box-shadow:0 18px 50px rgba(0,0,0,.35);border-radius:6px;overflow:hidden}
.br-sheet:before{content:"";position:absolute;inset:0 0 auto 0;height:6px;background:linear-gradient(90deg,var(--a),var(--a2))}
.br-top{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#6b7280;letter-spacing:.08em;text-transform:uppercase}
.br-brand{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;color:#111827;letter-spacing:0;text-transform:none}
.br-logo{width:30px;height:30px;border-radius:9px;background:linear-gradient(135deg,var(--a),var(--a2));color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700}
.br-hero{margin-top:34px;padding:34px 36px 30px;border-radius:18px;background:linear-gradient(135deg,#f3e8ff 0%,#fdf2f8 100%)}
.br-for{display:inline-block;margin-bottom:14px;padding:5px 12px;border-radius:999px;background:#fff;border:1px solid #e9d5ff;color:var(--a);font-size:12px;font-weight:600}
.br h1{margin:0;font-size:33px;line-height:1.12;letter-spacing:-.025em;font-weight:750;color:#111827}
.br-sub{margin:12px 0 0;font-size:16px;line-height:1.5;color:#4b5563}
.br-intro{margin:26px 2px 0;font-size:14.5px;line-height:1.7;color:#374151}
.br-obs{margin-top:22px;padding:18px 22px;border-radius:14px;border:1px solid #e9d5ff;background:#faf5ff}
.br-obs h3{margin:0 0 8px;font-size:13px;font-weight:700;color:var(--a);letter-spacing:.02em}
.br-obs li{margin:5px 0;font-size:13.5px;line-height:1.55;color:#374151}
.br-obs ul{margin:0;padding-left:18px}
.br-eyebrow{margin:26px 0 4px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--a)}
.br h2{margin:0 0 13px;font-size:21px;letter-spacing:-.015em;font-weight:700;color:#111827}
.br-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.br-card{padding:18px 18px 16px;border:1px solid #ececf3;border-radius:14px;background:#fcfcfe}
.br-card h4{margin:0 0 6px;font-size:14.5px;font-weight:700;color:#111827;display:flex;align-items:center;gap:9px}
.br-card p{margin:0;font-size:13px;line-height:1.6;color:#4b5563}
.br-num{flex:none;width:22px;height:22px;border-radius:7px;background:linear-gradient(135deg,var(--a),var(--a2));color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}
.br-why{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:9px 22px}
.br-why li{display:flex;gap:10px;font-size:13.5px;line-height:1.55;color:#374151}
.br-check{flex:none;width:19px;height:19px;margin-top:1px;border-radius:50%;background:#ede9fe;color:var(--a);font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center}
.br-works{display:grid;gap:14px}
.br-work{display:grid;grid-template-columns:310px 1fr;gap:22px;align-items:center;padding:12px;border:1px solid #ececf3;border-radius:14px;background:#fcfcfe;break-inside:avoid}
.br-work img{width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;display:block;border-radius:9px;border:1px solid #ececf3}
.br-work-tag{display:inline-block;margin-bottom:7px;padding:2px 9px;border-radius:999px;background:#ede9fe;color:var(--a);font-size:10.5px;font-weight:700;letter-spacing:.02em}
.br-work h4{margin:0 0 3px;font-size:16px;font-weight:700;color:#111827}
.br-work a{color:var(--a);font-size:12.5px;font-weight:600;text-decoration:none;word-break:break-all}
.br-work p{margin:9px 0 0;font-size:12.5px;line-height:1.55;color:#4b5563}
.br-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.br-step{position:relative;padding:12px 12px;border-radius:12px;background:#f9fafb;border:1px solid #f0f0f5}
.br-step b{display:block;margin:8px 0 4px;font-size:13.5px;color:#111827}
.br-step-t{display:block;font-size:12px;line-height:1.5;color:#4b5563}
.br-pk{display:grid;gap:12px}
.br-pkc{position:relative;padding:14px 13px 12px;border:1px solid #ececf3;border-radius:12px;background:#fff}
.br-pkc.on{border:1.5px solid var(--a);background:#faf5ff}
.br-tag{position:absolute;top:-9px;left:12px;padding:2px 8px;border-radius:999px;background:var(--a);color:#fff;font-size:10px;font-weight:700;letter-spacing:.02em}
.br-pkc h5{margin:0;font-size:12.5px;line-height:1.3;font-weight:700;color:#111827;min-height:32px}
.br-price{margin:6px 0 8px;font-size:12px;color:#6b7280}
.br-price b{font-size:19px;color:#111827;letter-spacing:-.02em}
.br-pkc ul{margin:0;padding:8px 0 0 15px;border-top:1px solid #f0f0f5}
.br-pkc li{font-size:11px;line-height:1.45;color:#4b5563;margin:3px 0}
.br-note{margin:10px 2px 0;font-size:11.5px;line-height:1.55;color:#6b7280}
.br-faq{display:grid;grid-template-columns:1fr 1fr;gap:10px 22px}
.br-faq b{display:block;font-size:13px;color:#111827;margin-bottom:3px}
.br-faq span{font-size:12.5px;line-height:1.55;color:#4b5563}
.br-cta{margin-top:20px;padding:18px 26px;border-radius:16px;background:linear-gradient(135deg,var(--a),var(--a2));color:#fff;display:grid;grid-template-columns:1.25fr 1fr;gap:20px;align-items:center}
.br-cta p{margin:0;font-size:15px;line-height:1.55;font-weight:600}
.br-contact{font-size:12.5px;line-height:1.75;text-align:right}
.br-contact b{font-size:14px}
.br-foot{position:absolute;left:58px;right:58px;bottom:22px;display:flex;justify-content:space-between;font-size:10.5px;color:#9ca3af}
@media print{.br-sheet{margin:0;box-shadow:none;border-radius:0;min-height:297mm;page-break-after:always;break-after:page}.br-sheet:last-child{page-break-after:auto;break-after:auto}}
`;

const PRODUCT_SHOPS = ['bakery', 'gifts', 'clothes', 'shoes', 'jewelry', 'deli', 'wine', 'florist', 'kids', 'books', 'pets', 'butcher', 'electronics', 'furniture'];

// The package that fits this business best.
export function recommendedPackage(lead, packages) {
  if (!lead) return null;
  const keys = packages.map((p) => p.key);
  const want = PRODUCT_SHOPS.includes(lead.category) ? 'eshop' : 'landing';
  return keys.includes(want) ? want : keys[0] || null;
}

const hostOf = (u) => {
  try { return new URL(/^https?:/i.test(u) ? u : `http://${u}`).hostname.replace(/^www\./, ''); } catch { return u || ''; }
};

const SEVERITY = { high: 0, medium: 1, low: 2 };

// Two or three plain-Greek sentences about this business, from its website status / audit.
export function leadObservations(lead) {
  if (!lead) return [];
  const socials = [lead.instagram && 'Instagram', lead.facebook && 'Facebook', lead.tiktok && 'TikTok'].filter(Boolean);
  switch (lead.website_status) {
    case 'none':
      return [
        'Δεν βρήκα δική σας ιστοσελίδα, οπότε όποιος σας ψάχνει στο Google δεν βρίσκει πλήρεις πληροφορίες για εσάς.',
        'Οι πελάτες δεν μπορούν να δουν προϊόντα και τιμές ή να παραγγείλουν online.',
      ];
    case 'social_only':
      return [
        `Η επιχείρησή σας υπάρχει μόνο στο ${socials.length ? socials.join(' και στο ') : 'Instagram'}, χωρίς δική της ιστοσελίδα.`,
        'Χωρίς δική σας σελίδα, το Google δεν σας δείχνει σωστά και οι παραγγελίες γίνονται μόνο με μηνύματα.',
        'Ένα e-shop δέχεται παραγγελίες και πληρωμές ακόμα και όταν δεν είστε διαθέσιμοι.',
      ];
    case 'dead':
      return [`Η ιστοσελίδα σας (${hostOf(lead.website)}) δεν ανοίγει αυτή τη στιγμή, οπότε οι πελάτες που τη δοκιμάζουν φεύγουν.`];
    default: {
      const f = [...(lead.audit?.findings || [])].sort((a, b) => (SEVERITY[a.severity] ?? 3) - (SEVERITY[b.severity] ?? 3));
      const out = f.map((x) => x.label_el).filter(Boolean).slice(0, 3);
      return out.length ? out.map((s) => s.replace(/\.?$/, '.')) : [];
    }
  }
}

export const mergeBrief = (b) => ({ ...DEFAULT_BRIEF, ...(b || {}) });
const eur = (n) => `${Number(n || 0).toLocaleString('el-GR')} €`;

export function BriefDocument({ brief: raw, profile = {}, pricing, lead, docRef }) {
  const brief = mergeBrief(raw);
  const brand = profile.my_business || profile.my_name || 'Web Studio';
  const packages = (pricing?.packages || []).filter((p) => p.price > 0);
  const plans = (pricing?.maintenance || []).filter((m) => m.price > 0);
  const minPlan = plans.length ? Math.min(...plans.map((m) => m.price)) : null;
  const rec = recommendedPackage(lead, packages);
  const obs = leadObservations(lead);
  const site = profile.portfolio_url || '';
  const year = new Date().getFullYear();
  const works = brief.portfolio || [];
  const pages = works.length ? 3 : 2;

  return (
    <div className="br" lang="el" ref={docRef} style={brief.accent ? { '--a': brief.accent } : undefined}>
      <section className="br-sheet">
        <div className="br-top">
          <div className="br-brand">
            <span className="br-logo">{brand.trim().charAt(0).toUpperCase()}</span>
            {brand}
          </div>
          <span>Ιστοσελίδες · E-shop · Admin</span>
        </div>

        <div className="br-hero">
          {lead && <div className="br-for">Πρόταση για «{lead.name}»</div>}
          <h1>{brief.title}</h1>
          <p className="br-sub">{brief.subtitle}</p>
        </div>

        <p className="br-intro">{brief.intro}</p>

        {obs.length > 0 && (
          <div className="br-obs">
            <h3>Τι πρόσεξα για την επιχείρησή σας</h3>
            <ul>
              {obs.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="br-eyebrow">Τι φτιάχνω</div>
        <h2>Όλα όσα χρειάζεστε για να πουλάτε online</h2>
        <div className="br-grid2">
          {brief.services.map((s, i) => (
            <div className="br-card" key={i}>
              <h4>
                <span className="br-num">{i + 1}</span>
                {s.title}
              </h4>
              <p>{s.text}</p>
            </div>
          ))}
        </div>

        <div className="br-eyebrow">Γιατί να συνεργαστούμε</div>
        <h2>Μια σελίδα που φτιάχνεται για εσάς</h2>
        <ul className="br-why">
          {brief.why.map((w, i) => (
            <li key={i}>
              <span className="br-check">✓</span>
              <span>{w}</span>
            </li>
          ))}
        </ul>

        <div className="br-foot">
          <span>{brand}</span>
          <span>1 / {pages}</span>
        </div>
      </section>

      {works.length > 0 && (
        <section className="br-sheet">
          <div className="br-eyebrow" style={{ marginTop: 8 }}>
            Δουλειές και δείγματα
          </div>
          <h2>Δείτε τες ζωντανά, και από το κινητό σας</h2>
          <div className="br-works">
            {works.map((p, i) => (
              <div className="br-work" key={i}>
                {p.image ? <img src={p.image} alt={p.name} /> : <div />}
                <div>
                  {p.tag && <span className="br-work-tag">{p.tag}</span>}
                  <h4>{p.name}</h4>
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noreferrer">
                      {p.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                    </a>
                  )}
                  <p>{p.text}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="br-foot">
            <span>{brand}</span>
            <span>2 / {pages}</span>
          </div>
        </section>
      )}

      <section className="br-sheet">
        <div className="br-eyebrow" style={{ marginTop: 8 }}>
          Πώς δουλεύουμε
        </div>
        <h2>Τέσσερα απλά βήματα</h2>
        <div className="br-steps">
          {brief.steps.map((s, i) => (
            <div className="br-step" key={i}>
              <span className="br-num">{i + 1}</span>
              <b>{s.title}</b>
              <span className="br-step-t">{s.text}</span>
            </div>
          ))}
        </div>

        {brief.show_prices && packages.length > 0 && (
          <>
            <div className="br-eyebrow">Πακέτα</div>
            <h2>Ξεκάθαρες τιμές, χωρίς εκπλήξεις</h2>
            <div className="br-pk" style={{ gridTemplateColumns: `repeat(${Math.min(packages.length, 4)},1fr)` }}>
              {packages.slice(0, 4).map((p) => (
                <div className={`br-pkc${p.key === rec ? ' on' : ''}`} key={p.key}>
                  {p.key === rec && <span className="br-tag">Προτείνεται για εσάς</span>}
                  <h5>{p.name}</h5>
                  <div className="br-price">
                    από <b>{eur(p.price)}</b>
                  </div>
                  <ul>
                    {(p.items || []).map((it, i) => (
                      <li key={i}>{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="br-note">
              {minPlan != null && (
                <>
                  Φιλοξενία και φροντίδα από <b>{eur(minPlan)} / μήνα</b> (SSL, backup, ενημερώσεις ασφαλείας).{' '}
                </>
              )}
              Οι τιμές αφορούν τις βασικές λειτουργίες και είναι χωρίς ΦΠΑ 24%. Ό,τι επιπλέον χρειάζεστε το συζητάμε μαζί, πριν από την τελική προσφορά.
            </p>
          </>
        )}

        <div className="br-eyebrow">Συχνές ερωτήσεις</div>
        <div className="br-faq">
          {brief.faq.map((f, i) => (
            <div key={i}>
              <b>{f.q}</b>
              <span>{f.a}</span>
            </div>
          ))}
        </div>

        <div className="br-cta">
          <p>{brief.closing}</p>
          <div className="br-contact">
            {profile.my_name && (
              <>
                <b>{profile.my_name}</b>
                <br />
              </>
            )}
            {profile.my_business && profile.my_business !== profile.my_name && (
              <>
                {profile.my_business}
                <br />
              </>
            )}
            {profile.my_phone && (
              <>
                {profile.my_phone}
                <br />
              </>
            )}
            {profile.my_email && (
              <>
                {profile.my_email}
                <br />
              </>
            )}
            {site && site.replace(/^https?:\/\//, '')}
          </div>
        </div>

        <div className="br-foot">
          <span>
            © {year} {brand}
          </span>
          <span>
            {pages} / {pages}
          </span>
        </div>
      </section>
    </div>
  );
}

// Plain-text version for e-mail, Viber or Instagram.
export function briefText({ brief: raw, profile = {}, pricing, lead }) {
  const brief = mergeBrief(raw);
  const packages = (pricing?.packages || []).filter((p) => p.price > 0);
  const plans = (pricing?.maintenance || []).filter((m) => m.price > 0);
  const minPlan = plans.length ? Math.min(...plans.map((m) => m.price)) : null;
  const obs = leadObservations(lead);
  const L = [];
  L.push(brief.title, brief.subtitle, '');
  if (lead) L.push(`Πρόταση για «${lead.name}»`, '');
  L.push(brief.intro, '');
  if (obs.length) L.push('Τι πρόσεξα για την επιχείρησή σας:', ...obs.map((o) => `• ${o}`), '');
  L.push('Τι φτιάχνω:', ...brief.services.map((s) => `• ${s.title}: ${s.text}`), '');
  L.push('Γιατί να συνεργαστούμε:', ...brief.why.map((w) => `• ${w}`), '');
  L.push('Πώς δουλεύουμε:', ...brief.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.text}`), '');
  if (brief.portfolio?.length) {
    L.push('Δουλειές και δείγματα:', ...brief.portfolio.map((p) => `• ${p.name}${p.tag ? ` (${p.tag})` : ''}: ${p.text}${p.url ? ` ${p.url}` : ''}`), '');
  }
  if (brief.show_prices && packages.length) {
    L.push('Πακέτα (χωρίς ΦΠΑ 24%):', ...packages.slice(0, 4).map((p) => `• ${p.name}: από ${eur(p.price)}`));
    if (minPlan != null) L.push(`• Φιλοξενία και φροντίδα: από ${eur(minPlan)} / μήνα`);
    L.push('Οι τιμές αφορούν τις βασικές λειτουργίες. Ό,τι επιπλέον χρειάζεστε το συζητάμε μαζί.', '');
  }
  L.push(brief.closing, '');
  L.push(...[profile.my_name, profile.my_business !== profile.my_name ? profile.my_business : '', [profile.my_phone, profile.my_email].filter(Boolean).join(' · '), profile.portfolio_url].filter(Boolean));
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// A standalone HTML file (images embedded) that opens in any browser and prints to PDF.
export async function briefHtml(node, title) {
  const clone = node.cloneNode(true);
  for (const img of clone.querySelectorAll('img')) {
    try {
      const blob = await (await fetch(img.getAttribute('src'))).blob();
      img.src = await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.readAsDataURL(blob);
      });
    } catch { /* keep the link */ }
  }
  const esc = (s) => String(s).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c]);
  return `<!doctype html><html lang="el"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;padding:28px 0;background:#e9e7ef}@page{size:A4;margin:0}@media print{body{padding:0;background:#fff}}${BRIEF_CSS}</style></head><body>${clone.outerHTML}</body></html>`;
}

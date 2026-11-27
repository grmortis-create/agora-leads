// Default Greek pitch templates, inserted once when the templates table is empty.
// The wording avoids gendered articles before {{name}} / {{city}} because Greek articles depend on the noun.
import { db } from '../db.js';

const SIGN = `Με εκτίμηση,
{{my_name}}
{{my_business}}
{{my_phone}}`;

export const DEFAULT_TEMPLATES = [
  {
    name: 'Email · No website',
    channel: 'email',
    kind: 'first',
    audience: 'no_website',
    subject: 'Μια ιδέα για την παρουσία σας στο internet',
    body: `{{greeting}},

Με λένε {{my_name}} και φτιάχνω ιστοσελίδες και e-shop για επιχειρήσεις.

Βρήκα το «{{name}}» και πρόσεξα ότι δεν έχετε ακόμα δική σας ιστοσελίδα.
{{issues}}

Με μια δική σας σελίδα, οι πελάτες σας βρίσκουν στο Google, βλέπουν τα προϊόντα και το ωράριό σας και σας στέλνουν παραγγελία ή ραντεβού πιο εύκολα.

Ένα πρόσφατο παράδειγμα δουλειάς μου: {{portfolio_examples}}

Αν θέλετε, σας ετοιμάζω δωρεάν ένα πρώτο σχέδιο για το πώς θα ήταν η δική σας σελίδα, χωρίς καμία δέσμευση.

${SIGN}`,
    ai_instructions:
      'Mention one concrete, true detail about this business (category, area, Instagram activity or reviews). Keep it warm and short. Offer a free first design, not a sale.',
  },
  {
    name: 'Email · Old website',
    channel: 'email',
    kind: 'first',
    audience: 'old_website',
    subject: 'Μια παρατήρηση για την ιστοσελίδα σας',
    body: `{{greeting}},

Με λένε {{my_name}} και φτιάχνω ιστοσελίδες και e-shop για επιχειρήσεις.

Μπήκα στην ιστοσελίδα σας ({{website}}) και πρόσεξα μερικά πράγματα που μπορεί να σας κοστίζουν πελάτες:
{{issues}}

Οι περισσότεροι πελάτες σήμερα σας βρίσκουν από το κινητό, οπότε μια γρήγορη και σύγχρονη σελίδα κάνει μεγάλη διαφορά.

Ένα πρόσφατο παράδειγμα δουλειάς μου: {{portfolio_examples}}

Αν θέλετε, σας στέλνω δωρεάν μια πρόταση για το πώς θα μπορούσε να γίνει η νέα σας σελίδα, χωρίς καμία δέσμευση.

${SIGN}`,
    ai_instructions:
      'Use the 2-3 most important audit findings in plain Greek (no jargon). Be respectful about their current site. Offer a free redesign proposal.',
  },
  {
    name: 'Instagram DM · First message',
    channel: 'instagram',
    kind: 'first',
    audience: 'any',
    subject: '',
    body: `{{greeting}}! Πολύ ωραίο το προφίλ σας 🙂 Με λένε {{my_name}} και φτιάχνω ιστοσελίδες και e-shop για επιχειρήσεις σαν τη δική σας. Θα σας ενδιέφερε να σας ετοιμάσω δωρεάν ένα πρώτο σχέδιο για μια σελίδα όπου οι πελάτες σας θα βλέπουν τα προϊόντα σας και θα παραγγέλνουν εύκολα; Ένα παράδειγμα: {{portfolio_examples}}`,
    ai_instructions: 'Very short and friendly, like a real person on Instagram. Max 60 words. One compliment about their posts or products, one question. If they have no website, say so gently; if they have an old one, mention one thing to improve.',
  },
  {
    name: 'Facebook Messenger · First message',
    channel: 'facebook',
    kind: 'first',
    audience: 'any',
    subject: '',
    body: `{{greeting}}! Με λένε {{my_name}} και φτιάχνω ιστοσελίδες και e-shop για τοπικές επιχειρήσεις. Είδα τη σελίδα σας στο Facebook και πιστεύω ότι μια σύγχρονη ιστοσελίδα θα σας έφερνε περισσότερους πελάτες από το Google. Θέλετε να σας στείλω δωρεάν ένα πρώτο σχέδιο; Παράδειγμα δουλειάς μου: {{portfolio_examples}}`,
    ai_instructions: 'Short, polite, max 70 words. One question at the end.',
  },
  {
    name: 'TikTok · First message',
    channel: 'tiktok',
    kind: 'first',
    audience: 'any',
    subject: '',
    body: `{{greeting}}! Τέλεια τα βίντεό σας 🙂 Φτιάχνω ιστοσελίδες και e-shop για επιχειρήσεις. Με μια δική σας σελίδα, όσοι σας βλέπουν εδώ μπορούν να παραγγείλουν κατευθείαν. Θέλετε να σας δείξω δωρεάν πώς θα ήταν;`,
    ai_instructions: 'Very short and casual, max 45 words.',
  },
  {
    name: 'WhatsApp / Viber · First message',
    channel: 'whatsapp',
    kind: 'first',
    audience: 'any',
    subject: '',
    body: `{{greeting}}, με λένε {{my_name}} ({{my_business}}). Φτιάχνω ιστοσελίδες και e-shop για επιχειρήσεις. Είδα το «{{name}}» και θα ήθελα να σας προτείνω δωρεάν ένα πρώτο σχέδιο για μια νέα, σύγχρονη ιστοσελίδα. Ένα παράδειγμα: {{portfolio_examples}} Αν δεν σας ενδιαφέρει, κανένα πρόβλημα, δεν θα σας ξαναστείλω.`,
    ai_instructions: 'Short and polite, max 70 words. Always offer to stop.',
  },
  {
    name: 'Phone call · Script',
    channel: 'phone',
    kind: 'first',
    audience: 'any',
    subject: '',
    body: `1. {{greeting}}, είμαι ο/η {{my_name}}. Μιλάω με τον υπεύθυνο του «{{name}}»;
2. Φτιάχνω ιστοσελίδες και e-shop για επιχειρήσεις στην περιοχή σας. Έχετε δύο λεπτά;
3. Είδα ότι {{issues}}
4. Θα ήθελα να σας ετοιμάσω δωρεάν ένα πρώτο σχέδιο, χωρίς δέσμευση. Σε ποιο e-mail ή Viber να σας το στείλω;
5. Αν όχι τώρα: «Πότε να σας ξαναπάρω;» → σημείωσε ημερομηνία.`,
    ai_instructions: 'A short call script in numbered steps. Natural spoken Greek.',
  },
  {
    name: 'Email · Follow-up',
    channel: 'email',
    kind: 'followup',
    audience: 'any',
    subject: 'Re: Μια ιδέα για την παρουσία σας στο internet',
    body: `{{greeting}},

Σας ξαναγράφω σύντομα για το προηγούμενο μήνυμά μου. Ισχύει ακόμα η πρότασή μου να σας ετοιμάσω δωρεάν ένα πρώτο σχέδιο για τη δική σας ιστοσελίδα.

Αν σας ενδιαφέρει, απαντήστε απλά «ναι» και θα σας το στείλω μέσα σε λίγες μέρες.

${SIGN}`,
    ai_instructions: 'Very short follow-up (max 60 words). No pressure.',
  },
];

// Segment templates: the angle that sells to each kind of business. audience "seg:<segment>" (see SEGMENT_OF).
DEFAULT_TEMPLATES.push(
  {
    name: 'Email · Hotels / Rooms (direct bookings)',
    channel: 'email',
    kind: 'first',
    audience: 'seg:hospitality',
    subject: 'Περισσότερες απευθείας κρατήσεις, χωρίς προμήθεια',
    body: `{{greeting}},

Με λένε {{my_name}} και φτιάχνω ιστοσελίδες για καταλύματα και τουριστικές επιχειρήσεις.

Είδα το «{{name}}» και σκέφτηκα ότι μια δική σας ιστοσελίδα με online κρατήσεις μπορεί να σας φέρνει απευθείας κρατήσεις, χωρίς την προμήθεια που κρατούν οι πλατφόρμες (συνήθως 15–18%).
{{issues}}

Με λίγες απευθείας κρατήσεις τον χρόνο, η σελίδα αποπληρώνεται. Πριν από τη νέα σεζόν είναι η καλύτερη στιγμή να είναι έτοιμη.

Ένα πρόσφατο παράδειγμα δουλειάς μου: {{portfolio_examples}}

Αν θέλετε, σας ετοιμάζω δωρεάν ένα πρώτο σχέδιο, χωρίς καμία δέσμευση.

${SIGN}`,
    ai_instructions: 'Angle: direct bookings without the platform commission (Booking.com / Airbnb, usually 15–18%); the site pays for itself with a few bookings; get ready before the next season. Mention their area and type of accommodation. No prices.',
  },
  {
    name: 'Email · Doctors / Health',
    channel: 'email',
    kind: 'first',
    audience: 'seg:health',
    subject: 'Μια ιδέα για την παρουσία σας στη Google',
    body: `{{greeting}},

Με λένε {{my_name}} και φτιάχνω ιστοσελίδες για γιατρούς και επαγγελματίες υγείας.

Οι περισσότεροι ασθενείς σήμερα ψάχνουν στη Google πριν κλείσουν ραντεβού. Μια δική σας σελίδα, με τις υπηρεσίες σας, το βιογραφικό σας, χάρτη και online ραντεβού, χτίζει εμπιστοσύνη πριν από την πρώτη επίσκεψη.
{{issues}}

Είναι δική σας, εμφανίζεται με το όνομά σας στη Google και δεν χρειάζεται μηνιαία συνδρομή σε πλατφόρμες.

Αν θέλετε, σας ετοιμάζω δωρεάν ένα πρώτο σχέδιο, χωρίς καμία δέσμευση.

${SIGN}`,
    ai_instructions: 'Angle: patients search Google before they book; trust (CV, services, photos of the practice); online appointments; their own site next to their directory profile. Formal, respectful tone. No prices and no medical claims.',
  },
  {
    name: 'Email · Trades / Projects (portfolio)',
    channel: 'email',
    kind: 'first',
    audience: 'seg:trades',
    subject: 'Μια ιδέα για να σας βρίσκουν περισσότεροι πελάτες',
    body: `{{greeting}},

Με λένε {{my_name}} και φτιάχνω ιστοσελίδες για τεχνικές εταιρείες και επαγγελματίες.

Όταν κάποιος ψάχνει στη Google για ένα έργο, θέλει να δει δουλειές που έχετε ήδη κάνει. Μια δική σας σελίδα με φωτογραφίες από τα έργα σας, τις υπηρεσίες σας και φόρμα για αίτημα προσφοράς φέρνει πελάτες που ήδη ψάχνουν κάποιον για το έργο τους.
{{issues}}

Ένα μόνο έργο από τη σελίδα συνήθως αξίζει περισσότερο από όσο κοστίζει η ίδια η σελίδα.

Αν θέλετε, σας ετοιμάζω δωρεάν ένα πρώτο σχέδιο, χωρίς καμία δέσμευση.

${SIGN}`,
    ai_instructions: 'Angle: portfolio of finished projects, quote-request form, being found on Google in their area; one project from the site pays for it. Mention their trade.',
  },
);

// Insert every default template that was never added before (new defaults reach existing databases once).
export function seedTemplates() {
  const seeded = new Set(JSON.parse(db.prepare("SELECT value FROM settings WHERE key='templates_seeded'").get()?.value || '[]'));
  const existing = new Set(db.prepare('SELECT name FROM templates').all().map((r) => r.name));
  const firstRun = existing.size === 0;
  const ins = db.prepare('INSERT INTO templates (name, channel, language, kind, audience, subject, body, use_ai, ai_instructions) VALUES (?,?,?,?,?,?,?,?,?)');
  for (const t of DEFAULT_TEMPLATES) {
    if (seeded.has(t.name)) continue;
    // On an existing database only the new (segment) templates are added; deleted old ones stay deleted.
    if (!existing.has(t.name) && (firstRun || t.audience?.startsWith('seg:'))) ins.run(t.name, t.channel, 'el', t.kind, t.audience, t.subject, t.body, 1, t.ai_instructions);
    seeded.add(t.name);
  }
  db.prepare("INSERT INTO settings(key, value) VALUES ('templates_seeded', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify([...seeded]));
}

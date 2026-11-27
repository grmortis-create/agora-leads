// Shared by the server (Node) and the client (Vite). Plain ESM, no imports.

// Pipeline order matters: it is the funnel order and the kanban column order.
export const STATUSES = [
  { key: 'new', label: 'New', hint: 'Found, not checked yet', color: '#64748b' },
  { key: 'qualified', label: 'Qualified', hint: 'Good fit, ready to contact', color: '#0ea5e9' },
  { key: 'contacted', label: 'Contacted', hint: 'First message sent', color: '#6366f1' },
  { key: 'replied', label: 'Replied', hint: 'They answered', color: '#a855f7' },
  { key: 'interested', label: 'Interested', hint: 'Wants to hear more', color: '#f59e0b' },
  { key: 'negotiating', label: 'In talks', hint: 'Quote / meeting / demo', color: '#f97316' },
  { key: 'won', label: 'Client', hint: 'Said yes', color: '#22c55e' },
  { key: 'lost', label: 'Rejected', hint: 'Said no / no fit', color: '#ef4444' },
];
export const STATUS_KEYS = STATUSES.map((s) => s.key);
export const OPEN_STATUSES = ['new', 'qualified', 'contacted', 'replied', 'interested', 'negotiating'];

export const WEBSITE_STATUSES = [
  { key: 'none', label: 'No website', color: '#22c55e', opportunity: 85 },
  { key: 'social_only', label: 'Social only', color: '#10b981', opportunity: 90 },
  { key: 'dead', label: 'Dead / parked', color: '#14b8a6', opportunity: 88 },
  { key: 'outdated', label: 'Outdated', color: '#f59e0b', opportunity: 75 },
  { key: 'weak', label: 'Weak', color: '#eab308', opportunity: 50 },
  { key: 'good', label: 'Good', color: '#64748b', opportunity: 15 },
  { key: 'unknown', label: 'Not checked', color: '#94a3b8', opportunity: 60 },
];

export const CHANNELS = [
  { key: 'email', label: 'Email', auto: true },
  { key: 'instagram', label: 'Instagram DM', auto: false },
  { key: 'facebook', label: 'Messenger', auto: false },
  { key: 'tiktok', label: 'TikTok', auto: false },
  { key: 'whatsapp', label: 'WhatsApp', auto: false },
  { key: 'viber', label: 'Viber', auto: false },
  { key: 'phone', label: 'Phone call', auto: false },
  { key: 'sms', label: 'SMS', auto: false },
  { key: 'in_person', label: 'In person', auto: false },
];

export const SOURCES = [
  { key: 'osm', label: 'OpenStreetMap' },
  { key: 'google', label: 'Google Maps' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'ai', label: 'AI research' },
  { key: 'manual', label: 'Manual' },
  { key: 'csv', label: 'CSV import' },
  { key: 'gemi', label: 'ΓΕΜΗ (new businesses)' },
  { key: 'directory', label: 'Directory (doctoranytime)' },
];

export const MESSAGE_STATUSES = ['draft', 'queued', 'sending', 'sent', 'failed', 'cancelled'];

// Activity types written to the lead timeline.
export const ACTIVITY_TYPES = [
  'created', 'note', 'status', 'email', 'dm', 'call', 'meeting', 'reply', 'audit', 'enrich', 'ai', 'quote', 'followup', 'bounce',
];

// Business categories. `osm` is a list of [tagKey, regex] pairs (OR-ed). `el` words are used for
// Google / social search queries (first word is the main one).
export const CATEGORIES = [
  { key: 'bakery', label: 'Bakery / Pastry', el: ['ζαχαροπλαστείο', 'φούρνος', 'αρτοποιείο'], en: 'bakery', osm: [['shop', 'bakery|pastry|confectionery|chocolate']] },
  { key: 'cafe', label: 'Café', el: ['καφετέρια', 'καφέ'], en: 'cafe', osm: [['amenity', 'cafe']] },
  { key: 'restaurant', label: 'Restaurant / Taverna', el: ['εστιατόριο', 'ταβέρνα', 'μεζεδοπωλείο'], en: 'restaurant', osm: [['amenity', 'restaurant']] },
  { key: 'fast_food', label: 'Souvlaki / Fast food', el: ['σουβλατζίδικο', 'ψητοπωλείο', 'πιτσαρία'], en: 'souvlaki', osm: [['amenity', 'fast_food']] },
  { key: 'bar', label: 'Bar', el: ['μπαρ', 'cocktail bar'], en: 'bar', osm: [['amenity', 'bar|pub']] },
  { key: 'hairdresser', label: 'Hair salon / Barber', el: ['κομμωτήριο', 'κουρείο', 'barber shop'], en: 'hair salon', osm: [['shop', 'hairdresser']] },
  { key: 'beauty', label: 'Beauty / Nails / Spa', el: ['κέντρο αισθητικής', 'νύχια', 'nail salon', 'spa'], en: 'beauty salon', osm: [['shop', 'beauty|massage|cosmetics'], ['leisure', 'spa']] },
  { key: 'tattoo', label: 'Tattoo', el: ['tattoo studio', 'τατουάζ'], en: 'tattoo', osm: [['shop', 'tattoo']] },
  { key: 'clothes', label: 'Clothes / Boutique', el: ['ρούχα', 'μπουτίκ', 'γυναικεία ρούχα'], en: 'clothing boutique', osm: [['shop', 'clothes|boutique|fashion|fashion_accessories']] },
  { key: 'shoes', label: 'Shoes / Bags', el: ['υποδήματα', 'παπούτσια', 'τσάντες'], en: 'shoes', osm: [['shop', 'shoes|bag|leather']] },
  { key: 'jewelry', label: 'Jewelry / Watches', el: ['κοσμήματα', 'κοσμηματοπωλείο'], en: 'jewelry', osm: [['shop', 'jewelry|watches']] },
  { key: 'florist', label: 'Florist', el: ['ανθοπωλείο', 'λουλούδια'], en: 'florist', osm: [['shop', 'florist|garden_centre']] },
  { key: 'gifts', label: 'Gifts / Decor / Candles', el: ['είδη δώρων', 'κεριά', 'διακόσμηση'], en: 'gift shop', osm: [['shop', 'gift|interior_decoration|candles|houseware|art|craft']] },
  { key: 'deli', label: 'Deli / Local products', el: ['παντοπωλείο', 'τοπικά προϊόντα', 'delicatessen'], en: 'deli', osm: [['shop', 'deli|cheese|greengrocer|spices|tea|coffee|health_food|dairy']] },
  { key: 'butcher', label: 'Butcher / Fish', el: ['κρεοπωλείο', 'ιχθυοπωλείο'], en: 'butcher', osm: [['shop', 'butcher|seafood']] },
  { key: 'wine', label: 'Wine / Cava', el: ['κάβα', 'οινοπωλείο'], en: 'wine shop', osm: [['shop', 'wine|alcohol|beverages']] },
  { key: 'pets', label: 'Pet shop / Vet', el: ['pet shop', 'κτηνίατρος', 'είδη κατοικιδίων'], en: 'pet shop', osm: [['shop', 'pet|pet_grooming'], ['amenity', 'veterinary']] },
  { key: 'gym', label: 'Gym / Yoga / Pilates', el: ['γυμναστήριο', 'pilates', 'yoga'], en: 'gym', osm: [['leisure', 'fitness_centre|sports_centre'], ['sport', 'yoga|pilates']] },
  { key: 'dentist', label: 'Dentist', el: ['οδοντίατρος', 'οδοντιατρείο'], en: 'dentist', osm: [['amenity', 'dentist'], ['healthcare', 'dentist']] },
  { key: 'doctor', label: 'Doctor / Clinic', el: ['ιατρείο', 'γιατρός'], en: 'doctor', osm: [['amenity', 'doctors|clinic'], ['healthcare', 'doctor|clinic']] },
  { key: 'physio', label: 'Physiotherapy', el: ['φυσικοθεραπευτήριο', 'φυσικοθεραπεία'], en: 'physiotherapist', osm: [['healthcare', 'physiotherapist']] },
  { key: 'optician', label: 'Optician', el: ['οπτικά', 'οπτικός'], en: 'optician', osm: [['shop', 'optician']] },
  { key: 'hotel', label: 'Hotel / Rooms', el: ['ενοικιαζόμενα δωμάτια', 'ξενοδοχείο', 'studios'], en: 'rooms to let', osm: [['tourism', 'hotel|guest_house|apartment|hostel|motel|chalet']] },
  { key: 'travel', label: 'Travel / Rentals', el: ['ταξιδιωτικό γραφείο', 'ενοικιάσεις αυτοκινήτων'], en: 'travel agency', osm: [['shop', 'travel_agency'], ['amenity', 'car_rental|boat_rental|bicycle_rental']] },
  { key: 'car', label: 'Car service / Car wash', el: ['συνεργείο αυτοκινήτων', 'πλυντήριο αυτοκινήτων'], en: 'car repair', osm: [['shop', 'car_repair|tyres|car_parts|car'], ['amenity', 'car_wash']] },
  { key: 'real_estate', label: 'Real estate', el: ['μεσιτικό γραφείο', 'κτηματομεσιτικό'], en: 'real estate agency', osm: [['office', 'estate_agent']] },
  { key: 'accountant', label: 'Accountant', el: ['λογιστικό γραφείο', 'λογιστής'], en: 'accountant', osm: [['office', 'accountant|tax_advisor']] },
  { key: 'lawyer', label: 'Lawyer / Notary', el: ['δικηγορικό γραφείο', 'δικηγόρος'], en: 'lawyer', osm: [['office', 'lawyer|notary']] },
  { key: 'photographer', label: 'Photographer', el: ['φωτογράφος', 'φωτογραφείο'], en: 'photographer', osm: [['craft', 'photographer'], ['shop', 'photo']] },
  { key: 'furniture', label: 'Furniture / Kitchen', el: ['έπιπλα', 'κουζίνες'], en: 'furniture', osm: [['shop', 'furniture|kitchen|bed|curtain|carpet']] },
  { key: 'crafts', label: 'Crafts / Workshops', el: ['εργαστήριο', 'ξυλουργείο', 'κεραμική'], en: 'workshop', osm: [['craft', 'carpenter|pottery|jeweller|tailor|shoemaker|upholsterer|glass|metal_construction']] },
  { key: 'hardware', label: 'Hardware / Electrical', el: ['σιδηροπωλείο', 'ηλεκτρολογικό υλικό', 'χρώματα'], en: 'hardware store', osm: [['shop', 'hardware|doityourself|paint|electrical|trade']] },
  { key: 'electronics', label: 'Electronics / Mobile', el: ['κινητά', 'ηλεκτρονικά', 'service κινητών'], en: 'electronics', osm: [['shop', 'electronics|mobile_phone|computer']] },
  { key: 'kids', label: 'Toys / Kids', el: ['παιχνίδια', 'παιδικά ρούχα'], en: 'toy store', osm: [['shop', 'toys|baby_goods']] },
  { key: 'books', label: 'Books / Stationery', el: ['βιβλιοπωλείο', 'χαρτοπωλείο'], en: 'bookstore', osm: [['shop', 'books|stationery']] },
  { key: 'school', label: 'Tutoring / Language school', el: ['φροντιστήριο', 'κέντρο ξένων γλωσσών'], en: 'tutoring', osm: [['amenity', 'language_school|music_school|driving_school|prep_school'], ['office', 'educational_institution']] },
  { key: 'events', label: 'Events / Wedding', el: ['κτήμα γάμου', 'στολισμός γάμου', 'catering'], en: 'event venue', osm: [['amenity', 'events_venue'], ['shop', 'party'], ['craft', 'caterer']] },
];
// High-need trades added after real tests: these businesses gain the most from a website of their own.
CATEGORIES.push(
  { key: 'construction', label: 'Renovation / Builders', el: ['ανακαινίσεις', 'κατασκευαστική εταιρεία', 'οικοδομικές εργασίες'], en: 'renovation company', osm: [['craft', 'builder|carpenter|tiler|plasterer|roofer|painter|stonemason|floorer'], ['office', 'construction_company']] },
  { key: 'energy', label: 'Solar / A/C / Installers', el: ['φωτοβολταϊκά', 'κλιματισμός', 'υδραυλικός', 'ηλεκτρολόγος'], en: 'solar installer', osm: [['craft', 'hvac|electrician|plumber|heating_engineer|insulation|solar_panel'], ['shop', 'energy|air_conditioning']] },
  { key: 'architect', label: 'Architects / Engineers / Interiors', el: ['αρχιτεκτονικό γραφείο', 'πολιτικός μηχανικός', 'εσωτερική αρχιτεκτονική'], en: 'architect', osm: [['office', 'architect|engineer|surveyor'], ['craft', 'interior_decorator']] },
  { key: 'producer', label: 'Local producers (oil, honey, wine)', el: ['ελαιόλαδο παραγωγός', 'μέλι παραγωγός', 'οινοποιείο', 'τυροκομείο'], en: 'local producer', osm: [['craft', 'winery|brewery|distillery|cheese|beekeeper|olive_press|oil_mill'], ['shop', 'farm']] },
  { key: 'activities', label: 'Tours / Activities / Boats', el: ['εκδρομές', 'καταδύσεις', 'ενοικίαση σκαφών', 'ιππασία'], en: 'tours', osm: [['shop', 'boat|scuba_diving'], ['amenity', 'dive_centre'], ['leisure', 'horse_riding'], ['sport', 'scuba_diving']] },
  { key: 'therapy', label: 'Psychologists / Dietitians / Speech', el: ['ψυχολόγος', 'διαιτολόγος', 'λογοθεραπευτής'], en: 'psychologist', osm: [['healthcare', 'psychotherapist|psychologist|dietitian|nutrition_counselling|speech_therapist|occupational_therapist']] },
);
export const CATEGORY_BY_KEY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

// How much a business of this trade needs a website of its own in Greece (0..5).
// Restaurants and cafés sell through efood / Wolt and book through Google; hotels, health and high-value trades
// gain direct bookings, patients and big jobs from their own site.
export const CATEGORY_NEED = {
  hotel: 5, activities: 5, producer: 5, construction: 5, energy: 5, events: 5, dentist: 5, doctor: 5,
  travel: 4, architect: 4, furniture: 4, crafts: 4, photographer: 4, physio: 4, therapy: 4, real_estate: 4, lawyer: 4, school: 4,
  beauty: 3, accountant: 3, gym: 3, jewelry: 3, clothes: 3, gifts: 3, florist: 3, deli: 3, wine: 3,
  shoes: 2, kids: 2, books: 2, optician: 2, pets: 2, car: 2, tattoo: 2, hairdresser: 2, bakery: 2,
  electronics: 1, hardware: 1, restaurant: 1, butcher: 1,
  cafe: 0, fast_food: 0, bar: 0,
};
export const NEED_NOTES = {
  restaurant: 'Usually sells through efood / Wolt and books through Google: a website is rarely a priority.',
  cafe: 'Usually lives on Instagram and Google Maps: a website is rarely a priority.',
  fast_food: 'Sells through efood / Wolt / box: a website is rarely a priority.',
  bar: 'Lives on Instagram: a website is rarely a priority.',
  hairdresser: 'Often uses a booking app: pitch a site only to salons with their own brand.',
};
// Pitch segment of a trade (used to pick a template with the right angle).
export const SEGMENT_OF = {
  hotel: 'hospitality', travel: 'hospitality', activities: 'hospitality',
  doctor: 'health', dentist: 'health', physio: 'health', therapy: 'health',
  construction: 'trades', energy: 'trades', architect: 'trades', furniture: 'trades', crafts: 'trades',
};
// Default Finder categories: the trades with the highest need.
export const HIGH_NEED_CATEGORIES = ['hotel', 'activities', 'producer', 'construction', 'energy', 'events', 'dentist', 'doctor', 'architect', 'furniture', 'photographer', 'physio', 'therapy', 'real_estate', 'lawyer', 'school'];

// Default prices (EUR, without VAT 24%). The user can change them in Settings -> Pricing.
export const DEFAULT_PRICING = {
  currency: 'EUR',
  vat: 24,
  deposit_pct: 50,
  // The base of each package, as on the main site. Extras depend on the client and are agreed in person.
  packages: [
    { key: 'landing', name: 'Site παρουσίασης', price: 290, days: 5, items: ['Σχεδιασμός από το μηδέν', 'Έως 6 ενότητες ή σελίδες', 'Admin για κείμενα και φωτογραφίες', 'Φόρμα επικοινωνίας με ειδοποιήσεις', 'SEO και Google Business', 'Ελληνικά και English'] },
    { key: 'eshop', name: 'E-shop', price: 500, days: 10, items: ['Ό,τι έχει το Site παρουσίασης', 'Προϊόντα, απόθεμα, κουπόνια', 'Viva, Apple Pay, Google Pay, IRIS', 'BOX NOW lockers και vouchers', 'Ειδοποιήσεις και αυτόματα e-mail', 'Στατιστικά πωλήσεων'] },
    { key: 'eshop_custom', name: 'Custom', price: 900, items: ['Ό,τι έχει το E-shop', 'Για ό,τι δεν υπάρχει έτοιμο', 'Η τιμή και ο χρόνος ορίζονται αφού τα συζητήσουμε'] },
  ],
  addons: [
    { key: 'mydata', name: 'myDATA / e-invoicing provider connection', price: 350 },
    { key: 'courier', name: 'Courier vouchers integration (BOX NOW / ACS)', price: 250 },
    { key: 'booking', name: 'Online booking / appointments', price: 400 },
    { key: 'multilang', name: 'Second language (EN)', price: 300 },
    { key: 'products', name: 'Product upload (per 50 products)', price: 120 },
    { key: 'logo', name: 'Logo / brand kit', price: 200 },
    { key: 'copy', name: 'Texts / copywriting', price: 150 },
    { key: 'gbp', name: 'Google Business Profile optimisation', price: 80 },
    { key: 'ig_shop', name: 'Instagram / Facebook shop catalogue', price: 120 },
  ],
  maintenance: [
    { key: 'none', name: 'Χωρίς συντήρηση', price: 0, items: [] },
    { key: 'basic', name: 'Basic', price: 29, items: ['Hosting και SSL', 'Backup', 'Ενημερώσεις ασφαλείας', 'Απάντηση σε 24 ώρες (εργάσιμες)'] },
    { key: 'care', name: 'Care', price: 49, items: ['Ό,τι έχει το Basic', 'Αλλαγές σε κείμενα, φωτογραφίες, τιμές και banners χωρίς χρέωση', '1 νέα λειτουργία κάθε μήνα', 'Έλεγχος ταχύτητας και λειτουργίας κάθε μήνα'] },
    { key: 'pro', name: 'Pro', price: 89, items: ['Ό,τι έχει το Care', '3 νέες λειτουργίες κάθε μήνα', 'Έτοιμες καμπάνιες εποχής', 'Μηνιαία αναφορά πωλήσεων και SEO', 'Απάντηση την ίδια μέρα'] },
  ],
};

// Template variables the composer and the AI know about.
export const TEMPLATE_VARIABLES = [
  'name', 'category', 'city', 'website', 'instagram', 'contact_person', 'issues', 'greeting',
  'my_name', 'my_business', 'my_phone', 'my_email', 'portfolio_url', 'portfolio_examples',
];

// Why a contact is on a lead (server/lib/identity.js writes these keys).
export const PROOF_LABELS = {
  listing: 'From the map or registry listing',
  manual: 'Added by you',
  phone: 'Its phone number is on this page',
  address: 'Its street and number are on this page',
  'site-link': 'Linked from its own website',
  'profile-link': 'This profile links to its own website',
  'own-handle': 'The domain equals its own profile name',
  'name-domain': 'The domain is written in its name',
  'email-domain': 'Its listed e-mail is on this domain',
  directory: 'A directory shows it with the same name and street',
  'same-listing': 'A directory shows it next to the proven phone',
  bio: 'Written in its own proven profile',
  claude: 'Claude checked the evidence',
};

// Default text of the customer brief (Settings -> brief overrides it; edited on the Brief page).
export const DEFAULT_BRIEF = {
  title: 'Ιστοσελίδες & e-shop για επιχειρήσεις',
  subtitle: 'Σύγχρονες, γρήγορες σελίδες που φέρνουν πελάτες, σχεδιασμένες μόνο για εσάς.',
  intro:
    'Οι περισσότεροι πελάτες σήμερα ψάχνουν πρώτα στο Google και στο κινητό τους. Αν δεν σας βρουν εκεί, βρίσκουν κάποιον άλλον. Φτιάχνω ιστοσελίδες και ηλεκτρονικά καταστήματα που δείχνουν την επιχείρησή σας όπως της αξίζει και δουλεύουν για εσάς όλο το 24ωρο.',
  services: [
    { title: 'Ιστοσελίδα παρουσίασης', text: 'Τα προϊόντα ή οι υπηρεσίες σας, φωτογραφίες, ωράριο, χάρτης και φόρμα επικοινωνίας, σε μια σελίδα που ανοίγει γρήγορα στο κινητό.' },
    { title: 'E-shop με πληρωμές', text: 'Πληρωμή με κάρτα, Apple Pay / Google Pay, IRIS ή κατάθεση. Αποστολή με BOX NOW ή courier και αυτόματο e-mail για κάθε παραγγελία.' },
    { title: 'Δικό σας admin panel', text: 'Βλέπετε τις παραγγελίες και αλλάζετε μόνοι σας προϊόντα, τιμές, φωτογραφίες, απόθεμα και κουπόνια, από τον υπολογιστή ή το κινητό.' },
    { title: 'Google & social media', text: 'Σωστή εμφάνιση στο Google (SEO και Google Business Profile) και σύνδεση με το Instagram και το Facebook σας.' },
  ],
  why: [
    'Custom σχέδιο για κάθε πελάτη, όχι έτοιμο template.',
    'Πολύ γρήγορη φόρτωση και σωστή εμφάνιση σε κάθε κινητό.',
    'Ασφαλείς πληρωμές: η τιμή υπολογίζεται πάντα από το σύστημα, όχι από τον πελάτη.',
    'Χωρίς ακριβές συνδρομές πλατφορμών και χωρίς προμήθεια ανά πώληση.',
    'Υποστήριξη στα ελληνικά, από άνθρωπο που σας απαντά.',
  ],
  steps: [
    { title: 'Γνωριμία', text: 'Μιλάμε 15 λεπτά για την επιχείρησή σας και για ό,τι χρειάζεστε.' },
    { title: 'Δωρεάν σχέδιο', text: 'Σας στέλνω ένα πρώτο σχέδιο της αρχικής σελίδας, χωρίς καμία δέσμευση.' },
    { title: 'Κατασκευή', text: 'Φτιάχνω τη σελίδα και βάζουμε μαζί προϊόντα, κείμενα και φωτογραφίες.' },
    { title: 'Online', text: 'Η σελίδα ανεβαίνει στο δικό σας domain και σας δείχνω πώς τη διαχειρίζεστε.' },
  ],
  portfolio: [
    {
      name: 'Luxe Candle Bakery',
      tag: 'E-shop',
      url: 'https://luxecandlebakery.pages.dev',
      image: '/brief/portfolio-luxe.jpg',
      text: 'E-shop για χειροποίητα κεριά. Χτυπάτε την πόρτα και μπαίνετε στο κατάστημα. Admin panel για παραγγελίες, απόθεμα και κουπόνια, πληρωμή με κάρτα και IRIS, αποστολή με BOX NOW lockers.',
    },
    {
      name: 'Sitecraft',
      tag: 'Το studio',
      url: 'https://sitecraft-studio.pages.dev',
      image: '/brief/portfolio-sitecraft.jpg',
      text: 'Η σελίδα του studio, σε ελληνικά και αγγλικά, με πολύ γρήγορη φόρτωση. Δείτε τι φτιάχνω και δοκιμάστε το live demo.',
    },
    {
      name: 'Bubbles Baby Spa',
      tag: 'Δείγμα',
      url: 'https://bubbles-baby-spa.pages.dev',
      image: '/brief/portfolio-bubbles.jpg',
      text: 'Σελίδα με online ραντεβού: ο γονέας βλέπει τις ελεύθερες ώρες και κλείνει μόνος του. Admin από το κινητό, ειδοποίηση για κάθε νέο ραντεβού και δωροκάρτες.',
    },
    {
      name: 'Sugar Skin',
      tag: 'Concept',
      url: 'https://sugar-skin-concept.pages.dev',
      image: '/brief/portfolio-sugarskin.jpg',
      text: 'Πρόταση για νέο e-shop καλλυντικών: επιλογή απόχρωσης, φίλτρα, γρήγορη προσθήκη στο καλάθι και checkout σε λίγα βήματα.',
    },
  ],
  faq: [
    { q: 'Πόσο χρόνο παίρνει;', a: 'Μια σελίδα παρουσίασης 2–5 μέρες. Ένα e-shop 1–2 εβδομάδες, ανάλογα με τις λειτουργίες (BOX NOW, Viva Wallet, myDATA).' },
    { q: 'Μπορώ να αλλάζω μόνος μου προϊόντα και τιμές;', a: 'Ναι. Έχετε δικό σας admin panel, τόσο απλό όσο το Instagram.' },
    { q: 'Τι γίνεται με τις αποδείξεις (myDATA);', a: 'Το e-shop συνδέεται με αδειοδοτημένο πάροχο, ώστε οι αποδείξεις να βγαίνουν αυτόματα. Η συνδρομή στον πάροχο είναι στο όνομά σας.' },
    { q: 'Πώς γίνεται η πληρωμή;', a: '50% προκαταβολή στην αρχή και 50% όταν η σελίδα είναι έτοιμη. Οι τιμές είναι χωρίς ΦΠΑ.' },
  ],
  closing: 'Θέλετε να δείτε πώς θα ήταν η δική σας σελίδα; Στείλτε μου ένα μήνυμα και σας ετοιμάζω δωρεάν ένα πρώτο σχέδιο.',
  show_prices: true,
  accent: '#7c3aed',
};

// ΚΑΔ (activity code) prefixes per category, for the ΓΕΜΗ source. Both KAD 2008 and KAD 2026 (NACE 2.1) codes.
export const CATEGORY_KAD = {
  bakery: ['10.71', '47.24', '10.72'],
  cafe: ['56.30'],
  restaurant: ['56.10', '56.11'],
  fast_food: ['56.10', '56.11', '56.12'],
  bar: ['56.30'],
  hairdresser: ['96.02', '96.21'],
  beauty: ['96.02', '96.22', '96.04', '96.23'],
  tattoo: ['96.09', '96.29'],
  clothes: ['47.71'],
  shoes: ['47.72'],
  jewelry: ['47.77', '32.12'],
  florist: ['47.76'],
  gifts: ['47.78', '47.59', '47.19'],
  deli: ['47.21', '47.29', '47.27'],
  butcher: ['47.22', '47.23'],
  wine: ['47.25'],
  pets: ['75.00', '75.10', '96.09'],
  gym: ['93.13', '93.11', '85.51'],
  dentist: ['86.23'],
  doctor: ['86.21', '86.22'],
  physio: ['86.90', '86.95'],
  optician: ['47.78.1', '47.74'],
  hotel: ['55.10', '55.20', '55.30'],
  travel: ['79.11', '79.12', '77.11', '77.21'],
  car: ['45.20', '95.31', '45.32'],
  real_estate: ['68.31'],
  accountant: ['69.20'],
  lawyer: ['69.10'],
  photographer: ['74.20'],
  furniture: ['47.59', '31.0'],
  crafts: ['32.', '90.03'],
  hardware: ['47.52'],
  electronics: ['47.4'],
  kids: ['47.65', '47.64'],
  books: ['47.61', '47.62'],
  school: ['85.59', '85.52'],
  events: ['56.21', '82.30'],
  construction: ['41.20', '43.3', '43.9'],
  energy: ['43.21', '43.22'],
  architect: ['71.11', '71.12', '74.10'],
  producer: ['10.41', '11.01', '11.02', '11.05', '10.51', '01.49', '01.26'],
  activities: ['79.90', '77.34', '93.29', '93.19'],
  therapy: ['86.90', '86.95', '86.99'],
};

// Doctor specialties for the doctoranytime.gr directory search (category -> Greek search words).
export const DOCTOR_SPECIALTIES = {
  doctor: ['παθολόγος', 'καρδιολόγος', 'δερματολόγος', 'γυναικολόγος', 'ορθοπαιδικός', 'οφθαλμίατρος', 'ωτορινολαρυγγολόγος', 'παιδίατρος', 'ουρολόγος', 'ενδοκρινολόγος', 'πλαστικός χειρουργός', 'ψυχίατρος'],
  therapy: ['ψυχολόγος', 'διαιτολόγος', 'λογοθεραπευτής', 'εργοθεραπευτής'],
  dentist: ['οδοντίατρος', 'ορθοδοντικός'],
  physio: ['φυσικοθεραπευτής'],
};

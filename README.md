# Agora Leads

A local tool that finds Greek businesses with **no website**, a **dead website** or an **old website**, finds their contacts, writes a personal pitch with AI, sends it (automatically by e-mail, or by hand on Instagram / Messenger / TikTok / WhatsApp / Viber), detects the replies and shows the full pipeline with charts.

Everything runs on your computer. The data is in the `data` folder (`data/agora.db`).

## Start

Double-click **`Start Agora Leads.bat`**. The first start installs the packages and builds the interface. The browser opens at http://127.0.0.1:5177.

For development: `npm run dev` and open http://127.0.0.1:5176.

## For co-developers

1. Install Node.js 22.13 or newer (24 is used here).
2. `git clone` this repository, then `npm install`.
3. `npm run dev` (API on 5177, interface on 5176), or `npm run build` and `npm start`.
4. The `data` folder is created on the first start. It holds the database (`data/agora.db`) with all leads, messages, settings, **passwords and API keys**. It is **never** committed (see `.gitignore`). Each developer has their own data and puts their own keys in **Settings**.
5. Code map: `server/` (Express API, finder sources, identity checks, outreach), `client/` (React interface), `shared/` (constants used by both), `docs/API.md` (the API).

## First setup (Settings)

1. **Profile**: your name, business name, phone, e-mail and a portfolio link. The default example is https://luxecandlebakery.pages.dev.
2. **AI providers**: push **Test** on each card.
   - **Claude CLI**: works if `claude` is logged in (it is on this computer).
   - **DeepSeek through opencode**: uses your `riverai` provider. Model: `riverai/deepseek-ai/DeepSeek-V4.1-Flash`. It is fast and cheap. It is the default for pitches.
   - **Gemini CLI (free)**: open a terminal, type `gemini`, choose **Login with Google**. Then close it.
   - **Gemini API (free tier)**: get a key at https://aistudio.google.com/apikey.
   - **OpenRouter / Groq / other OpenAI-compatible APIs**: many have free models. Put the base URL, the key and the model.
3. **E-mail sending (SMTP)**. For Gmail: turn on 2-Step Verification, make an **App Password** at https://myaccount.google.com/apppasswords, and use `smtp.gmail.com`, port `465`, secure on. Push **Send test e-mail**.
4. **Reply detection (IMAP)**. For Gmail: `imap.gmail.com`, port `993`, the same App Password. Turn it on. The tool reads the inbox (read-only) and marks the leads that answer.
5. **Google Maps** (recommended): a Places API key from https://console.cloud.google.com/ (Places API (New)). Google gives a free monthly usage. Google results have ratings and review counts, the best sign of a real, active business. Also enable **PageSpeed Insights API** in the same project: the audit then shows the real mobile speed score.
6. **ΓΕΜΗ** (recommended): a free key from https://opendata.businessportal.gr/register for the official business registry. It finds **newly founded businesses** by area and trade, with e-mail and website.

## Daily work

1. **Finder** → choose a source (Map / Google Maps / Instagram · TikTok · Facebook / AI research), an area and categories → **Search**. Select the results → **Import** (with "audit websites" and "find contacts").
   - **New businesses (ΓΕΜΗ)**: companies founded in the last 30–365 days. They need a website the most.
   - **Doctors**: doctors, dentists and physiotherapists with a doctoranytime.gr profile (they are not in ΓΕΜΗ).
   - Chains and franchises are removed automatically (known names, or one name at 3 or more addresses).
   - Map data often has no website field for shops that have a site. With **Check the web for a website first** ON (the default), the tool searches each business on the web and tries its likely domains before it calls it "No website". This takes about 5 seconds for every 4 businesses.
2. **Leads** → sort by score. Open a lead. Push **Audit website** and **Find contacts** if needed.
3. **Composer** (in the lead window): choose the channel and the template → **Generate with AI** → change the text if you want.
   - E-mail: **Send now**, or **Add to outbox**.
   - Instagram / Messenger / TikTok / WhatsApp / Viber: **Copy & open**. Paste the text, send it, then push **Yes, I sent it**.
4. **Outbox**: approve the drafts. When **Auto-send** is ON, the queued e-mails go out inside the sending window, with a random delay and a daily limit. When it is OFF, nothing goes out automatically.
5. **Inbox / Pipeline / Dashboard**: see who answered, who is interested, who you talk with, who said no. Drag the cards in **Pipeline** to change the status.
6. **Quotes**: make a price offer, copy the Greek text, save it to the lead.
7. **Brief**: a three-page Greek presentation of your services (what you build, why you, a portfolio page with four sites, steps, packages with "from" prices, questions, your contact details).
   - Choose a lead to make it personal: their name, what you noticed about their website, and the package that fits them.
   - **Print / Save PDF** → choose "Save as PDF" and attach the PDF to your e-mail or Viber message. **Copy text** gives a plain-text version for a message. **Download HTML** gives a file that opens in any browser.
   - **Edit texts** changes every part. The texts are saved in Settings. In the composer of a lead, the **Brief** button opens the brief for that lead.

## Contacts need proof

A website, e-mail or social profile goes on a lead only with proof that it belongs to this business: its phone or street and number on that page or profile, a link from its proven website, the map listing itself, or a Claude decision with a quote that the tool checks in the evidence. A similar name is never proof. Everything else stays in **Checked contacts** as a suggestion: push **Use** when you checked it yourself. A green shield next to a contact shows the proof. E-mails without proof cannot be sent. The code is in `server/lib/identity.js`.

**Deep check** (select leads in the Leads page): Claude searches the web for each lead itself, about 1 minute for each one. It looks hard for a hidden website, finds e-mails and real facts for a personal message. Its claims still pass the same proof check.

## Who to target

The score puts the trades that really need a website first (need 0–5 per trade in `shared/constants.js` → `CATEGORY_NEED`):

- **Hotels, rooms, villas, tours, boat / car rentals**: direct bookings without the 15–18% platform commission. Leads listed on Booking.com / Airbnb get extra points. Best time: October–February, before the season.
- **Doctors, dentists, physiotherapists, psychologists**: patients search Google before they book.
- **High-value trades**: renovation, solar / A/C installers, kitchens and furniture, architects: one project pays for the site.
- **Weddings and events, photographers, local producers (oil, honey, wine), real estate, lawyers, schools.**
- **Low need**: restaurants, cafés, bars and fast food usually sell through efood / Wolt and Google, so their score is low.

Each segment has its own e-mail template with the right angle ("direct bookings", "patients find you", "show your work"). The composer picks it by the trade of the lead.

## Rules that protect you

- Auto-send sends **only e-mail**. Instagram, TikTok and Facebook do not allow automatic DMs. Automatic DMs get accounts blocked. So the tool prepares the DM and you send it by hand.
- In Greece and the EU, unsolicited marketing e-mail is restricted (GDPR and Law 3471/2006, art. 11). Keep the volume low, write personal messages, send to the business contact address only, always include the opt-out line, and stop when someone says no. **Do not contact** puts the e-mail, Instagram and phone on a block list, and the tool never imports or contacts them again.
- Start with 10–20 e-mails per day from a real mailbox. A sudden high volume sends your mail to spam.

## Backup

Copy the `data` folder. That is all the data.

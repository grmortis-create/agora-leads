# Agora Leads — API contract

Local tool. Server: Node 24 + Express 5 + built-in `node:sqlite`, on `http://127.0.0.1:5177`.
Client: Vite + React 19 + Tailwind 4 on `http://127.0.0.1:5176` in dev (proxies `/api` to 5177).
All bodies are JSON. Errors are `{ "error": "message" }` with status 4xx/5xx.
Shared constants (statuses, categories, channels, sources, pricing defaults): `shared/constants.js`
(client imports it with the alias `@shared/constants.js`).

## Ownership (who writes which files)

| Area | Files | Owner |
|---|---|---|
| Foundation | `server/index.js`, `server/db.js`, `server/settings.js`, `server/events.js`, `server/jobs.js`, `server/lib/http.js`, `server/lib/score.js`, `shared/constants.js` | lead dev (done) |
| Core API | `server/routes/core.js` (leads, activities, stats, settings, templates, system, jobs), `server/routes/outbox.js`, `server/outreach/*` (mailer, imap, scheduler, templates seed) | lead dev |
| Intelligence | `server/routes/intel.js`, `server/lib/ai/*`, `server/lib/search.js`, `server/lib/sources/*`, `server/lib/audit.js`, `server/lib/enrich.js`, `server/lib/pitch.js` | agent "intel" |
| Client | `client/**` | agent "ui" |

`server/index.js` mounts every file in `server/routes/` on `/api` automatically (default export = `express.Router()`).

## Objects

### Lead
```jsonc
{
  "id": 12, "name": "Ζαχαροπλαστείο Η Γλυκιά", "category": "bakery",   // category = CATEGORIES key or free text
  "city": "Θεσσαλονίκη", "area": "Καλαμαριά", "address": "Κομνηνών 12", "postcode": "55131",
  "lat": 40.58, "lon": 22.95,
  "phone": "2310 123456", "email": "info@x.gr", "website": "http://x.gr",
  "instagram": "glykia_thess",        // handle, no @
  "facebook": "https://facebook.com/glykia",   // full URL
  "tiktok": "glykia",                 // handle, no @
  "whatsapp": "306912345678",         // digits with 30 prefix
  "google_maps_url": "https://maps.google.com/?cid=…", "rating": 4.7, "reviews": 213, "followers": 4200,
  "website_status": "none",           // none|social_only|dead|outdated|weak|good|unknown
  "score": 88,                        // 0..100 opportunity
  "audit": { /* see Audit, or null */ },
  "extra": { "found": [{ "field": "email", "value": "a@b.gr", "source": "website", "at": "ISO" }], "emails": [], "phones": [], "quote": { /* see Quote */ } },
  "source": "osm", "source_ref": "node/123",   // osm|google|instagram|tiktok|facebook|ai|manual|csv
  "status": "new",                    // STATUSES keys
  "contact_person": "Μαρία", "notes": "…", "tags": ["vip"],
  "deal_value": 1800, "monthly_value": 49, "language": "el",
  "next_action_at": "ISO|null", "last_contact_at": "ISO|null", "last_reply_at": "ISO|null",
  "do_not_contact": false, "created_at": "ISO", "updated_at": "ISO"
}
```
The list endpoint adds `message_count` and `last_activity_at`.

### Audit (set by `POST /api/leads/:id/audit`)
```jsonc
{
  "url": "http://x.gr", "final_url": "https://x.gr/", "status": 200, "ok": true, "https": true, "ms": 830, "bytes": 412000,
  "checked_at": "ISO",
  "oldness": 72,                         // 0 modern .. 100 ancient
  "verdict": "outdated",                 // same values as website_status
  "tech": { "generator": "WordPress 4.9", "cms": "wordpress", "jquery": "1.11.3", "server": "Apache" },
  "copyright_year": 2016,
  "findings": [ { "key": "no_viewport", "severity": "high", "label": "Not mobile friendly (no viewport)", "label_el": "Δεν προσαρμόζεται σε κινητά" } ],
  "has_shop": false, "has_booking": false,
  "title": "…", "description": "…", "screenshot": null
}
```

### Activity
`{ id, lead_id, type, channel, direction: "out"|"in"|"internal", subject, body, meta, created_at }`
Types: see `ACTIVITY_TYPES` in shared constants.

### Message (outbox)
`{ id, lead_id, channel, to_addr, subject, body, status: draft|queued|sending|sent|failed|cancelled, step (0 first, 1+ follow-up), template_id, provider, auto, scheduled_at, sent_at, error, message_id, created_at, updated_at }`
List endpoint adds `lead_name`, `lead_status`, `lead_category`, `lead_city`, `lead_instagram`, `lead_facebook`, `lead_tiktok`, `lead_phone`, `lead_whatsapp`, `lead_email`.

### Template
`{ id, name, channel, language, kind: "first"|"followup", audience: "any"|"no_website"|"old_website", subject, body, use_ai, ai_instructions, created_at, updated_at }`
Variables in subject/body: `{{name}} {{category}} {{city}} {{website}} {{instagram}} {{contact_person}} {{issues}} {{greeting}} {{my_name}} {{my_business}} {{my_phone}} {{my_email}} {{portfolio_url}} {{portfolio_examples}}`

### Job
`{ id, type, title, status: queued|running|done|error|cancelled, progress, total, log: [{t, level: info|warn|error|ai, msg}], params, result, error, created_at, finished_at }`
(`result` only in `GET /api/jobs/:id`.)

### Candidate (finder result, not saved yet)
Same fields as a Lead input (name, category, city, address, lat, lon, phone, email, website, instagram, facebook, tiktok, google_maps_url, rating, reviews, followers, website_status, source, source_ref, extra) plus:
`{ "key": "osm:node/123", "duplicate_of": 12|null, "suppressed": false, "snippet": "bio / description text", "url": "source page" }`

## Core endpoints (lead dev)

### Leads
- `GET /api/leads?q=&status=new,qualified&website_status=none,social_only&source=osm&category=bakery&city=Θεσσαλονίκη&has=email,instagram,phone&min_score=50&tag=vip&dnc=0&sort=-score&page=1&limit=50`
  → `{ items: Lead[], total, page, limit }`. `sort`: `score|-score|name|-created_at|created_at|-last_contact_at|-updated_at|pipeline` (`pipeline` = leads past "new" first, then by score). `dnc=1` shows only do-not-contact, default hides them unless `dnc=all`.
- `GET /api/leads/facets` → `{ categories: [{value,count}], cities: [...], sources: [...], tags: [...], statuses: [...], website_statuses: [...] }`
- `GET /api/leads/map` → `[{ id, name, lat, lon, status, website_status, category, score }]`
- `GET /api/leads/export.csv?<same filters>` → CSV file (UTF-8 with BOM, opens in Excel).
- `GET /api/leads/:id` → `{ lead, activities: Activity[], messages: Message[] }`
- `POST /api/leads` body = partial Lead → `201 { lead }`; duplicate → `409 { error, existing_id }`
- `PATCH /api/leads/:id` partial Lead → `{ lead }`. A `status` change writes a `status` activity. `do_not_contact: true` also adds the contacts to the suppression list and cancels queued messages.
- `DELETE /api/leads/:id` → `{ ok: true }`
- `POST /api/leads/bulk` `{ ids: number[], action: "status"|"tag"|"untag"|"dnc"|"delete"|"audit"|"enrich", value? }` → `{ ok, affected, job_id? }` (audit/enrich start a job)
- `POST /api/leads/import` `{ leads: Candidate[], audit?: bool, enrich?: bool }` → `{ created, duplicates, suppressed, ids: number[], job_id? }`
- `POST /api/leads/:id/activities` `{ type, channel?, direction?, subject?, body?, created_at? }` → `{ activity, lead }`.
  Side effects: `dm|email|call` with direction `out` → status `contacted` if status was new/qualified, sets `last_contact_at`. `reply` with direction `in` → status `replied` if it was new/qualified/contacted, sets `last_reply_at`, cancels queued follow-ups.
- `DELETE /api/activities/:id` → `{ ok: true }`

### Outbox (messages)
- `GET /api/messages?status=draft,queued&channel=email&lead_id=&q=&page=1&limit=50` → `{ items: Message[], total }`
- `POST /api/messages` `{ lead_id, channel, to_addr?, subject?, body, status?: "draft"|"queued", template_id?, step?, provider? }` → `201 { message }`
- `PATCH /api/messages/:id` `{ subject?, body?, to_addr?, status?, scheduled_at? }` → `{ message }`
- `DELETE /api/messages/:id` → `{ ok: true }`
- `POST /api/messages/:id/send` → email: sends now with SMTP (ignores the auto-send switch, it is a manual action). Other channels: marks as sent by hand and logs a `dm` activity. → `{ message, lead }`
- `POST /api/messages/approve` `{ ids?: number[], all?: bool }` → drafts become `queued` → `{ affected }`
- `POST /api/messages/cancel` `{ ids?: number[], all_queued?: bool }` → `{ affected }`
- `GET /api/outbox/status` → `{ auto_send, require_approval, sent_today, daily_limit, in_window, window: {start, end, days, timezone}, next_send_at, queued, drafts, failed, smtp_configured, imap_configured, imap_last_check, imap_error }`
- `POST /api/outbox/toggle` `{ auto_send: bool }` → status object (same as above)
- `POST /api/outbox/check-replies` → runs the IMAP check now → `{ checked, new_replies }`
- `GET /api/inbox?page=1&limit=50` → replies received: `{ items: [Activity & { lead_name, lead_status, classification? }], total }`

### Stats
- `GET /api/stats/overview?days=30` →
```jsonc
{
  "totals": { "leads", "no_website", "outdated", "contacted", "replied", "interested", "won", "lost", "dnc", "pipeline_value", "won_value", "mrr", "sent_total", "replies_total" },
  "reply_rate": 0.18,                    // replies / contacted leads
  "funnel": [{ "status": "new", "count": 120 }],   // cumulative: leads that reached at least this stage (lost excluded)
  "by_status": [{ "key", "count", "value" }],
  "by_source": [{ "key", "count" }], "by_website_status": [{ "key", "count" }],
  "by_category": [{ "key", "count" }], "by_city": [{ "key", "count" }],
  "timeline": [{ "date": "2026-10-01", "sent": 4, "replies": 1, "leads": 12 }],   // last `days` days, every day present
  "channels": [{ "channel": "email", "sent": 40, "replies": 7, "rate": 0.175 }],
  "templates": [{ "id", "name", "sent", "replies", "rate" }],
  "recent": [Activity & { "lead_name" }],     // last 15
  "upcoming": [{ "id", "name", "status", "next_action_at" }],   // follow-up reminders, next 10
  "hot": [Lead]                                // top 8 open leads by score with any contact channel
}
```

### Templates
- `GET /api/templates` → `Template[]`; `POST /api/templates` → `201 { template }`; `PATCH /api/templates/:id` → `{ template }`; `DELETE /api/templates/:id` → `{ ok }`

### Settings & system
- `GET /api/settings` → settings object, secrets masked as `"••••abcd"`, plus `meta.secretsSet`. Sections: `profile, ai, search, google, smtp, imap, outreach, pricing` (see `server/settings.js` for every field), plus optional `brief` (the customer brief texts, defaults in `DEFAULT_BRIEF` in `shared/constants.js`).
- `PUT /api/settings` partial object (deep merge; masked secrets keep the stored value) → the masked settings.
- `POST /api/settings/test-smtp` `{ to? }` → `{ ok, error? }` (sends a test mail to `to` or to yourself)
- `POST /api/settings/test-imap` → `{ ok, mailbox?, messages?, error? }`
- `GET /api/system` → `{ version, node, data_dir }`
- `GET /api/jobs?limit=30` → `Job[]` (no result) ; `GET /api/jobs/:id` → `Job` ; `POST /api/jobs/:id/cancel` → `{ ok }`
- `DELETE /api/jobs/:id` → `{ ok }` (409 while running) ; `POST /api/jobs/clear` → `{ affected }` (deletes all finished jobs)
- `POST /api/jobs/:id/remove-results` `{ keys: string[] }` → `{ ok, removed, remaining }` (removes finder candidates by `key` from the saved result)

### Server-Sent Events: `GET /api/events`
| event | data |
|---|---|
| `job` | Job without `result` (on start, progress, finish), or `{ id, action: "deleted" }` / `{ action: "cleared" }` |
| `lead` | `{ id, action: "created"\|"updated"\|"deleted", lead? }` |
| `leads` | `{ action: "imported"\|"bulk", count }` (refetch lists) |
| `message` | `{ id, lead_id, status }` |
| `reply` | `{ lead_id, lead_name, from, subject, classification? }` |
| `outbox` | the outbox status object |
| `toast` | `{ text, level: "info"\|"success"\|"warn"\|"error" }` |

## Intelligence endpoints (agent "intel", file `server/routes/intel.js`)

- `GET /api/ai/providers` → `[{ key, label, kind: "cli"|"api", enabled, available, ready, detail, free: bool, web: bool, model }]` (`ready` false = installed but not usable yet, e.g. Gemini CLI before the Google login)
  keys: `claude` (Claude Code CLI), `gemini_cli` (Gemini CLI, free with Google login), `opencode` (opencode CLI, e.g. DeepSeek through riverai), `gemini_api` (Google AI Studio key, free tier), `openai_compat` (any OpenAI-compatible API: OpenRouter free models, Groq, DeepSeek API…), `ollama` (local).
- `POST /api/ai/test` `{ provider }` → `{ ok, text?, ms, model?, error? }`
- `POST /api/ai/models` `{ provider }` → `{ models: string[] }` (API providers only; CLIs return the configured one)
- `POST /api/pitch/generate` `{ lead_id, channel, template_id?, provider?, instructions?, language?, mode?: "ai"|"template" }` → `{ subject, body, provider, model, ms }`
- `POST /api/pitch/bulk` `{ lead_ids, channel, template_id?, provider?, mode?: "ai"|"template", queue?: bool, instructions? }` → `{ job_id }`. Creates one Message per lead (`draft`, or `queued` when `queue` is true). Skips do-not-contact leads and leads without an address for the channel (email needs `lead.email`).
- `POST /api/finder/gemi-test` → `{ ok, total?, newest?, error? }` (tests the ΓΕΜΗ key from Settings)
- `POST /api/finder/geocode` `{ q }` → `{ lat, lon, display_name, bbox: [south, west, north, east] }`
- `POST /api/finder/search` → `{ job_id }`. Body:
  ```jsonc
  { "source": "osm" | "google" | "social" | "ai" | "gemi" | "directory",
    "area": "Θεσσαλονίκη",           // place name (geocoded), or
    "lat": 40.6, "lon": 22.9,        // centre (optional, wins over area)
    "radius_km": 3,
    "categories": ["bakery", "cafe"], // CATEGORIES keys
    "keyword": "",                    // free text (google/social/ai)
    "platforms": ["instagram", "tiktok", "facebook"],   // social only
    "only_no_website": true,
    "days": 90,                        // gemi: founded in the last N days (7..730)
    "include_chains": false,          // default: chains / franchises are removed
    "verify_websites": true,          // default true: search the web / likely domains before a business counts as "no website"
    "limit": 100,
    "provider": "claude" }            // ai only
  ```
  Job result: `{ results: Candidate[], stats: { found, no_website, map_no_website, checked, has_site_found, duplicates } }`.
  With `verify_websites`, each candidate gets `extra.web_check`: `none` (searched, no site), `has_site`, or `failed` (search failed, `website_status: unknown`).
- `POST /api/leads/:id/audit` → `{ lead }` (sync, ≤ 25 s). Sets `audit`, `website_status`, `score`; writes an `audit` activity.
- `POST /api/leads/:id/enrich` `{ ai?: bool, provider? }` → `{ job_id }`. Job result: `{ lead_id, found: [{ field, value, source }], filled: [field] }`. Emits a `lead` event on finish.
- `POST /api/ai/research` `{ prompt, provider? }` → `{ job_id }` free-form research; result `{ text }`.

### Intelligence module exports (used by the core routes and the scheduler)
```js
// server/lib/audit.js
export async function auditLead(leadId, { signal } = {})            // -> Lead (updated)
export async function auditUrl(url, { signal } = {})                // -> Audit
// server/lib/enrich.js
export async function enrichLead(leadId, { ai = false, provider, log = () => {}, signal } = {})  // -> { lead, found, filled }
// server/lib/pitch.js
export async function generatePitch({ lead, channel, template, provider, instructions, language, mode = 'ai' })  // -> { subject, body, provider, model, ms }
export function renderTemplate(text, lead, settings)                // -> string ({{vars}} filled)
export async function classifyReply({ lead, subject, text })        // -> { label: 'interested'|'not_interested'|'question'|'auto_reply'|'unsubscribe'|'other', summary, suggested_status }
// server/lib/ai/index.js
export async function runAI({ task = 'pitch', prompt, system, provider, json = false, web = false, timeoutMs = 120000, signal, onLog })  // -> { text, data?, provider, model, ms }
export async function listProviders()                                // -> provider list (see GET /api/ai/providers)
```

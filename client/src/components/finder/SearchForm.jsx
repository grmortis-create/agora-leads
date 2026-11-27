import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LocateFixed, MapPin, Radar, Loader2, AlertTriangle, Sparkles, X } from 'lucide-react';
import { CATEGORIES, CATEGORY_NEED } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { cn } from '@/lib/cn.js';
import { Card, Field, Input, Select, Switch, Button, ChipSelect, Textarea } from '@/components/ui/index.js';
import { useProviderOptions } from './useProviders.js';

// Sorted by real need of a website (hotels, health, high-value trades first; restaurants and cafés last).
const CATEGORY_OPTIONS = [...CATEGORIES]
  .sort((a, b) => (CATEGORY_NEED[b.key] ?? 3) - (CATEGORY_NEED[a.key] ?? 3))
  .map((c) => ({ value: c.key, label: (CATEGORY_NEED[c.key] ?? 3) <= 1 ? `${c.label} · low need` : c.label }));
const PLATFORM_OPTIONS = [
  { value: 'instagram', label: 'Instagram', color: '#e1306c' },
  { value: 'tiktok', label: 'TikTok', color: '#25f4ee' },
  { value: 'facebook', label: 'Facebook', color: '#1877f2' },
];
const LIMITS = [25, 50, 100, 200, 500].map((n) => ({ value: String(n), label: `${n} results` }));
const DAYS = [30, 60, 90, 180, 365].map((n) => ({ value: String(n), label: n === 365 ? 'Last 12 months' : `Last ${n} days` }));
const HEALTH = ['doctor', 'dentist', 'physio', 'therapy'];
const HEALTH_OPTIONS = CATEGORY_OPTIONS.filter((c) => HEALTH.includes(c.value));

const SOURCE_HINTS = {
  osm: 'Free and unlimited. Businesses mapped on OpenStreetMap. The map data often misses the website, so each result is checked on the web before it counts as "no website".',
  google: 'Uses your Google Places API key. Best coverage, with ratings, reviews and the website field.',
  social: 'Searches Instagram, TikTok and Facebook profiles through web search. Great for shops that only have social media.',
  ai: 'An AI model researches the area on the web and returns businesses with their contacts. Slower, but finds hidden gems.',
  gemi: 'Official Greek business registry (ΓΕΜΗ): companies founded in the last weeks or months, with e-mail and website when they registered one. New businesses need a website the most. Free key needed.',
  directory: 'Doctors, dentists and physiotherapists with a doctoranytime.gr profile. Many have only that profile and no website of their own.',
};

export function SearchForm({ source, form, setForm, onStart, running, starting, googleKeyMissing, gemiKeyMissing }) {
  const [geo, setGeo] = useState(null); // { q, lat, lon, display_name } | { q, error }
  const [geoBusy, setGeoBusy] = useState(false);
  const { options: providerOptions } = useProviderOptions();
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const geocode = async (q = form.area) => {
    const term = String(q || '').trim();
    if (term.length < 2 || geo?.q === term) return geo;
    setGeoBusy(true);
    try {
      const r = await api.post('/finder/geocode', { q: term });
      const g = { q: term, ...r };
      setGeo(g);
      return g;
    } catch (e) {
      const g = { q: term, error: e.message };
      setGeo(g);
      return g;
    } finally {
      setGeoBusy(false);
    }
  };

  const showRadius = source === 'osm' || source === 'google';
  const showKeyword = !['osm', 'gemi'].includes(source);
  const isGemi = source === 'gemi';
  const isDirectory = source === 'directory';
  const geoMatches = geo && !geo.error && geo.q === String(form.area || '').trim();

  const submit = (e) => {
    e.preventDefault();
    const body = {
      source,
      area: form.area,
      categories: form.categories,
      only_no_website: !!form.only_no_website,
      days: Number(form.days) || 90,
      verify_websites: form.verify_websites !== false,
      claude_verify: form.verify_websites !== false && form.claude_verify !== false,
      limit: Number(form.limit) || 100,
    };
    if (geoMatches && geo.lat != null) {
      body.lat = geo.lat;
      body.lon = geo.lon;
    }
    if (showRadius) body.radius_km = Number(form.radius_km) || 3;
    if (showKeyword && form.keyword) body.keyword = form.keyword;
    if (source === 'social') body.platforms = form.platforms?.length ? form.platforms : ['instagram', 'tiktok', 'facebook'];
    if (source === 'ai' && form.provider) body.provider = form.provider;
    if (source === 'ai' && form.instructions) body.instructions = form.instructions;
    if (isDirectory) body.categories = (form.categories || []).filter((c) => HEALTH.includes(c));
    onStart(body);
  };

  const canStart = isGemi ? !gemiKeyMissing : String(form.area || '').trim().length > 1 || (source !== 'osm' && String(form.keyword || '').trim().length > 1);

  return (
    <Card as="form" onSubmit={submit} className="p-5">
      <p className="mb-5 flex items-start gap-2 text-[13px] leading-relaxed text-fg-muted">
        <Sparkles size={15} className="mt-0.5 shrink-0 text-accent" />
        {SOURCE_HINTS[source]}
      </p>

      {isGemi && gemiKeyMissing && (
        <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[13px] text-amber-700 dark:text-amber-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            No ΓΕΜΗ key yet. Register for free at{' '}
            <a href="https://opendata.businessportal.gr/register" target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
              opendata.businessportal.gr
            </a>
            , then{' '}
            <Link to="/settings?section=gemi" className="font-medium underline underline-offset-2">
              add the key in Settings
            </Link>
            .
          </span>
        </div>
      )}

      {source === 'google' && googleKeyMissing && (
        <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[13px] text-amber-700 dark:text-amber-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            No Google Places API key yet.{' '}
            <Link to="/settings?section=google" className="font-medium underline underline-offset-2">
              Add it in Settings
            </Link>{' '}
            (Google gives a free monthly usage credit), or use the free OpenStreetMap tab.
          </span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
        <Field
          label="Area"
          hint={
            geoBusy ? (
              <span className="flex items-center gap-1.5">
                <Loader2 size={12} className="animate-spin" /> Locating…
              </span>
            ) : geo?.error && geo.q === String(form.area || '').trim() ? (
              <span className="text-danger">{geo.error}</span>
            ) : geoMatches ? (
              <span className="flex min-w-0 items-center gap-1.5" title={geo.display_name}>
                <MapPin size={12} className="shrink-0 text-emerald-500" />
                <span className="truncate">{geo.display_name}</span>
                <span className="num shrink-0 text-fg-subtle">
                  {Number(geo.lat).toFixed(4)}, {Number(geo.lon).toFixed(4)}
                </span>
              </span>
            ) : (
              'City, neighbourhood or street, in Greek or English (e.g. Καλαμαριά, Θεσσαλονίκη).'
            )
          }
        >
          <Input
            icon={MapPin}
            value={form.area || ''}
            onChange={(e) => set('area')(e.target.value)}
            onBlur={() => geocode()}
            placeholder={isGemi ? 'Θεσσαλονίκη (empty = all of Greece)' : 'Θεσσαλονίκη'}
            suffix={
              <button
                type="button"
                onClick={() => geocode()}
                className="rounded-md p-1 text-fg-subtle hover:bg-surface-3 hover:text-fg"
                title="Preview location"
                aria-label="Preview location"
              >
                <LocateFixed size={15} />
              </button>
            }
          />
        </Field>

        {showRadius ? (
          <Field
            label="Radius"
            right={<span className="num text-[13px] font-semibold text-fg">{Number(form.radius_km || 3).toLocaleString('en-US')} km</span>}
            hint="Search around the centre of the area."
          >
            <input
              type="range"
              min={0.5}
              max={25}
              step={0.5}
              value={form.radius_km || 3}
              onChange={(e) => set('radius_km')(Number(e.target.value))}
              className="mt-2.5 h-1.5 w-full cursor-pointer accent-[var(--accent)]"
              aria-label="Radius in km"
            />
          </Field>
        ) : isGemi ? (
          <Field label="Founded" hint="Newest first. New businesses rarely have a website yet.">
            <Select value={String(form.days || 90)} onChange={(e) => set('days')(Number(e.target.value))} options={DAYS} />
          </Field>
        ) : (
          <Field label="Keyword" hint={source === 'social' ? 'e.g. «χειροποίητα», «nails», «γλυκά»' : isDirectory ? 'Optional: one specialty, e.g. «δερματολόγος». Empty = all of the chosen kinds.' : 'Optional: extra words for the AI research.'}>
            <Input value={form.keyword || ''} onChange={(e) => set('keyword')(e.target.value)} placeholder={source === 'social' ? 'χειροποίητα κεριά' : 'family business, local products…'} />
          </Field>
        )}

        <Field label="Limit">
          <Select value={String(form.limit || 100)} onChange={(e) => set('limit')(Number(e.target.value))} options={LIMITS} />
        </Field>
      </div>

      {showRadius && showKeyword && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Keyword" hint="Optional free text added to the Google search (e.g. «βιολογικά», «brunch»).">
            <Input value={form.keyword || ''} onChange={(e) => set('keyword')(e.target.value)} placeholder="Optional" />
          </Field>
        </div>
      )}

      {(source === 'social' || source === 'ai') && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {source === 'social' && (
            <Field label="Platforms">
              <ChipSelect options={PLATFORM_OPTIONS} value={form.platforms || []} onChange={set('platforms')} />
            </Field>
          )}
          {source === 'ai' && (
            <>
              <Field label="AI provider" hint="Research works best with a provider that can browse the web (Claude, Gemini).">
                <Select value={form.provider || ''} onChange={(e) => set('provider')(e.target.value)} options={providerOptions} />
              </Field>
              <Field label="Extra instructions" hint="Optional. Written to the AI as part of the brief.">
                <Textarea rows={2} className="min-h-9" value={form.instructions || ''} onChange={(e) => set('instructions')(e.target.value)} placeholder="Only shops in the city centre, skip chains…" />
              </Field>
            </>
          )}
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg">
            Categories{' '}
            <span className="font-normal text-fg-subtle">
              {form.categories?.length ? `· ${form.categories.length} selected` : '· none selected = the trades that need a website the most'}
            </span>
          </span>
          {form.categories?.length > 0 && (
            <button type="button" onClick={() => set('categories')([])} className="inline-flex items-center gap-1 text-xs text-fg-subtle hover:text-fg">
              <X size={12} /> Clear
            </button>
          )}
        </div>
        <ChipSelect size="sm" options={isDirectory ? HEALTH_OPTIONS : CATEGORY_OPTIONS} value={form.categories || []} onChange={set('categories')} />
        {!isDirectory && (
          <p className="mt-2 text-xs text-fg-subtle">
            Sorted by real need. Hotels, health and high-value trades gain the most from their own site. Restaurants, cafés and bars usually sell through efood / Wolt and Google.
          </p>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div className="flex max-w-3xl flex-1 flex-wrap gap-x-8 gap-y-4">
          <Switch
            checked={!!form.only_no_website}
            onChange={set('only_no_website')}
            label="Only businesses without a website"
            description="Skip results that have a website. Turn off to also find old / dead sites to audit."
            className="min-w-64 flex-1"
          />
          <Switch
            checked={form.verify_websites !== false}
            onChange={set('verify_websites')}
            label="Check the web for a website first"
            description="Map data often misses the website. Each business is searched on the web (about 5 s per 4 businesses)."
            className="min-w-64 flex-1"
          />
          <Switch
            checked={form.verify_websites !== false && form.claude_verify !== false}
            onChange={set('claude_verify')}
            disabled={form.verify_websites === false}
            label="Check each one with Claude"
            description="Claude reads the evidence: is this contact really theirs, and do they really need a site? Slower (about 10 s for each business). A contact without proof never goes on a lead."
            className="min-w-64 flex-1"
          />
        </div>
        <Button type="submit" variant="primary" size="lg" icon={running ? Loader2 : Radar} loading={starting} disabled={!canStart || running} className={cn(running && '[&>svg]:animate-spin')}>
          {running ? 'Searching…' : 'Start search'}
        </Button>
      </div>
    </Card>
  );
}

export default SearchForm;

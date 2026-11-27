import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Papa from 'papaparse';
import { toast } from 'sonner';
import { FileSpreadsheet, UploadCloud, Download, X, Wand2 } from 'lucide-react';
import { CATEGORIES } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { cn } from '@/lib/cn.js';
import { fmtNum, pluralize } from '@/lib/format.js';
import { cleanHandle } from '@/lib/links.js';
import { useEvents } from '@/lib/events.jsx';
import { Card, CardHeader, Select, Button, Checkbox, Badge } from '@/components/ui/index.js';

const norm = (s = '') =>
  String(s)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export const CSV_FIELDS = [
  { key: 'name', label: 'Name', required: true, words: ['name', 'business', 'business name', 'company', 'title', 'ονομα', 'επωνυμια', 'επιχειρηση', 'εταιρεια', 'κατασταμα', 'τιτλος'] },
  { key: 'phone', label: 'Phone', words: ['phone', 'telephone', 'tel', 'mobile', 'cell', 'τηλεφωνο', 'τηλ', 'κινητο', 'σταθερο'] },
  { key: 'email', label: 'Email', words: ['email', 'e mail', 'mail', 'ηλεκτρονικο ταχυδρομειο'] },
  { key: 'website', label: 'Website', words: ['website', 'web', 'site', 'url', 'homepage', 'ιστοσελιδα', 'ιστοτοπος', 'σελιδα'] },
  { key: 'instagram', label: 'Instagram', words: ['instagram', 'ig', 'insta'] },
  { key: 'facebook', label: 'Facebook', words: ['facebook', 'fb'] },
  { key: 'tiktok', label: 'TikTok', words: ['tiktok', 'tik tok'] },
  { key: 'city', label: 'City', words: ['city', 'town', 'πολη', 'δημος'] },
  { key: 'area', label: 'Area', words: ['area', 'neighbourhood', 'neighborhood', 'district', 'περιοχη', 'συνοικια'] },
  { key: 'address', label: 'Address', words: ['address', 'street', 'διευθυνση', 'οδος'] },
  { key: 'postcode', label: 'Postcode', words: ['postcode', 'zip', 'postal code', 'τκ', 'ταχυδρομικος κωδικας'] },
  { key: 'category', label: 'Category', words: ['category', 'type', 'kind', 'κατηγορια', 'ειδος', 'δραστηριοτητα'] },
  { key: 'contact_person', label: 'Contact person', words: ['contact', 'contact person', 'owner', 'υπευθυνος', 'επαφη', 'ιδιοκτητης'] },
  { key: 'notes', label: 'Notes', words: ['notes', 'note', 'comments', 'σημειωσεις', 'σχολια'] },
];

/** Guess a mapping target field -> header. Exact word match wins, then "contains". */
export function autoMap(headers) {
  const used = new Set();
  const map = {};
  const nh = headers.map((h) => ({ h, n: norm(h) }));
  for (const f of CSV_FIELDS) {
    const words = f.words.map(norm);
    let hit = nh.find((x) => !used.has(x.h) && words.includes(x.n));
    if (!hit) hit = nh.find((x) => !used.has(x.h) && words.some((w) => w.length > 2 && (x.n.startsWith(w) || x.n.split(' ').includes(w))));
    if (hit) {
      map[f.key] = hit.h;
      used.add(hit.h);
    }
  }
  return map;
}

const CAT_INDEX = CATEGORIES.flatMap((c) => [c.key, c.label, c.en, ...(c.el || [])].map((w) => [norm(w), c.key]));
function mapCategory(v) {
  const n = norm(v);
  if (!n) return '';
  const exact = CAT_INDEX.find(([w]) => w === n);
  if (exact) return exact[1];
  const part = CAT_INDEX.find(([w]) => w.length > 3 && (n.includes(w) || w.includes(n)));
  return part ? part[1] : String(v).trim();
}

function toCandidate(row, map) {
  const get = (k) => (map[k] ? String(row[map[k]] ?? '').trim() : '');
  const c = { source: 'csv' };
  for (const f of CSV_FIELDS) {
    const v = get(f.key);
    if (v) c[f.key] = v;
  }
  if (c.instagram) c.instagram = cleanHandle(c.instagram);
  if (c.tiktok) c.tiktok = cleanHandle(c.tiktok);
  if (c.category) c.category = mapCategory(c.category);
  if (c.email) c.email = c.email.toLowerCase();
  c.website_status = c.website ? 'unknown' : c.instagram || c.facebook || c.tiktok ? 'social_only' : 'none';
  return c;
}

export function CsvImport() {
  const navigate = useNavigate();
  const { publish } = useEvents();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [map, setMap] = useState({});
  const [drag, setDrag] = useState(false);
  const [audit, setAudit] = useState(true);
  const [enrich, setEnrich] = useState(false);
  const [busy, setBusy] = useState(false);

  const parse = (f) => {
    if (!f) return;
    setFile(f);
    Papa.parse(f, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => String(h || '').replace(/^﻿/, '').trim(),
      complete: (res) => {
        const hs = (res.meta.fields || []).filter(Boolean);
        setHeaders(hs);
        setRows(res.data || []);
        setMap(autoMap(hs));
        if (!hs.length) toast.error('No columns found. Is the first row a header row?');
        else toast.success(`Read ${pluralize(res.data.length, 'row')} · ${Object.keys(autoMap(hs)).length} columns matched`);
      },
      error: (err) => toast.error(`Could not read the file: ${err.message}`),
    });
  };

  const candidates = useMemo(() => rows.map((r) => toCandidate(r, map)).filter((c) => c.name), [rows, map]);
  const reset = () => {
    setFile(null);
    setRows([]);
    setHeaders([]);
    setMap({});
    if (inputRef.current) inputRef.current.value = '';
  };

  const doImport = async () => {
    if (!candidates.length) return;
    setBusy(true);
    try {
      const r = await api.post('/leads/import', { leads: candidates, audit, enrich });
      publish('leads', { action: 'imported', count: r?.created ?? candidates.length, local: true });
      toast.success(`Imported ${pluralize(r?.created ?? 0, 'lead')}`, {
        description: [r?.duplicates ? `${r.duplicates} duplicates skipped` : null, r?.suppressed ? `${r.suppressed} suppressed` : null].filter(Boolean).join(' · ') || undefined,
        duration: 9000,
        action: { label: 'View leads', onClick: () => navigate('/leads?source=csv&sort=-created_at') },
      });
      reset();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <Card className="p-5">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            parse(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors',
            drag ? 'border-accent bg-accent-soft' : 'border-border-strong hover:border-accent/50 hover:bg-surface-2/50',
          )}
        >
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface-2 text-fg-muted">
            <UploadCloud size={22} strokeWidth={1.75} />
          </span>
          <div>
            <div className="text-[15px] font-semibold text-fg">Drop a CSV file here, or click to choose</div>
            <p className="mt-1 max-w-md text-[13px] text-fg-muted">
              Greek or English headers are matched automatically (όνομα / επωνυμία, τηλέφωνο, email, ιστοσελίδα, instagram, facebook, πόλη, διεύθυνση, κατηγορία). Export from Excel as «CSV UTF-8».
            </p>
          </div>
          <input ref={inputRef} type="file" accept=".csv,text/csv,.txt" className="hidden" onChange={(e) => parse(e.target.files?.[0])} />
        </label>
      </Card>
    );
  }

  const preview = candidates.slice(0, 8);
  const mappedFields = CSV_FIELDS.filter((f) => map[f.key]);

  return (
    <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
      <Card>
        <CardHeader
          icon={FileSpreadsheet}
          title={file.name}
          subtitle={`${fmtNum(rows.length)} rows · ${headers.length} columns`}
          actions={
            <Button size="icon-sm" variant="ghost" onClick={reset} aria-label="Remove file">
              <X size={15} />
            </Button>
          }
        />
        <div className="px-5 pb-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[13px] font-medium">Column mapping</span>
            <button type="button" onClick={() => setMap(autoMap(headers))} className="inline-flex items-center gap-1 text-xs text-fg-subtle hover:text-fg">
              <Wand2 size={12} /> Auto-map
            </button>
          </div>
          <div className="space-y-2">
            {CSV_FIELDS.map((f) => (
              <div key={f.key} className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-2">
                <span className="text-[13px] text-fg-muted">
                  {f.label}
                  {f.required && <span className="text-danger"> *</span>}
                </span>
                <Select
                  size="sm"
                  value={map[f.key] || ''}
                  onChange={(e) => setMap((m) => ({ ...m, [f.key]: e.target.value || undefined }))}
                  placeholder="— not imported —"
                  options={headers.map((h) => ({ value: h, label: h }))}
                />
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="flex min-w-0 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
          <div>
            <h3 className="text-[14px] font-semibold">Preview</h3>
            <p className="mt-0.5 text-xs text-fg-subtle">
              <span className="num">{fmtNum(candidates.length)}</span> rows with a name will be imported
              {rows.length - candidates.length > 0 && <> · <span className="num">{rows.length - candidates.length}</span> without a name are skipped</>}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-4">
            <Checkbox checked={audit} onChange={setAudit} label="Audit websites" />
            <Checkbox checked={enrich} onChange={setEnrich} label="Find contacts" />
            <Button variant="primary" size="sm" icon={Download} loading={busy} disabled={!map.name || !candidates.length} onClick={doImport}>
              Import {fmtNum(candidates.length)} leads
            </Button>
          </div>
        </div>
        {!map.name ? (
          <div className="px-5 py-10 text-center text-sm text-fg-muted">Choose which column holds the business name to continue.</div>
        ) : (
          <div className="overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-[13px]">
              <thead className="bg-surface">
                <tr className="text-left text-[11.5px] uppercase tracking-wide text-fg-subtle">
                  {mappedFields.map((f) => (
                    <th key={f.key} className="whitespace-nowrap border-b border-border px-3 py-2.5 font-medium first:pl-5">
                      {f.label}
                    </th>
                  ))}
                  <th className="border-b border-border px-3 py-2.5 pr-5 font-medium">Website status</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((c, i) => (
                  <tr key={i} className="hover:bg-surface-2/50">
                    {mappedFields.map((f) => (
                      <td key={f.key} className="max-w-[200px] truncate border-b border-border px-3 py-2.5 text-fg-muted first:pl-5 first:font-medium first:text-fg" title={c[f.key] || ''}>
                        {c[f.key] || <span className="text-fg-subtle">—</span>}
                      </td>
                    ))}
                    <td className="border-b border-border px-3 py-2.5 pr-5">
                      <Badge size="sm" tone={c.website_status === 'unknown' ? 'neutral' : 'success'}>
                        {c.website_status === 'unknown' ? 'Check later' : c.website_status === 'social_only' ? 'Social only' : 'No website'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {candidates.length > preview.length && (
              <div className="px-5 py-3 text-xs text-fg-subtle">…and {fmtNum(candidates.length - preview.length)} more rows</div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

export default CsvImport;

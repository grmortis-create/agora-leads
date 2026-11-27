import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Radar, Map as MapIcon, Sparkles, FileSpreadsheet, UserPlus, Square, ChevronDown, ChevronUp, ScanSearch, X, Building2, Stethoscope } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useApi, useLocalStorage } from '@/lib/hooks.js';
import { useJob } from '@/lib/status.jsx';
import { pluralize } from '@/lib/format.js';
import { PageHeader, Tabs, Button, Card, EmptyState } from '@/components/ui/index.js';
import { InstagramIcon, GoogleIcon } from '@/components/ui/BrandIcons.jsx';
import { JobCard, JobLogView } from '@/components/JobLog.jsx';
import { SearchForm } from '@/components/finder/SearchForm.jsx';
import { ResultsTable } from '@/components/finder/ResultsTable.jsx';
import { CsvImport } from '@/components/finder/CsvImport.jsx';
import { ManualForm } from '@/components/finder/ManualForm.jsx';

const TABS = [
  { key: 'gemi', label: 'New businesses (ΓΕΜΗ)', icon: Building2 },
  { key: 'osm', label: 'Map · OpenStreetMap (free)', icon: MapIcon },
  { key: 'google', label: 'Google Maps', icon: GoogleIcon },
  { key: 'social', label: 'Instagram / TikTok / Facebook', icon: InstagramIcon },
  { key: 'directory', label: 'Doctors', icon: Stethoscope },
  { key: 'ai', label: 'AI research', icon: Sparkles },
  { key: 'csv', label: 'Import CSV', icon: FileSpreadsheet },
  { key: 'manual', label: 'Add manually', icon: UserPlus },
];
const SEARCH_SOURCES = ['osm', 'google', 'social', 'ai', 'gemi', 'directory'];

const DEFAULT_FORM = {
  area: '',
  radius_km: 3,
  categories: [],
  keyword: '',
  platforms: ['instagram', 'tiktok', 'facebook'],
  only_no_website: true,
  verify_websites: true,
  limit: 100,
  days: 90,
  provider: '',
  instructions: '',
};

export default function Finder() {
  const [sp, setSp] = useSearchParams();
  const source = TABS.some((t) => t.key === sp.get('source')) ? sp.get('source') : 'osm';
  const setSource = (k) =>
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set('source', k);
        return n;
      },
      { replace: true },
    );

  const [form, setForm] = useLocalStorage('agora.finder.form', DEFAULT_FORM);
  const mergedForm = { ...DEFAULT_FORM, ...(form || {}) };
  const [jobId, setJobId] = useLocalStorage('agora.finder.job', null);
  const [candidates, setCandidates] = useState([]);
  const [stats, setStats] = useState(null);
  const [starting, setStarting] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const startedHere = useRef(null);

  const settings = useApi(source === 'google' || source === 'gemi' ? '/settings' : null, [source]);
  const googleKeyMissing = settings.data ? !settings.data?.meta?.secretsSet?.['google.places_api_key'] && !settings.data?.google?.places_api_key : false;
  const gemiKeyMissing = settings.data ? !settings.data?.meta?.secretsSet?.['gemi.api_key'] : false;

  const { job, running } = useJob(jobId, {
    onDone: (full) => {
      const res = full?.result || {};
      const list = Array.isArray(res.results) ? res.results : [];
      setCandidates(list);
      setStats(res.stats || null);
      if (startedHere.current === full?.id) {
        startedHere.current = null;
        if (full.status === 'done') {
          toast.success(`Search finished · ${pluralize(res.stats?.found ?? list.length, 'business', 'businesses')}`, {
            description: res.stats ? `${res.stats.no_website ?? 0} without website · ${res.stats.duplicates ?? 0} already leads` : undefined,
          });
        } else if (full.status === 'error') toast.error(full.error || 'Search failed');
      }
    },
  });

  const start = async (body) => {
    setStarting(true);
    try {
      const r = await api.post('/finder/search', body);
      if (!r?.job_id) throw new Error('The server did not return a job id');
      startedHere.current = r.job_id;
      setCandidates([]);
      setStats(null);
      setShowLog(true);
      setJobId(r.job_id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStarting(false);
    }
  };

  const cancel = async () => {
    if (!jobId) return;
    try {
      await api.post(`/jobs/${jobId}/cancel`);
      toast('Search cancelled');
    } catch (e) {
      toast.error(e.message);
    }
  };

  // Hide the last search from this page (the job stays in Jobs until deleted there).
  const clearResults = () => {
    setJobId(null);
    setCandidates([]);
    setStats(null);
    setShowLog(false);
  };

  const isSearch = SEARCH_SOURCES.includes(source);

  return (
    <div>
      <PageHeader icon={Radar} title="Finder" description="Find Greek small businesses with no website, a dead one, or an old one." />
      <div className="mb-6 overflow-x-auto">
        <Tabs tabs={TABS} value={source} onChange={setSource} className="min-w-max" />
      </div>

      {isSearch && (
        <div className="space-y-5">
          <SearchForm
            source={source}
            form={mergedForm}
            setForm={(fn) => setForm((f) => (typeof fn === 'function' ? fn({ ...DEFAULT_FORM, ...(f || {}) }) : fn))}
            onStart={start}
            running={running}
            starting={starting}
            googleKeyMissing={googleKeyMissing}
            gemiKeyMissing={gemiKeyMissing}
          />

          {job &&
            (running ? (
              <JobCard
                job={job}
                actions={
                  <Button size="xs" variant="ghost" icon={Square} onClick={cancel}>
                    Cancel
                  </Button>
                }
              />
            ) : (
              <Card className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-3 text-[13px]">
                  <span className="font-medium text-fg">{job.title || 'Last search'}</span>
                  <span className={job.status === 'error' ? 'text-danger' : 'text-fg-subtle'}>
                    {job.status === 'error' ? job.error || 'Failed' : job.status === 'cancelled' ? 'Cancelled' : 'Finished'}
                  </span>
                  <Button size="xs" variant="ghost" className="ml-auto" iconRight={showLog ? ChevronUp : ChevronDown} onClick={() => setShowLog((s) => !s)}>
                    {showLog ? 'Hide log' : 'Show log'}
                  </Button>
                  <Button size="xs" variant="ghost" icon={X} onClick={clearResults} title="Remove these results from the page">
                    Clear results
                  </Button>
                </div>
                {showLog && <JobLogView log={job.log} className="mt-3" maxHeight={240} />}
              </Card>
            ))}

          {candidates.length > 0 || (job && !running && job.status === 'done') ? (
            <ResultsTable key={jobId} jobId={jobId} candidates={candidates} setCandidates={setCandidates} stats={stats} onClear={clearResults} />
          ) : !job ? (
            <Card>
              <EmptyState
                icon={ScanSearch}
                title="Results appear here"
                description="Pick an area and a few categories, then start a search. You can review every business before importing it as a lead."
              />
            </Card>
          ) : null}
        </div>
      )}

      {source === 'csv' && <CsvImport />}
      {source === 'manual' && <ManualForm />}
    </div>
  );
}

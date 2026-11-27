// AI providers: one card per provider + default/research/classify selection.
import { useState } from 'react';
import { Bot, Terminal, Cloud, Server, FlaskConical, ListRestart, CheckCircle2, XCircle, Globe, Sparkles, RefreshCw, Route } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useApi } from '@/lib/hooks.js';
import { cn } from '@/lib/cn.js';
import { Button, Field, Input, Select, Switch, Badge, Skeleton } from '@/components/ui/index.js';
import { SectionCard, Grid, TextField, SecretField, SwitchRow, ExtLink } from './form.jsx';

export const PROVIDERS = [
  { key: 'claude', label: 'Claude Code CLI', kind: 'cli', icon: Terminal },
  { key: 'gemini_cli', label: 'Gemini CLI', kind: 'cli', icon: Terminal },
  { key: 'opencode', label: 'opencode CLI', kind: 'cli', icon: Terminal },
  { key: 'gemini_api', label: 'Google AI Studio (Gemini API)', kind: 'api', icon: Cloud },
  { key: 'openai_compat', label: 'OpenAI-compatible API', kind: 'api', icon: Cloud },
  { key: 'ollama', label: 'Ollama (local)', kind: 'api', icon: Server },
];

const HELP = {
  claude: <>Uses your local <b className="text-fg">Claude Code</b> CLI. It is already logged in on this computer, nothing else to do. Model: sonnet / opus / haiku.</>,
  gemini_cli: (
    <>
      Free with a Google account: run <code className="rounded bg-surface-3 px-1 font-mono text-[11.5px]">gemini</code> once in a terminal and choose
      <b className="text-fg"> “Login with Google”</b>. Leave the model empty for the default.
    </>
  ),
  opencode: (
    <>
      DeepSeek through <b className="text-fg">opencode</b> uses your <code className="rounded bg-surface-3 px-1 font-mono text-[11.5px]">riverai</code> provider. Model format:
      <code className="ml-1 rounded bg-surface-3 px-1 font-mono text-[11.5px]">provider/model</code>.
    </>
  ),
  gemini_api: (
    <>
      Free tier key from Google AI Studio: <ExtLink href="https://aistudio.google.com/apikey">aistudio.google.com/apikey</ExtLink>. Supports web search grounding.
    </>
  ),
  openai_compat: (
    <>
      Any OpenAI-compatible endpoint (OpenRouter, Groq, DeepSeek API…). OpenRouter free models need a free key: <ExtLink href="https://openrouter.ai/keys">openrouter.ai/keys</ExtLink>{' '}
      — then press “Load models” and pick one ending in <code className="rounded bg-surface-3 px-1 font-mono text-[11.5px]">:free</code>.
    </>
  ),
  ollama: <>Runs models locally with <ExtLink href="https://ollama.com">Ollama</ExtLink>. Start Ollama, pull a model (e.g. <code className="rounded bg-surface-3 px-1 font-mono text-[11.5px]">ollama pull llama3.1</code>) and press “Load models”.</>,
};

function ProviderCard({ meta, cfg = {}, status, set, secretIsSet, dirty }) {
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState(null);
  const [models, setModels] = useState(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState(null);
  const k = meta.key;
  const p = (field, v) => set(`${k}.${field}`, v);

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const r = await api.post('/ai/test', { provider: k });
      setTest(r);
    } catch (e) {
      setTest({ ok: false, error: e.message });
    } finally {
      setTesting(false);
    }
  };
  const loadModels = async () => {
    setLoadingModels(true);
    setModelsError(null);
    try {
      const r = await api.post('/ai/models', { provider: k });
      setModels(r?.models || []);
    } catch (e) {
      setModelsError(e.message);
    } finally {
      setLoadingModels(false);
    }
  };

  const available = status?.available;
  const enabled = !!cfg.enabled;
  const listId = `models-${k}`;

  return (
    <div className={cn('rounded-xl border bg-surface transition-colors', enabled ? 'border-border-strong' : 'border-border opacity-[0.92]')}>
      <div className="flex items-start justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn('mt-px grid h-9 w-9 shrink-0 place-items-center rounded-lg border', enabled ? 'border-accent/30 bg-accent-soft text-accent' : 'border-border bg-surface-2 text-fg-subtle')}>
            <meta.icon size={16} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[14px] font-semibold text-fg">{status?.label || meta.label}</span>
              <Badge size="sm" tone="neutral">
                {meta.kind === 'cli' ? 'CLI' : 'API'}
              </Badge>
              {status?.free && (
                <Badge size="sm" tone="success">
                  Free
                </Badge>
              )}
              {status?.web && (
                <Badge size="sm" tone="info" icon={Globe}>
                  Web
                </Badge>
              )}
              {status ? (
                !enabled ? (
                  <Badge size="sm" tone="neutral">
                    Off
                  </Badge>
                ) : available && status.ready === false ? (
                  <Badge size="sm" tone="warning" icon={XCircle}>
                    Needs login
                  </Badge>
                ) : available ? (
                  <Badge size="sm" tone="success" icon={CheckCircle2}>
                    Available
                  </Badge>
                ) : (
                  <Badge size="sm" tone={enabled ? 'warning' : 'neutral'} icon={XCircle}>
                    Not available
                  </Badge>
                )
              ) : null}
            </div>
            {status?.detail && <div className="mt-1 text-xs leading-relaxed text-fg-subtle">{status.detail}</div>}
          </div>
        </div>
        <Switch checked={enabled} onChange={(v) => p('enabled', v)} label={undefined} />
      </div>

      <div className="space-y-4 border-t border-border px-5 py-4">
        <div className="text-[12.5px] leading-relaxed text-fg-muted">{HELP[k]}</div>
        <Grid>
          {k === 'openai_compat' && (
            <>
              <TextField label="Label" value={cfg.label} onChange={(v) => p('label', v)} placeholder="OpenRouter" />
              <TextField label="Base URL" value={cfg.base_url} onChange={(v) => p('base_url', v)} placeholder="https://openrouter.ai/api/v1" />
            </>
          )}
          {k === 'ollama' && <TextField label="Ollama URL" value={cfg.url} onChange={(v) => p('url', v)} placeholder="http://127.0.0.1:11434" />}
          {(k === 'gemini_api' || k === 'openai_compat') && (
            <SecretField label="API key" value={cfg.api_key} onChange={(v) => p('api_key', v)} isSet={secretIsSet(`ai.${k}.api_key`)} />
          )}
          <Field
            label="Model"
            hint={status?.model && status.model !== cfg.model ? `Currently used: ${status.model}` : meta.kind === 'cli' ? 'Leave empty for the CLI default.' : undefined}
          >
            <Input value={cfg.model ?? ''} onChange={(e) => p('model', e.target.value)} list={models?.length ? listId : undefined} placeholder="default" className="font-mono text-[12.5px]" />
            {models?.length > 0 && (
              <datalist id={listId}>
                {models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            )}
          </Field>
          {meta.kind === 'cli' && <TextField label="Path override" hint="Only if the CLI is not on PATH." value={cfg.path} onChange={(v) => p('path', v)} placeholder="auto-detect" />}
        </Grid>

        {models?.length > 0 && (
          <Field label={`Models (${models.length})`}>
            <Select value={models.includes(cfg.model) ? cfg.model : ''} onChange={(e) => p('model', e.target.value)} placeholder="Pick a model…" options={models} />
          </Field>
        )}
        {modelsError && <div className="text-xs text-danger">{modelsError}</div>}

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={FlaskConical} loading={testing} onClick={runTest} disabled={dirty} title={dirty ? 'Save first' : undefined}>
            Test
          </Button>
          {meta.kind === 'api' && (
            <Button size="sm" variant="ghost" icon={ListRestart} loading={loadingModels} onClick={loadModels} disabled={dirty}>
              Load models
            </Button>
          )}
          {dirty && <span className="text-xs text-fg-subtle">Save to test your changes.</span>}
        </div>
        {test && (
          <div
            className={cn(
              'rounded-lg border px-3 py-2 text-[12.5px]',
              test.ok ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' : 'border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400',
            )}
          >
            <div className="flex flex-wrap items-center gap-2 font-medium">
              {test.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              {test.ok ? 'Works' : 'Failed'}
              {test.model && <span className="font-mono text-[11.5px] opacity-80">{test.model}</span>}
              {test.ms != null && <span className="num text-[11.5px] opacity-80">{(test.ms / 1000).toFixed(1)}s</span>}
            </div>
            {(test.text || test.error) && <div className="mt-1 whitespace-pre-wrap break-words opacity-90">{test.ok ? test.text : test.error}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

export function AiSection({ value: v, set, meta, dirty }) {
  const prov = useApi('/ai/providers', [], { initial: [] });
  const statusList = Array.isArray(prov.data) ? prov.data : [];
  const byKey = Object.fromEntries(statusList.map((s) => [s.key, s]));
  const options = PROVIDERS.map((p) => ({
    value: p.key,
    label: `${byKey[p.key]?.label || p.label}${v?.[p.key]?.enabled === false ? ' (disabled)' : byKey[p.key] && !byKey[p.key].available ? ' (not available)' : ''}`,
  }));
  const secretIsSet = (path) => !!meta?.secretsSet?.[path];

  return (
    <div className="space-y-5">
      <SectionCard
        title="Which AI does what"
        description="Pitches use the default provider. Research (finding businesses, contacts) prefers a provider with web access."
        icon={Route}
      >
        <Grid cols={3}>
          <Field label="Default (pitches)">
            <Select value={v.default_provider || ''} onChange={(e) => set('default_provider', e.target.value)} options={options} />
          </Field>
          <Field label="Research">
            <Select value={v.research_provider || ''} onChange={(e) => set('research_provider', e.target.value)} options={options} />
          </Field>
          <Field label="Classify replies">
            <Select value={v.classify_provider || ''} onChange={(e) => set('classify_provider', e.target.value)} options={options} />
          </Field>
        </Grid>
        <SwitchRow
          className="mt-4"
          label="Fallback to another provider"
          description="If the chosen provider fails or times out, try the next available one."
          checked={v.fallback}
          onChange={(x) => set('fallback', x)}
        />
      </SectionCard>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
          <Bot size={15} className="text-fg-muted" /> Providers
          {prov.error && <span className="text-xs font-normal text-fg-subtle">· status unavailable ({prov.error.message})</span>}
        </div>
        <Button size="sm" variant="ghost" icon={RefreshCw} loading={prov.loading && prov.loaded} onClick={() => prov.refetch()}>
          Refresh status
        </Button>
      </div>

      {prov.loading && !prov.loaded ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {PROVIDERS.map((p) => (
            <Skeleton key={p.key} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {PROVIDERS.map((p) => (
            <ProviderCard
              key={p.key}
              meta={p}
              cfg={v?.[p.key]}
              status={byKey[p.key]}
              set={set}
              secretIsSet={secretIsSet}
              dirty={dirty}
            />
          ))}
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
        <Sparkles size={12} /> Tip: “Auto” in the composer uses the default provider and falls back when it fails.
      </p>
    </div>
  );
}

export default AiSection;

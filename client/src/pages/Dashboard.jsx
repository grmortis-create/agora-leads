import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Globe,
  Send,
  MessageSquareReply,
  Flame,
  Trophy,
  Euro,
  Repeat,
  Radar,
  FileSpreadsheet,
  UserPlus,
  BarChart3,
  Table2,
  CalendarClock,
  Activity as ActivityIcon,
  StickyNote,
  ArrowRightLeft,
  Mail,
  PhoneCall,
  ScanSearch,
  Sparkles,
  Receipt,
  Bot,
  CornerDownLeft,
  CircleAlert,
  Plus,
  MapPin,
  Layers,
  Building2,
  FileText,
} from 'lucide-react';
import { useApi } from '@/lib/hooks.js';
import { useEvent } from '@/lib/events.jsx';
import { useLeadDrawer } from '@/lib/drawer.js';
import { useNow } from '@/lib/hooks.js';
import {
  fmtNum,
  fmtPct,
  fmtEur,
  fmtEurCompact,
  timeAgo,
  toDate,
  categoryLabel,
  sourceLabel,
  websiteOf,
  statusOf,
  channelLabel,
} from '@/lib/format.js';
import { leadChannels } from '@/lib/links.js';
import { cn } from '@/lib/cn.js';
import {
  Card,
  CardHeader,
  CardBody,
  Tabs,
  Button,
  PageHeader,
  ErrorState,
  EmptyState,
  Skeleton,
  SkeletonRows,
  Avatar,
  ScoreRing,
  WebsiteBadge,
  ChannelIcon,
  ProgressBar,
} from '@/components/ui/index.js';
import { StatTile, StatTileSkeleton } from '@/components/charts/StatTile.jsx';
import { BarList } from '@/components/charts/BarList.jsx';
import { Funnel } from '@/components/charts/Funnel.jsx';
import { ActivityChart, ActivityTable } from '@/components/charts/ActivityChart.jsx';
import { ChartLegend } from '@/components/charts/ChartTooltip.jsx';

const enc = encodeURIComponent;

/* ------------------------------ helpers ------------------------------ */

const ACTIVITY_META = {
  created: { icon: Plus, label: 'Lead added' },
  note: { icon: StickyNote, label: 'Note' },
  status: { icon: ArrowRightLeft, label: 'Status changed' },
  email: { icon: Mail, label: 'Email' },
  dm: { icon: Send, label: 'DM' },
  call: { icon: PhoneCall, label: 'Call' },
  meeting: { icon: CalendarClock, label: 'Meeting' },
  reply: { icon: CornerDownLeft, label: 'Replied' },
  audit: { icon: ScanSearch, label: 'Website audited' },
  enrich: { icon: Sparkles, label: 'Contacts found' },
  ai: { icon: Bot, label: 'AI' },
  quote: { icon: Receipt, label: 'Quote' },
  followup: { icon: Repeat, label: 'Follow-up' },
  bounce: { icon: CircleAlert, label: 'Bounced' },
};

function activityText(a) {
  const meta = ACTIVITY_META[a.type] || { label: a.type };
  if (a.type === 'email') return a.direction === 'in' ? 'Email received' : 'Email sent';
  if (a.type === 'dm') return `${channelLabel(a.channel)} sent`;
  if (a.type === 'reply') return a.channel ? `Replied on ${channelLabel(a.channel)}` : 'Replied';
  if (a.type === 'status') {
    const to = a.meta?.to || a.meta?.status;
    return to ? `Moved to ${statusOf(to).label}` : a.subject || meta.label;
  }
  return meta.label;
}

function sumKey(rows, k) {
  return (rows || []).reduce((a, r) => a + (Number(r[k]) || 0), 0);
}

/* ------------------------------ sections ------------------------------ */

function WelcomeHero() {
  return (
    <Card className="relative overflow-hidden">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent-gradient opacity-20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-fuchsia-500 opacity-10 blur-3xl" />
      <div className="relative grid gap-8 p-8 lg:grid-cols-[1.2fr_1fr] lg:p-10">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
            <Sparkles size={13} /> Welcome to Agora Leads
          </span>
          <h2 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.03em] text-fg">
            Find local businesses that need a website, <span className="text-gradient">and win them as clients.</span>
          </h2>
          <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-fg-muted">
            Search OpenStreetMap for free, check Google Maps or Instagram, or import your own list. Agora scores every business by how much it
            needs a new site, finds contacts, writes a personal pitch and tracks every reply.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button as={Link} to="/finder" variant="primary" size="lg" icon={Radar}>
              Find businesses (free)
            </Button>
            <Button as={Link} to="/finder?source=csv" size="lg" icon={FileSpreadsheet}>
              Import CSV
            </Button>
            <Button as={Link} to="/finder?source=manual" variant="ghost" size="lg" icon={UserPlus}>
              Add manually
            </Button>
          </div>
        </div>
        <ol className="grid content-center gap-3">
          {[
            ['Find', 'Pick an area and categories. Businesses with no website float to the top.', Radar],
            ['Pitch', 'Generate a Greek message with AI, or use your templates.', Sparkles],
            ['Track', 'See who replied, who is interested and who became a client.', BarChart3],
          ].map(([t, d, I], i) => (
            <li key={t} className="flex gap-3 rounded-xl border border-border bg-surface-2/60 p-3.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface text-fg-muted ring-1 ring-border">
                <I size={16} />
              </span>
              <div>
                <div className="text-[13.5px] font-semibold text-fg">
                  {i + 1}. {t}
                </div>
                <div className="text-[12.5px] leading-relaxed text-fg-muted">{d}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

function KpiRow({ d, days }) {
  const t = d.totals || {};
  const tl = d.timeline || [];
  const newLeads = sumKey(tl, 'leads');
  const sentPeriod = sumKey(tl, 'sent');
  const repliesPeriod = sumKey(tl, 'replies');
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-8">
      <StatTile label="Leads" icon={Users} value={fmtNum(t.leads)} sub={`+${fmtNum(newLeads)} in ${days} days`} spark={tl.map((r) => r.leads)} to="/leads" />
      <StatTile
        label="No website"
        icon={Globe}
        value={fmtNum(t.no_website)}
        sub={`+${fmtNum(t.outdated)} outdated`}
        to={`/leads?website_status=${enc('none,social_only,dead')}`}
      />
      <StatTile label="Contacted" icon={Send} value={fmtNum(t.contacted)} sub={`${fmtNum(sentPeriod)} messages in ${days}d`} spark={tl.map((r) => r.sent)} to="/outbox" />
      <StatTile
        label="Reply rate"
        icon={MessageSquareReply}
        value={fmtPct(d.reply_rate, d.reply_rate != null && d.reply_rate < 0.1 ? 1 : 0)}
        sub={`${fmtNum(t.replied)} replied · ${fmtNum(repliesPeriod)} in ${days}d`}
        spark={tl.map((r) => r.replies)}
        to="/inbox"
      />
      <StatTile label="Interested" icon={Flame} value={fmtNum(t.interested)} sub="want to hear more" to="/leads?status=interested" />
      <StatTile label="Clients" icon={Trophy} value={fmtNum(t.won)} sub={`${fmtEur(t.won_value)} won`} to="/leads?status=won" />
      <StatTile label="Pipeline" icon={Euro} value={fmtEurCompact(t.pipeline_value)} sub="open deal value" to="/pipeline" accent />
      <StatTile label="Monthly" icon={Repeat} value={`${fmtEur(t.mrr)}`} sub="maintenance / month" to="/leads?status=won" />
    </div>
  );
}

function ActivityCard({ d, days }) {
  const [view, setView] = useState('chart');
  const tl = d.timeline || [];
  const sent = sumKey(tl, 'sent');
  const replies = sumKey(tl, 'replies');
  const rate = sent ? replies / sent : null;
  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Sent vs replies"
        subtitle={`Messages per day, last ${days} days`}
        icon={ActivityIcon}
        actions={
          <Tabs
            variant="segment"
            size="sm"
            value={view}
            onChange={setView}
            tabs={[
              { key: 'chart', label: 'Chart', icon: BarChart3 },
              { key: 'table', label: 'Table', icon: Table2 },
            ]}
          />
        }
      />
      <CardBody className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ChartLegend
            items={[
              { label: 'Sent', color: 'var(--chart-1)', kind: 'rect', value: fmtNum(sent) },
              { label: 'Replies', color: 'var(--chart-2)', kind: 'line', value: fmtNum(replies) },
            ]}
          />
          <span className="text-xs text-fg-subtle">
            {rate != null ? (
              <>
                <span className="num font-medium text-fg">{fmtPct(rate, rate < 0.1 ? 1 : 0)}</span> replies per message
              </>
            ) : (
              'No messages sent yet'
            )}
          </span>
        </div>
        <div className="min-h-[236px] flex-1">{view === 'chart' ? <ActivityChart data={tl} height="100%" /> : <ActivityTable data={tl} />}</div>
      </CardBody>
    </Card>
  );
}

function BreakdownCard({ title, subtitle, icon, items, empty, total }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} icon={icon} />
      <CardBody className="pt-0">
        <BarList items={items} empty={empty} showShare total={total} />
      </CardBody>
    </Card>
  );
}

function RateCell({ rate }) {
  const r = Number(rate) || 0;
  return (
    <div className="flex items-center justify-end gap-2">
      <ProgressBar value={r * 100} max={100} color="var(--chart-1)" height={5} className="w-16" />
      <span className="num w-11 text-right font-medium text-fg">{fmtPct(r, r > 0 && r < 0.1 ? 1 : 0)}</span>
    </div>
  );
}

function PerfTable({ rows, nameCell, empty }) {
  if (!rows?.length) return <div className="py-8 text-center text-[13px] text-fg-subtle">{empty}</div>;
  return (
    <table className="w-full text-[13px]">
      <thead>
        <tr className="text-left text-xs text-fg-subtle">
          <th className="pb-2 font-medium">Name</th>
          <th className="pb-2 text-right font-medium">Sent</th>
          <th className="pb-2 text-right font-medium">Replies</th>
          <th className="pb-2 text-right font-medium">Reply rate</th>
        </tr>
      </thead>
      <tbody className="num">
        {rows.map((r, i) => (
          <tr key={r.id ?? r.channel ?? i} className="border-t border-border">
            <td className="max-w-0 py-2 pr-3">{nameCell(r)}</td>
            <td className="py-2 text-right text-fg-muted">{fmtNum(r.sent)}</td>
            <td className="py-2 text-right text-fg-muted">{fmtNum(r.replies)}</td>
            <td className="py-2 pl-3">
              <RateCell rate={r.rate} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HotLeads({ items, openLead }) {
  if (!items?.length)
    return (
      <EmptyState
        compact
        icon={Flame}
        title="No hot leads yet"
        description="Leads with a high opportunity score and a way to contact them show up here."
        action={
          <Button as={Link} to="/finder" size="sm" variant="primary" icon={Radar}>
            Find businesses
          </Button>
        }
      />
    );
  return (
    <ul className="-mx-2 flex flex-col">
      {items.map((l) => (
        <li key={l.id}>
          <button
            onClick={() => openLead(l.id)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2"
          >
            <Avatar name={l.name} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-medium text-fg">{l.name}</div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-fg-subtle">
                <span className="truncate">{[categoryLabel(l.category), l.city].filter(Boolean).join(' · ')}</span>
              </div>
            </div>
            <div className="hidden items-center gap-1 text-fg-subtle sm:flex">
              {leadChannels(l)
                .filter((c) => c !== 'viber')
                .slice(0, 4)
                .map((c) => (
                  <ChannelIcon key={c} channel={c} size={13} />
                ))}
            </div>
            <WebsiteBadge status={l.website_status} size="sm" className="hidden md:inline-flex" />
            <ScoreRing value={l.score} size={34} stroke={3} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Upcoming({ items, openLead, now }) {
  if (!items?.length)
    return <EmptyState compact icon={CalendarClock} title="No follow-ups planned" description="Set a next follow-up date on a lead and it appears here." />;
  return (
    <ul className="-mx-2 flex flex-col">
      {items.map((u) => {
        const d = toDate(u.next_action_at);
        const overdue = d && d.getTime() < now;
        const today = d && d.toDateString() === new Date(now).toDateString();
        return (
          <li key={u.id}>
            <button onClick={() => openLead(u.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2">
              <div
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-lg border text-center leading-none',
                  overdue && !today ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400' : today ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' : 'border-border bg-surface-2 text-fg-muted',
                )}
              >
                <div>
                  <div className="num text-[13px] font-semibold">{d ? d.getDate() : '—'}</div>
                  <div className="text-[9px] font-medium uppercase">{d ? d.toLocaleDateString('en-GB', { month: 'short' }) : ''}</div>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-fg">{u.name}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-subtle">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusOf(u.status).color }} />
                  {statusOf(u.status).label} · {overdue && !today ? `overdue ${timeAgo(d, now).replace(' ago', '')}` : today ? 'today' : timeAgo(d, now)}
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function RecentFeed({ items, openLead, now }) {
  if (!items?.length) return <EmptyState compact icon={ActivityIcon} title="No activity yet" description="Messages, replies, notes and status changes appear here." />;
  return (
    <ol className="relative flex flex-col">
      {items.map((a, i) => {
        const meta = ACTIVITY_META[a.type] || { icon: ActivityIcon };
        const I = meta.icon;
        const isIn = a.direction === 'in';
        return (
          <li key={a.id ?? i} className="relative flex gap-3 pb-3 last:pb-0">
            {i < items.length - 1 && <span className="absolute left-[13px] top-7 bottom-0 w-px bg-border" />}
            <span
              className={cn(
                'relative z-10 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-full border',
                isIn ? 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300' : 'border-border bg-surface-2 text-fg-muted',
              )}
            >
              <I size={13} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex items-baseline gap-2">
                <button onClick={() => a.lead_id && openLead(a.lead_id)} className="min-w-0 truncate text-[13px] font-medium text-fg hover:underline">
                  {a.lead_name || 'Lead'}
                </button>
                <span className="ml-auto shrink-0 text-[11px] text-fg-subtle">{timeAgo(a.created_at, now)}</span>
              </div>
              <div className="truncate text-xs text-fg-muted">
                {activityText(a)}
                {(a.subject || a.body) && a.type !== 'status' ? <span className="text-fg-subtle"> · {a.subject || a.body}</span> : null}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-8">
        {Array.from({ length: 8 }).map((_, i) => (
          <StatTileSkeleton key={i} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="p-5 xl:col-span-5">
          <Skeleton className="mb-5 h-4 w-32" />
          <div className="space-y-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-6" style={{ width: `${100 - i * 11}%` }} />
            ))}
          </div>
        </Card>
        <Card className="p-5 xl:col-span-7">
          <Skeleton className="mb-5 h-4 w-40" />
          <Skeleton className="h-[236px]" />
        </Card>
      </div>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="mb-4 h-4 w-28" />
            <SkeletonRows rows={4} />
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ page ------------------------------ */

export default function Dashboard() {
  const [days, setDays] = useState(30);
  const { data, error, loading, loaded, refetch } = useApi(`/stats/overview?days=${days}`, [days]);
  const { openLead } = useLeadDrawer();
  const now = useNow(60000);

  // Live: refresh softly when something changes.
  const t = useRef(null);
  useEvent(['lead', 'leads', 'message', 'reply'], () => {
    clearTimeout(t.current);
    t.current = setTimeout(() => refetch(), 1500);
  });

  const d = data || {};
  const empty = loaded && data && !(d.totals?.leads > 0);

  const breakdowns = useMemo(() => {
    if (!data) return null;
    return {
      website: (d.by_website_status || [])
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count)
        .map((r) => ({ key: r.key, label: websiteOf(r.key).label, value: r.count, to: `/leads?website_status=${enc(r.key)}` })),
      source: (d.by_source || [])
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count)
        .map((r) => ({ key: r.key, label: sourceLabel(r.key), value: r.count, to: `/leads?source=${enc(r.key)}` })),
      category: (d.by_category || [])
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8)
        .map((r) => ({ key: r.key, label: categoryLabel(r.key), value: r.count, to: `/leads?category=${enc(r.key)}` })),
      city: (d.by_city || [])
        .filter((r) => r.count > 0 && r.key)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8)
        .map((r) => ({ key: r.key, label: r.key, value: r.count, to: `/leads?city=${enc(r.key)}` })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <div>
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard"
        description="Who you found, who you contacted, who answered and who became a client."
        actions={
          <>
            <Tabs
              variant="segment"
              value={String(days)}
              onChange={(k) => setDays(Number(k))}
              tabs={[
                { key: '30', label: 'Last 30 days' },
                { key: '90', label: 'Last 90 days' },
              ]}
            />
            <Button as={Link} to="/finder" variant="primary" icon={Radar}>
              New search
            </Button>
          </>
        }
      />

      {error && !data ? (
        <Card>
          <ErrorState
            compact={false}
            error={error}
            onRetry={() => refetch({ silent: false })}
            title="Dashboard data is not available"
          />
        </Card>
      ) : !data && loading ? (
        <DashboardSkeleton />
      ) : empty ? (
        <WelcomeHero />
      ) : (
        <div className={cn('space-y-4 transition-opacity duration-200', loading && 'opacity-60')}>
          <KpiRow d={d} days={days} />

          <div className="grid gap-4 xl:grid-cols-12">
            <Card className="xl:col-span-5">
              <CardHeader
                title="Pipeline funnel"
                subtitle="Leads that reached at least each stage"
                icon={Layers}
                actions={
                  <Button as={Link} to="/pipeline" size="xs" variant="ghost">
                    Open pipeline
                  </Button>
                }
              />
              <CardBody className="pt-1">
                <Funnel funnel={d.funnel} />
                {d.totals?.lost > 0 && (
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-fg-subtle">
                    <Link to="/leads?status=lost" className="flex items-center gap-1.5 hover:text-fg">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: statusOf('lost').color }} />
                      Rejected
                    </Link>
                    <span className="num font-medium text-fg-muted">{fmtNum(d.totals.lost)}</span>
                  </div>
                )}
              </CardBody>
            </Card>
            <div className="xl:col-span-7">
              <ActivityCard d={d} days={days} />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            <BreakdownCard title="Website status" subtitle="How much they need a site" icon={Globe} items={breakdowns?.website || []} total={d.totals?.leads} empty="No leads yet" />
            <BreakdownCard title="By source" subtitle="Where leads came from" icon={Radar} items={breakdowns?.source || []} total={d.totals?.leads} empty="No leads yet" />
            <BreakdownCard title="Top categories" subtitle="Business types" icon={Building2} items={breakdowns?.category || []} total={d.totals?.leads} empty="No categories yet" />
            <BreakdownCard title="Top cities" subtitle="Where they are" icon={MapPin} items={breakdowns?.city || []} total={d.totals?.leads} empty="No cities yet" />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="Channel performance" subtitle="Replies per message sent, by channel" icon={Send} />
              <CardBody className="pt-0">
                <PerfTable
                  rows={(d.channels || []).filter((c) => c.sent > 0 || c.replies > 0)}
                  empty="Send your first messages to compare channels."
                  nameCell={(r) => (
                    <span className="flex items-center gap-2 truncate text-fg">
                      <ChannelIcon channel={r.channel} size={14} className="shrink-0 text-fg-muted" />
                      {channelLabel(r.channel)}
                    </span>
                  )}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader
                title="Template performance"
                subtitle="Which messages get answers"
                icon={FileText}
                actions={
                  <Button as={Link} to="/templates" size="xs" variant="ghost">
                    Templates
                  </Button>
                }
              />
              <CardBody className="pt-0">
                <PerfTable
                  rows={(d.templates || []).filter((c) => c.sent > 0)}
                  empty="No template has been used yet."
                  nameCell={(r) => (
                    <Link to="/templates" className="block truncate text-fg hover:underline" title={r.name}>
                      {r.name || `Template #${r.id}`}
                    </Link>
                  )}
                />
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-12">
            <Card className="xl:col-span-5">
              <CardHeader
                title="Hot leads"
                subtitle="Highest opportunity, reachable now"
                icon={Flame}
                actions={
                  <Button as={Link} to="/leads?sort=-score" size="xs" variant="ghost">
                    All leads
                  </Button>
                }
              />
              <CardBody className="pt-0">
                <HotLeads items={d.hot} openLead={openLead} />
              </CardBody>
            </Card>
            <Card className="xl:col-span-3">
              <CardHeader title="Upcoming follow-ups" subtitle="Reminders you set" icon={CalendarClock} />
              <CardBody className="pt-0">
                <Upcoming items={d.upcoming} openLead={openLead} now={now} />
              </CardBody>
            </Card>
            <Card className="xl:col-span-4">
              <CardHeader title="Recent activity" subtitle="Latest across all leads" icon={ActivityIcon} />
              <CardBody className="max-h-[440px] overflow-y-auto pt-1">
                <RecentFeed items={d.recent} openLead={openLead} now={now} />
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

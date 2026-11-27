import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Map as MapIcon, Radar, RefreshCw, ArrowUpRight, Layers } from 'lucide-react';
import { STATUSES, WEBSITE_STATUSES } from '@shared/constants.js';
import { useApi } from '@/lib/hooks.js';
import { useLeadsChanged } from '@/lib/events.jsx';
import { useLeadDrawer } from '@/lib/drawer.js';
import { categoryLabel, statusOf, websiteOf, fmtNum } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { Button, Tabs, PageHeader, ErrorState, EmptyState, Spinner, StatusPill, WebsiteBadge, scoreColor } from '@/components/ui/index.js';

const GREECE = [38.6, 23.4];

function FitBounds({ points }) {
  const map = useMap();
  const key = points.length ? `${points.length}:${points[0].id}:${points[points.length - 1].id}` : '';
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lon], 14);
      return;
    }
    const lats = points.map((p) => p.lat);
    const lons = points.map((p) => p.lon);
    map.fitBounds(
      [
        [Math.min(...lats), Math.min(...lons)],
        [Math.max(...lats), Math.max(...lons)],
      ],
      { padding: [48, 48], maxZoom: 15 },
    );
    // Only refit when the set changes, not on every refetch of the same data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export default function MapPage() {
  const { data, error, loading, refetch } = useApi('/leads/map');
  const [colorBy, setColorBy] = useState('status');
  const [hidden, setHidden] = useState(() => new Set());
  const { openLead } = useLeadDrawer();
  useLeadsChanged(() => refetch(), 1000);

  const all = useMemo(
    () => (Array.isArray(data) ? data : data?.items || []).filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)) && (p.lat || p.lon)).map((p) => ({ ...p, lat: Number(p.lat), lon: Number(p.lon) })),
    [data],
  );
  const keyOf = (p) => (colorBy === 'status' ? p.status : p.website_status || 'unknown');
  const legend = colorBy === 'status' ? STATUSES : WEBSITE_STATUSES;
  const colorOf = (p) => (colorBy === 'status' ? statusOf(p.status).color : websiteOf(p.website_status).color);

  const counts = useMemo(() => {
    const c = {};
    for (const p of all) {
      const k = colorBy === 'status' ? p.status : p.website_status || 'unknown';
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [all, colorBy]);

  const points = all.filter((p) => !hidden.has(keyOf(p)));

  const toggle = (k) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div className="flex h-[calc(100vh-3.5rem-3rem)] min-h-[520px] flex-col">
      <PageHeader
        icon={MapIcon}
        title="Map"
        description={data ? `${fmtNum(points.length)} of ${fmtNum(all.length)} leads with a location` : 'Where your leads are'}
        className="mb-4"
        actions={
          <>
            <Tabs
              variant="segment"
              value={colorBy}
              onChange={(v) => {
                setColorBy(v);
                setHidden(new Set());
              }}
              tabs={[
                { key: 'status', label: 'By status' },
                { key: 'website', label: 'By website' },
              ]}
            />
            <Button size="icon" variant="ghost" icon={RefreshCw} onClick={() => refetch()} aria-label="Refresh" />
          </>
        }
      />
      <div className="card relative isolate min-h-0 flex-1 overflow-hidden">
        <MapContainer center={GREECE} zoom={7} minZoom={5} scrollWheelZoom className="h-full w-full" style={{ height: '100%', width: '100%' }} preferCanvas>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            maxZoom={19}
          />
          <FitBounds points={all} />
          {points.map((p) => {
            const c = colorOf(p);
            return (
              <CircleMarker
                key={`${p.id}-${colorBy}`}
                center={[p.lat, p.lon]}
                radius={7}
                pathOptions={{ color: 'rgba(255,255,255,0.85)', weight: 1.5, fillColor: c, fillOpacity: 0.92 }}
              >
                <Popup>
                  <div className="w-56">
                    <div className="text-[13.5px] font-semibold leading-snug text-fg">{p.name}</div>
                    <div className="mt-0.5 text-xs text-fg-subtle">{categoryLabel(p.category)}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusPill status={p.status} size="sm" />
                      <WebsiteBadge status={p.website_status} size="sm" />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: scoreColor(p.score || 0) }} />
                        Score <b className="num text-fg">{Math.round(p.score || 0)}</b>
                      </span>
                      <Button size="xs" variant="primary" iconRight={ArrowUpRight} onClick={() => openLead(p.id)}>
                        Open
                      </Button>
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>

        {/* Legend */}
        <div className="absolute bottom-4 left-4 z-[500] w-56 rounded-xl border border-border bg-elevated/95 p-3 shadow-[var(--shadow-pop)] backdrop-blur">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">
            <Layers size={12} />
            {colorBy === 'status' ? 'Pipeline status' : 'Website status'}
          </div>
          <div className="flex flex-col gap-0.5">
            {legend.map((s) => {
              const off = hidden.has(s.key);
              const n = counts[s.key] || 0;
              return (
                <button
                  key={s.key}
                  onClick={() => toggle(s.key)}
                  className={cn('flex items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12.5px] hover:bg-surface-2', off && 'opacity-40')}
                  aria-pressed={!off}
                  title={off ? 'Show' : 'Hide'}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/70 dark:ring-white/40" style={{ backgroundColor: s.color }} />
                  <span className="flex-1 truncate text-fg">{s.label}</span>
                  <span className="num text-[11.5px] text-fg-subtle">{n}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[10.5px] text-fg-subtle">Click a row to hide or show it.</p>
        </div>

        {loading && !data && (
          <div className="absolute inset-0 z-[600] grid place-items-center bg-surface/40">
            <Spinner size={22} />
          </div>
        )}
        {error && !data && (
          <div className="absolute inset-0 z-[600] grid place-items-center bg-surface/80 backdrop-blur-sm">
            <ErrorState error={error} onRetry={() => refetch()} title="Could not load map data" />
          </div>
        )}
        {data && all.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[600] grid place-items-center">
            <div className="pointer-events-auto rounded-2xl border border-border bg-elevated/95 shadow-[var(--shadow-pop)] backdrop-blur">
              <EmptyState
                compact
                icon={MapIcon}
                title="No leads with a location yet"
                description="Leads found on OpenStreetMap or Google Maps come with coordinates and appear here."
                action={
                  <Button as={Link} to="/finder" size="sm" variant="primary" icon={Radar}>
                    Search an area
                  </Button>
                }
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { X, Ban, MoreHorizontal, Trash2, Link2, ShieldCheck, ExternalLink } from 'lucide-react';
import { STATUSES } from '@shared/constants.js';
import { cn } from '@/lib/cn.js';
import { categoryLabel, leadPlace, statusOf, timeAgo } from '@/lib/format.js';
import { copyText, mapsLink } from '@/lib/links.js';
import { ScoreRing, WebsiteBadge, SourceBadge, Badge, Popover, MenuItem, MenuSeparator, Tooltip } from '@/components/ui/index.js';
import { StatusMenu } from './StatusMenu.jsx';
import { InlineText } from './Section.jsx';

const QUICK = ['replied', 'interested', 'negotiating', 'won', 'lost'];
const QUICK_LABEL = { replied: 'Replied', interested: 'Interested', negotiating: 'In talks', won: 'Client', lost: 'Rejected' };

export function LeadHeader({ lead, onPatch, onClose, onToggleDnc, onDelete, busyStatus }) {
  const place = leadPlace(lead);
  return (
    <div className="px-5 pb-3 pt-4">
      <div className="flex items-start gap-3.5">
        <ScoreRing value={lead.score ?? 0} size={52} stroke={4.5} />
        <div className="min-w-0 flex-1">
          <div className="-ml-1.5 flex items-center">
            <InlineText
              value={lead.name}
              onSave={(v) => (v ? onPatch({ name: v }) : Promise.reject(new Error('Name is required')))}
              className="text-[18px] font-semibold tracking-[-0.02em] [&>span]:truncate"
              inputClassName="!h-8 !text-[16px] font-semibold"
              placeholder="Business name"
            />
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-fg-muted">
            <span>{categoryLabel(lead.category)}</span>
            {place && (
              <>
                <span className="text-fg-subtle">·</span>
                {mapsLink(lead) ? (
                  <a href={mapsLink(lead)} target="_blank" rel="noreferrer" className="hover:text-fg hover:underline underline-offset-2">
                    {place}
                  </a>
                ) : (
                  <span>{place}</span>
                )}
              </>
            )}
            {lead.created_at && (
              <>
                <span className="text-fg-subtle">·</span>
                <span className="text-fg-subtle">added {timeAgo(lead.created_at)}</span>
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <StatusMenu value={lead.status} onChange={(s) => onPatch({ status: s })} size="sm" disabled={busyStatus} />
            <WebsiteBadge status={lead.website_status} size="sm" />
            {lead.source && <SourceBadge source={lead.source} size="sm" />}
            {(lead.tags || []).slice(0, 3).map((t) => (
              <Badge key={t} tone="violet" size="sm">
                #{t}
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Popover
            align="end"
            width={220}
            trigger={({ toggle }) => (
              <button onClick={toggle} className="grid h-8 w-8 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label="More">
                <MoreHorizontal size={17} />
              </button>
            )}
          >
            {({ close }) => (
              <>
                <MenuItem
                  icon={Link2}
                  onClick={() => {
                    close();
                    copyText(`${window.location.origin}/leads?lead=${lead.id}`, 'Link copied');
                  }}
                >
                  Copy link to this lead
                </MenuItem>
                {mapsLink(lead) && (
                  <MenuItem
                    icon={ExternalLink}
                    onClick={() => {
                      close();
                      window.open(mapsLink(lead), '_blank', 'noreferrer');
                    }}
                  >
                    Open in Google Maps
                  </MenuItem>
                )}
                <MenuSeparator />
                <MenuItem
                  icon={lead.do_not_contact ? ShieldCheck : Ban}
                  onClick={() => {
                    close();
                    onToggleDnc();
                  }}
                >
                  {lead.do_not_contact ? 'Allow contact again' : 'Do not contact'}
                </MenuItem>
                <MenuItem
                  icon={Trash2}
                  danger
                  onClick={() => {
                    close();
                    onDelete();
                  }}
                >
                  Delete lead
                </MenuItem>
              </>
            )}
          </Popover>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        {QUICK.map((k) => {
          const s = statusOf(k);
          const active = lead.status === k;
          return (
            <button
              key={k}
              type="button"
              disabled={busyStatus}
              onClick={() => !active && onPatch({ status: k })}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors duration-150 disabled:opacity-50',
                active ? 'text-fg' : 'border-border bg-surface-2/60 text-fg-muted hover:border-border-strong hover:text-fg',
              )}
              style={
                active
                  ? {
                      backgroundColor: `color-mix(in srgb, ${s.color} 16%, transparent)`,
                      borderColor: `color-mix(in srgb, ${s.color} 40%, transparent)`,
                    }
                  : undefined
              }
              title={s.hint}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
              {QUICK_LABEL[k] || STATUSES.find((x) => x.key === k)?.label}
            </button>
          );
        })}
        <Tooltip content={lead.do_not_contact ? 'This lead will never be contacted' : 'Stop all outreach to this lead'}>
          <button
            type="button"
            onClick={onToggleDnc}
            className={cn(
              'ml-auto inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors duration-150',
              lead.do_not_contact
                ? 'border-red-500/40 bg-red-500/12 text-red-600 dark:text-red-400'
                : 'border-border bg-surface-2/60 text-fg-muted hover:border-red-500/35 hover:text-red-500',
            )}
          >
            <Ban size={13} />
            {lead.do_not_contact ? 'Do not contact · on' : 'Do not contact'}
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

export default LeadHeader;

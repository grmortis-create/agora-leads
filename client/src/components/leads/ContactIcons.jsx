import { Phone, Mail, Globe } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { InstagramIcon, FacebookIcon, TikTokIcon } from '@/components/ui/BrandIcons.jsx';

const SLOTS = [
  { key: 'phone', icon: Phone, label: 'Phone' },
  { key: 'email', icon: Mail, label: 'Email' },
  { key: 'instagram', icon: InstagramIcon, label: 'Instagram', fmt: (v) => `@${String(v).replace(/^@/, '')}` },
  { key: 'facebook', icon: FacebookIcon, label: 'Facebook' },
  { key: 'tiktok', icon: TikTokIcon, label: 'TikTok', fmt: (v) => `@${String(v).replace(/^@/, '')}` },
];

/** Fixed row of contact-channel icons: present ones are lit, missing ones are faint. */
export function ContactIcons({ item, website = false, className, size = 14 }) {
  const slots = website ? [...SLOTS, { key: 'website', icon: Globe, label: 'Website' }] : SLOTS;
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      {slots.map((s) => {
        const v = item?.[s.key];
        const Icon = s.icon;
        return (
          <span
            key={s.key}
            title={v ? `${s.label}: ${s.fmt ? s.fmt(v) : v}` : `No ${s.label.toLowerCase()}`}
            className={cn('grid h-5 w-5 place-items-center rounded-md', v ? 'bg-surface-2 text-fg-muted' : 'text-fg-subtle/35')}
          >
            <Icon size={size - 2} />
          </span>
        );
      })}
    </div>
  );
}

export default ContactIcons;

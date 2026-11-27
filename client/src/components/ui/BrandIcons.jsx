// Brand glyphs drawn in the lucide style (lucide-react ships no brand icons).
import { Mail, Phone, Globe, Map as MapIcon, Sparkles, PenLine, FileSpreadsheet, MapPin, MessageSquare, Users } from 'lucide-react';

function Svg({ size = 16, className, children, strokeWidth = 2, ...rest }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const InstagramIcon = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
  </Svg>
);
export const FacebookIcon = (p) => (
  <Svg {...p}>
    <path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H7v3.5h2V21h3.5v-7.5h2.6L16 10h-3.5V7.2c0-.6.4-1 1-1H16V3z" />
  </Svg>
);
export const TikTokIcon = (p) => (
  <Svg {...p}>
    <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
    <path d="M14 3c.4 2.7 2.3 4.6 5 5" />
  </Svg>
);
export const WhatsAppIcon = (p) => (
  <Svg {...p}>
    <path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z" />
    <path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .9a5 5 0 0 1-2.8-2.8l.9-1-1-2z" strokeWidth="1.5" />
  </Svg>
);
export const ViberIcon = (p) => (
  <Svg {...p}>
    <path d="M12 3c5 0 8 2.3 8 7.5S17 18 12 18l-3.5 3v-3.4C5.6 16.6 4 14.2 4 10.5 4 5.3 7 3 12 3z" />
    <path d="M9.5 8c0 2.8 2.2 5 5 5l.8-1.2-1.6-.8-.7.6a3.6 3.6 0 0 1-2-2l.6-.7L10.8 8z" strokeWidth="1.4" />
  </Svg>
);
export const OsmIcon = (p) => <MapIcon {...p} />;
export const GoogleIcon = (p) => (
  <Svg {...p}>
    <path d="M20.5 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h4.8a4.3 4.3 0 0 1-1.8 2.7" />
    <path d="M15 16.6A6 6 0 1 1 16.2 7.8" />
  </Svg>
);

const CHANNEL_ICONS = {
  email: Mail,
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  tiktok: TikTokIcon,
  whatsapp: WhatsAppIcon,
  viber: ViberIcon,
  phone: Phone,
  sms: MessageSquare,
  in_person: Users,
  website: Globe,
};
export function ChannelIcon({ channel, size = 15, className, ...rest }) {
  const I = CHANNEL_ICONS[channel] || MessageSquare;
  return <I size={size} className={className} {...rest} />;
}

const SOURCE_ICONS = {
  osm: MapPin,
  google: GoogleIcon,
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
  facebook: FacebookIcon,
  ai: Sparkles,
  manual: PenLine,
  csv: FileSpreadsheet,
};
export function SourceIcon({ source, size = 14, className }) {
  const I = SOURCE_ICONS[source] || Globe;
  return <I size={size} className={className} />;
}

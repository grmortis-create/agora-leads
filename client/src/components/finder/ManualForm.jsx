import { useState } from 'react';
import { toast } from 'sonner';
import { UserPlus, Building2, Phone, Mail, Globe, MapPin } from 'lucide-react';
import { CATEGORIES } from '@shared/constants.js';
import { cleanHandle } from '@/lib/links.js';
import { useLeadActions } from '@/lib/leads.js';
import { useLeadDrawer } from '@/lib/drawer.js';
import { Card, Field, Input, Select, Textarea, Button, InstagramIcon, FacebookIcon, TikTokIcon } from '@/components/ui/index.js';

const EMPTY = { name: '', category: '', categoryOther: '', city: '', area: '', address: '', phone: '', email: '', website: '', instagram: '', facebook: '', tiktok: '', contact_person: '', notes: '' };
const CAT_OPTIONS = [...CATEGORIES.map((c) => ({ value: c.key, label: c.label })), { value: '__other', label: 'Other (type it)…' }];

export function ManualForm() {
  const { create } = useLeadActions();
  const { openLead } = useLeadDrawer();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return toast.error('A name is required');
    const body = { source: 'manual' };
    for (const [k, v] of Object.entries(f)) {
      if (k === 'categoryOther' || k === 'category') continue;
      if (String(v).trim()) body[k] = String(v).trim();
    }
    const cat = f.category === '__other' ? f.categoryOther.trim() : f.category;
    if (cat) body.category = cat;
    if (body.instagram) body.instagram = cleanHandle(body.instagram);
    if (body.tiktok) body.tiktok = cleanHandle(body.tiktok);
    body.website_status = body.website ? 'unknown' : body.instagram || body.facebook || body.tiktok ? 'social_only' : 'none';
    setBusy(true);
    try {
      const lead = await create(body);
      toast.success(`Added ${lead?.name || body.name}`);
      setF(EMPTY);
      if (lead?.id) openLead(lead.id);
    } catch (err) {
      const existing = err?.data?.existing_id;
      if (err?.status === 409 && existing) {
        toast.error(err.message || 'This business is already a lead', {
          action: { label: 'Open existing', onClick: () => openLead(existing) },
          duration: 10000,
        });
      } else toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="form" onSubmit={submit} className="max-w-4xl p-6">
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
        <Field label="Business name *" className="md:col-span-2">
          <Input icon={Building2} value={f.name} onChange={set('name')} placeholder="Ζαχαροπλαστείο Η Γλυκιά" autoFocus />
        </Field>
        <Field label="Category">
          <Select value={f.category} onChange={set('category')} placeholder="Choose a category" options={CAT_OPTIONS} />
        </Field>
        {f.category === '__other' ? (
          <Field label="Category (free text)">
            <Input value={f.categoryOther} onChange={set('categoryOther')} placeholder="e.g. Κεραμικά, Ραφείο" />
          </Field>
        ) : (
          <Field label="Contact person" hint="Who we talk with.">
            <Input value={f.contact_person} onChange={set('contact_person')} placeholder="Μαρία" />
          </Field>
        )}
        <Field label="City">
          <Input icon={MapPin} value={f.city} onChange={set('city')} placeholder="Θεσσαλονίκη" />
        </Field>
        <Field label="Area">
          <Input value={f.area} onChange={set('area')} placeholder="Καλαμαριά" />
        </Field>
        <Field label="Address" className="md:col-span-2">
          <Input value={f.address} onChange={set('address')} placeholder="Κομνηνών 12" />
        </Field>
      </div>

      <div className="mb-3 mt-7 text-[12px] font-semibold uppercase tracking-wide text-fg-subtle">Contacts</div>
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
        <Field label="Phone">
          <Input icon={Phone} value={f.phone} onChange={set('phone')} placeholder="2310 123456 / 69…" inputMode="tel" />
        </Field>
        <Field label="Email">
          <Input icon={Mail} type="email" value={f.email} onChange={set('email')} placeholder="info@…" />
        </Field>
        <Field label="Website" hint="Leave empty if they have none (that is the opportunity).">
          <Input icon={Globe} value={f.website} onChange={set('website')} placeholder="https://…" />
        </Field>
        <Field label="Instagram" hint="Handle or profile URL.">
          <Input icon={InstagramIcon} value={f.instagram} onChange={set('instagram')} placeholder="glykia_thess" />
        </Field>
        <Field label="Facebook" hint="Page URL.">
          <Input icon={FacebookIcon} value={f.facebook} onChange={set('facebook')} placeholder="https://facebook.com/…" />
        </Field>
        <Field label="TikTok">
          <Input icon={TikTokIcon} value={f.tiktok} onChange={set('tiktok')} placeholder="handle" />
        </Field>
        <Field label="Notes" className="md:col-span-2">
          <Textarea rows={3} value={f.notes} onChange={set('notes')} placeholder="How you found them, what they sell, anything useful for the pitch…" />
        </Field>
      </div>

      <div className="mt-6 flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button variant="ghost" onClick={() => setF(EMPTY)}>
          Clear
        </Button>
        <Button type="submit" variant="primary" icon={UserPlus} loading={busy}>
          Add lead
        </Button>
      </div>
    </Card>
  );
}

export default ManualForm;

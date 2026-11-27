// Reply classification helpers. The server may put it on the row (`classification`)
// as an object or a string, or inside `meta.classification`.
import { ThumbsUp, ThumbsDown, HelpCircle, Bot, BellOff, MessageSquare } from 'lucide-react';

export const CLASSES = {
  interested: { label: 'Interested', color: '#f59e0b', icon: ThumbsUp },
  question: { label: 'Question', color: '#0ea5e9', icon: HelpCircle },
  not_interested: { label: 'Not interested', color: '#ef4444', icon: ThumbsDown },
  auto_reply: { label: 'Auto-reply', color: '#94a3b8', icon: Bot },
  unsubscribe: { label: 'Unsubscribe', color: '#e11d48', icon: BellOff },
  other: { label: 'Other', color: '#64748b', icon: MessageSquare },
};

const parse = (v) => {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

export function getMeta(a) {
  const m = parse(a?.meta);
  return m && typeof m === 'object' ? m : {};
}

/** -> { label, summary, suggested_status } | null */
export function getClassification(a) {
  let c = parse(a?.classification) ?? getMeta(a).classification;
  c = parse(c);
  if (!c) return null;
  if (typeof c === 'string') return { label: normalizeLabel(c), summary: '', suggested_status: null };
  return { ...c, label: normalizeLabel(c.label || c.class || 'other') };
}

export function normalizeLabel(s) {
  const k = String(s || 'other').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (k === 'autoreply' || k === 'auto') return 'auto_reply';
  if (k === 'notinterested' || k === 'no') return 'not_interested';
  return CLASSES[k] ? k : 'other';
}

export const classOf = (k) => CLASSES[k] || CLASSES.other;

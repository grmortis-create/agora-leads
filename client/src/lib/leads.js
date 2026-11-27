// Lead mutations that also broadcast a local `lead` event so every open list refreshes.
import { useCallback, useMemo } from 'react';
import { api } from './api.js';
import { useEvents } from './events.jsx';
import { STATUS_KEYS } from '@shared/constants.js';

export function useLeadActions() {
  const { publish } = useEvents();

  const patch = useCallback(
    async (id, body) => {
      const r = await api.patch(`/leads/${id}`, body);
      publish('lead', { id, action: 'updated', lead: r?.lead, local: true });
      return r?.lead;
    },
    [publish],
  );

  const addActivity = useCallback(
    async (id, body) => {
      const r = await api.post(`/leads/${id}/activities`, body);
      publish('lead', { id, action: 'updated', lead: r?.lead, local: true });
      return r;
    },
    [publish],
  );

  const remove = useCallback(
    async (id) => {
      await api.del(`/leads/${id}`);
      publish('lead', { id, action: 'deleted', local: true });
    },
    [publish],
  );

  const create = useCallback(
    async (body) => {
      const r = await api.post('/leads', body);
      publish('lead', { id: r?.lead?.id, action: 'created', lead: r?.lead, local: true });
      return r?.lead;
    },
    [publish],
  );

  const bulk = useCallback(
    async (ids, action, value) => {
      const r = await api.post('/leads/bulk', { ids, action, value });
      publish('leads', { action: 'bulk', count: r?.affected ?? ids.length, local: true });
      return r;
    },
    [publish],
  );

  return useMemo(() => ({ patch, addActivity, remove, create, bulk }), [patch, addActivity, remove, create, bulk]);
}

/** Index of a status in the pipeline (lost = -1 so it is never "earlier"). */
export const statusIndex = (k) => (k === 'lost' ? -1 : STATUS_KEYS.indexOf(k));

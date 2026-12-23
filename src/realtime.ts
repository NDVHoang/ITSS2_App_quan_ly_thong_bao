import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { Source } from './model';
import type { PresetId } from './realtimePresets';
import { isDemoPresetId, type DemoPresetId } from './realtime/demoPresets';

export type MessageStatus = 'sent' | 'received' | 'processed' | 'filtered' | 'failed';
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface CustomNoticePayload {
  nguon: Source;
  nguoi_gui: string;
  tieu_de: string;
  noi_dung: string;
}

export interface BroadcastNoticeEvent {
  id: string;
  event_type: 'preset' | 'custom';
  preset_id: PresetId | null;
  demo_preset_id: DemoPresetId | null;
  base_date_ms?: number;
  payload: Partial<CustomNoticePayload> | Record<string, unknown>;
  created_at: string;
}

export interface BroadcastAckEvent {
  message_id: string;
  status: 'received' | 'processed' | 'filtered' | 'failed';
  error_message?: string | null;
}

interface RealtimeEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

const env = (import.meta as ImportMeta & { env: RealtimeEnv }).env;

export const REALTIME_STORE_KEY = 'nhip-hoc-realtime-mvp-v2';
export const DEFAULT_BROADCAST_CHANNEL = 'nhiphoc-live-broadcast';

function readSupabaseConfig(): { url: string; key: string } | null {
  const rawUrl = (env.VITE_SUPABASE_URL || '').trim();
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!rawUrl || !key) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { url: parsed.origin, key };
  } catch {
    return null;
  }
}

export function isRealtimeConfigured(): boolean {
  return readSupabaseConfig() !== null;
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (client) return client;
  const config = readSupabaseConfig();
  if (!config) {
    throw new Error('Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY.');
  }
  client = createClient(config.url, config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  });
  return client;
}

export function extractDemoPresetId(event: Pick<BroadcastNoticeEvent, 'demo_preset_id' | 'payload'>): DemoPresetId | null {
  if (isDemoPresetId(event.demo_preset_id)) return event.demo_preset_id;
  const raw = (event.payload as Record<string, unknown> | null)?.demoPresetId;
  return isDemoPresetId(raw) ? raw : null;
}

function countReceiversFromPresence(channel: RealtimeChannel): number {
  try {
    const state = channel.presenceState<{ role?: string }>();
    let count = 0;
    for (const entries of Object.values(state)) {
      if (entries.some(e => e.role === 'receiver')) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

export interface ReceiverBroadcastConnection {
  sendAck: (ack: BroadcastAckEvent) => Promise<void>;
  unsubscribe: () => void;
}

export function connectReceiverBroadcast(
  handlers: {
    onStatusChange: (status: ConnectionStatus) => void;
    onNotice: (event: BroadcastNoticeEvent) => void;
  },
  channelName: string = DEFAULT_BROADCAST_CHANNEL,
): ReceiverBroadcastConnection {
  const supabase = getSupabaseClient();
  let active = true;
  let subscribedOnce = false;
  const presenceKey = `rx-${crypto.randomUUID().slice(0, 10)}`;
  handlers.onStatusChange('connecting');

  const channel = supabase
    .channel(channelName, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: presenceKey },
      },
    })
    .on('broadcast', { event: 'notice' }, ({ payload }) => {
      if (!active || !payload || typeof payload !== 'object') return;
      handlers.onNotice(payload as BroadcastNoticeEvent);
    })
    .subscribe(status => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        subscribedOnce = true;
        handlers.onStatusChange('connected');
        void channel.track({ role: 'receiver', joined_at: Date.now() }).catch(() => {});
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        handlers.onStatusChange(subscribedOnce ? 'reconnecting' : 'error');
      } else if (status === 'CLOSED') {
        handlers.onStatusChange('disconnected');
      }
    });

  return {
    sendAck: async (ack: BroadcastAckEvent) => {
      if (!active) return;
      await channel.send({ type: 'broadcast', event: 'ack', payload: ack }).catch(() => {});
    },
    unsubscribe: () => {
      active = false;
      void supabase.removeChannel(channel);
    },
  };
}

export interface SenderBroadcastConnection {
  sendNotice: (event: BroadcastNoticeEvent) => Promise<void>;
  unsubscribe: () => void;
}

export function connectSenderBroadcast(
  handlers: {
    onStatusChange: (status: ConnectionStatus) => void;
    onReceiverCountChange: (count: number) => void;
    onAck: (ack: BroadcastAckEvent) => void;
  },
  channelName: string = DEFAULT_BROADCAST_CHANNEL,
): SenderBroadcastConnection {
  const supabase = getSupabaseClient();
  let active = true;
  let subscribedOnce = false;
  const presenceKey = `tx-${crypto.randomUUID().slice(0, 10)}`;
  handlers.onStatusChange('connecting');

  const syncCount = () => {
    if (!active) return;
    handlers.onReceiverCountChange(countReceiversFromPresence(channel));
  };

  const channel = supabase
    .channel(channelName, {
      config: {
        broadcast: { self: false, ack: true },
        presence: { key: presenceKey },
      },
    })
    .on('broadcast', { event: 'ack' }, ({ payload }) => {
      if (!active || !payload || typeof payload !== 'object') return;
      handlers.onAck(payload as BroadcastAckEvent);
    })
    .on('presence', { event: 'sync' }, syncCount)
    .on('presence', { event: 'join' }, syncCount)
    .on('presence', { event: 'leave' }, syncCount)
    .subscribe(status => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        subscribedOnce = true;
        handlers.onStatusChange('connected');
        void channel.track({ role: 'sender', joined_at: Date.now() }).catch(() => {});
        syncCount();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        handlers.onStatusChange(subscribedOnce ? 'reconnecting' : 'error');
      } else if (status === 'CLOSED') {
        handlers.onStatusChange('disconnected');
      }
    });

  return {
    sendNotice: async (event: BroadcastNoticeEvent) => {
      if (!active) throw new Error('Kênh gửi chưa sẵn sàng.');
      const result = await channel.send({ type: 'broadcast', event: 'notice', payload: event });
      if (result !== 'ok') {
        throw new Error('Không thể phát thông báo qua kênh Realtime. Hãy kiểm tra mạng và thử lại.');
      }
    },
    unsubscribe: () => {
      active = false;
      void supabase.removeChannel(channel);
    },
  };
}

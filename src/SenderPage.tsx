import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock3,
  Eye,
  Layers,
  Loader2,
  Mic,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { SOURCES, type Source } from './model';
import { SourceIcon } from './SourceIcon';
import type { PresetId } from './realtimePresets';
import {
  DEMO_PRESETS,
  DEMO_SCENES,
  formatDemoPresetContent,
  type DemoPresetId,
  type DemoPresetMeta,
  type DemoSceneId,
} from './realtime/demoPresets';
import {
  connectSenderBroadcast,
  isRealtimeConfigured,
  type ConnectionStatus,
  type CustomNoticePayload,
  type MessageStatus,
  type SenderBroadcastConnection,
} from './realtime';
import { timeOnly } from './dates';

type SenderItemStatus = 'sending' | 'send_error' | MessageStatus;

interface SentLogItem {
  id: string;
  eventType: 'preset' | 'custom';
  presetId?: PresetId;
  demoPresetId?: DemoPresetId;
  payload?: CustomNoticePayload;
  label: string;
  nguon: Source;
  createdAt: string;
  status: SenderItemStatus;
  errorMessage?: string | null;
}

function SourceBadgeIcon({ source }: { source: Source }) {
  return <SourceIcon nguon={source} className="sender-src-icon" />;
}

function statusMeta(status: SenderItemStatus): { label: string; cls: string } {
  switch (status) {
    case 'sending':
      return { label: 'Đang phát…', cls: 'sending' };
    case 'sent':
      return { label: 'Đã phát · chờ thiết bị nhận', cls: 'sent' };
    case 'received':
      return { label: 'Thiết bị đã nhận', cls: 'received' };
    case 'processed':
      return { label: 'Receiver đã xử lý', cls: 'processed' };
    case 'filtered':
      return { label: 'Bị lọc (nguồn tắt)', cls: 'filtered' };
    case 'failed':
      return { label: 'Receiver xử lý lỗi', cls: 'failed' };
    case 'send_error':
      return { label: 'Gửi thất bại', cls: 'failed' };
  }
}

function isDeliveredStatus(status?: SenderItemStatus): boolean {
  return status === 'received' || status === 'processed' || status === 'filtered';
}

const STATUS_RANK: Record<SenderItemStatus, number> = {
  sending: 0,
  send_error: 0,
  sent: 1,
  received: 2,
  processed: 3,
  filtered: 3,
  failed: 3,
};

function mergeStatus(current: SenderItemStatus, next: SenderItemStatus): SenderItemStatus {
  return STATUS_RANK[current] > STATUS_RANK[next] ? current : next;
}

export function SenderPage() {
  const [connection, setConnection] = useState<ConnectionStatus>('disconnected');
  const [receiverCount, setReceiverCount] = useState<number>(0);
  const [reconnectNonce, setReconnectNonce] = useState(0);
  const [sessionBaseMs, setSessionBaseMs] = useState<number>(() => Date.now());

  const [history, setHistory] = useState<SentLogItem[]>([]);
  const [progressResetAt, setProgressResetAt] = useState<number>(0);
  const [inflightPresets, setInflightPresets] = useState<Record<string, boolean>>({});
  const [inflightScenes, setInflightScenes] = useState<Record<string, boolean>>({});
  const [previewOpen, setPreviewOpen] = useState<Record<string, boolean>>({});
  const [customOpen, setCustomOpen] = useState(false);

  const [customBusy, setCustomBusy] = useState(false);
  const [customSource, setCustomSource] = useState<Source>('Teams');
  const [customSender, setCustomSender] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [customError, setCustomError] = useState('');

  const connRef = useRef<SenderBroadcastConnection | null>(null);
  const configured = isRealtimeConfigured();

  // Auto-connect to broadcast channel immediately on open (no pairing required)
  useEffect(() => {
    if (!configured) {
      setConnection('disconnected');
      return;
    }
    let cancelled = false;
    const conn = connectSenderBroadcast({
      onStatusChange: status => {
        if (!cancelled) setConnection(status);
      },
      onReceiverCountChange: count => {
        if (!cancelled) setReceiverCount(count);
      },
      onAck: ack => {
        if (cancelled) return;
        setHistory(prev =>
          prev.map(item =>
            item.id === ack.message_id
              ? {
                  ...item,
                  status: mergeStatus(item.status, ack.status),
                  errorMessage: ack.error_message ?? item.errorMessage,
                }
              : item,
          ),
        );
      },
    });
    connRef.current = conn;
    return () => {
      cancelled = true;
      connRef.current = null;
      conn.unsubscribe();
    };
  }, [configured, reconnectNonce]);

  const latestByPreset = useMemo(() => {
    const map = new Map<DemoPresetId, SentLogItem>();
    for (const item of history) {
      if (!item.demoPresetId) continue;
      if (progressResetAt && Date.parse(item.createdAt) < progressResetAt) continue;
      if (!map.has(item.demoPresetId)) map.set(item.demoPresetId, item);
    }
    return map;
  }, [history, progressResetAt]);

  const receivedPresetsCount = useMemo(() => {
    let count = 0;
    for (const preset of DEMO_PRESETS) {
      if (isDeliveredStatus(latestByPreset.get(preset.id)?.status)) count++;
    }
    return count;
  }, [latestByPreset]);

  const nextRecommendedId = useMemo<DemoPresetId | null>(() => {
    for (const preset of DEMO_PRESETS) {
      const latest = latestByPreset.get(preset.id);
      if (!latest || !isDeliveredStatus(latest.status)) return preset.id;
    }
    return null;
  }, [latestByPreset]);

  const webAssignmentDelivered = isDeliveredStatus(
    latestByPreset.get('demo-web-assignment')?.status,
  );

  const resetSenderProgress = () => {
    if (
      !window.confirm(
        'Đặt lại tiến độ gửi trên điện thoại Sender và tính lại ngày cơ sở mới? Thao tác này KHÔNG xóa dữ liệu trên các máy nhận.',
      )
    ) {
      return;
    }
    setProgressResetAt(Date.now());
    setSessionBaseMs(Date.now());
  };

  const dispatchMessage = async (item: {
    id: string;
    eventType: 'preset' | 'custom';
    presetId?: PresetId;
    demoPresetId?: DemoPresetId;
    payload?: CustomNoticePayload;
    label: string;
    nguon: Source;
  }): Promise<boolean> => {
    if (!connRef.current || connection !== 'connected') return false;
    const nowIso = new Date().toISOString();

    setHistory(prev => {
      const exists = prev.some(x => x.id === item.id);
      const pending: SentLogItem = {
        ...item,
        createdAt: nowIso,
        status: 'sending',
        errorMessage: null,
      };
      return exists ? prev.map(x => (x.id === item.id ? pending : x)) : [pending, ...prev];
    });

    try {
      await connRef.current.sendNotice({
        id: item.id,
        event_type: item.eventType,
        preset_id: item.presetId ?? null,
        demo_preset_id: item.demoPresetId ?? null,
        base_date_ms: item.demoPresetId ? sessionBaseMs : undefined,
        payload: item.eventType === 'custom' && item.payload ? item.payload : {},
        created_at: nowIso,
      });
      setHistory(prev =>
        prev.map(x => (x.id === item.id ? { ...x, status: mergeStatus(x.status, 'sent') } : x)),
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối khi phát thông báo.';
      setHistory(prev =>
        prev.map(x =>
          x.id === item.id ? { ...x, status: 'send_error', errorMessage: msg } : x,
        ),
      );
      return false;
    }
  };

  const handleSendDemoPreset = async (preset: DemoPresetMeta, skipEarlyConfirm = false) => {
    if (connection !== 'connected' || inflightPresets[preset.id]) return false;

    if (preset.requiresSavedWebTask && !webAssignmentDelivered && !skipEarlyConfirm) {
      const ok = window.confirm(
        'Tin 04 (Bài tập Công nghệ Web) chưa được ghi nhận đã nhận. Hãy chắc chắn bài Web đã được lưu trên máy chiếu trước khi gửi tin 07. Bạn vẫn muốn gửi?',
      );
      if (!ok) return false;
    }

    setInflightPresets(prev => ({ ...prev, [preset.id]: true }));
    try {
      return await dispatchMessage({
        id: crypto.randomUUID(),
        eventType: 'preset',
        demoPresetId: preset.id,
        presetId: preset.legacySlot,
        label: `${String(preset.order).padStart(2, '0')} · ${preset.shortTitle}`,
        nguon: preset.source,
      });
    } finally {
      setTimeout(() => {
        setInflightPresets(prev => ({ ...prev, [preset.id]: false }));
      }, 500);
    }
  };

  const handleSendScene = async (sceneId: DemoSceneId) => {
    if (connection !== 'connected' || inflightScenes[sceneId]) return;
    const presets = DEMO_PRESETS.filter(p => p.scene === sceneId).sort((a, b) => a.order - b.order);
    if (!presets.length) return;
    setInflightScenes(prev => ({ ...prev, [sceneId]: true }));
    try {
      for (let i = 0; i < presets.length; i++) {
        const ok = await handleSendDemoPreset(presets[i], true);
        if (!ok) break;
        if (i < presets.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 600));
        }
      }
    } finally {
      setInflightScenes(prev => ({ ...prev, [sceneId]: false }));
    }
  };

  const handleSendCustom = async (event: React.FormEvent) => {
    event.preventDefault();
    if (connection !== 'connected' || customBusy) return;
    const noi_dung = customBody.trim();
    if (!noi_dung) {
      setCustomError('Hãy nhập nội dung thông báo.');
      return;
    }
    setCustomError('');
    setCustomBusy(true);
    const payload: CustomNoticePayload = {
      nguon: customSource,
      nguoi_gui: customSender.trim(),
      tieu_de: customTitle.trim() || 'Thông báo tự nhập',
      noi_dung,
    };
    try {
      await dispatchMessage({
        id: crypto.randomUUID(),
        eventType: 'custom',
        payload,
        label: payload.tieu_de,
        nguon: payload.nguon,
      });
      setCustomTitle('');
      setCustomBody('');
    } finally {
      setCustomBusy(false);
    }
  };

  const handleRetry = async (item: SentLogItem) => {
    await dispatchMessage({
      id: item.id,
      eventType: item.eventType,
      presetId: item.presetId,
      demoPresetId: item.demoPresetId,
      payload: item.payload,
      label: item.label,
      nguon: item.nguon,
    });
  };

  const isReady = connection === 'connected';

  return (
    <div className="sender-page">
      <header className="sender-header">
        <div className="sender-brand">
          <span className="brand-mark">
            <BookOpen size={20} />
          </span>
          <div>
            <h1>Nhịp Học · Sender</h1>
            <small>Phát thông báo tới toàn bộ thiết bị</small>
          </div>
        </div>
        <span className={`realtime-pill ${connection}`}>
          {isReady ? <Wifi size={13} /> : <WifiOff size={13} />}
          {isReady ? 'Sẵn sàng phát' : connection === 'connecting' ? 'Đang kết nối…' : 'Mất kết nối'}
        </span>
      </header>

      <main className="sender-main">
        {!configured ? (
          <section className="panel sender-card">
            <h2>Chưa cấu hình Supabase Realtime</h2>
            <p className="realtime-note">
              Thiếu biến môi trường <code>VITE_SUPABASE_URL</code> hoặc{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>. Hãy cấu hình trước khi dùng trang Sender.
            </p>
          </section>
        ) : (
          <>
            <section className="panel sender-session-bar">
              <div className="sender-session-top">
                <div className="sender-session-state">
                  <Radio size={15} />
                  <strong>Phát tới tất cả Receiver</strong>
                </div>
                <span className="sender-progress-pill" data-testid="sender-progress">
                  {receivedPresetsCount}/{DEMO_PRESETS.length} tin đã nhận
                </span>
              </div>
              <div className="sender-progress-track" aria-hidden="true">
                <span
                  style={{
                    width: `${Math.round((receivedPresetsCount / DEMO_PRESETS.length) * 100)}%`,
                  }}
                />
              </div>
              <div className="sender-session-actions">
                <span className="sender-online-count" data-testid="sender-receiver-count">
                  <Users size={14} />
                  {receiverCount > 0
                    ? `${receiverCount} thiết bị nhận đang online`
                    : 'Đang chờ thiết bị mở web…'}
                </span>
                <div className="sender-session-btns">
                  {!isReady && (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setReconnectNonce(n => n + 1)}
                    >
                      <RefreshCw size={14} />
                      Kết nối lại
                    </button>
                  )}
                  <button
                    type="button"
                    className="button secondary"
                    onClick={resetSenderProgress}
                  >
                    <RotateCcw size={14} />
                    Đặt lại tiến độ
                  </button>
                </div>
              </div>
            </section>

            <section className="panel sender-card" aria-labelledby="sender-script-title">
              <div className="section-title">
                <div>
                  <Sparkles size={19} />
                  <h2 id="sender-script-title">Kịch bản demo cuối kỳ</h2>
                </div>
                <span className="count">5 cảnh · 7 tin</span>
              </div>

              <div className="sender-scenes">
                {DEMO_SCENES.map(scene => {
                  const scenePresets = DEMO_PRESETS.filter(p => p.scene === scene.id);
                  const sceneBusy = !!inflightScenes[scene.id];
                  return (
                    <div key={scene.id} className="sender-scene-group">
                      <div className="sender-scene-header">
                        <div>
                          <span className="sender-scene-code">
                            Cảnh {scene.code} · {scene.timeRange}
                          </span>
                          <h3>{scene.title}</h3>
                        </div>
                        {scene.allowSendScene && (
                          <button
                            type="button"
                            className="button secondary sender-scene-btn"
                            disabled={sceneBusy || !isReady}
                            data-testid={`send-${scene.id}`}
                            onClick={() => void handleSendScene(scene.id)}
                          >
                            {sceneBusy ? (
                              <Loader2 size={14} className="spin" />
                            ) : (
                              <Layers size={14} />
                            )}
                            Gửi cả cảnh
                          </button>
                        )}
                      </div>

                      <div className="sender-preset-list">
                        {scenePresets.map(preset => {
                          const latest = latestByPreset.get(preset.id);
                          const busy = !!inflightPresets[preset.id] || sceneBusy;
                          const isNext = nextRecommendedId === preset.id;
                          const delivered = isDeliveredStatus(latest?.status);
                          const expanded = !!previewOpen[preset.id];
                          const status = latest ? statusMeta(latest.status) : null;
                          const fullContent = formatDemoPresetContent(preset.id, sessionBaseMs);

                          return (
                            <article
                              key={preset.id}
                              className={`sender-preset-card tone-${preset.tone} ${isNext ? 'is-next' : ''} ${delivered ? 'is-done' : ''}`}
                              data-testid={`card-${preset.id}`}
                            >
                              <div className="sender-preset-head">
                                <div className="sender-preset-id">
                                  <span className="sender-order-num">
                                    {String(preset.order).padStart(2, '0')}
                                  </span>
                                  <SourceBadgeIcon source={preset.source} />
                                  <span className="sender-preset-source">{preset.source}</span>
                                  <span className={`sender-tone-tag tone-${preset.tone}`}>
                                    {preset.expectedBadge}
                                  </span>
                                </div>
                                {isNext && <span className="sender-next-badge">Tin tiếp theo</span>}
                              </div>

                              <strong className="sender-preset-title">{preset.shortTitle}</strong>
                              <p className="sender-preset-expect">{preset.expectedBehavior}</p>

                              <p className="sender-cue">
                                <Mic size={13} aria-hidden="true" />
                                <span>{preset.speakerCue}</span>
                              </p>

                              {preset.requiresSavedWebTask && !webAssignmentDelivered && (
                                <p className="sender-early-warn" role="status">
                                  <AlertTriangle size={13} aria-hidden="true" />
                                  <span>
                                    Hãy gửi và lưu xong Bài tập Web (tin 04) trên máy chiếu trước khi
                                    gửi tin này.
                                  </span>
                                </p>
                              )}

                              {expanded && (
                                <div className="sender-preview-box">
                                  <div className="sender-preview-meta">
                                    <span>
                                      Người gửi: <b>{preset.sender}</b>
                                      {preset.contextLabel ? ` · ${preset.contextLabel}` : ''}
                                    </span>
                                    <strong>{preset.title}</strong>
                                  </div>
                                  <p>{fullContent}</p>
                                </div>
                              )}

                              <div className="sender-preset-actions">
                                <button
                                  type="button"
                                  className={`button ${isNext ? 'primary' : 'secondary'} sender-send-btn`}
                                  disabled={busy || !isReady}
                                  data-testid={`preset-${preset.id}`}
                                  onClick={() => void handleSendDemoPreset(preset)}
                                >
                                  {busy ? (
                                    <Loader2 size={15} className="spin" />
                                  ) : delivered ? (
                                    <RefreshCw size={15} />
                                  ) : (
                                    <Send size={15} />
                                  )}
                                  {busy ? 'Đang phát…' : delivered ? 'Gửi lại' : 'Gửi ngay'}
                                </button>

                                <button
                                  type="button"
                                  className="button text sender-preview-btn"
                                  aria-expanded={expanded}
                                  onClick={() =>
                                    setPreviewOpen(prev => ({
                                      ...prev,
                                      [preset.id]: !prev[preset.id],
                                    }))
                                  }
                                >
                                  <Eye size={14} />
                                  {expanded ? 'Ẩn nội dung' : 'Xem trước'}
                                </button>
                              </div>

                              {latest && status && (
                                <div className="sender-preset-status-row" data-status={latest.status}>
                                  <span className={`sender-status-badge ${status.cls}`}>
                                    {latest.status === 'processed' ? (
                                      <CheckCheck size={13} />
                                    ) : latest.status === 'received' || latest.status === 'sent' ? (
                                      <Check size={13} />
                                    ) : latest.status === 'failed' || latest.status === 'send_error' ? (
                                      <AlertTriangle size={13} />
                                    ) : (
                                      <Loader2 size={13} className="spin" />
                                    )}
                                    {status.label}
                                  </span>
                                  {(latest.status === 'send_error' || latest.status === 'failed') && (
                                    <button
                                      type="button"
                                      className="button secondary sender-retry-inline"
                                      onClick={() => void handleRetry(latest)}
                                    >
                                      <RefreshCw size={13} />
                                      Thử lại
                                    </button>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="panel sender-card" aria-labelledby="sender-custom-title">
              <button
                type="button"
                className="sender-collapse-trigger"
                aria-expanded={customOpen}
                onClick={() => setCustomOpen(v => !v)}
              >
                <span className="sender-collapse-title">
                  <Bell size={18} />
                  <h2 id="sender-custom-title">Gửi thông báo tự nhập (AI / Fallback)</h2>
                </span>
                {customOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {customOpen && (
                <form className="task-form" onSubmit={e => void handleSendCustom(e)}>
                  <label htmlFor="sender-custom-source">Nguồn</label>
                  <select
                    id="sender-custom-source"
                    value={customSource}
                    onChange={e => setCustomSource(e.target.value as Source)}
                  >
                    {SOURCES.map(src => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="sender-custom-sender">Người gửi</label>
                  <input
                    id="sender-custom-sender"
                    value={customSender}
                    onChange={e => setCustomSender(e.target.value)}
                    maxLength={200}
                    placeholder="Ví dụ: Giảng viên Công nghệ Web"
                  />
                  <label htmlFor="sender-custom-title-input">Tiêu đề</label>
                  <input
                    id="sender-custom-title-input"
                    value={customTitle}
                    onChange={e => setCustomTitle(e.target.value)}
                    maxLength={500}
                    placeholder="Ví dụ: Bài tập 04"
                  />
                  <label htmlFor="sender-custom-body">Nội dung *</label>
                  <textarea
                    id="sender-custom-body"
                    rows={3}
                    value={customBody}
                    onChange={e => {
                      setCustomBody(e.target.value);
                      if (e.target.value.trim()) setCustomError('');
                    }}
                    maxLength={10000}
                    placeholder="Nhập nội dung thông báo để Receiver phân loại bằng AI"
                    required
                  />
                  {customError && (
                    <p className="inline-error" role="alert">
                      {customError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="button primary"
                    disabled={customBusy || !isReady}
                  >
                    <Send size={16} />
                    {customBusy ? 'Đang phát…' : 'Gửi thông báo tự nhập'}
                  </button>
                </form>
              )}
            </section>

            <section className="panel sender-card" aria-labelledby="sender-history-title">
              <div className="section-title">
                <div>
                  <Clock3 size={19} />
                  <h2 id="sender-history-title">Lịch sử đã gửi trong phiên</h2>
                </div>
                <span className="count">{history.length}</span>
              </div>
              {history.length === 0 ? (
                <p className="realtime-note">Chưa gửi thông báo nào trong phiên này.</p>
              ) : (
                <ul className="sender-history-list">
                  {history.map(item => {
                    const meta = statusMeta(item.status);
                    return (
                      <li key={item.id} className="sender-history-item" data-status={item.status}>
                        <div className="sender-history-top">
                          <span className="sender-preset-source">{item.nguon}</span>
                          <small>{timeOnly(item.createdAt)}</small>
                        </div>
                        <strong>{item.label}</strong>
                        <div className="sender-history-foot">
                          <span className={`sender-status-badge ${meta.cls}`}>
                            {item.status === 'processed' ? (
                              <CheckCheck size={13} />
                            ) : item.status === 'received' || item.status === 'sent' ? (
                              <Check size={13} />
                            ) : item.status === 'failed' || item.status === 'send_error' ? (
                              <AlertTriangle size={13} />
                            ) : (
                              <Loader2 size={13} className="spin" />
                            )}
                            {meta.label}
                          </span>
                          {(item.status === 'send_error' || item.status === 'failed') && (
                            <button
                              type="button"
                              className="button secondary"
                              onClick={() => void handleRetry(item)}
                            >
                              <RefreshCw size={13} />
                              Gửi lại
                            </button>
                          )}
                        </div>
                        {item.errorMessage && (
                          <small className="sender-history-error">{item.errorMessage}</small>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, Bell, BellRing, BookOpen, CalendarDays, Check, CheckCheck, ChevronRight, Circle, CircleCheck, Clock3, FastForward, History, BatteryFull, Signal, Wifi, LayoutDashboard, Link2, ListTodo, MapPin, Maximize2, MessageSquare, PanelLeft, Pencil, RotateCcw, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, TriangleAlert, Volume2, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { REMINDER_HOURS, SOURCES, STORAGE_KEY, createStore, canChangeDeadline, decisionHistory, epoch, fireReminders, formatDate, inputDate, loadStore, receive, receiveClassified, saveTask, resolveConflict, lastReceived, sourceTime, pendingReminders, reminderKey, reminderTime, sortedTasks, startDemo, timeOnly, urgentFixture, simulateConflict, simulationFixture } from './model';
import type { Notice, Source, Store, Suggestion, Task, Conflict, Decision } from './model';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import { ReceiverRoomPanel } from './ReceiverRoomPanel';
import { ScheduleTab, type ScheduleViewMode } from './ScheduleTab';
import { SenderPage } from './SenderPage';
import { SourceIcon } from './SourceIcon';
import { buildPresetNotice, isPresetId } from './realtimePresets';
import { buildDemoPresetNotice } from './realtime/demoPresets';
import {
  REALTIME_STORE_KEY,
  connectReceiverBroadcast,
  extractDemoPresetId,
  isRealtimeConfigured,
  type BroadcastNoticeEvent,
  type ConnectionStatus,
  type CustomNoticePayload,
  type ReceiverBroadcastConnection,
} from './realtime';
import { classify, post, validSummary } from './api';
import type { Summary } from './api';
import {
  classifyAlertLevel,
  getAudioState,
  initializeAlertSystem,
  notifyUser,
  resetAlertMemory,
  stopCurrentAlert,
  testAlertFeedback,
  unlockAudio,
  type AlertLevel,
} from './notifications/alertManager';
import { formatCountdown } from './dates';
import { formatDeadlineDelta, highlightDeadlineSegments } from './deadlineDiff';
import { suggestDeadline, timeChoices } from './extraction';
import { persistStore } from './storage';
import { summarizeBatchLocal, summarizeNoticeLocal } from './summarizer';
import type { NoticeSummary } from './summarizer';
import './style.css';
import './app-frame.css';

const openingKey = 'nhip-hoc-last-open-v2';
const realtimeOpeningKey = 'nhip-hoc-realtime-last-open-v2';
const realtimeMode = new URLSearchParams(location.search).get('realtime') === '1';
const activeStorageKey = realtimeMode ? REALTIME_STORE_KEY : STORAGE_KEY;
const activeOpeningKey = realtimeMode ? realtimeOpeningKey : openingKey;
function readPreviousOpening() {
  try { return epoch(localStorage.getItem(activeOpeningKey) || ''); }
  catch { return NaN; }
}
const previousOpening = readPreviousOpening();
const interview = new URLSearchParams(location.search).get('interview') === '1';
interface BannerItem {
  notice: Notice;
  level: AlertLevel;
  conflictId?: string;
}

function PhoneBanner({item,onOpen,onDismiss}: {item:BannerItem; onOpen:()=>void; onDismiss:()=>void}) {
  const { notice, level } = item;
  const sender = notice.nguoi_gui.trim();
  const isUrgentBanner = level === 'urgent';
  const isConflictBanner = level === 'conflict';
  return <div className="phone-banner" role={isUrgentBanner || isConflictBanner ? 'alert' : 'status'} aria-label="Thông báo hệ thống mô phỏng" aria-atomic="true">
    <button type="button" className="banner-open" onClick={onOpen} aria-label={`Mở thông báo từ ${notice.nguon}: ${sender ? `${sender} · ` : ''}${notice.tieu_de}`}>
      <SourceIcon nguon={notice.nguon}/>
      <span className="banner-copy">
        <span className="banner-source">{notice.nguon}<small>bây giờ</small></span>
        <strong>{sender || notice.tieu_de}</strong>
        <span className="banner-preview">{sender && notice.tieu_de !== sender && <b>{notice.tieu_de} · </b>}{notice.noi_dung}</span>
      </span>
    </button>
    <button type="button" className="banner-close" aria-label="Đóng thông báo" onClick={onDismiss}><X size={15} aria-hidden="true"/></button>
  </div>;
}
function Badge({nguon}: {nguon: Source}) { return <span className="source-badge"><SourceIcon nguon={nguon}/>{nguon}</span>; }
function SectionTitle({icon: Icon, tieu_de, count, children}: {icon: LucideIcon; tieu_de: string; count?: number; children?: React.ReactNode}) { return <div className="section-title"><div><Icon size={19}/><h2>{tieu_de}</h2>{count !== undefined && <span className="count">{count}</span>}</div>{children}</div>; }
function Empty({children}: {children: React.ReactNode}) { return <div className="empty"><CircleCheck size={28}/><p>{children}</p></div>; }
const priorityNames = {low:'Thấp', medium:'Trung bình', high:'Cao'};
const SummaryContext = React.createContext<{
  cache: Store['summaryCache']; save: (id:string, result:NoticeSummary)=>void;
} | null>(null);

function QuickSummary({notice}: {notice:Notice}) {
  const context = React.useContext(SummaryContext);
  const [expanded, setExpanded] = useState(false);
  if (!context || notice.noi_dung.trim().length <= 200) return null;
  const result = Object.hasOwn(context.cache,notice.id) ? context.cache[notice.id] : undefined;
  return <section className="quick-summary">
    <button type="button" aria-expanded={expanded} onClick={()=>{
      if (!result) context.save(notice.id, summarizeNoticeLocal(notice));
      setExpanded(!expanded);
    }}><Sparkles size={16}/>{expanded ? 'Ẩn tóm tắt' : 'Tóm tắt nhanh'}</button>
    {expanded && result && <><p>{result.summaryText}</p><h3>Việc cần làm</h3>
      <ul>{result.actionItems.map(text=><li key={text}>{text}</li>)}</ul></>}
  </section>;
}

function App() {
  const [data, setData] = useState<Store>(() => {
    const saved = loadStore(activeStorageKey);
    return fireReminders(saved, Date.now() + saved.clockOffset);
  });
  const [route, setRoute] = useState(() => location.hash.slice(1) || (data.onboarded ? '/s02' : '/s01'));
  const [customOpen, setCustomOpen] = useState(false);
  const [phoneOnly, setPhoneOnly] = useState(false);
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [soundError, setSoundError] = useState('');
  const [soundTestStatus, setSoundTestStatus] = useState('');
  const [audioNeedsUnlock, setAudioNeedsUnlock] = useState(() => data.soundEnabled && getAudioState() !== 'running');
  const [, tick] = useState(0);
  const dataRef = useRef(data);
  dataRef.current = data;
  const alerted = useRef(new Set([...data.alertedIds, ...data.notices.map(n => n.id)]));
  const generation = useRef(0);
  const [toast, setToast] = useState('');
  const [storageError, setStorageError] = useState(false);
  const initialData = useRef<Store | null>(data);
  const persisted = useRef<Store | null>(null);
  const resetPending = useRef(false);
  const customSession = useRef(0);
  const returnRoute = useRef('/s02');

  // Realtime Broadcast state (auto-connects for ALL onboarded Receivers when Supabase is configured)
  const [realtimeConn, setRealtimeConn] = useState<ConnectionStatus>('disconnected');
  const [analyzingCount, setAnalyzingCount] = useState(0);
  const [receivedCount, setReceivedCount] = useState(0);
  const [reconnectNonce, setReconnectNonce] = useState(0);
  const broadcastConnRef = useRef<ReceiverBroadcastConnection | null>(null);
  const processingIdsRef = useRef(new Set<string>());

  useEffect(() => {
    try { localStorage.setItem(activeOpeningKey,new Date(Date.now()+data.clockOffset).toISOString()); }
    catch { /* The summary will use the current opening if storage is inaccessible. */ }
  }, []);
  useEffect(() => {
    resetAlertMemory([...dataRef.current.alertedIds, ...dataRef.current.notices.map(n => n.id)]);
    const teardown = initializeAlertSystem(() => dataRef.current.soundEnabled);
    return () => {
      teardown();
      stopCurrentAlert();
    };
  }, []);
  const receivedIds = useRef(new Set(data.notices.map(n => n.id)));
  const wasOnboarded = useRef(data.onboarded);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const banner = banners[0];
  const dismissBanner = React.useCallback((id:string) => {
    setBanners(queue => queue[0]?.notice.id === id ? queue.slice(1) : queue);
  }, []);
  const visibleData = {...data, notices: data.notices.filter(n => !banners.some(b => b.notice.id === n.id)), suggestions: data.suggestions.filter(s => s.trang_thai !== 'da_huy' && !banners.some(b => b.notice.id === s.thong_bao_goc_id))};
  const mainRef = useRef<HTMLElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const screen = route.split('/')[1];
  const go = (path: string) => { if (location.hash.slice(1) !== path) location.hash = path; else { setRoute(path); scrollRef.current?.scrollTo(0,0); } };
  const message = (text: string) => setToast(text);
  useEffect(() => { const changed = () => { setConflictId(null); setCustomOpen(false); setRoute(location.hash.slice(1) || '/s02'); }; window.addEventListener('hashchange', changed); return () => window.removeEventListener('hashchange', changed); }, []);
  useEffect(() => { scrollRef.current?.scrollTo(0, 0); mainRef.current?.focus({preventScroll:true}); }, [route]);
  useEffect(() => {
    // A fresh, unopened demo should not overwrite unreadable storage on mount.
    if (!data.onboarded && data === initialData.current && !resetPending.current) return;
    initialData.current = null;
    if (persisted.current === data) { persisted.current = null; return; }
    try {
      if (resetPending.current && !data.onboarded) { localStorage.removeItem(activeStorageKey); localStorage.removeItem(activeOpeningKey); }
      else { resetPending.current = false; persistStore(data, localStorage, activeStorageKey); }
      setStorageError(false);
    } catch { setToast(''); setStorageError(true); }
  }, [data]);
  useLayoutEffect(() => {
    // Initial fixture loading is not a delivery; all later accepted notices use this queue.
    if (wasOnboarded.current) {
      const incoming = data.notices.filter(n => !receivedIds.current.has(n.id));
      if (incoming.length) {
        setToast('');
        const entries: BannerItem[] = incoming.map(n => {
          const pendingConflict = data.conflicts.find(c => c.noticeId === n.id && c.status === 'pending');
          const createdSuggestion = data.suggestions.some(s => s.thong_bao_goc_id === n.id);
          const level = classifyAlertLevel(n, {
            createdConflict: Boolean(pendingConflict),
            createdSuggestion,
          });
          return { notice: n, level, conflictId: pendingConflict?.id };
        });
        setBanners(prev => [...prev, ...entries]);

        const fresh = entries.filter(e => !alerted.current.has(e.notice.id));
        if (fresh.length) {
          fresh.forEach(e => alerted.current.add(e.notice.id));
          setData(prev => ({...prev, alertedIds:[...new Set([...prev.alertedIds,...fresh.map(e=>e.notice.id)])]}));
          // Process lower priority first so urgent takes precedence if multiple arrive in one batch
          const order: Record<AlertLevel, number> = { normal: 0, task: 1, conflict: 2, urgent: 3 };
          [...fresh]
            .sort((a, b) => order[a.level] - order[b.level])
            .forEach(entry => {
              notifyUser({
                eventId: entry.notice.id,
                level: entry.level,
                soundEnabled: data.soundEnabled,
                vibrationEnabled: data.vibrationEnabled,
                onAudioBlocked: () => {
                  setAudioNeedsUnlock(true);
                  setSoundError('Âm báo đang bị trình duyệt tạm dừng. Chạm "Bật lại âm thanh" để cho phép phát; banner vẫn hoạt động.');
                },
              });
            });
        }
      }
    }
    receivedIds.current = new Set(data.notices.map(n => n.id));
    wasOnboarded.current = data.onboarded;
  }, [data.notices, data.conflicts, data.suggestions, data.onboarded, data.soundEnabled, data.vibrationEnabled]);
  useEffect(() => {
    if (!banner) return;
    const duration = banner.level === 'urgent' ? 8500 : banner.level === 'conflict' ? 8000 : banner.level === 'task' ? 5000 : 4500;
    const timer = setTimeout(() => dismissBanner(banner.notice.id), duration);
    return () => clearTimeout(timer);
  }, [banner,dismissBanner]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 2500); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    if (realtimeMode || screen !== 's02' || !data.onboarded) return;
    const timer = setTimeout(() => setData(prev => receive(prev, [urgentFixture(Date.now() + prev.clockOffset)])), 15000);
    return () => clearTimeout(timer);
  }, [screen, data.onboarded, data.enabled.join(',')]);
  useEffect(() => { const timer = setInterval(() => {tick(n=>n+1); setData(prev => fireReminders(prev, Date.now() + prev.clockOffset));}, 1000); return () => clearInterval(timer); }, []);
  const finishSetup = (mode: Store['mode'], enabled: Source[]) => {
    if (dataRef.current.soundEnabled) {
      void unlockAudio().then(ok => {
        setAudioNeedsUnlock(!ok);
        if (ok) setSoundError('');
      });
    }
    setData(prev => startDemo(prev, mode, enabled, realtimeMode));
    go('/s02');
    message(realtimeMode ? 'Đã sẵn sàng nhận thông báo realtime.' : mode === 'demo' ? 'Đã mở bộ dữ liệu demo mặc định.' : 'Đã lưu nguồn thông báo và quyền mô phỏng.');
  };
  const complete = (id: string) => { setData(prev => ({...prev, tasks: prev.tasks.map(t => t.id === id ? {...t, completed: !t.completed, reminderStoppedFor: !t.completed ? reminderKey(t) : undefined} : t)})); };
  const deleteTask = (id: string) => {
    const target = dataRef.current.tasks.find(t => t.id === id);
    if (!target) return;
    if (!window.confirm(`Xóa nhiệm vụ "${target.tieu_de}"? Thông báo gốc vẫn được giữ lại.`)) return;
    setData(prev => ({
      ...prev,
      tasks: prev.tasks.filter(t => t.id !== id),
      conflicts: prev.conflicts.filter(c => !(c.taskId === id && c.status === 'pending')),
    }));
    if (location.hash.startsWith(`#/s04/${id}`)) go(returnRoute.current);
    message('Đã xóa nhiệm vụ.');
  };
  const noticeFor = (id: string) => data.notices.find(n => n.id === id);
  const save = (draft: Suggestion, edit: boolean) => {
    const current = dataRef.current;
    const next = saveTask(current, draft, edit, Date.now()+current.clockOffset);
    if (next === current) return 'Chưa lưu. Hãy kiểm tra lại hạn nộp và trạng thái nhiệm vụ.';
    // Commit the draft before leaving the form so a failed write is retryable.
    try { persistStore(next, localStorage, activeStorageKey); }
    catch { return 'Chưa lưu được trên thiết bị. Hãy kiểm tra quyền lưu hoặc dung lượng trống rồi thử lại.'; }
    persisted.current = next;
    setStorageError(false);
    setData(next);
    go(edit ? `/s04/${draft.id}` : '/s02'); message(edit ? 'Đã cập nhật nhiệm vụ và giờ nhắc.' : 'Đã lưu nhiệm vụ. Nhịp học sẽ nhắc bạn trước hạn.');
  };
  const warp = () => {
    const now = Date.now()+data.clockOffset;
    const times = data.tasks.flatMap(t => pendingReminders(t,now).map(r => r.at)).sort((a,b)=>a-b);
    if (!times.length) {message('Không có lượt nhắc mới. Hãy lưu nhiệm vụ hoặc sửa hạn nộp.');return;}
    const target = Math.max(now,times[0]);
    setData(prev => fireReminders({...prev,clockOffset:target-Date.now()},target)); go('/s02'); message('Đã tua đến giờ nhắc gần nhất.');
  };
  const toggleSound = (enabled:boolean) => {
    setData(prev=>({...prev,soundEnabled:enabled})); setSoundError(''); setSoundTestStatus('');
    if (!enabled) { setAudioNeedsUnlock(false); return; }
    void unlockAudio().then(ok => {
      setAudioNeedsUnlock(!ok);
      if (!ok) setSoundError('Trình duyệt chưa cho phép âm thanh. Chạm lại công tắc hoặc nút thử để kích hoạt; banner vẫn hoạt động.');
    });
  };
  const toggleVibration = (enabled:boolean) => {
    setData(prev=>({...prev,vibrationEnabled:enabled}));
    setSoundTestStatus('');
  };
  const handleTestAlerts = async () => {
    setSoundError('');
    const result = await testAlertFeedback({
      soundEnabled: dataRef.current.soundEnabled,
      vibrationEnabled: dataRef.current.vibrationEnabled,
    });
    setSoundTestStatus(result.message);
    if (dataRef.current.soundEnabled && getAudioState() === 'running') {
      setAudioNeedsUnlock(false);
    }
  };
  const handleQuickUnlockAudio = () => {
    void unlockAudio().then(ok => {
      setAudioNeedsUnlock(!ok);
      if (ok) {
        setSoundError('');
        message('Đã kích hoạt âm thanh thông báo.');
      }
    });
  };
  const reset = () => {
    if (!window.confirm('Đặt lại demo? Toàn bộ thông báo, nhiệm vụ và lịch sử trên trình duyệt này sẽ bị xóa.')) return;
    generation.current++; stopCurrentAlert(); resetAlertMemory(); setCustomOpen(false); setConflictId(null); alerted.current.clear(); setSoundError(''); setSoundTestStatus(''); setAudioNeedsUnlock(false); setBanners([]); resetPending.current = true; setData(createStore()); go('/s01'); message('Đã đặt lại demo.');
  };
  const simulate = (kind: Parameters<typeof simulationFixture>[0]) => {
    if (!data.onboarded) return;
    setData(prev => receive(prev, [simulationFixture(kind, Date.now() + prev.clockOffset)]));
    go('/s02');
    phoneRef.current?.scrollIntoView({block:'nearest',behavior:'instant'});
    if (!data.enabled.includes('Teams')) message('Nguồn Teams đang tắt. Thông báo mô phỏng đã được lọc.');
  };
  const demoConflict = () => {
    const next = simulateConflict(data, Date.now()+data.clockOffset);
    if (next !== data) setData(next);
    else if (!data.conflicts.some(c=>c.status==='pending')) {
      message('Hãy bật Zalo và giữ bài Công nghệ Web trong mục chờ hoặc nhiệm vụ đang làm.');
      return;
    }
    go('/s02');
    phoneRef.current?.scrollIntoView({block:'nearest',behavior:'instant'});
  };
  const processRealtimeEvent = React.useCallback(async (msg: BroadcastNoticeEvent) => {
    if (!dataRef.current.onboarded) return;
    if (processingIdsRef.current.has(msg.id)) return;
    if (dataRef.current.notices.some(n => n.id === msg.id)) {
      await broadcastConnRef.current?.sendAck({ message_id: msg.id, status: 'processed' });
      return;
    }

    const capturedGen = generation.current;
    processingIdsRef.current.add(msg.id);

    const commitClassified = async (notice: Notice, update?: Parameters<typeof receiveClassified>[2]) => {
      const current = dataRef.current;
      if (generation.current !== capturedGen) return;
      if (!current.enabled.includes(notice.nguon)) {
        await broadcastConnRef.current?.sendAck({
          message_id: msg.id,
          status: 'filtered',
          error_message: `Nguồn ${notice.nguon} đang tắt trên máy nhận.`,
        });
        return;
      }
      if (current.notices.some(n => n.id === notice.id)) {
        await broadcastConnRef.current?.sendAck({ message_id: msg.id, status: 'processed' });
        return;
      }
      const next = receiveClassified(current, notice, update);
      try {
        persistStore(next, localStorage, activeStorageKey);
      } catch {
        setStorageError(true);
        await broadcastConnRef.current?.sendAck({
          message_id: msg.id,
          status: 'failed',
          error_message: 'Không thể lưu thông báo vào trình duyệt.',
        });
        return;
      }
      persisted.current = next;
      dataRef.current = next;
      setStorageError(false);
      setData(next);
      setReceivedCount(c => c + 1);
      await broadcastConnRef.current?.sendAck({ message_id: msg.id, status: 'processed' });
    };

    try {
      await broadcastConnRef.current?.sendAck({ message_id: msg.id, status: 'received' });
      if (generation.current !== capturedGen) return;

      if (msg.event_type === 'preset') {
        const now = Date.now() + dataRef.current.clockOffset;
        const demoPresetId = extractDemoPresetId(msg);
        if (demoPresetId) {
          const baseDateMs =
            typeof msg.base_date_ms === 'number' && Number.isFinite(msg.base_date_ms) && msg.base_date_ms > 0
              ? msg.base_date_ms
              : now;
          const notice = buildDemoPresetNotice(demoPresetId, msg.id, now, baseDateMs);
          await commitClassified(notice);
          return;
        }
        if (!isPresetId(msg.preset_id)) {
          await broadcastConnRef.current?.sendAck({
            message_id: msg.id,
            status: 'failed',
            error_message: 'Mã mẫu thông báo không hợp lệ.',
          });
          return;
        }
        const { notice, update } = buildPresetNotice(msg.preset_id, msg.id, now, dataRef.current);
        await commitClassified(notice, update);
        return;
      }

      const payload = (msg.payload || {}) as Partial<CustomNoticePayload>;
      const nguon = payload.nguon;
      const noi_dung = typeof payload.noi_dung === 'string' ? payload.noi_dung.trim() : '';
      if (!nguon || !SOURCES.includes(nguon) || !noi_dung) {
        await broadcastConnRef.current?.sendAck({
          message_id: msg.id,
          status: 'failed',
          error_message: 'Dữ liệu thông báo tự nhập không hợp lệ.',
        });
        return;
      }
      if (!dataRef.current.enabled.includes(nguon)) {
        await broadcastConnRef.current?.sendAck({
          message_id: msg.id,
          status: 'filtered',
          error_message: `Nguồn ${nguon} đang tắt trên máy nhận.`,
        });
        return;
      }

      const rawNotice: Notice = {
        id: msg.id,
        nguon,
        nguoi_gui: typeof payload.nguoi_gui === 'string' ? payload.nguoi_gui.trim() : '',
        tieu_de: typeof payload.tieu_de === 'string' && payload.tieu_de.trim() ? payload.tieu_de.trim() : 'Thông báo tự nhập',
        noi_dung,
        thoi_gian_nhan: new Date(Date.now() + dataRef.current.clockOffset).toISOString(),
        da_doc: false,
        loai: 'thong_bao_chung',
        khan: false,
      };

      setAnalyzingCount(c => c + 1);
      let result: Awaited<ReturnType<typeof classify>>;
      try {
        result = await classify(rawNotice, dataRef.current);
      } finally {
        setAnalyzingCount(c => Math.max(0, c - 1));
      }
      if (generation.current !== capturedGen) return;
      await commitClassified(result.notice, result.update);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi xử lý thông báo.';
      await broadcastConnRef.current?.sendAck({
        message_id: msg.id,
        status: 'failed',
        error_message: errMsg,
      });
    } finally {
      processingIdsRef.current.delete(msg.id);
    }
  }, []);

  // Auto-subscribe ALL onboarded Receivers to the Broadcast channel (no pairing code required)
  useEffect(() => {
    if (!isRealtimeConfigured() || !data.onboarded) {
      setRealtimeConn('disconnected');
      return;
    }
    let cancelled = false;
    const conn = connectReceiverBroadcast({
      onStatusChange: status => {
        if (!cancelled) setRealtimeConn(status);
      },
      onNotice: event => {
        if (!cancelled) void processRealtimeEvent(event);
      },
    });
    broadcastConnRef.current = conn;
    return () => {
      cancelled = true;
      broadcastConnRef.current = null;
      conn.unsubscribe();
    };
  }, [data.onboarded, reconnectNonce, processRealtimeEvent]);

  const handleResetRealtimeSession = () => {
    if (!window.confirm('Làm sạch phiên demo realtime trên máy này? Dữ liệu trên các máy khác không bị ảnh hưởng.')) return;
    generation.current++;
    processingIdsRef.current.clear();
    setReceivedCount(0);
    setCustomOpen(false);
    setConflictId(null);
    stopCurrentAlert();
    resetAlertMemory();
    alerted.current.clear();
    setBanners([]);
    resetPending.current = true;
    setData(createStore());
    go('/s01');
    message('Đã làm sạch phiên demo.');
  };

  const sendCustom = async (fields: {nguon:Source;nguoi_gui:string;tieu_de:string;noi_dung:string;lich_id?:string}) => {
    const currentGeneration = generation.current;
    const session = customSession.current;
    const notice:Notice = {...fields,id:`custom-${crypto.randomUUID()}`,thoi_gian_nhan:new Date(Date.now()+data.clockOffset).toISOString(),da_doc:false,loai:'thong_bao_chung',khan:false};
    if (!dataRef.current.enabled.includes(notice.nguon)) return;
    const result = await classify(notice,dataRef.current);
    if (currentGeneration !== generation.current) return;
    setData(prev => receiveClassified(prev,result.notice,result.update));
    // A late response must not discard a newer form or interrupt a task edit.
    if (session !== customSession.current) return;
    setCustomOpen(false);
    if (!location.hash.startsWith('#/s03/') && !location.hash.startsWith('#/s04/')) go('/s02');
  };
  const activeConflict = data.conflicts.find(c=>c.id===conflictId && c.status==='pending');
  const screenTrigger = useRef<HTMLButtonElement | null>(null);
  const openCustom = () => {
    const trigger = document.activeElement;
    screenTrigger.current = trigger instanceof HTMLButtonElement ? trigger : null;
    customSession.current++;
    setCustomOpen(true);
    phoneRef.current?.scrollIntoView({block:'nearest',behavior:'instant'});
  };
  useLayoutEffect(() => {
    if (!activeConflict && !customOpen && screenTrigger.current) {
      const target = screenTrigger.current.isConnected ? screenTrigger.current : mainRef.current;
      target?.focus({preventScroll:true});
      screenTrigger.current = null;
    }
  }, [activeConflict, customOpen]);
  const markRead = (ids: string[]) => {
    const selected = new Set(ids);
    setData(prev => ({...prev,notices:prev.notices.map(n=>selected.has(n.id) && !n.da_doc ? {...n,da_doc:true} : n)}));
  };
  let content: React.ReactNode;
  if (screen === 's01') content = <Setup key={route} data={data} onSound={toggleSound} onVibration={toggleVibration} onTestAlerts={() => void handleTestAlerts()} soundError={soundError} soundTestStatus={soundTestStatus} onGrant={() => setData(prev=>({...prev,permissions:[...new Set([...prev.permissions,...prev.enabled])]}))} onSources={enabled => setData(prev => ({...prev, enabled}))} onFinish={finishSetup} onBack={() => go('/s02')}/>;
  else if (screen === 's03') {
    const edit = route.split('/')[2] === 'edit'; const id = route.split('/')[3];
    const item = (edit ? data.tasks : data.suggestions).find(t => t.id === id);
    content = item?.trang_thai === 'da_huy' ? <div className="narrow">
      <h1>{edit ? 'Nhiệm vụ đã hủy' : 'Đề xuất đã hủy'}</h1>
      <p className="page-intro">Bạn vẫn có thể xem thông báo gốc trong mục Thông báo.</p>
      <button className="button primary" onClick={()=>go(edit ? `/s04/${id}` : '/s02')}>{edit ? 'Xem chi tiết' : 'Về trang chủ'}</button>
    </div> : item ? <TaskForm key={route} item={item} notice={noticeFor(item.thong_bao_goc_id)} edit={edit} now={Date.now()+data.clockOffset} onSave={draft => save(draft,edit)} onCancel={() => go(edit ? `/s04/${id}` : '/s02')} onDrop={() => { setData(prev => ({...prev,suggestions:prev.suggestions.filter(s => s.id !== id), consumed:[...new Set([...prev.consumed, item.thong_bao_goc_id])]})); go('/s02'); message('Đã bỏ đề xuất. Thông báo gốc vẫn được giữ.'); }}/> : <Missing go={() => go('/s02')}/>;
  } else if (screen === 's04') { const task = data.tasks.find(t => t.id === route.split('/')[2]); content = task ? <TaskDetail key={task.id} task={task} data={data} onBack={() => go(returnRoute.current)} onEdit={() => go(`/s03/edit/${task.id}`)} onComplete={() => complete(task.id)} onCancelTask={() => setData(prev=>({...prev,tasks:prev.tasks.map(t=>t.id===task.id?{...t,trang_thai:'da_huy',reminderStoppedFor:reminderKey(t)}:t)}))}/> : <Missing go={() => go(returnRoute.current)}/>; }
  else if (screen === 'schedule') {
    const sub = route.split('/')[2];
    const initialMode: ScheduleViewMode | undefined = sub === 'list' ? 'list' : sub === 'month' ? 'month' : undefined;
    content = <ScheduleTab data={visibleData} initialMode={initialMode} onComplete={complete} onOpenDetail={id => { returnRoute.current = '/schedule'; go(`/s04/${id}`); }} onEdit={id => { returnRoute.current = '/schedule'; go(`/s03/edit/${id}`); }} onDelete={deleteTask} onOpenNotice={noticeId => go(`/notifications/${noticeId}`)}/>;
  }
  else if (screen === 'notifications') content = <NotificationFeed key={route} data={visibleData} initialOpen={route.split('/')[2] || null} onRead={markRead} onOpenAll={() => go('/notifications')}/>;
  else content = <Home onOpenAll={id => go(id ? `/notifications/${id}` : '/notifications')} onOpenScheduleList={() => go('/schedule/list')} data={visibleData} onSuggestion={id => go(`/s03/new/${id}`)} onTask={id => { returnRoute.current = '/s02'; go(`/s04/${id}`); }} onComplete={complete} onRead={markRead}/>;
  return <div className={`demo-stage ${phoneOnly ? 'phone-only' : ''}`}>
    <button type="button" className="stage-toggle" aria-pressed={phoneOnly} onClick={() => setPhoneOnly(v => !v)}>
      {phoneOnly ? <><PanelLeft size={15}/>Hiện bảng điều khiển</> : <><Maximize2 size={15}/>Chỉ hiện điện thoại</>}
    </button>
    <div className="presenter-tools" inert={!!activeConflict || customOpen}><aside className="presentation" aria-label="Giới thiệu bản trải nghiệm">
      <a className="presentation-brand" href={data.onboarded ? '#/s02' : '#/s01'}><span className="brand-mark"><BookOpen size={27}/></span>nhịp học<span>.</span></a>
      <div className="presentation-kicker"><span/>KHÔNG GIAN DÀNH CHO SINH VIÊN</div>
      <h2>Một nhịp học<br/><em>nhẹ nhàng hơn.</em></h2>
      <p>Thông báo quan trọng và việc cần làm,<br/>gọn trong một nơi.</p>
      <div className="presentation-art" aria-hidden="true"><div className="art-orbit"/><div className="art-paper"><BookOpen size={28}/><span/><span/><span/></div><span className="art-check"><Check size={24}/></span><span className="art-spark">✳</span></div>
      <div className="presentation-foot"><span className="live-dot"/>Mở bằng link · Không cần cài đặt</div>
    </aside>
    {realtimeMode && <ReceiverRoomPanel
      connection={realtimeConn}
      analyzingCount={analyzingCount}
      receivedCount={receivedCount}
      onboarded={data.onboarded}
      onResetSession={handleResetRealtimeSession}
      onReconnect={() => setReconnectNonce(n => n + 1)}
    />}
    <section className="simulation-panel panel" aria-labelledby="simulation-title">
      <h2 id="simulation-title">Bảng điều khiển mô phỏng</h2>
      <p>{data.onboarded ? (data.enabled.includes('Teams') ? 'Gửi từ Teams · Nguồn đang bật.' : 'Teams đang tắt · Thông báo gửi thử sẽ bị lọc.') : 'Hoàn tất thiết lập trong điện thoại để gửi thông báo.'}</p>
      <div className="simulation-actions"><button className="button secondary" disabled={!data.onboarded || !data.enabled.length} onClick={openCustom}>Gửi thông báo tự nhập</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={() => simulate('regular')}><Bell size={18}/>Gửi thông báo</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={() => simulate('assignment')}><ListTodo size={18}/>Gửi thông báo bài tập</button>
        <button className="button secondary destructive" disabled={!data.onboarded} onClick={() => simulate('urgent')}><TriangleAlert size={18}/>Gửi thông báo khẩn cấp</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={demoConflict}><Clock3 size={18}/>Gửi tin mâu thuẫn hạn nộp</button>
        <button className="button text" onClick={reset}><RotateCcw size={18}/>Đặt lại demo</button>
      </div>
      <small>Rung khi tab đang hiển thị và thiết bị hỗ trợ. Reset xoá dữ liệu của demo này.</small>
    </section></div>
    <div className="device-area"><p className="device-caption">CHẠM ĐỂ TRẢI NGHIỆM</p>
    <div className={`phone-frame screen-${screen}`}>

      <div className="device-status" aria-hidden="true"><strong>{timeOnly(new Date(Date.now()+data.clockOffset).toISOString())}</strong><span className="device-camera"/><div><Signal size={14}/><Wifi size={14}/><BatteryFull size={18}/></div></div>
      <div className="app-shell" ref={phoneRef}>
      {banner && !activeConflict && !customOpen && <PhoneBanner key={banner.notice.id} item={banner}
        onDismiss={()=>dismissBanner(banner.notice.id)}
        onOpen={()=>{
          dismissBanner(banner.notice.id);
          if (banner.level === 'conflict' && banner.conflictId && data.conflicts.some(c => c.id === banner.conflictId && c.status === 'pending')) {
            setConflictId(banner.conflictId);
          } else {
            go(`/notifications/${banner.notice.id}`);
          }
        }}/>}
      <div className="phone-content" inert={!!activeConflict || customOpen}><header className="topbar"><a href={data.onboarded ? '#/s02' : '#/s01'} className="mobile-brand"><span><BookOpen size={21}/></span>nhịp học.</a>{data.onboarded && data.soundEnabled && audioNeedsUnlock && <button type="button" className="audio-unlock-pill" onClick={handleQuickUnlockAudio}><Volume2 size={14}/>Bật lại âm thanh</button>}</header>
      {toast && !activeConflict && !customOpen && <div className="toast" role="status"><CircleCheck size={19}/><span>{toast}</span><button aria-label="Đóng thông báo trạng thái" onClick={() => setToast('')}><X size={16}/></button></div>}
      <div className="app-scroll" ref={scrollRef}><main tabIndex={-1} ref={mainRef}>
        {soundError && screen !== 's01' && <p className="hint" role="status">{soundError}</p>}{storageError && <p className="inline-error" role="alert">Trình duyệt không cho lưu dữ liệu. Dữ liệu hiện tại chỉ giữ đến khi tải lại trang.</p>}
        {screen==='s02' && data.conflicts.some(c=>c.status==='pending') && <section className="conflict-list" aria-label="Hạn cần đối chiếu"><h2>Hạn cần đối chiếu</h2>{data.conflicts.filter(c=>c.status==='pending').map(c=><button className="review-link-row" key={c.id} onClick={event=>{screenTrigger.current=event.currentTarget;setConflictId(c.id);}}>Đối chiếu: {[...data.tasks,...data.suggestions].find(t=>t.id===c.taskId)?.tieu_de || c.taskId}<ChevronRight aria-hidden="true" size={18}/></button>)}</section>}
        <SummaryContext.Provider value={{cache:data.summaryCache, save:(id,summary)=>setData(prev=>({
          ...prev,summaryCache:{...prev.summaryCache,[id]:summary},
        }))}}>{content}</SummaryContext.Provider>
        {interview && <section className="interview-panel" aria-label="Chế độ phỏng vấn"><div><strong>Chế độ phỏng vấn</strong><small>Đồng hồ mô phỏng: {formatDate(Date.now()+data.clockOffset)}</small></div><button className="button secondary" onClick={warp}><FastForward size={16}/>Tua đến giờ nhắc</button><button className="button secondary" onClick={reset}><RotateCcw size={16}/>Đặt lại demo</button></section>}
      </main></div>
      {data.onboarded && (screen === 's01' || screen === 's02' || screen === 'schedule' || screen === 'notifications') && <nav className="bottom-nav" aria-label="Điều hướng ứng dụng"><a href="#/s02" className={screen === 's02' ? 'active' : ''} aria-current={screen === 's02' ? 'page' : undefined}><LayoutDashboard size={21}/><span>Trang chủ</span></a><a href="#/schedule" className={screen === 'schedule' ? 'active' : ''} aria-current={screen === 'schedule' ? 'page' : undefined}><CalendarDays size={21}/><span>Lịch</span></a><a href="#/notifications" className={screen === 'notifications' ? 'active' : ''} aria-current={screen === 'notifications' ? 'page' : undefined}><Bell size={21}/><span>Thông báo</span></a><a href="#/s01" className={screen === 's01' ? 'active' : ''} aria-current={screen === 's01' ? 'page' : undefined}><Settings2 size={21}/><span>Nguồn tin</span></a></nav>}

      </div>
      {customOpen && <CustomNotice tasks={data.tasks} enabled={data.enabled} onSend={sendCustom} onClose={() => setCustomOpen(false)}/>}
      {activeConflict && <ConflictScreen key={activeConflict.id} conflict={activeConflict} data={data}
        onClose={()=>setConflictId(null)} onChoose={choice=>{
          setData(prev=>resolveConflict(prev,activeConflict.id,choice,Date.now()+prev.clockOffset));
          setConflictId(null);
        }}/>}
      </div><div className="device-home" aria-hidden="true"><span/></div>
    </div><p className="device-hint">Bản trải nghiệm MVP · Dữ liệu được lưu trên trình duyệt của bạn</p></div>
  </div>;

}
function Setup({data,onSources,onSound,onVibration,onTestAlerts,soundError,soundTestStatus,onGrant,onFinish,onBack}: {data: Store; onSound:(enabled:boolean)=>void; onVibration:(enabled:boolean)=>void; onTestAlerts:()=>void; onGrant:()=>void; soundError:string; soundTestStatus:string; onSources:(enabled:Source[])=>void; onFinish: (mode: Store['mode'], enabled: Source[])=>void; onBack:()=>void}) {
  const selected = data.enabled;
  const granted = selected.length > 0 && selected.every(s=>data.permissions.includes(s));
  const descriptions: Record<Source,string> = {Teams:'Lớp học, bài tập và thay đổi lịch học',Gmail:'Email từ giảng viên và nhà trường',Zalo:'Thông báo trong nhóm lớp',eHust:'Thông tin từ cổng đào tạo'};
  return <div className="narrow setup"><h1>Đón thông báo.<br/><span>Chủ động việc học.</span></h1><p className="page-intro">Chọn nơi bạn thường nhận thông tin. Nhịp học sẽ giúp bạn nhận ra điều quan trọng và lưu lại việc cần làm.</p><section className="panel setup-panel"><div className="section-title"><div><Link2 size={20}/><h2>Nguồn thông báo của bạn</h2></div><span className="muted">{selected.length}/4 đã chọn</span></div><div className="source-options">{SOURCES.map(nguon => <label className={`source-option ${selected.includes(nguon) ? 'selected' : ''}`} key={nguon}><SourceIcon nguon={nguon}/><span><strong>{nguon}</strong><small>{descriptions[nguon]}</small><small className="source-status">Quyền mô phỏng: {data.permissions.includes(nguon) ? 'Đã cấp' : 'Chưa cấp'} · {selected.includes(nguon) ? 'Đang bật' : 'Đang tắt'}</small><small className="source-status">Lần nhận cuối: <time>{sourceTime(lastReceived(data,nguon))}</time></small></span><input type="checkbox" checked={selected.includes(nguon)} onChange={() => {onSources(selected.includes(nguon) ? selected.filter(s=>s!==nguon) : [...selected,nguon]);}}/></label>)}</div><div className="privacy-note"><ShieldCheck size={21}/><p><strong>Bạn đang dùng bản mô phỏng</strong><br/>Không đăng nhập, không đọc tài khoản thật. Quyền và thông báo đều được giả lập ngay trên trình duyệt.</p></div><button className={`button permission ${granted ? 'granted' : ''}`} onClick={onGrant}>{granted ? <CheckCheck size={18}/> : <ShieldCheck size={18}/>}Cấp quyền mô phỏng{granted && <span>Đã cấp</span>}</button>{selected.length === 0 && <p className="hint">Bạn đã tắt tất cả nguồn. Hãy chọn ít nhất một nguồn để nhận thông báo mới.</p>}<div className="alert-settings"><label className="sound-option"><input type="checkbox" checked={data.soundEnabled} onChange={e=>onSound(e.target.checked)}/>Âm thanh thông báo</label><label className="sound-option"><input type="checkbox" checked={data.vibrationEnabled} onChange={e=>onVibration(e.target.checked)}/>Rung khi có thông báo</label><button type="button" className="button secondary test-alert-btn" onClick={onTestAlerts}><Volume2 size={16}/>Thử âm thanh và rung</button></div><p className="hint">Bật âm thanh và nhấn Tiếp tục để trình duyệt cho phép phát tự động khi có tin mới. Khi tải lại trang, chạm nút bật lại nếu trình duyệt tạm dừng.</p>{soundTestStatus && <p className="hint" role="status">{soundTestStatus}</p>}{soundError && <p className="hint" role="status">{soundError}</p>}<div className="setup-actions"><button className="button primary" onClick={() => onFinish('custom',selected)}>Tiếp tục<ArrowRight size={18}/></button><button className="button text" onClick={() => onFinish('demo',[...SOURCES])}>Để sau</button></div>{data.onboarded && <button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Quay lại trang chủ</button>}</section><p className="under-note"><ShieldCheck size={14}/>Cấu hình được lưu riêng trên trình duyệt này.</p></div>;
}
function Home({data,onSuggestion,onTask,onComplete,onRead,onOpenAll,onOpenScheduleList}: {data: Store; onSuggestion:(id:string)=>void; onTask:(id:string)=>void; onComplete:(id:string)=>void; onRead:(ids:string[])=>void; onOpenAll:(id?:string)=>void; onOpenScheduleList:()=>void}) {
  const suggestionsRef = useRef<HTMLDetailsElement>(null);
  const [taskFilter,setTaskFilter] = useState('all');
  const unread = data.notices.filter(n=>n.khan && !n.da_doc);
  const now = Date.now()+data.clockOffset;
  const ordered = sortedTasks(data.tasks);
  const reminders = ordered.filter(t => t.trang_thai !== 'da_huy' && !t.completed &&
    now < epoch(t.thoi_gian) && t.notifiedFor === reminderKey(t));
  const tasks = ordered.filter(t => taskFilter === 'all' ||
    (t.trang_thai !== 'da_huy' && (taskFilter === 'done' ? t.completed : !t.completed)));
  return <>
  <div className="overview-stats"><button type="button" className="tasks-stat" onClick={onOpenScheduleList}><span className="stat-icon green"><ListTodo size={21}/></span><div><strong>{data.tasks.filter(t=>t.trang_thai!=='da_huy' && !t.completed).length}</strong><span>Việc cần làm</span></div></button><button className="pending-stat" aria-controls="pending-suggestions" onClick={() => { const section = suggestionsRef.current; if (section) { section.open = true; section.querySelector('summary')?.focus({preventScroll:true}); section.scrollIntoView({block:'start', behavior:'instant'}); } }}><span className="stat-icon amber"><Sparkles size={21}/></span><div><strong>{data.suggestions.length}</strong><span>Chờ bạn xác nhận</span></div></button><div><span className="stat-icon coral"><BellRing size={21}/></span><div><strong>{unread.length}</strong><span>Cảnh báo chưa đọc</span></div></div><div className="source-stat"><span className="live-dot"/><div><strong>{data.enabled.length} nguồn đang bật</strong><span>{data.enabled.join(' · ') || 'Chưa bật nguồn nào'}</span></div></div></div>
  <details id="pending-suggestions" ref={suggestionsRef} className="suggestions-disclosure" ><summary><Sparkles size={18}/><span>Chờ xác nhận</span>{' '}<span className="pending-count">{data.suggestions.length}</span></summary><section className="section-block">{data.suggestions.length ? <div className="suggestion-list">{data.suggestions.map(s=>{const n=data.notices.find(n=>n.id===s.thong_bao_goc_id);return <button className="suggestion-card" key={s.id} onClick={()=>onSuggestion(s.id)}><div className="suggestion-top"><span className="course-label">{s.mon_hoc}</span>{n&&<Badge nguon={n.nguon}/>}</div><h3>{s.tieu_de}</h3><p>{s.requirements}</p>{s.dia_diem && <small>{s.dia_diem}</small>}{s.thay_doi?.map((c,i)=><small className="change-history" key={i}>{c.gia_tri_cu} → {c.gia_tri_moi}</small>)}<div className="suggestion-bottom"><span className={s.thoi_gian ? '' : 'needs-date'}><Clock3 size={14}/>{s.thoi_gian ? `Hạn ${formatDate(s.thoi_gian)}` : 'Cần bổ sung hạn nộp'}</span><span className="review-link">Kiểm tra<ArrowRight size={15}/></span></div></button>})}</div>:<Empty>Bạn đã xem hết đề xuất. Việc đã lưu nằm ngay bên dưới.</Empty>}</section>
  </details>
  {reminders.length > 0 && <section className="reminder-panel" role="alert" aria-label="Lời nhắc trước hạn"><SectionTitle icon={BellRing} tieu_de="Đến giờ nhắc bạn" count={reminders.length}/>{reminders.map(t => <ReminderRow key={t.id} task={t} onTask={onTask}/>)}</section>}

  <div className="dashboard-columns"><div className="primary-column"><details className="tasks-disclosure"><summary>Nhiệm vụ đã lưu · {data.tasks.length}</summary><section className="section-block"><SectionTitle icon={ListTodo} tieu_de="Nhiệm vụ đã lưu" count={data.tasks.length}><button type="button" className="button text" onClick={onOpenScheduleList}>Mở trong Lịch<ChevronRight size={14}/></button></SectionTitle><div className="task-toolbar"><div className="tabs" aria-label="Lọc nhiệm vụ">{[['all','Tất cả'],['active','Cần làm'],['done','Hoàn thành']].map(([key,label])=><button className={taskFilter===key?'selected':''} aria-pressed={taskFilter===key} key={key} onClick={()=>setTaskFilter(key)}>{label}</button>)}</div><span className="sort-label"><Clock3 size={13}/>Hạn gần nhất</span></div><div className="task-list">{tasks.length ? tasks.map(t => {
    const active = !t.completed && t.trang_thai !== 'da_huy';
    const overdue = active && epoch(t.thoi_gian) <= now;
    return <div className={`task-row ${t.completed?'completed':''}`} key={t.id}><button className="check-task" disabled={t.trang_thai==='da_huy'} aria-label={`${t.completed ? 'Đánh dấu chưa hoàn thành' : 'Hoàn thành nhanh'}: ${t.tieu_de}`} onClick={()=>onComplete(t.id)}>{t.completed?<CircleCheck size={23}/>:<Circle size={23}/>}</button><button className="task-main" onClick={()=>onTask(t.id)}><span className="task-course">{t.mon_hoc}</span><strong>{t.tieu_de}</strong>{active && <span className={`priority ${t.priority || 'medium'}`}>Ưu tiên: {priorityNames[t.priority || 'medium']}</span>}<span className={`task-due ${overdue?'overdue':''}`}><Clock3 size={13}/>{formatDate(t.thoi_gian)}{active && <span>{formatCountdown(t.thoi_gian,now).text}</span>}{t.trang_thai==='da_huy'&&<span>Đã hủy</span>}{t.completed&&t.trang_thai!=='da_huy'&&<span className="completed-label">Đã hoàn thành</span>}</span></button><button className="icon-button" aria-label={`Xem chi tiết: ${t.tieu_de}`} onClick={()=>onTask(t.id)}><ChevronRight size={19}/></button></div>;
  }):<Empty>{data.tasks.length ? 'Chưa có nhiệm vụ trong mục này.' : 'Chưa có nhiệm vụ nào. Xác nhận một đề xuất để bắt đầu.'}</Empty>}</div></section>
  </details><div className="gentle-note"><span><BookOpen size={25}/></span><p>Mỗi việc nhỏ được ghi lại,<br/><strong>là một điều bớt phải nhớ.</strong></p><span className="gentle-decoration" aria-hidden="true">✳</span></div></div>
  <aside className="notifications-column"><NotificationFeed data={data} preview onRead={onRead} onOpenAll={onOpenAll}/></aside></div></>;
}
function ReminderRow({task, onTask}: {task:Task; onTask:(id:string)=>void}) {
  const key = reminderKey(task);
  const delivery = task.reminderDeliveries?.filter(d => d.key === key).at(-1);
  const scheduled = delivery ? epoch(delivery.scheduledAt) : reminderTime(task);
  const minutes = Math.round((epoch(task.thoi_gian) - scheduled) / 60000);
  const lead = minutes === 1440 ? '1 ngày' : minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`;
  const round = delivery?.round ?? 1;
  return <button className="reminder-row" onClick={() => onTask(task.id)}>
    <Bell size={20}/><span><strong>{task.tieu_de}</strong>
      <small>Nhắc trước {lead} · Lượt {round}/{task.repeatReminder || round === 2 ? 2 : 1} · Hạn {formatDate(task.thoi_gian)}</small>
    </span><ChevronRight size={18}/>
  </button>;
}

function NotificationFeed({data,preview=false,initialOpen=null,onRead,onOpenAll}: {data:Store; preview?:boolean; initialOpen?:string|null; onRead:(ids:string[])=>void; onOpenAll:(id?:string)=>void}) {
  const [open,setOpen] = useState<string|null>(initialOpen);
  const [summaryOpen,setSummaryOpen] = useState(false);
  const [summary,setSummary] = useState<Summary|null>(null);
  const [summaryStatus,setSummaryStatus] = useState('');
  const [summaryPeriod,setSummaryPeriod] = useState<'hom_nay'|'tu_lan_mo_truoc'|'7_ngay'|null>(null);
  const expandedRef = useRef<HTMLElement>(null);
  useEffect(() => { if (open) { onRead([open]); expandedRef.current?.focus({preventScroll:true}); expandedRef.current?.scrollIntoView({block:'nearest',behavior:'instant'}); } }, [open]);
  const [noticeFilter,setNoticeFilter] = useState('all');
  const [sourceFilter,setSourceFilter] = useState('all');
  const [typeFilter,setTypeFilter] = useState('all');
  const [readFilter,setReadFilter] = useState('all');
  const [noticeSort,setNoticeSort] = useState('newest');
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [page,setPage] = useState(1);
  const activeFilterCount = (sourceFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0) + (readFilter !== 'all' ? 1 : 0) + (noticeSort !== 'newest' ? 1 : 0);
  const feedRef = useRef<HTMLElement>(null);
  const currentNotice = data.notices.find(n=>n.id===open);
  const now = Date.now()+data.clockOffset;
  const filteredNotices = data.notices.filter(n=>(noticeFilter === 'all' || (noticeFilter === 'urgent' ? n.khan : !n.khan)) && (sourceFilter === 'all' || n.nguon === sourceFilter) && (typeFilter === 'all' || n.loai === typeFilter) && (readFilter === 'all' || n.da_doc === (readFilter === 'read'))).sort((a,b)=>(noticeSort === 'oldest' ? 1 : -1) * (Date.parse(a.thoi_gian_nhan)-Date.parse(b.thoi_gian_nhan)));
  const unreadIds = filteredNotices.filter(n=>!n.da_doc).map(n=>n.id);
  const resetFilters = () => {
    setNoticeFilter('all'); setSourceFilter('all'); setTypeFilter('all'); setReadFilter('all'); setPage(1); setOpen(null);
  };
  const pageCount = Math.max(1,Math.ceil(filteredNotices.length/10));
  const currentPage = Math.min(page,pageCount);
  const displayedNotices = preview ? data.notices.slice(0,3) : filteredNotices.slice((currentPage-1)*10,currentPage*10);
  const changePage = (next:number) => { setPage(next); setOpen(null); feedRef.current?.scrollIntoView({block:'start',behavior:'instant'}); };
  const summarize = async (moc:'hom_nay'|'tu_lan_mo_truoc'|'7_ngay') => {
    setSummaryPeriod(moc);
    const den = new Date(now).toISOString();
    const start = moc === '7_ngay' ? now-7*86400000 : moc === 'tu_lan_mo_truoc' ? (Number.isFinite(previousOpening) && previousOpening <= now ? previousOpening : now) : epoch(inputDate(now).slice(0,10)+'T00:00');
    const notices = data.notices.filter(n=>Date.parse(n.thoi_gian_nhan)>=start && Date.parse(n.thoi_gian_nhan)<=now);
    setSummary(null);
    if (!notices.length) { setSummaryStatus('Không có thông báo trong mốc này.'); return; }
    setSummaryStatus('Đang tóm tắt…');
    try {
      const results:Summary[] = [];
      for (let i=0;i<notices.length;i+=50) {
        const batch = notices.slice(i,i+50);
        const result = await post('summarize',{moc,tu:new Date(start).toISOString(),den,thoi_gian_hien_tai:den,thong_bao:batch.map(({id,nguon,tieu_de,noi_dung,thoi_gian_nhan,loai,khan})=>({id,nguon,tieu_de,noi_dung,thoi_gian_nhan,loai,khan}))});
        if (!validSummary(result,batch)) throw new Error('Tóm tắt không đầy đủ');
        results.push(result);
      }
      setSummary({tong_quan:results.map(r=>r.tong_quan).join(' · '),muc:results.flatMap(r=>r.muc).sort((a,b)=>Number(b.khan)-Number(a.khan)||(a.thoi_gian?Date.parse(a.thoi_gian):Infinity)-(b.thoi_gian?Date.parse(b.thoi_gian):Infinity)),so_thong_bao:notices.length}); setSummaryStatus('');
    } catch {
      setSummaryStatus('Tóm tắt nhanh (không dùng AI)');
      setSummary(summarizeBatchLocal(notices));
    }
  };
  return <>
  {currentNotice && <section ref={expandedRef} tabIndex={-1} className="expanded-notice" aria-label="Nội dung thông báo"><div className="section-title"><div><MessageSquare size={18}/><h2>Nội dung thông báo</h2></div><button className="icon-button" aria-label="Đóng nội dung thông báo" onClick={()=>setOpen(null)}><X size={19}/></button></div><Badge nguon={currentNotice.nguon}/><span className="received">Nhận lúc {formatDate(Date.parse(currentNotice.thoi_gian_nhan))} · {currentNotice.da_doc ? 'Đã đọc' : 'Chưa đọc'}</span><h3>{currentNotice.tieu_de}</h3><QuickSummary key={currentNotice.id} notice={currentNotice}/><p className="notice-original-text">{currentNotice.noi_dung}</p>{currentNotice.canh_bao_ai && <p className="ai-warning" role="status">{currentNotice.canh_bao_ai}</p>}{currentNotice.oldInfo && <div className={`room-change ${currentNotice.changeField && currentNotice.changeField !== 'dia_diem' ? 'schedule-change' : ''}`}><div><small>THÔNG TIN CŨ</small><s>{currentNotice.changeField === 'thoi_gian' ? formatDate(currentNotice.oldInfo) : currentNotice.changeField === 'trang_thai' ? (currentNotice.oldInfo==='da_luu'?'Đã lưu':'Chờ xác nhận') : currentNotice.oldInfo}</s></div><ArrowRight size={22}/><div><small>{currentNotice.changeField === 'thoi_gian' ? 'HẠN ĐỀ XUẤT' : currentNotice.changeField === 'trang_thai' ? 'TRẠNG THÁI MỚI' : 'PHÒNG MỚI · CẦN ĐẾN'}</small><strong>{currentNotice.changeField === 'thoi_gian' ? formatDate(currentNotice.newInfo || '') : currentNotice.changeField === 'trang_thai' ? 'Đã hủy' : currentNotice.newInfo}</strong></div>{(!currentNotice.changeField || currentNotice.changeField==='dia_diem') && <MapPin size={28}/>}</div>}<button className="button secondary" disabled={currentNotice.da_doc} onClick={()=>onRead([currentNotice.id])}><CheckCheck size={17}/>{currentNotice.da_doc ? 'Đã đọc thông báo' : 'Đánh dấu đã đọc'}</button></section>}
<section ref={feedRef} className="notifications"><SectionTitle icon={Bell} tieu_de={preview ? "Thông báo mới nhất" : "Thông báo"} count={preview ? data.notices.length : filteredNotices.length}>{preview ? <button className="button text" onClick={()=>onOpenAll()}>Xem tất cả<ChevronRight size={14}/></button> : <div className="notification-header-actions"><button type="button" className={`button text filter-toggle-btn ${filtersOpen || activeFilterCount > 0 ? 'active' : ''}`} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}><SlidersHorizontal size={14}/>Lọc{activeFilterCount > 0 && <span className="filter-badge">{activeFilterCount}</span>}</button><button type="button" className={`button text summary-toggle-btn ${summaryOpen?'active':''}`} aria-expanded={summaryOpen} onClick={()=>setSummaryOpen(!summaryOpen)}><Sparkles size={14}/>Tóm tắt</button></div>}</SectionTitle>{!preview && summaryOpen && <section className="summary-panel" aria-label="Tóm tắt thông báo"><div className="summary-periods" role="group" aria-label="Khoảng thời gian tóm tắt">{([['hom_nay','Hôm nay'],['tu_lan_mo_truoc','Từ lần mở trước'],['7_ngay','7 ngày qua']] as const).map(([key,label])=><button className={`button secondary ${summaryPeriod===key && (summary || summaryStatus) ? 'selected' : ''}`} key={key} disabled={summaryStatus==='Đang tóm tắt…'} onClick={()=>void summarize(key)}>{label}</button>)}</div>{summaryStatus ? <p className={`summary-status ${summaryStatus==='Đang tóm tắt…'?'is-loading':''}`} role="status">{summaryStatus==='Đang tóm tắt…' && <span className="summary-status-dot" aria-hidden="true"/>}{summaryStatus}</p> : !summary ? <p className="summary-hint">Chọn mốc thời gian để xem tóm tắt thông báo.</p> : null}{summary && <div className="summary-content"><div className="summary-overview"><Sparkles size={14} className="summary-overview-icon" aria-hidden="true"/><strong>{summary.tong_quan}</strong></div><ul>{summary.muc.map((m,i)=><li key={i}><button className={`summary-item ${m.khan?'summary-urgent':''}`} onClick={()=>{resetFilters();setOpen(m.thong_bao_ids[0]);}}>{m.khan ? <TriangleAlert size={14} aria-hidden="true"/> : <span className="summary-item-dot" aria-hidden="true"/>}<div className="summary-item-text"><span>{m.noi_dung}</span>{m.thoi_gian && <small><Clock3 size={11} aria-hidden="true"/>{formatDate(m.thoi_gian)}</small>}</div></button></li>)}</ul></div>}</section>}{!preview && <div className="tabs notice-tabs" aria-label="Lọc thông báo">{[['all','Tất cả'],['urgent','Tin khẩn'],['normal','Tin thường']].map(([key,label])=><button key={key} className={noticeFilter===key?'selected':''} aria-pressed={noticeFilter===key} onClick={()=>{setNoticeFilter(key);setPage(1);setOpen(null);}}>{label}</button>)}</div>}{!preview && filtersOpen && <div className="notification-controls">
  <label>Nguồn<select aria-label="Nguồn" value={sourceFilter} onChange={e=>{setSourceFilter(e.target.value);setPage(1);setOpen(null);}}><option value="all">Tất cả nguồn</option>{SOURCES.map(source=><option key={source} value={source}>{source}</option>)}</select></label>
  <label>Loại thông báo<select aria-label="Loại thông báo" value={typeFilter} onChange={e=>{setTypeFilter(e.target.value);setPage(1);setOpen(null);}}><option value="all">Tất cả loại</option><option value="lich">Lịch</option><option value="thay_doi_lich">Thay đổi lịch</option><option value="thong_bao_chung">Thông báo chung</option></select></label>
  <label>Trạng thái đọc<select aria-label="Trạng thái đọc" value={readFilter} onChange={e=>{setReadFilter(e.target.value);setPage(1);setOpen(null);}}>
    <option value="all">Tất cả tin</option><option value="unread">Chưa đọc</option><option value="read">Đã đọc</option>
  </select></label>
  <label>Sắp xếp<select aria-label="Sắp xếp" value={noticeSort} onChange={e=>{setNoticeSort(e.target.value);setPage(1);setOpen(null);}}><option value="newest">Mới nhất trước</option><option value="oldest">Cũ nhất trước</option></select></label>
  {activeFilterCount > 0 && <button type="button" className="button text filter-reset-btn" onClick={()=>{resetFilters();setNoticeSort('newest');}}>Đặt lại bộ lọc</button>}
</div>}
  {!preview && <div className="read-actions">
    <span className="unread-count" role="status">{data.notices.filter(n=>!n.da_doc).length} tin chưa đọc</span>
    <button className="button text" disabled={!unreadIds.length} onClick={()=>{onRead(unreadIds);setPage(1);}}>Đánh dấu tất cả đã đọc</button>
  </div>}
  <div className="notification-list">{displayedNotices.length ? displayedNotices.map(n=><button key={n.id} className={`notification-item ${n.khan ? 'urgent-notification' : ''} ${open===n.id?'opened':''}`} onClick={()=>preview ? onOpenAll(n.id) : setOpen(open===n.id?null:n.id)} aria-expanded={preview ? undefined : open===n.id}><SourceIcon nguon={n.nguon}/><div><span className="notification-source"><span className="notification-meta">{n.nguon}<span className={`notice-status ${n.khan?'urgent-status':''}`}>{n.khan && <TriangleAlert size={12}/>}{n.khan && 'Tin khẩn · '}{({lich:'Lịch',thay_doi_lich:'Thay đổi lịch',thong_bao_chung:'Thông báo chung'})[n.loai]}{!n.da_doc&&<i/>}</span></span><small>{timeOnly(n.thoi_gian_nhan)}</small></span><strong>{n.tieu_de}</strong><p>{n.noi_dung}</p>{n.canh_bao_ai && <span className="ai-warning" role="status">{n.canh_bao_ai}</span>}</div></button>):<div className="mini-empty"><p>Chưa có thông báo trong mục này.</p>
  {data.notices.length > 0 && <button className="button text" onClick={resetFilters}>Xóa bộ lọc</button>}</div>}</div>{!preview && filteredNotices.length > 0 && <nav className="notification-pagination" aria-label="Phân trang thông báo"><button className="button secondary" disabled={currentPage===1} onClick={()=>changePage(currentPage-1)}>Trước</button><span role="status">Trang {currentPage}/{pageCount} · {filteredNotices.length} tin</span><button className="button secondary" disabled={currentPage===pageCount} onClick={()=>changePage(currentPage+1)}>Sau</button></nav>}<div className="notification-foot"><span className="live-dot"/>Cập nhật từ các nguồn đã bật</div></section></>;
}
function Original({notice}: {notice?:Notice}) { return notice ? <div className="original-notice"><div><MessageSquare size={17}/><strong>Thông báo gốc</strong><Badge nguon={notice.nguon}/></div><h3>{notice.tieu_de}</h3><QuickSummary key={notice.id} notice={notice}/><p className="notice-original-text">{notice.noi_dung}</p>{notice.canh_bao_ai && <p className="ai-warning">{notice.canh_bao_ai}</p>}<small>Nhận lúc {formatDate(Date.parse(notice.thoi_gian_nhan))}</small></div> : null; }
function TimeChoices({excerpt,receivedAt,value,now,onChange}: {
  excerpt:string; receivedAt:string; value:string; now:number; onChange:(value:string)=>void;
}) {
  const options = timeChoices(excerpt,receivedAt);
  if (!options.length) return null;
  const date = inputDate(epoch(value)).slice(0,10) || options[0].date;
  return <div className="time-choices" role="group" aria-label="Chọn giờ Việt Nam">
    <p>Tin chưa rõ buổi. {date ? 'Chọn giờ phù hợp:' : 'Hãy nhập ngày và giờ. Hai cách hiểu:'}</p>
    {options.map(({clock})=>{
      const local = `${date}T${clock}`;
      return date ? <button key={clock} type="button" className="button secondary"
        disabled={epoch(local)<=now} aria-pressed={epoch(local)===epoch(value)} onClick={()=>onChange(local)}>{clock}</button>
        : <strong key={clock}>{clock}</strong>;
    })}
  </div>;
}

function TaskForm({item,notice,edit,now,onSave,onCancel,onDrop}: {item:Suggestion;notice?:Notice;edit:boolean;now:number;onSave:(draft:Suggestion)=>string | undefined;onCancel:()=>void;onDrop:()=>void}) {
  const suggested = !item.thoi_gian && item.deadlineExcerpt && notice ? suggestDeadline(item.deadlineExcerpt,notice.thoi_gian_nhan) : '';
  const [draft,setDraft] = useState<Suggestion>({...item,priority:item.priority || 'medium'}); const submitting = useRef(false); const [errors,setErrors] = useState<Record<string,string>>({});
  const set = (key:keyof Suggestion,value:string|number|boolean) => {setDraft(prev=>({...prev,[key]:value}));setErrors(prev=>({...prev,[key]:''}));};
  const submit = (e:React.FormEvent) => {e.preventDefault();if(submitting.current)return;const next:Record<string,string>={};if(!draft.tieu_de.trim())next.tieu_de='Hãy nhập tên nhiệm vụ.';const thoi_gian=epoch(draft.thoi_gian);if(!draft.thoi_gian||!Number.isFinite(thoi_gian))next.thoi_gian='Hãy nhập đầy đủ ngày và giờ hợp lệ.';else if(thoi_gian<=now)next.thoi_gian='Hạn nộp cần ở sau thời gian hiện tại của demo.';setErrors(next);if(Object.keys(next).length){document.getElementById(Object.keys(next)[0])?.focus();return;}submitting.current=true;
    const error = onSave({...draft,tieu_de:draft.tieu_de.trim()});
    if (error) { submitting.current=false; setErrors({save:error}); }
  };
  return <div className="narrow form-page"><button className="back-link" onClick={onCancel}><ArrowLeft size={16}/>Quay lại {edit?'chi tiết nhiệm vụ':'trang chủ'}</button><h1>{edit?'Chỉnh sửa nhiệm vụ':'Xác nhận nhiệm vụ'}</h1><p className="page-intro">{edit?'Cập nhật việc cần làm. Giờ nhắc sẽ thay đổi theo hạn nộp mới.':'Thông tin đã được điền từ thông báo. Bạn kiểm tra và bổ sung trước khi lưu nhé.'}</p><Original notice={notice}/><form className="panel task-form" noValidate onSubmit={submit}><div className="form-section-heading"><ListTodo size={20}/><h2>Thông tin nhiệm vụ</h2><span>* Bắt buộc</span></div><label htmlFor="tieu_de">Tên nhiệm vụ <span className="required">*</span></label><input id="tieu_de" value={draft.tieu_de} onChange={e=>set('tieu_de',e.target.value)} aria-invalid={!!errors.tieu_de} aria-describedby={errors.tieu_de?'title-error':undefined} placeholder="Bạn cần làm gì?"/>{errors.tieu_de&&<p className="inline-error" id="title-error" role="alert">{errors.tieu_de}</p>}<label htmlFor="mon_hoc">Môn học</label><input id="mon_hoc" value={draft.mon_hoc} onChange={e=>set('mon_hoc',e.target.value)} placeholder="Tên môn học"/><label htmlFor="dia_diem">Địa điểm</label><input id="dia_diem" value={draft.dia_diem || ''} onChange={e=>set('dia_diem',e.target.value)}/><label htmlFor="requirements">Yêu cầu</label><textarea id="requirements" rows={4} value={draft.requirements} onChange={e=>set('requirements',e.target.value)}/>
    <label htmlFor="priority">Mức ưu tiên</label>
    <select id="priority" value={draft.priority || 'medium'} onChange={e=>set('priority',e.target.value)}>
      {Object.entries(priorityNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select>
    <label htmlFor="thoi_gian">Hạn nộp <span className="required">*</span></label><input id="thoi_gian" type="datetime-local" value={draft.thoi_gian ? inputDate(epoch(draft.thoi_gian)) : ''} onChange={e=>set('thoi_gian',e.target.value ? e.target.value : '')} aria-invalid={!!errors.thoi_gian} aria-describedby="deadline-help deadline-error"/><p id="deadline-help" className={draft.thoi_gian ? "hint" : "hint needs-date"}>{!item.thoi_gian?'Thông báo chưa có hạn rõ ràng. Hãy tự bổ sung ngày và giờ.':'Đối chiếu với thông báo gốc và sửa nếu cần.'} Giờ Việt Nam (UTC+7).</p>
    {!item.thoi_gian && notice && <TimeChoices excerpt={item.deadlineExcerpt || notice.noi_dung}
      receivedAt={notice.thoi_gian_nhan} value={draft.thoi_gian} now={now} onChange={value=>set('thoi_gian',value)}/>}
    {suggested && !draft.thoi_gian && epoch(suggested)>now && <button className="button secondary" type="button" onClick={()=>set('thoi_gian',suggested)}>
      Tin thiếu năm. Dùng {formatDate(suggested)}
    </button>}
    {errors.thoi_gian&&<p className="inline-error" id="deadline-error" role="alert">{errors.thoi_gian}</p>}<fieldset><legend><Bell size={16}/>Nhắc trước hạn</legend><div className="reminder-options">{REMINDER_HOURS.map(hours=><label className={draft.nhac_truoc_gio===hours?'selected':''} key={hours}><input type="radio" name="nhac_truoc_gio" value={hours} checked={draft.nhac_truoc_gio===hours} onChange={()=>set('nhac_truoc_gio',hours)}/>{hours===0.5?'30 phút':hours===24?'1 ngày':`${hours} giờ`}</label>)}</div></fieldset><label className="sound-option"><input type="checkbox" checked={!!draft.repeatReminder} onChange={e=>set('repeatReminder',e.target.checked)}/>Nhắc lặp</label><p className="hint">Tối đa hai lượt, lượt hai trước hạn 15 phút. Chỉ nhắc khi tab đang mở.</p>{draft.deadlineExcerpt && <p className="hint">Đoạn hạn gốc: “{draft.deadlineExcerpt}”</p>}{draft.thoi_gian&&Number.isFinite(epoch(draft.thoi_gian))&&<p className="reminder-preview"><Clock3 size={16}/>Bạn sẽ được nhắc lúc <strong>{formatDate(reminderTime(draft))}</strong>{reminderTime(draft)<=now&&<small>Giờ nhắc đã tới. Lời nhắc sẽ xuất hiện ngay sau khi lưu.</small>}</p>}
    {errors.save && <p className="inline-error save-error" role="alert">{errors.save}</p>}
    <div className="form-actions"><button className="button primary" type="submit"><Check size={18}/>{edit?'Lưu thay đổi':'Lưu nhiệm vụ'}</button><button className="button secondary" type="button" onClick={onCancel}>Hủy</button>{!edit&&<button className="button text destructive" type="button" onClick={onDrop}>Bỏ đề xuất</button>}</div></form></div>;
}
function TaskDetail({task,data,onBack,onEdit,onComplete,onCancelTask}: {task:Task;data:Store;onBack:()=>void;onEdit:()=>void;onComplete:()=>void;onCancelTask:()=>void}) {
  const notice = data.notices.find(n => n.id === task.thong_bao_goc_id);
  const decisions = decisionHistory(data.conflicts, task.id);
  const otherChanges = task.thay_doi?.filter(change =>
    change.truong !== 'thoi_gian' || !decisions.some(d => d.noticeId === change.thong_bao_id));
  return <div className="narrow detail-page"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Về danh sách</button><div className="detail-title"><span className="course-label">{task.mon_hoc||'Chưa chọn môn học'}</span><h1>{task.tieu_de}</h1><span className={`status-pill ${task.completed?'done':''}`}>{task.completed?<CircleCheck size={15}/>:<Clock3 size={15}/>} {task.trang_thai==='da_huy'?'Đã hủy':task.completed?'Đã hoàn thành':'Chưa hoàn thành'}</span></div><section className="panel detail-card"><div className="detail-dates"><div><span><Clock3 size={17}/>Hạn nộp</span><strong>{formatDate(task.thoi_gian)}</strong></div><div><span><Bell size={17}/>Nhắc trước {task.nhac_truoc_gio===0.5?'30 phút':task.nhac_truoc_gio===24?'1 ngày':`${task.nhac_truoc_gio} giờ`}</span><strong>{formatDate(reminderTime(task))}</strong></div></div>{task.completed&&<p className="completed-note"><CheckCheck size={17}/>Nhiệm vụ đã hoàn thành và được loại khỏi lượt nhắc.</p>}<p className={`priority ${task.priority || 'medium'}`}>Ưu tiên: {priorityNames[task.priority || 'medium']}
      {!task.completed && task.trang_thai !== 'da_huy' && ` · ${formatCountdown(task.thoi_gian,Date.now()+data.clockOffset).text}`}</p><p>Nhắc lặp: {task.repeatReminder ? 'Bật · lượt hai trước hạn 15 phút' : 'Tắt'}</p><small>Mã nhiệm vụ: {task.id}</small><p className="hint">{task.reminderDeliveries?.filter(d=>d.key===reminderKey(task)).map(d=>`Lượt ${d.round}: ${formatDate(d.firedAt)}`).join(' · ')}</p><h2>Yêu cầu cần thực hiện</h2><p className="requirements-text">{task.requirements||'Chưa có yêu cầu bổ sung.'}{task.dia_diem && <span> · {task.dia_diem}</span>}{otherChanges?.map((c,i)=><span className="change-history" key={i}>{c.gia_tri_cu} → {c.gia_tri_moi}</span>)}</p><div className="detail-source"><span>Nguồn thông báo</span>{notice ? <Badge nguon={notice.nguon}/> : <small>Không mở được tin nguồn.</small>}</div><div className="form-actions"><button disabled={task.trang_thai==='da_huy'} className={`button ${task.completed?'secondary':'primary'}`} onClick={onComplete}><CircleCheck size={18}/>{task.completed?'Đánh dấu chưa hoàn thành':'Đánh dấu hoàn thành'}</button><button className="button secondary" disabled={task.trang_thai==='da_huy'} onClick={onEdit}><Pencil size={16}/>Chỉnh sửa</button><button className="button text destructive" disabled={task.trang_thai==='da_huy'} onClick={onCancelTask}>Hủy nhiệm vụ</button></div></section>
    <DecisionHistory decisions={decisions} notices={data.notices}/>
    <Original notice={notice}/><button className="button text list-return" onClick={onBack}><ArrowLeft size={16}/>Về danh sách</button></div>; }
function CustomNotice({enabled,tasks,onSend,onClose}:{enabled:Source[];tasks:Task[];onSend:(fields:{nguon:Source;nguoi_gui:string;tieu_de:string;noi_dung:string;lich_id?:string})=>Promise<void>;onClose:()=>void}) {
  const [busy,setBusy] = useState(false);
  const [empty,setEmpty] = useState(false);
  const body = useRef<HTMLTextAreaElement>(null);
  const source = useRef<HTMLSelectElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{source.current?.focus({preventScroll:true});},[]);
  useLayoutEffect(()=>{
    if (busy) closeButton.current?.focus();
  },[busy]);
  useEffect(()=>{
    const dismiss = (event:KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    };
    document.addEventListener('keydown',dismiss);
    return () => document.removeEventListener('keydown',dismiss);
  },[onClose]);
  return <section role="dialog" aria-modal="true" className="custom-notice" aria-label="Gửi thông báo tự nhập">
    <form className="task-form" onSubmit={async event=>{
      event.preventDefault();
      if (busy) return;
      const form = new FormData(event.currentTarget);
      const nguon = String(form.get('nguon')) as Source;
      const noi_dung = String(form.get('noi_dung') || '').trim();
      if (!noi_dung) { setEmpty(true); body.current?.focus(); return; }
      if (!enabled.includes(nguon)) return;
      setBusy(true);
      try {
        await onSend({nguon,noi_dung,nguoi_gui:String(form.get('nguoi_gui') || '').trim(),
          tieu_de:String(form.get('tieu_de') || '').trim() || 'Thông báo tự nhập',
          lich_id:String(form.get('lich_id') || '') || undefined});
      } finally { setBusy(false); }
    }}>
      <h2>Gửi thông báo tự nhập</h2>
      <fieldset disabled={busy} className="notice-fields">
        <label htmlFor="custom-source">Nguồn</label>
        <select ref={source} id="custom-source" name="nguon" required>{enabled.map(source=><option key={source}>{source}</option>)}</select>
        <label htmlFor="custom-task">Liên kết nhiệm vụ (nếu biết)</label>
        <select id="custom-task" name="lich_id"><option value="">Tự đối chiếu môn và mã bài</option>
          {tasks.filter(t=>!t.completed && t.trang_thai!=='da_huy').map(t=><option key={t.id} value={t.id}>{t.tieu_de}</option>)}
        </select>
        <label htmlFor="custom-sender">Người gửi</label>
        <input id="custom-sender" name="nguoi_gui" maxLength={200} placeholder="Ví dụ: Giảng viên"/>
        <label htmlFor="custom-title">Tiêu đề</label>
        <input id="custom-title" name="tieu_de" maxLength={500} placeholder="Ví dụ: Bài tập 03"/>
        <label htmlFor="custom-body">Nội dung</label>
        <textarea ref={body} id="custom-body" name="noi_dung" required maxLength={10000} rows={4}
          placeholder="Nhập nội dung thông báo gốc" aria-invalid={empty} aria-describedby={empty?'body-error':undefined}
          onChange={event=>{if (event.target.value.trim()) setEmpty(false);}}/>
        {empty && <p id="body-error" role="alert" className="inline-error">Hãy nhập nội dung thông báo, không chỉ khoảng trắng.</p>}
      </fieldset>
      {busy && <p role="status" className="hint">Đang xử lý thông báo. Bạn có thể đóng cửa sổ này trong lúc chờ.</p>}
      <div className="form-actions"><button className="button primary" type="submit" disabled={busy}>{busy?'Đang gửi…':'Gửi'}</button><button className="button secondary" type="button" ref={closeButton} onClick={onClose}>{busy?'Đóng':'Hủy'}</button></div></form></section>;
}
function DecisionHistory({decisions, notices}: {decisions:Decision[]; notices:Notice[]}) {
  return <section className="panel decision-history" aria-label="Lịch sử quyết định">
    <SectionTitle icon={History} tieu_de="Lịch sử quyết định" count={decisions.length}/>
    {!decisions.length && <p>Chưa có quyết định nào.</p>}
    {decisions.map(d => <details key={d.id}>
      <summary>
        <span className="decision-heading">
          <strong>{d.status === 'custom' ? 'Dùng hạn tự chọn' : d.status === 'accepted' ? 'Đổi sang hạn mới' : 'Giữ hạn cũ'}</strong>
          <time dateTime={d.confirmedAt}>{formatDate(d.confirmedAt)} ICT</time>
        </span>
        <span>Hạn sau xác nhận <b>{formatDate(d.resultingDeadline)}</b></span>
        <span className="decision-toggle">Xem hai tin đối chiếu <ChevronRight size={16}/></span>
      </summary>
      <DeadlineDelta before={d.oldDeadline} after={d.newDeadline}/>
      <DecisionSource label="Hạn trước đối chiếu" deadline={d.oldDeadline} id={d.oldDeadlineNoticeId}
        notice={notices.find(n => n.id === d.oldDeadlineNoticeId)} excerpt={d.previousExcerpt}/>
      <DecisionSource label="Hạn được đề xuất" deadline={d.newDeadline} id={d.noticeId}
        notice={notices.find(n => n.id === d.noticeId)} excerpt={d.excerpt}/>
    </details>)}
  </section>;
}

function DecisionSource({label, deadline, id, notice, excerpt}: {
  label:string; deadline:string; id:string; notice?:Notice; excerpt?:string;
}) {
  return <section className="decision-source" aria-label={label}>
    <h3>{label} <strong>{formatDate(deadline)}</strong></h3>
    {notice ? <>
      <div><Badge nguon={notice.nguon}/> Nhận lúc {formatDate(notice.thoi_gian_nhan)}</div>
      <b>{notice.tieu_de}</b>
      <HighlightedExcerpt text={notice.noi_dung}/>
    </> : <>
      <p className="source-unavailable">Không mở được tin nguồn.</p>
      {excerpt && <p className="notice-original-text">Trích đoạn đã lưu: {excerpt}</p>}
    </>}
    <small>ID tin: {id}</small>
  </section>;
}

function HighlightedExcerpt({text}: {text:string}) {
  return <p className="notice-original-text">{highlightDeadlineSegments(text).map((part,i)=>
    part.highlight ? <mark key={i}>{part.text}</mark> : part.text
  )}</p>;
}

function DeadlineDelta({before,after}: {before:string;after:string}) {
  const delta = formatDeadlineDelta(before,after);
  return <p className={`deadline-delta ${delta.isEarlier ? 'earlier' : ''}`}>
    <Clock3 size={15} aria-hidden="true"/>{delta.label}
  </p>;
}

function ConflictScreen({conflict,data,onChoose,onClose}: {
  conflict:Conflict; data:Store; onChoose:(choice:boolean|string)=>void; onClose:()=>void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const [custom,setCustom] = useState(false);
  const [value,setValue] = useState('');
  const [error,setError] = useState('');
  useLayoutEffect(()=>{back.current?.focus({preventScroll:true});},[]);
  const task = [...data.tasks,...data.suggestions].find(t=>t.id===conflict.taskId);
  const previous = data.notices.find(n=>n.id===(conflict.oldDeadlineNoticeId || task?.deadlineNoticeId || task?.thong_bao_goc_id));
  const incoming = data.notices.find(n=>n.id===conflict.noticeId);
  const now = Date.now()+data.clockOffset;
  const editable = canChangeDeadline(task,conflict);
  const valid = editable && epoch(conflict.newDeadline)>now;
  const suggested = !conflict.newDeadline && incoming ? suggestDeadline(conflict.excerpt,incoming.thoi_gian_nhan) : '';
  return <section role="dialog" aria-modal="true" className="conflict-screen" aria-labelledby="review-title" onKeyDown={e=>{
    if (e.key==='Escape') { e.preventDefault(); onClose(); }
  }}>
    <header><button className="icon-button" ref={back} aria-label="Đóng đối chiếu" onClick={onClose}><ArrowLeft size={21}/></button>
      <h2 id="review-title">Đối chiếu hạn nộp</h2></header>
    <div className="review-scroll" tabIndex={0}>
      <h3>{task?.tieu_de || 'Nhiệm vụ không còn trong danh sách'}</h3>
      <div className="deadline-track">
        <section><h4>Hạn đang lưu</h4><strong>{formatDate(conflict.oldDeadline)}</strong>
          {previous && <div><Badge nguon={previous.nguon}/><small>Nhận lúc {formatDate(previous.thoi_gian_nhan)}</small></div>}
          <HighlightedExcerpt text={previous?.assignment?.deadlineExcerpt || previous?.noi_dung || conflict.previousExcerpt || 'Không mở được tin nguồn.'}/>
        </section>
        <DeadlineDelta before={conflict.oldDeadline} after={conflict.newDeadline}/>
        <section><h4>Hạn được đề xuất</h4><strong>{formatDate(conflict.newDeadline)}</strong>
          {incoming && <div><Badge nguon={incoming.nguon}/><small>Nhận lúc {formatDate(incoming.thoi_gian_nhan)}</small></div>}
          <HighlightedExcerpt text={incoming?.noi_dung || conflict.excerpt}/>
        </section>
      </div>
      {!editable ? <p className="review-hint">Nhiệm vụ đã thay đổi. Đề xuất này không thể ghi đè hạn hiện tại.</p> :
        !valid && <p className="review-hint">Hạn mới chưa rõ hoặc đã qua. Bạn có thể giữ hạn cũ hoặc tự nhập hạn.</p>}
    </div>
    {custom ? <form className="review-actions" onSubmit={e=>{
      e.preventDefault();
      if (!(epoch(value)>Date.now()+data.clockOffset)) { setError('Chọn ngày và giờ sau thời điểm hiện tại.'); return; }
      onChoose(value);
    }}>
      <label htmlFor="custom-deadline">Hạn tự chọn</label>
      <input autoFocus id="custom-deadline" type="datetime-local" value={value} required aria-describedby="custom-hint"
        onChange={e=>{setValue(e.target.value);setError('');}}/>
      {!conflict.newDeadline && incoming && <TimeChoices excerpt={conflict.excerpt} receivedAt={incoming.thoi_gian_nhan}
        value={value} now={now} onChange={time=>{setValue(time);setError('');}}/>}
      <small id="custom-hint">Giờ Việt Nam{suggested && ' · Tin thiếu năm, hãy kiểm tra năm gợi ý.'}</small>
      {error && <p role="alert" className="inline-error">{error}</p>}
      <button className="button primary" disabled={!editable}>Lưu hạn tự chọn</button>
      <button type="button" className="button secondary" onClick={()=>{setCustom(false);back.current?.focus();}}>Quay lại</button>
    </form> : <div className="review-actions">
      <button className="button primary" disabled={!valid} onClick={()=>onChoose(true)}>Chấp nhận hạn mới</button>
      <button className="button secondary" onClick={()=>onChoose(false)}>Giữ hạn cũ</button>
      <button className="button text" disabled={!editable} onClick={()=>{
        setValue(inputDate(epoch(conflict.newDeadline || suggested))); setError(''); setCustom(true);
      }}>Nhập hạn tự chọn</button>
    </div>}
  </section>;
}
function Missing({go}: {go:()=>void}) {return <div className="narrow"><h1>Nội dung không còn trong demo.</h1><p>Đề xuất có thể đã được xử lý hoặc demo đã được đặt lại.</p><button className="button primary" onClick={go}>Về danh sách</button></div>;}
function isSenderHash() {
  const path = (location.hash.slice(1) || '').split('?')[0];
  return path === '/sender' || path.startsWith('/sender/');
}
function Root() {
  const [sender, setSender] = useState(isSenderHash);
  useEffect(() => {
    const sync = () => setSender(isSenderHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  return sender ? <SenderPage /> : <App />;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Root/></React.StrictMode>);

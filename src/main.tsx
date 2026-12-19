import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, Bell, BellRing, BookOpen, Check, CheckCheck, ChevronRight, Circle, CircleCheck, Clock3, FastForward, BatteryFull, GitCompareArrows, MessageCircle, RefreshCw, Signal, Wifi, LayoutDashboard, Link2, ListTodo, MapPin, MessageSquare, Pencil, RotateCcw, Settings2, ShieldCheck, Sparkles, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SOURCES, cacheNoticeSummary, channelSampleFixture, conflictFixture, createStore, currentReminderStage, effectiveFinalReminderMinutes, effectiveMaxReminders, epoch, fireReminders, formatCountdown, formatDate, formatFinalReminder, formatLastReceived, formatReminderLead, getReminderSchedule, getSourceStates, getSourceTrust, grantSourcePermissions, inputDate, loadStore, markNoticesRead, nextReminderTrigger, receive, reminderKey, reminderTime, resolveConflict, setEnabledSources, setNoticeRead, sortedTasks, sourceLabel, startDemo, syncAllEnabledSources, timeOnly, urgentFixture, simulationFixture } from './model';
import type { DeadlineConflict, FinalReminderMinutes, MaxReminders, Notice, Priority, ReminderLeadHours, ResolvedConflict, Source, Store, Suggestion, Task } from './model';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import { SimulationControl, SourceStatusSummary } from './SimulationControl';
import { ConflictDiffViewer } from './components/ConflictDiffViewer';
import { StorageService } from './storage';
import { classify } from './api';
import { summarizeBatchLocal, summarizeNoticeLocal } from './summarizer';
import type { NoticeSummary, PeriodSummary } from './summarizer';
import { URGENT_SOUND_LABELS, installAudioUnlockListeners, playNormalSound, playUrgentSound, unlockAudio } from './sound';
import type { UrgentSoundPreset } from './sound';
import './style.css';
import './app-frame.css';

const previousOpening = (() => { try { const previous = localStorage.getItem('nhip-hoc-last-open-v2'); localStorage.setItem('nhip-hoc-last-open-v2',new Date().toISOString()); return previous; } catch { return null; } })();
const interview = new URLSearchParams(location.search).get('interview') === '1';
const sourceClass = (nguon: Source) => nguon.toLowerCase();
function SourceIcon({nguon}: {nguon: Source}) { return <span aria-hidden="true" className={`source-icon ${sourceClass(nguon)}`}>{nguon === 'Teams' ? 'T' : nguon === 'Gmail' ? 'M' : nguon === 'Zalo' ? 'Z' : nguon === 'eHust' ? 'e' : nguon === 'Slack' ? 'S' : 'Ms'}</span>; }
function Badge({nguon}: {nguon: Source}) { return <span className="source-badge"><SourceIcon nguon={nguon}/>{sourceLabel(nguon)}</span>; }
function SectionTitle({icon: Icon, tieu_de, count, children}: {icon: LucideIcon; tieu_de: string; count?: number; children?: React.ReactNode}) { return <div className="section-title"><div><Icon size={19}/><h2>{tieu_de}</h2>{count !== undefined && <span className="count">{count}</span>}</div>{children}</div>; }
function Empty({children}: {children: React.ReactNode}) { return <div className="empty"><CircleCheck size={28}/><p>{children}</p></div>; }
function App() {
  const [data, setData] = useState<Store>(loadStore);
  const [route, setRoute] = useState(() => location.hash.slice(1) || (loadStore().onboarded ? '/s02' : '/s01'));
  const [customOpen, setCustomOpen] = useState(false);
  const generation = useRef(0);
  const [toast, setToast] = useState('');
  const [storageError, setStorageError] = useState(false);
  const resetPending = useRef(false);
  const receivedIds = useRef(new Set(data.notices.map(n => n.id)));
  const wasOnboarded = useRef(data.onboarded);
  const [banners, setBanners] = useState<Notice[]>([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [activeConflictId, setActiveConflictId] = useState<string | null>(null);
  const nextChannel = useRef<'Slack' | 'Messenger'>('Slack');
  const seenConflicts = useRef(new Set(data.pendingConflicts.map(c => c.id)));
  const audioEnabledRef = useRef(data.audioEnabled);
  audioEnabledRef.current = data.audioEnabled;
  const normalSoundEnabledRef = useRef(data.normalSoundEnabled);
  normalSoundEnabledRef.current = data.normalSoundEnabled;
  const urgentSoundPresetRef = useRef(data.urgentSoundPreset);
  urgentSoundPresetRef.current = data.urgentSoundPreset;
  const banner = banners[0];
  const visibleData = {...data, notices: data.notices.filter(n => !banners.some(b => b.id === n.id)), suggestions: data.suggestions.filter(s => !banners.some(b => b.id === s.thong_bao_goc_id))};
  const mainRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const screen = route.split('/')[1];
  const go = (path: string) => { if (location.hash.slice(1) !== path) location.hash = path; else { setRoute(path); scrollRef.current?.scrollTo(0,0); } };
  const message = (text: string) => setToast(text);
  useEffect(() => { const changed = () => { setRoute(location.hash.slice(1) || '/s02'); }; window.addEventListener('hashchange', changed); return () => window.removeEventListener('hashchange', changed); }, []);
  useEffect(() => { scrollRef.current?.scrollTo(0, 0); mainRef.current?.focus({preventScroll:true}); }, [route]);
  useEffect(() => {
    if (resetPending.current && !data.onboarded) {
      resetPending.current = false;
      setStorageError(!StorageService.remove());
      return;
    }
    resetPending.current = false;
    const result = StorageService.save(data, undefined, Date.now() + data.clockOffset);
    if (result.pruned && result.prunedState) {
      setData(result.prunedState);
      setStorageError(false);
      return;
    }
    setStorageError(!result.ok);
  }, [data]);
  useLayoutEffect(() => {
    // Initial fixture loading is not a delivery; all later accepted notices use this queue.
    if (wasOnboarded.current) {
      const incoming = data.notices.filter(n => !receivedIds.current.has(n.id));
      if (incoming.length) { setToast(''); setBanners(prev => [...prev, ...incoming]); }
    }
    receivedIds.current = new Set(data.notices.map(n => n.id));
    wasOnboarded.current = data.onboarded;
  }, [data.notices, data.onboarded]);
  useEffect(() => installAudioUnlockListeners(), []);
  useEffect(() => {
    const newest = data.pendingConflicts.find(c => !seenConflicts.current.has(c.id));
    if (newest) setActiveConflictId(newest.id);
    seenConflicts.current = new Set(data.pendingConflicts.map(c => c.id));
  }, [data.pendingConflicts]);
  useEffect(() => {
    setAudioBlocked(false);
    if (!banner) return;
    const urgent = banner.khan || banner.urgency === 'CRITICAL';
    if (document.visibilityState === 'visible') {
      if (urgent) {
        if (typeof navigator.vibrate === 'function') {
          try { navigator.vibrate([200, 100, 200]); } catch { /* Restricted browsers still show the banner. */ }
        }
        if (audioEnabledRef.current) {
          void playUrgentSound(urgentSoundPresetRef.current).then(status => {
            if (status === 'blocked') setAudioBlocked(true);
          });
        }
      } else if (audioEnabledRef.current && normalSoundEnabledRef.current) {
        void playNormalSound();
      }
    }
    const timer = setTimeout(() => setBanners(prev => prev.slice(1)), 5000);
    return () => clearTimeout(timer);
  }, [banner]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 2500); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    if (screen !== 's02' || !data.onboarded) return;
    const timer = setTimeout(() => setData(prev => receive(prev, [urgentFixture(Date.now() + prev.clockOffset)])), 15000);
    return () => clearTimeout(timer);
  }, [screen, data.onboarded, data.enabled.join(',')]);
  useEffect(() => { const timer = setInterval(() => setData(prev => fireReminders(prev, Date.now() + prev.clockOffset)), 1000); return () => clearInterval(timer); }, []);
  const finishSetup = (mode: Store['mode'], enabled: Source[]) => { setData(prev => startDemo(prev, mode, enabled)); go('/s02'); message(mode === 'demo' ? 'Đã mở bộ dữ liệu demo mặc định.' : 'Đã lưu nguồn thông báo và quyền mô phỏng.'); };
  const complete = (id: string) => { setData(prev => ({...prev, tasks: prev.tasks.map(t => t.id === id ? {...t, completed: !t.completed} : t)})); };
  const noticeFor = (id: string) => data.notices.find(n => n.id === id);
  const save = (draft: Suggestion, edit: boolean) => {
    const cleanDraft: Suggestion = { ...draft, priority: draft.priority || 'medium', isAmbiguous: false };
    setData(prev => edit ? {...prev, tasks: prev.tasks.map(t => t.id === cleanDraft.id ? {...t, ...cleanDraft, ...(reminderKey(t) !== reminderKey(cleanDraft) ? {notifiedFor: undefined, reminderReceivedAt: undefined, reminderStage: 0 as const} : {})} : t)} : {...prev, suggestions: prev.suggestions.filter(s => s.id !== cleanDraft.id), consumed: [...new Set([...prev.consumed, cleanDraft.thong_bao_goc_id])], tasks: [...prev.tasks, {...cleanDraft, id: `task-${cleanDraft.thong_bao_goc_id}`, completed: false, reminderStage: 0 as const, trang_thai: 'da_luu'}]});
    go(edit ? `/s04/${cleanDraft.id}` : '/s02'); message(edit ? 'Đã cập nhật nhiệm vụ và giờ nhắc.' : 'Đã lưu nhiệm vụ. Nhịp học sẽ nhắc bạn trước hạn.');
  };
  const warp = () => {
    const now = Date.now() + data.clockOffset;
    const pending = data.tasks
      .map(task => ({ task, trigger: nextReminderTrigger(task, now) }))
      .filter((item): item is { task: Task; trigger: { stage: 1 | 2 | 3; total: number; at: number } } => item.trigger !== null)
      .sort((a, b) => a.trigger.at - b.trigger.at);
    if (!pending.length) { message('Không có lượt nhắc mới. Hãy lưu nhiệm vụ hoặc sửa hạn nộp.'); return; }
    const next = pending[0];
    const target = Math.max(now, next.trigger.at);
    setData(prev => fireReminders({...prev, clockOffset: target - Date.now()}, target));
    go('/s02');
    if (next.trigger.stage === next.trigger.total && next.trigger.total > 1) {
      message(`Đã tua đến lần nhắc ${next.trigger.stage}/${next.trigger.total} (trước hạn ${formatFinalReminder(effectiveFinalReminderMinutes(next.task))}).`);
    } else if (next.trigger.stage > 1) {
      message(`Đã tua đến lần nhắc ${next.trigger.stage}/${next.trigger.total}.`);
    } else {
      message('Đã tua đến giờ nhắc gần nhất.');
    }
  };
  const reset = () => { generation.current++; setCustomOpen(false); setBanners([]); setActiveConflictId(null); resetPending.current = true; setData(createStore()); go('/s01'); message('Đã đặt lại demo. Sẵn sàng cho lượt trải nghiệm mới.'); };
  const simulate = (kind: Parameters<typeof simulationFixture>[0]) => {
    if (!data.onboarded) return;
    setData(prev => receive(prev, [simulationFixture(kind, Date.now() + prev.clockOffset)]));
    go('/s02');
    if (!data.enabled.includes('Teams')) message('Nguồn Teams đang tắt. Thông báo mô phỏng đã được lọc.');
  };
  const simulateConflict = () => {
    if (!data.onboarded) return;
    if (!data.enabled.includes('Zalo')) {
      message('Nguồn Zalo đang tắt. Hãy bật Zalo để gửi tin mâu thuẫn deadline.');
      return;
    }
    setData(prev => receive(prev, [conflictFixture(Date.now() + prev.clockOffset)]));
    go('/s02');
  };
  const simulateChannel = () => {
    if (!data.onboarded) return;
    const slackOn = data.enabled.includes('Slack');
    const messengerOn = data.enabled.includes('Messenger');
    if (!slackOn && !messengerOn) {
      message('Cả Slack và Messenger đang tắt. Hãy bật tại mục Nguồn tin.');
      return;
    }
    const target: 'Slack' | 'Messenger' =
      slackOn && messengerOn
        ? nextChannel.current
        : slackOn
          ? 'Slack'
          : 'Messenger';
    if (slackOn && messengerOn) {
      nextChannel.current = target === 'Slack' ? 'Messenger' : 'Slack';
    }
    setData(prev => receive(prev, [channelSampleFixture(target, Date.now() + prev.clockOffset)]));
    go('/s02');
  };
  const syncNow = () => {
    setData(prev => syncAllEnabledSources(prev, Date.now() + prev.clockOffset));
    message('Đã đồng bộ tất cả nguồn đang bật.');
  };
  const handleResolveConflict = (conflictId: string, resolution: { mode: 'kept_old' | 'used_new' | 'custom'; customDeadline?: string }) => {
    setData(prev => resolveConflict(prev, conflictId, resolution, Date.now() + prev.clockOffset));
    setActiveConflictId(null);
    message(
      resolution.mode === 'kept_old'
        ? 'Đã giữ nguyên hạn cũ và lưu lịch sử đối chiếu.'
        : resolution.mode === 'used_new'
          ? 'Đã cập nhật theo hạn mới và đặt lại giờ nhắc.'
          : 'Đã lưu hạn tự chọn và đặt lại giờ nhắc.',
    );
  };
  const sendCustom = async (fields: {nguon:Source;nguoi_gui:string;tieu_de:string;noi_dung:string}) => {
    const currentGeneration = generation.current;
    const notice:Notice = {...fields,id:`custom-${crypto.randomUUID()}`,thoi_gian_nhan:new Date(Date.now()+data.clockOffset).toISOString(),da_doc:false,loai:'thong_bao_chung',khan:false};
    const result = await classify(notice,data);
    if (currentGeneration !== generation.current) return;
    setData(prev => {
      if (!prev.enabled.includes(notice.nguon)) return prev;
      let next = prev;
      if (result.update) {
        const change = result.update;
        const targetTask = prev.tasks.find(t => t.id === change.id) || prev.suggestions.find(s => s.id === change.id);
        if (change.field === 'thoi_gian' && targetTask?.thoi_gian && Number.isFinite(epoch(change.value)) && Number.isFinite(epoch(targetTask.thoi_gian)) && Math.abs(epoch(change.value) - epoch(targetTask.thoi_gian)) > 3600000) {
          // Never auto-overwrite deadline when delta > 1h: create a pending conflict instead.
          const oldNotice = prev.notices.find(n => n.id === targetTask.thong_bao_goc_id);
          const conflict: DeadlineConflict = {
            id: `conflict-${targetTask.id}-${notice.id}`,
            taskId: targetTask.id,
            targetKind: prev.tasks.some(t => t.id === targetTask.id) ? 'task' : 'suggestion',
            taskTitle: targetTask.tieu_de,
            mon_hoc: targetTask.mon_hoc || '',
            oldDeadline: targetTask.thoi_gian,
            oldSource: oldNotice?.nguon || notice.nguon,
            oldNoticeId: targetTask.thong_bao_goc_id,
            oldReceivedAt: oldNotice?.thoi_gian_nhan || new Date(prev.createdAt).toISOString(),
            oldSnippet: oldNotice?.noi_dung || targetTask.requirements,
            newDeadline: change.value,
            newSource: notice.nguon,
            newNoticeId: notice.id,
            newReceivedAt: notice.thoi_gian_nhan,
            newSnippet: notice.noi_dung,
            detectedAt: new Date(Date.now() + prev.clockOffset).toISOString(),
            status: 'pending',
          };
          return receive({ ...prev, pendingConflicts: [conflict, ...prev.pendingConflicts], consumed: [...new Set([...prev.consumed, notice.id])] }, [result.notice]);
        }
        const update = (item:Suggestion) => {
          if (item.id !== change.id) return item;
          result.notice.oldInfo = item[change.field] || 'Chưa xác định';
          result.notice.newInfo = change.value;
          return {...item,[change.field]:change.value,notifiedFor:undefined,reminderReceivedAt:undefined,thay_doi:[...(item.thay_doi||[]),{thong_bao_id:notice.id,truong:change.field,gia_tri_cu:item[change.field]||'',gia_tri_moi:change.value,luc:notice.thoi_gian_nhan}]} as Suggestion;
        };
        const suggestions = prev.suggestions.map(update);
        next = {...prev,suggestions:suggestions.filter(t=>t.trang_thai!=='da_huy'),tasks:[...prev.tasks.map(t=>({...t,...update(t)})),...suggestions.filter(t=>t.trang_thai==='da_huy').map(t=>({...t,completed:false}))]};
      }
      return receive(next,[result.notice]);
    });
    setCustomOpen(false); go('/s02');
  };
  const toggleAudio = () => {
    const next = !data.audioEnabled;
    if (next) void unlockAudio();
    setData(prev => ({ ...prev, audioEnabled: next }));
    setAudioBlocked(false);
  };
  const toggleNormalSound = () => {
    const next = !data.normalSoundEnabled;
    if (next) void unlockAudio();
    setData(prev => ({ ...prev, normalSoundEnabled: next }));
  };
  const changeUrgentPreset = (preset: UrgentSoundPreset) => {
    void unlockAudio();
    setData(prev => ({ ...prev, urgentSoundPreset: preset }));
  };
  const testAlertSound = () => {
    void playUrgentSound(data.urgentSoundPreset, { allowResume: true }).then(status => {
      if (status === 'played') { setAudioBlocked(false); message(`Đã phát âm khẩn (${URGENT_SOUND_LABELS[data.urgentSoundPreset]}).`); }
      else if (status === 'blocked') { setAudioBlocked(true); message('Trình duyệt đang chặn tự phát âm thanh.'); }
      else message('Trình duyệt không hỗ trợ âm thanh cảnh báo.');
    });
  };
  const testNormalSound = () => {
    void playNormalSound({ allowResume: true }).then(status => {
      if (status === 'played') message('Đã phát âm thanh tin thường (ding nhẹ).');
      else if (status === 'blocked') message('Trình duyệt đang chặn tự phát âm thanh.');
      else message('Trình duyệt không hỗ trợ âm thanh cảnh báo.');
    });
  };
  const unmuteBannerAudio = () => {
    void playUrgentSound(urgentSoundPresetRef.current, { allowResume: true }).then(status => {
      if (status === 'played') setAudioBlocked(false);
    });
  };
  const sourceStates = getSourceStates(data);
  const totalUnread = visibleData.notices.filter(n => !n.da_doc).length;
  const toggleRead = (id: string, da_doc: boolean) => setData(prev => setNoticeRead(prev, id, da_doc));
  const markAllRead = (ids: string[]) => setData(prev => markNoticesRead(prev, ids));
  const handleCacheSummary = (noticeId: string, summary: NoticeSummary) => setData(prev => cacheNoticeSummary(prev, noticeId, summary));
  let content: React.ReactNode;
  if (screen === 's01') content = <Setup key={route} data={data} onSources={enabled => setData(prev => setEnabledSources(prev, enabled, Date.now() + prev.clockOffset))} onGrantPermission={() => setData(prev => grantSourcePermissions(prev))} onSyncNow={syncNow} onToggleAudio={toggleAudio} onToggleNormalSound={toggleNormalSound} onPresetChange={changeUrgentPreset} onTestAudio={testAlertSound} onTestNormalAudio={testNormalSound} onFinish={finishSetup} onBack={() => go('/s02')}/>;
  else if (screen === 's03') {
    const edit = route.split('/')[2] === 'edit'; const id = route.split('/')[3];
    const item = (edit ? data.tasks : data.suggestions).find(t => t.id === id);
    const origNotice = item ? noticeFor(item.thong_bao_goc_id) : undefined;
    content = item ? <TaskForm key={route} item={item} notice={origNotice} cachedSummary={origNotice ? data.summaryCache[origNotice.id] : undefined} onCacheSummary={handleCacheSummary} edit={edit} now={Date.now()+data.clockOffset} onSave={draft => save(draft,edit)} onCancel={() => go(edit ? `/s04/${id}` : '/s02')} onDrop={() => { setData(prev => ({...prev,suggestions:prev.suggestions.filter(s => s.id !== id), consumed:[...new Set([...prev.consumed, item.thong_bao_goc_id])]})); go('/s02'); message('Đã bỏ đề xuất. Thông báo gốc vẫn được giữ.'); }}/> : <Missing go={() => go('/s02')}/>;
  } else if (screen === 's04') { const task = data.tasks.find(t => t.id === route.split('/')[2]); const origNotice = task ? noticeFor(task.thong_bao_goc_id) : undefined; const history = task ? data.conflictHistory.filter(c => c.taskId === task.id || c.oldNoticeId === task.thong_bao_goc_id) : []; content = task ? <TaskDetail task={task} notice={origNotice} cachedSummary={origNotice ? data.summaryCache[origNotice.id] : undefined} conflictHistory={history} onCacheSummary={handleCacheSummary} onBack={() => go('/s02')} onEdit={() => go(`/s03/edit/${task.id}`)} onComplete={() => complete(task.id)}/> : <Missing go={() => go('/s02')}/>; }
  else if (screen === 'notifications') content = <NotificationFeed key={route} data={visibleData} initialOpen={route.split('/')[2] || null} onToggleRead={toggleRead} onMarkAllRead={markAllRead} onCacheSummary={handleCacheSummary} onOpenAll={() => go('/notifications')}/>;
  else content = <Home onOpenAll={id => go(id ? `/notifications/${id}` : '/notifications')} data={visibleData} onSuggestion={id => go(`/s03/new/${id}`)} onTask={id => go(`/s04/${id}`)} onComplete={complete} onToggleRead={toggleRead} onMarkAllRead={markAllRead} onCacheSummary={handleCacheSummary} onOpenConflict={id => setActiveConflictId(id)}/>;
  const activeConflict = data.pendingConflicts.find(c => c.id === activeConflictId) || null;
  return <div className="demo-stage">
    <div className="presenter-tools"><aside className="presentation" aria-label="Giới thiệu bản trải nghiệm">
      <a className="presentation-brand" href={data.onboarded ? '#/s02' : '#/s01'}><span className="brand-mark"><BookOpen size={27}/></span>nhịp học<span>.</span></a>
      <div className="presentation-kicker"><span/>KHÔNG GIAN DÀNH CHO SINH VIÊN</div>
      <h2>Một nhịp học<br/><em>nhẹ nhàng hơn.</em></h2>
      <p>Thông báo quan trọng và việc cần làm,<br/>gọn trong một nơi.</p>
      <div className="presentation-art" aria-hidden="true"><div className="art-orbit"/><div className="art-paper"><BookOpen size={28}/><span/><span/><span/></div><span className="art-check"><Check size={24}/></span><span className="art-spark">✳</span></div>
      <div className="presentation-foot"><span className="live-dot"/>Mở bằng link · Không cần cài đặt</div>
    </aside>
    <section className="simulation-panel panel" aria-labelledby="simulation-title">
      <h2 id="simulation-title">Bảng điều khiển mô phỏng</h2>
      <p>{data.onboarded ? (data.enabled.includes('Teams') ? 'Gửi từ Teams · Nguồn đang bật.' : 'Teams đang tắt · Thông báo gửi thử sẽ bị lọc.') : 'Hoàn tất thiết lập trong điện thoại để gửi thông báo.'}</p>
      <SourceStatusSummary sources={sourceStates}/>
      <div className="simulation-actions"><button className="button secondary" disabled={!data.onboarded || !data.enabled.length} onClick={() => setCustomOpen(true)}>Gửi thông báo tự nhập</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={() => simulate('regular')}><Bell size={18}/>Gửi thông báo</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={() => simulate('assignment')}><ListTodo size={18}/>Gửi thông báo bài tập</button>
        <button className="button secondary destructive" disabled={!data.onboarded} onClick={() => simulate('urgent')}><TriangleAlert size={18}/>Gửi thông báo khẩn cấp</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={simulateConflict}><GitCompareArrows size={18}/>Gửi tin mâu thuẫn deadline</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={simulateChannel}><MessageCircle size={18}/>Gửi tin mẫu Slack / Messenger</button>
        <button className="button text" onClick={reset}><RotateCcw size={18}/>Đặt lại demo</button>
      </div>
      <small>Rung khi tab đang hiển thị và thiết bị hỗ trợ. Reset xoá dữ liệu của demo này.</small>
    </section></div>
    <div className="device-area"><p className="device-caption">CHẠM ĐỂ TRẢI NGHIỆM</p>
    <div className={`phone-frame screen-${screen}`}>

      <div className="device-status" aria-hidden="true"><strong>9:41</strong><span className="device-camera"/><div><Signal size={14}/><Wifi size={14}/><BatteryFull size={18}/></div></div>
      <div className="app-shell"><header className="topbar"><a href={data.onboarded ? '#/s02' : '#/s01'} className="mobile-brand"><span><BookOpen size={21}/></span>nhịp học.</a><span className="demo-label"><span/>Dữ liệu mô phỏng</span><button type="button" className={`audio-toggle-btn ${data.audioEnabled ? 'on' : 'off'}`} aria-label={data.audioEnabled ? 'Tắt âm thanh cảnh báo' : 'Bật âm thanh cảnh báo'} aria-pressed={data.audioEnabled} title={data.audioEnabled ? 'Âm thanh cảnh báo: Đang bật' : 'Âm thanh cảnh báo: Đang tắt'} onClick={toggleAudio}>{data.audioEnabled ? <Volume2 size={16}/> : <VolumeX size={16}/>}</button></header>
      {banner && (() => { const bannerUrgent = banner.khan || banner.urgency === 'CRITICAL'; return <div key={banner.id} className={`phone-banner ${bannerUrgent ? 'banner-urgent' : ''} ${audioBlocked ? 'audio-blocked' : ''}`} role={bannerUrgent ? 'alert' : 'status'} aria-label="Thông báo hệ thống mô phỏng"><div className="banner-source"><SourceIcon nguon={banner.nguon}/><span>{banner.nguon}</span>{bannerUrgent && <><TriangleAlert size={16} className="banner-alert-icon"/><span className="banner-urgent-tag">KHẨN</span></>}{bannerUrgent && audioBlocked && <span className="banner-audio-fallback"><BellRing size={13} className="bell-blink" aria-hidden="true"/><button type="button" className="banner-unmute-btn" onClick={unmuteBannerAudio}>Bật tiếng</button></span>}<small>bây giờ</small></div><strong>{banner.nguoi_gui || `Thông báo từ ${banner.nguon}`}</strong><b>{banner.tieu_de}</b><p>{banner.noi_dung}</p></div>; })()}
      <div className="app-scroll" ref={scrollRef}><main tabIndex={-1} ref={mainRef}>
        {storageError && <p className="inline-error" role="alert">Trình duyệt không cho lưu dữ liệu. Dữ liệu hiện tại chỉ giữ đến khi tải lại trang.</p>}{content}
        {interview && <section className="interview-panel" aria-label="Chế độ phỏng vấn"><div><strong>Chế độ phỏng vấn</strong><small>Đồng hồ mô phỏng: {formatDate(Date.now()+data.clockOffset)}</small></div><button className="button secondary" onClick={warp}><FastForward size={16}/>Tua đến giờ nhắc</button><button className="button secondary" onClick={reset}><RotateCcw size={16}/>Đặt lại demo</button></section>}
      </main></div>
      <SimulationControl sourcesEnabled={data.enabled.length > 0} onboarded={data.onboarded} teamsEnabled={data.enabled.includes('Teams')} sources={sourceStates} onSimulate={simulate} onSimulateConflict={simulateConflict} onSimulateChannel={simulateChannel} onReset={reset} onCustom={() => setCustomOpen(true)}/>
      {customOpen && <CustomNotice enabled={data.enabled} onSend={sendCustom} onClose={() => setCustomOpen(false)}/>}
      {activeConflict && (screen === 's02' || screen === 's03' || !screen) && <ConflictModal conflict={activeConflict} now={Date.now()+data.clockOffset} onResolve={resolution => handleResolveConflict(activeConflict.id, resolution)} onClose={() => setActiveConflictId(null)}/>}
      {data.onboarded && (screen === 's01' || screen === 's02' || screen === 'notifications') && <nav className="bottom-nav" aria-label="Điều hướng ứng dụng"><a href="#/s02" className={screen === 's02' ? 'active' : ''} aria-current={screen === 's02' ? 'page' : undefined}><LayoutDashboard size={21}/><span>Trang chủ</span></a><a href="#/notifications" className={screen === 'notifications' ? 'active' : ''} aria-current={screen === 'notifications' ? 'page' : undefined}><span className="nav-icon-wrap"><Bell size={21}/>{totalUnread > 0 && <span className="nav-badge" aria-hidden="true">{totalUnread > 99 ? '99+' : totalUnread}</span>}</span><span>Thông báo</span></a><a href="#/s01" className={screen === 's01' ? 'active' : ''} aria-current={screen === 's01' ? 'page' : undefined}><Settings2 size={21}/><span>Nguồn tin</span></a></nav>}

      </div><div className="device-home" aria-hidden="true"><span/></div>
    </div>{toast && <div className="toast" role="status"><CircleCheck size={19}/><span>{toast}</span><button aria-label="Đóng thông báo trạng thái" onClick={() => setToast('')}><X size={16}/></button></div>}<p className="device-hint">Bản trải nghiệm MVP · Dữ liệu được lưu trên trình duyệt của bạn</p></div>
  </div>;

}
function Setup({data,onSources,onGrantPermission,onSyncNow,onToggleAudio,onToggleNormalSound,onPresetChange,onTestAudio,onTestNormalAudio,onFinish,onBack}: {data: Store; onSources:(enabled:Source[])=>void; onGrantPermission:()=>void; onSyncNow:()=>void; onToggleAudio:()=>void; onToggleNormalSound:()=>void; onPresetChange:(preset:UrgentSoundPreset)=>void; onTestAudio:()=>void; onTestNormalAudio:()=>void; onFinish: (mode: Store['mode'], enabled: Source[])=>void; onBack:()=>void}) {
  const sources = getSourceStates(data);
  const selected = data.enabled;
  const granted = selected.length > 0 && selected.every(id => data.sources[id].hasPermission);
  const descriptions: Record<Source,string> = {
    Teams:'Lớp học, bài tập và thay đổi lịch học',
    Gmail:'Email từ giảng viên và nhà trường',
    Zalo:'Thông báo trong nhóm lớp',
    eHust:'Thông tin từ cổng đào tạo (QLĐT)',
    Slack:'Kênh dự án, bài lab và trợ giảng',
    Messenger:'Nhóm chat lớp và bài tập nhóm',
  };
  return <div className="narrow setup"><div className="eyebrow">S01 · BẮT ĐẦU TỪ ĐÂY</div><h1>Đón thông báo.<br/><span>Chủ động việc học.</span></h1><p className="page-intro">Chọn nơi bạn thường nhận thông tin. Nhịp học sẽ giúp bạn nhận ra điều quan trọng và lưu lại việc cần làm.</p><section className="panel setup-panel"><div className="section-title"><div><Link2 size={20}/><h2>Nguồn thông báo của bạn</h2></div><div className="setup-header-tools"><span className="muted">{selected.length}/{SOURCES.length} đã chọn</span><button type="button" className="sync-now-btn" disabled={selected.length === 0} onClick={onSyncNow}><RefreshCw size={12} aria-hidden="true"/>Đồng bộ ngay</button></div></div><div className="source-options">{sources.map(source => { const trust = getSourceTrust(source.id); return <label className={`source-option ${source.isEnabled ? 'selected' : 'disabled'}`} key={source.id}><SourceIcon nguon={source.id}/><span className="source-info"><span className="source-head"><strong>{sourceLabel(source.id)}</strong><span className={`trust-pill ${trust}`}>{trust === 'official' ? 'Chính thức' : 'Nhóm lớp'}</span><span className={`source-perm ${source.hasPermission ? 'granted' : ''}`}>{source.hasPermission ? 'Đã cấp quyền' : 'Chưa cấp quyền'}</span><span className={`source-unread ${source.unreadCount > 0 ? 'has-unread' : ''}`}>{source.unreadCount} chưa đọc</span></span><small className="source-desc">{descriptions[source.id]}</small><span className="source-meta"><Clock3 size={10} aria-hidden="true"/><span>Đồng bộ: {source.lastSyncedAt ? formatLastReceived(source.lastSyncedAt) : 'Chưa đồng bộ'} · Tin: {source.lastReceivedAt ? formatLastReceived(source.lastReceivedAt) : 'Chưa có thông báo'}</span></span></span><input type="checkbox" className="source-toggle" checked={source.isEnabled} onChange={() => onSources(source.isEnabled ? selected.filter(s=>s!==source.id) : [...selected,source.id])}/></label>; })}</div><div className="privacy-note"><ShieldCheck size={21}/><p><strong>Bạn đang dùng bản mô phỏng</strong><br/>Không đăng nhập, không đọc tài khoản thật. Quyền và thông báo đều được giả lập ngay trên trình duyệt.</p></div><div className="audio-settings-box" aria-label="Cài đặt âm báo"><div className="audio-setting-row"><button type="button" className={`audio-pill-toggle ${data.audioEnabled ? 'on' : 'off'}`} aria-pressed={data.audioEnabled} onClick={onToggleAudio}>{data.audioEnabled ? <Volume2 size={14}/> : <VolumeX size={14}/>}<span>Âm báo: <strong>{data.audioEnabled ? 'Bật' : 'Tắt'}</strong></span></button><select aria-label="Kiểu chuông khẩn" className="audio-preset-select" value={data.urgentSoundPreset} onChange={e => onPresetChange(e.target.value as UrgentSoundPreset)}>{(['chime','pulse','siren'] as UrgentSoundPreset[]).map(p => <option key={p} value={p}>{URGENT_SOUND_LABELS[p]}</option>)}</select><button type="button" className="button secondary audio-test-btn" onClick={onTestAudio}><BellRing size={12}/>Nghe thử âm khẩn</button></div><div className="audio-setting-subrow"><button type="button" className={`audio-pill-toggle ${data.normalSoundEnabled ? 'on' : 'off'}`} aria-pressed={data.normalSoundEnabled} onClick={onToggleNormalSound}>{data.normalSoundEnabled ? <Bell size={13}/> : <VolumeX size={13}/>}<span>Âm tin thường: <strong>{data.normalSoundEnabled ? 'Bật' : 'Tắt'}</strong></span></button><button type="button" className="button secondary audio-test-btn" onClick={onTestNormalAudio}><Bell size={12}/>Nghe thử âm thường</button></div></div><button className={`button permission ${granted ? 'granted' : ''}`} onClick={onGrantPermission}>{granted ? <CheckCheck size={18}/> : <ShieldCheck size={18}/>}Cấp quyền mô phỏng{granted && <span>Đã cấp</span>}</button>{selected.length === 0 && <p className="source-empty-warning" role="alert"><TriangleAlert size={15} aria-hidden="true"/><span>Bạn đã tắt hết cả {SOURCES.length} nguồn. Hãy bật tối thiểu 1 nguồn để nhận thông báo mới.</span></p>}<div className="setup-actions"><button className="button primary" onClick={() => onFinish('custom',selected)}>Tiếp tục<ArrowRight size={18}/></button><button className="button text" onClick={() => onFinish('demo',[...SOURCES])}>Để sau</button></div>{data.onboarded && <button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Quay lại trang chủ</button>}</section><p className="under-note"><ShieldCheck size={14}/>Cấu hình được lưu riêng trên trình duyệt này.</p></div>;
}
function Home({data,onSuggestion,onTask,onComplete,onToggleRead,onMarkAllRead,onCacheSummary,onOpenAll,onOpenConflict}: {data: Store; onSuggestion:(id:string)=>void; onTask:(id:string)=>void; onComplete:(id:string)=>void; onToggleRead:(id:string,da_doc:boolean)=>void; onMarkAllRead:(ids:string[])=>void; onCacheSummary:(id:string,summary:NoticeSummary)=>void; onOpenAll:(id?:string)=>void; onOpenConflict:(id:string)=>void}) {
  const suggestionsRef = useRef<HTMLDetailsElement>(null);
  const [taskFilter,setTaskFilter] = useState('all');
  const unread = data.notices.filter(n=>n.khan && !n.da_doc);
  const now = Date.now()+data.clockOffset;
  const reminders = data.tasks.filter(t=>t.trang_thai!=='da_huy' && !t.completed && epoch(t.thoi_gian) >= now && currentReminderStage(t) > 0);
  const tasks = sortedTasks(data.tasks).filter(t=>taskFilter === 'all' || (taskFilter === 'done' ? t.completed : !t.completed));
  const conflictFor = (id: string) => data.pendingConflicts.find(c => c.taskId === id);
  return <>
  <div className="overview-stats"><div><span className="stat-icon green"><ListTodo size={21}/></span><div><strong>{data.tasks.filter(t=>t.trang_thai!=='da_huy' && !t.completed).length}</strong><span>Việc cần làm</span></div></div><button className="pending-stat" aria-controls="pending-suggestions" onClick={() => { const section = suggestionsRef.current; if (section) { section.open = true; section.querySelector('summary')?.focus({preventScroll:true}); section.scrollIntoView({block:'start', behavior:'instant'}); } }}><span className="stat-icon amber"><Sparkles size={21}/></span><div><strong>{data.suggestions.length.toString().padStart(2,'0')}</strong><span>Chờ bạn xác nhận</span></div></button><div><span className="stat-icon coral"><BellRing size={21}/></span><div><strong>{unread.length.toString().padStart(2,'0')}</strong><span>Cảnh báo chưa đọc</span></div></div><div className="source-stat"><span className="live-dot"/><div><strong>{data.enabled.length} nguồn đang bật</strong><span>{data.enabled.join(' · ') || 'Chưa bật nguồn nào'}</span></div></div></div>
  {data.pendingConflicts.length > 0 && <section className="conflict-alert-bar" role="alert" aria-label="Cảnh báo mâu thuẫn hạn nộp"><TriangleAlert size={17} aria-hidden="true"/><div><strong>Có {data.pendingConflicts.length} mâu thuẫn hạn nộp cần đối chiếu</strong><small>{data.pendingConflicts[0].taskTitle}</small></div><button type="button" className="button secondary conflict-open-btn" onClick={()=>onOpenConflict(data.pendingConflicts[0].id)}>Đối chiếu</button></section>}
  <details id="pending-suggestions" ref={suggestionsRef} className={`suggestions-disclosure ${data.suggestions.length > 0 ? 'has-pending' : ''}`} ><summary><Sparkles size={18}/><span>Chờ xác nhận</span>{' '}<span className="pending-count">{data.suggestions.length}</span></summary><section className="section-block">{data.suggestions.length ? <div className="suggestion-list">{data.suggestions.map(s=>{const n=data.notices.find(n=>n.id===s.thong_bao_goc_id); const conflict=conflictFor(s.id); return <div className="suggestion-card-wrap" key={s.id}><button className="suggestion-card" onClick={()=>onSuggestion(s.id)}><div className="suggestion-top"><span className="course-label">{s.mon_hoc}</span>{n&&<Badge nguon={n.nguon}/>}</div><h3>{s.tieu_de}</h3><p>{s.requirements}</p>{s.dia_diem && <small>{s.dia_diem}</small>}{s.thay_doi?.map((c,i)=><small className="change-history" key={i}>{c.gia_tri_cu} → {c.gia_tri_moi}</small>)}<div className="suggestion-bottom"><span className={s.thoi_gian ? '' : 'needs-date'}><Clock3 size={14}/>{s.thoi_gian ? `Hạn ${formatDate(s.thoi_gian)}` : 'Cần bổ sung hạn nộp'}</span><span className="review-link">Kiểm tra<ArrowRight size={15}/></span></div></button>{conflict && <button type="button" className="conflict-badge-btn" onClick={()=>onOpenConflict(conflict.id)}><TriangleAlert size={12} aria-hidden="true"/>Có mâu thuẫn hạn</button>}</div>})}</div>:<Empty>Bạn đã xem hết đề xuất. Việc đã lưu nằm ngay bên dưới.</Empty>}</section>
  </details>
  {reminders.length > 0 && <section className="reminder-panel" role="alert" aria-label="Lời nhắc trước hạn"><SectionTitle icon={BellRing} tieu_de="Đến giờ nhắc bạn" count={reminders.length}/>{reminders.map(t=>{const stage=currentReminderStage(t); const total=getReminderSchedule(t).length; const finalLabel=formatFinalReminder(effectiveFinalReminderMinutes(t)); return <button className="reminder-row" key={t.id} onClick={()=>onTask(t.id)}><Bell size={20}/><span><strong>{t.tieu_de}</strong><small>{total > 1 ? (stage === total ? `Lần nhắc ${stage}/${total} · Trước hạn ${finalLabel}` : stage === 1 ? `Lần nhắc 1/${total} · Nhắc trước ${formatReminderLead(t.nhac_truoc_gio)}` : `Lần nhắc ${stage}/${total} · Nhắc trung gian`) : `Nhắc trước ${formatReminderLead(t.nhac_truoc_gio)}`} · Hạn {formatDate(t.thoi_gian)}</small></span><ChevronRight size={18}/></button>;})}</section>}

  <div className="dashboard-columns"><div className="primary-column"><details className="tasks-disclosure"><summary>Nhiệm vụ đã lưu · {data.tasks.length}</summary><section className="section-block"><SectionTitle icon={ListTodo} tieu_de="Nhiệm vụ đã lưu" count={data.tasks.length}/><div className="task-toolbar"><div className="tabs" aria-label="Lọc nhiệm vụ">{[['all','Tất cả'],['active','Cần làm'],['done','Hoàn thành']].map(([key,label])=><button className={taskFilter===key?'selected':''} aria-pressed={taskFilter===key} key={key} onClick={()=>setTaskFilter(key)}>{label}</button>)}</div><span className="sort-label"><Clock3 size={13}/>Hạn gần nhất</span></div><div className="panel task-list">{tasks.length ? tasks.map(t=>{const conflict=conflictFor(t.id); const countdown=formatCountdown(t.thoi_gian,now); const stage=currentReminderStage(t); const total=getReminderSchedule(t).length; return <div className={`task-row ${t.completed?'completed':''}`} key={t.id}><button className="check-task" disabled={t.trang_thai==='da_huy'} aria-label={`${t.completed ? 'Đánh dấu chưa hoàn thành' : 'Hoàn thành nhanh'}: ${t.tieu_de}`} onClick={()=>onComplete(t.id)}>{t.completed?<CircleCheck size={23}/>:<Circle size={23}/>}</button><div className="task-main-wrap"><button className="task-main" onClick={()=>onTask(t.id)}><span className="task-course">{t.mon_hoc}</span><strong>{t.tieu_de}</strong><span className={`task-due ${countdown.overdue&&!t.completed?'overdue':''}`}><Clock3 size={13}/>{formatDate(t.thoi_gian)}{!t.completed&&t.trang_thai!=='da_huy'&&(countdown.overdue?<span className="overdue-badge">Quá hạn</span>:<span className="countdown-pill">{countdown.text}</span>)}{total>1&&!t.completed&&!countdown.overdue&&t.trang_thai!=='da_huy'&&<span className="repeat-badge">Nhắc lặp {stage}/{total}</span>}{t.trang_thai==='da_huy'&&<span>Đã hủy</span>}{t.completed&&<span className="completed-label">Đã hoàn thành</span>}</span></button>{conflict && <button type="button" className="conflict-badge-btn" onClick={()=>onOpenConflict(conflict.id)}><TriangleAlert size={12} aria-hidden="true"/>Có mâu thuẫn hạn</button>}</div><button className="icon-button" aria-label={`Xem chi tiết: ${t.tieu_de}`} onClick={()=>onTask(t.id)}><ChevronRight size={19}/></button></div>}):<Empty>{data.tasks.length ? 'Chưa có nhiệm vụ trong mục này.' : 'Chưa có nhiệm vụ nào. Xác nhận một đề xuất để bắt đầu.'}</Empty>}</div></section>
  </details><div className="gentle-note"><span><BookOpen size={25}/></span><p>Mỗi việc nhỏ được ghi lại,<br/><strong>là một điều bớt phải nhớ.</strong></p><span className="gentle-decoration" aria-hidden="true">✳</span></div></div>
  <aside className="notifications-column"><NotificationFeed data={data} preview onToggleRead={onToggleRead} onMarkAllRead={onMarkAllRead} onCacheSummary={onCacheSummary} onOpenAll={onOpenAll}/></aside></div></>;
}
function SmartSummaryWidget({notice,cached,onCache}: {notice?:Notice; cached?:NoticeSummary; onCache:(noticeId:string,summary:NoticeSummary)=>void}) {
  const [expanded,setExpanded] = useState(Boolean(cached));
  useEffect(() => { setExpanded(Boolean(cached)); }, [notice?.id, Boolean(cached)]);
  if (!notice || notice.noi_dung.length <= 200) return null;
  const handleClick = () => {
    if (!cached) {
      const result = summarizeNoticeLocal(notice);
      onCache(notice.id, result);
      setExpanded(true);
    } else {
      setExpanded(prev => !prev);
    }
  };
  return <div className="smart-summary-widget">
    <div className="smart-summary-bar">
      <button type="button" className={`smart-summary-trigger ${expanded ? 'open' : ''}`} onClick={handleClick}>
        <Sparkles size={14} aria-hidden="true"/>
        <span>{expanded ? 'Ẩn tóm tắt nhanh' : 'Tóm tắt nhanh'}</span>
        <span className="smart-summary-tag">Smart Summary</span>
      </button>
      {cached && <span className="smart-summary-cached">Đã lưu cache</span>}
    </div>
    {expanded && cached && <div className="smart-summary-body" role="region" aria-label="Tóm tắt nhanh thông báo">
      <p className="smart-summary-text">{cached.summaryText}</p>
      <ul className="smart-summary-actions">
        {cached.actionItems.map((item,i)=><li key={i}><Check size={12} aria-hidden="true"/><span>{item}</span></li>)}
      </ul>
    </div>}
  </div>;
}
function NotificationFeed({data,preview=false,initialOpen=null,onToggleRead,onMarkAllRead,onCacheSummary,onOpenAll}: {data:Store; preview?:boolean; initialOpen?:string|null; onToggleRead:(id:string,da_doc:boolean)=>void; onMarkAllRead:(ids:string[])=>void; onCacheSummary:(id:string,summary:NoticeSummary)=>void; onOpenAll:(id?:string)=>void}) {
  const [open,setOpen] = useState<string|null>(initialOpen);
  const [summaryOpen,setSummaryOpen] = useState(false);
  const [summary,setSummary] = useState<PeriodSummary|null>(null);
  const [summaryStatus,setSummaryStatus] = useState('');
  const [summaryPeriod,setSummaryPeriod] = useState<'hom_nay'|'tu_lan_mo_truoc'|'7_ngay'|null>(null);
  const expandedRef = useRef<HTMLElement>(null);
  useEffect(() => { if (open) { expandedRef.current?.focus({preventScroll:true}); expandedRef.current?.scrollIntoView({block:'nearest',behavior:'instant'}); } }, [open]);
  const [noticeFilter,setNoticeFilter] = useState('all');
  const [sourceFilter,setSourceFilter] = useState('all');
  const [typeFilter,setTypeFilter] = useState('all');
  const [readFilter,setReadFilter] = useState<'all'|'unread'|'read'>('all');
  const [noticeSort,setNoticeSort] = useState('newest');
  const [page,setPage] = useState(1);
  const feedRef = useRef<HTMLElement>(null);
  const currentNotice = data.notices.find(n=>n.id===open);
  const now = Date.now()+data.clockOffset;
  const filteredNotices = data.notices.filter(n=>(noticeFilter === 'all' || (noticeFilter === 'urgent' ? n.khan : !n.khan)) && (sourceFilter === 'all' || n.nguon === sourceFilter) && (typeFilter === 'all' || n.loai === typeFilter) && (readFilter === 'all' || (readFilter === 'unread' ? !n.da_doc : n.da_doc))).sort((a,b)=>(noticeSort === 'oldest' ? 1 : -1) * (Date.parse(a.thoi_gian_nhan)-Date.parse(b.thoi_gian_nhan)));
  const pageCount = Math.max(1,Math.ceil(filteredNotices.length/10));
  const currentPage = Math.min(page,pageCount);
  const displayedNotices = preview ? data.notices.slice(0,3) : filteredNotices.slice((currentPage-1)*10,currentPage*10);
  const hasActiveFilters = noticeFilter !== 'all' || sourceFilter !== 'all' || typeFilter !== 'all' || readFilter !== 'all';
  const clearFilters = () => { setNoticeFilter('all'); setSourceFilter('all'); setTypeFilter('all'); setReadFilter('all'); setPage(1); setOpen(null); };
  const unreadInFiltered = filteredNotices.filter(n => !n.da_doc);
  const totalUnread = data.notices.filter(n => !n.da_doc).length;
  const noticeTier = (n: Notice) => (n.khan || n.loai === 'thay_doi_lich') ? 'urgent' : n.loai === 'lich' ? 'schedule' : 'normal';
  const changePage = (next:number) => { setPage(next); setOpen(null); feedRef.current?.scrollIntoView({block:'start',behavior:'instant'}); };
  const summarize = (moc:'hom_nay'|'tu_lan_mo_truoc'|'7_ngay') => {
    setSummaryPeriod(moc);
    const start = moc === '7_ngay' ? now-7*86400000 : moc === 'tu_lan_mo_truoc' ? (previousOpening ? Date.parse(previousOpening) : now) : epoch(inputDate(now).slice(0,10)+'T00:00');
    const notices = data.notices.filter(n=>Date.parse(n.thoi_gian_nhan)>=start && Date.parse(n.thoi_gian_nhan)<=now);
    if (!notices.length) { setSummary(null); setSummaryStatus('Không có thông báo trong mốc này.'); return; }
    setSummary(summarizeBatchLocal(notices));
    setSummaryStatus('');
  };
  return <>
  {currentNotice && <section ref={expandedRef} tabIndex={-1} className={`panel expanded-notice tier-${noticeTier(currentNotice)}`} aria-label="Nội dung thông báo"><div className="section-title"><div><MessageSquare size={18}/><h2>Nội dung thông báo</h2></div><button className="icon-button" aria-label="Đóng nội dung thông báo" onClick={()=>setOpen(null)}><X size={19}/></button></div><SmartSummaryWidget notice={currentNotice} cached={data.summaryCache[currentNotice.id]} onCache={onCacheSummary}/><div className="expanded-meta"><Badge nguon={currentNotice.nguon}/>{currentNotice.nguoi_gui && <span className="expanded-sender">Người gửi: {currentNotice.nguoi_gui}</span>}</div><span className="received">Nhận lúc {formatDate(Date.parse(currentNotice.thoi_gian_nhan))} · {currentNotice.da_doc ? 'Đã đọc' : 'Chưa đọc'}</span><h3>{currentNotice.tieu_de}</h3><p className="expanded-body">{currentNotice.noi_dung}</p>{currentNotice.canh_bao_ai && <p className="ai-warning" role="status">{currentNotice.canh_bao_ai}</p>}{currentNotice.oldInfo && <div className="room-change"><div><small>THÔNG TIN CŨ</small><s>{currentNotice.oldInfo}</s></div><ArrowRight size={22}/><div><small>PHÒNG MỚI · CẦN ĐẾN</small><strong>{currentNotice.newInfo}</strong></div><MapPin size={28}/></div>}<div className="expanded-actions">{currentNotice.da_doc ? <><button className="button secondary" disabled><CheckCheck size={17}/>Đã đọc thông báo</button><button className="button text mark-unread-btn" onClick={()=>onToggleRead(currentNotice.id,false)}>Đánh dấu chưa đọc</button></> : <button className="button secondary" onClick={()=>onToggleRead(currentNotice.id,true)}><CheckCheck size={17}/>Đánh dấu đã đọc</button>}</div></section>}
<section ref={feedRef} className="panel notifications"><SectionTitle icon={Bell} tieu_de={preview ? "Thông báo mới nhất" : "Thông báo"} count={preview ? data.notices.length : filteredNotices.length}>{preview ? <button className="button text" onClick={()=>onOpenAll()}>Xem tất cả<ChevronRight size={14}/></button> : <><button className={`button text summary-toggle-btn ${summaryOpen?'active':''}`} onClick={()=>setSummaryOpen(!summaryOpen)}><Sparkles size={14}/>Tóm tắt</button></>}</SectionTitle>{!preview && summaryOpen && <section className="summary-panel" aria-label="Tóm tắt thông báo"><div className="summary-periods" role="group" aria-label="Khoảng thời gian tóm tắt">{([['hom_nay','Hôm nay'],['tu_lan_mo_truoc','Từ lần mở trước'],['7_ngay','7 ngày qua']] as const).map(([key,label])=><button className={`button secondary ${summaryPeriod===key && (summary || summaryStatus) ? 'selected' : ''}`} key={key} disabled={summaryStatus==='Đang tóm tắt…'} onClick={()=>void summarize(key)}>{label}</button>)}</div>{summaryStatus ? <p className={`summary-status ${summaryStatus==='Đang tóm tắt…'?'is-loading':''}`} role="status">{summaryStatus==='Đang tóm tắt…' && <span className="summary-status-dot" aria-hidden="true"/>}{summaryStatus}</p> : !summary ? <p className="summary-hint">Chọn mốc thời gian để xem tóm tắt thông báo.</p> : null}{summary && <div className="summary-content"><div className="summary-overview"><Sparkles size={14} className="summary-overview-icon" aria-hidden="true"/><strong>{summary.tong_quan}</strong></div><ul>{summary.muc.map((m,i)=><li key={i}><button className={`summary-item ${m.khan?'summary-urgent':''}`} onClick={()=>{setNoticeFilter('all');setSourceFilter('all');setTypeFilter('all');setReadFilter('all');setPage(1);setOpen(m.thong_bao_ids[0]);}}>{m.khan ? <TriangleAlert size={14} aria-hidden="true"/> : <span className="summary-item-dot" aria-hidden="true"/>}<div className="summary-item-text"><span>{m.noi_dung}</span>{m.thoi_gian && <small><Clock3 size={11} aria-hidden="true"/>{formatDate(m.thoi_gian)}</small>}</div></button></li>)}</ul></div>}</section>}{!preview && <div className="tabs notice-tabs" aria-label="Lọc thông báo">{[['all','Tất cả'],['urgent','Tin khẩn'],['normal','Tin thường']].map(([key,label])=><button key={key} className={noticeFilter===key?'selected':''} aria-pressed={noticeFilter===key} onClick={()=>{setNoticeFilter(key);setPage(1);setOpen(null);}}>{label}</button>)}</div>}{!preview && <div className="source-filter-chips" role="group" aria-label="Lọc nhanh theo nguồn"><button type="button" className={`source-chip ${sourceFilter==='all'?'selected':''}`} onClick={()=>{setSourceFilter('all');setPage(1);setOpen(null);}}>Tất cả nguồn</button>{SOURCES.map(source=><button type="button" key={source} className={`source-chip ${sourceFilter===source?'selected':''}`} onClick={()=>{setSourceFilter(source);setPage(1);setOpen(null);}}>{sourceLabel(source)}</button>)}</div>}{!preview && <div className="notification-controls">
  <label>Nguồn<select aria-label="Nguồn" value={sourceFilter} onChange={e=>{setSourceFilter(e.target.value);setPage(1);setOpen(null);}}><option value="all">Tất cả nguồn</option>{SOURCES.map(source=><option key={source} value={source}>{sourceLabel(source)}</option>)}</select></label>
  <label>Loại thông báo<select aria-label="Loại thông báo" value={typeFilter} onChange={e=>{setTypeFilter(e.target.value);setPage(1);setOpen(null);}}><option value="all">Tất cả loại</option><option value="lich">Lịch</option><option value="thay_doi_lich">Thay đổi lịch</option><option value="thong_bao_chung">Thông báo chung</option></select></label>
  <label>Trạng thái đọc<select aria-label="Trạng thái đọc" value={readFilter} onChange={e=>{setReadFilter(e.target.value as 'all'|'unread'|'read');setPage(1);setOpen(null);}}><option value="all">Tất cả</option><option value="unread">Chưa đọc</option><option value="read">Đã đọc</option></select></label>
  <label>Sắp xếp<select aria-label="Sắp xếp" value={noticeSort} onChange={e=>{setNoticeSort(e.target.value);setPage(1);setOpen(null);}}><option value="newest">Mới nhất trước</option><option value="oldest">Cũ nhất trước</option></select></label>
</div>}{!preview && <div className="notification-bulk-bar"><span className="bulk-unread-summary">{unreadInFiltered.length > 0 ? `${unreadInFiltered.length} tin chưa đọc` : 'Đã đọc hết mục này'}</span><button className="button secondary mark-all-read-btn" disabled={unreadInFiltered.length === 0} onClick={()=>onMarkAllRead(unreadInFiltered.map(n=>n.id))}><CheckCheck size={14}/>Đánh dấu tất cả đã đọc{unreadInFiltered.length > 0 ? ` (${unreadInFiltered.length})` : ''}</button></div>}<div className="notification-list">{displayedNotices.length ? displayedNotices.map(n=>{const tier = noticeTier(n); return <button key={n.id} className={`notification-item tier-${tier} ${tier === 'urgent' ? 'urgent-notification' : ''} ${n.da_doc ? 'is-read-item' : 'is-unread-item'} ${open===n.id?'opened':''}`} onClick={()=>preview ? onOpenAll(n.id) : setOpen(open===n.id?null:n.id)} aria-expanded={preview ? undefined : open===n.id}><SourceIcon nguon={n.nguon}/><div><span className="notification-source">{n.nguon}<small>{timeOnly(n.thoi_gian_nhan)}</small></span><strong>{n.tieu_de}</strong><p>{n.noi_dung}</p><div className="notice-footer"><span className={`notice-status tier-${tier} ${tier === 'urgent' ? 'urgent-status' : ''}`}>{tier === 'urgent' ? <TriangleAlert size={13}/> : tier === 'schedule' ? <Clock3 size={12}/> : null} {n.khan && 'Tin khẩn · '}{({lich:'Lịch',thay_doi_lich:'Thay đổi lịch',thong_bao_chung:'Thông báo chung'})[n.loai]}{!n.da_doc&&<i/>}</span><span className="notice-more">{open===n.id && !preview ? 'Thu gọn' : 'Xem thêm'}</span></div>{n.canh_bao_ai && <span className="ai-warning" role="status">{n.canh_bao_ai}</span>}</div></button>;}) : <div className="notice-empty"><p className="mini-empty">Chưa có thông báo trong mục này.</p>{!preview && hasActiveFilters && <button className="button secondary clear-filters-btn" onClick={clearFilters}>Xóa bộ lọc</button>}</div>}</div>{!preview && filteredNotices.length > 0 && <nav className="notification-pagination" aria-label="Phân trang thông báo"><button className="button secondary" disabled={currentPage===1} onClick={()=>changePage(currentPage-1)}>Trước</button><span role="status">Trang {currentPage}/{pageCount} · {filteredNotices.length} tin</span><button className="button secondary" disabled={currentPage===pageCount} onClick={()=>changePage(currentPage+1)}>Sau</button></nav>}<div className="notification-foot"><span className="live-dot"/><span>Cập nhật từ các nguồn đã bật</span>{totalUnread > 0 && <span className="foot-unread-badge">{totalUnread} chưa đọc</span>}</div></section></>;
}
function Original({notice}: {notice?:Notice}) { return notice ? <div className="original-notice"><div><MessageSquare size={17}/><strong>Thông báo gốc</strong><Badge nguon={notice.nguon}/></div>{notice.nguoi_gui && <span className="original-sender">Người gửi: {notice.nguoi_gui}</span>}<p>{notice.noi_dung}</p><small>Nhận lúc {formatDate(Date.parse(notice.thoi_gian_nhan))} · {notice.da_doc ? 'Đã đọc' : 'Chưa đọc'}</small></div> : null; }
const PRIORITY_LABELS: Record<Priority, string> = { high: 'Cao', medium: 'Trung bình', low: 'Thấp' };
function TaskForm({item,notice,cachedSummary,onCacheSummary,edit,now,onSave,onCancel,onDrop}: {item:Suggestion;notice?:Notice;cachedSummary?:NoticeSummary;onCacheSummary:(id:string,summary:NoticeSummary)=>void;edit:boolean;now:number;onSave:(draft:Suggestion)=>void;onCancel:()=>void;onDrop:()=>void}) {
  const initialPriority: Priority = item.priority || 'medium';
  const [draft,setDraft] = useState<Suggestion>({...item, priority: initialPriority});
  const [errors,setErrors] = useState<Record<string,string>>({});
  const [confirmAction,setConfirmAction] = useState<'drop'|'leave'|null>(null);
  const set = (key:keyof Suggestion,value:string|number) => {setDraft(prev=>({...prev,[key]:value}));setErrors(prev=>({...prev,[key]:''}));};
  const isDirty = draft.tieu_de !== item.tieu_de || draft.mon_hoc !== item.mon_hoc || (draft.dia_diem || '') !== (item.dia_diem || '') || draft.requirements !== item.requirements || draft.thoi_gian !== item.thoi_gian || draft.nhac_truoc_gio !== item.nhac_truoc_gio || effectiveMaxReminders(draft) !== effectiveMaxReminders(item) || effectiveFinalReminderMinutes(draft) !== effectiveFinalReminderMinutes(item) || (draft.priority || 'medium') !== initialPriority;
  const needsDeadline = Boolean((item.isAmbiguous || !item.thoi_gian) && !draft.thoi_gian);
  const handleBack = () => { if (isDirty) setConfirmAction('leave'); else onCancel(); };
  const submit = (e:React.FormEvent) => {
    e.preventDefault();
    const next:Record<string,string>={};
    if(!draft.tieu_de.trim()) next.tieu_de='Hãy nhập tên nhiệm vụ.';
    const thoi_gian=epoch(draft.thoi_gian);
    if(!draft.thoi_gian||!Number.isFinite(thoi_gian)) next.thoi_gian='Hãy nhập đầy đủ ngày và giờ hợp lệ.';
    else if(thoi_gian<=now) next.thoi_gian='Hạn nộp không thể ở quá khứ. Hạn nộp cần ở sau thời gian hiện tại của demo.';
    setErrors(next);
    if(Object.keys(next).length){document.getElementById(Object.keys(next)[0])?.focus();return;}
    onSave({...draft, tieu_de:draft.tieu_de.trim(), priority:draft.priority || 'medium', isAmbiguous:false});
  };
  return <div className="narrow form-page">
    <button className="back-link" onClick={handleBack}><ArrowLeft size={16}/>Quay lại {edit?'chi tiết nhiệm vụ':'trang chủ'}</button>
    <div className="eyebrow">S03 · {edit?'ĐIỀU CHỈNH KẾ HOẠCH':'TỪ THÔNG BÁO ĐẾN NHIỆM VỤ'}</div>
    <h1>{edit?'Chỉnh sửa nhiệm vụ':'Kiểm tra một chút,'}{!edit&&<><br/><span>an tâm hơn nhiều.</span></>}</h1>
    <p className="page-intro">{edit?'Cập nhật việc cần làm. Giờ nhắc sẽ thay đổi theo hạn nộp mới.':'Thông tin đã được điền từ thông báo. Bạn kiểm tra và bổ sung trước khi lưu nhé.'}</p>
    <Original notice={notice}/>
    <SmartSummaryWidget notice={notice} cached={cachedSummary} onCache={onCacheSummary}/>
    <form className="panel task-form" noValidate onSubmit={submit}>
      <div className="form-section-heading">
        <ListTodo size={20}/><h2>Thông tin nhiệm vụ</h2>
        {!edit && <button type="button" className="not-assignment-btn" onClick={()=>setConfirmAction('drop')}>Không phải bài tập?</button>}
        <span>* Bắt buộc</span>
      </div>
      <label htmlFor="tieu_de">Tên nhiệm vụ <span className="required">*</span></label>
      <input id="tieu_de" value={draft.tieu_de} onChange={e=>set('tieu_de',e.target.value)} aria-invalid={!!errors.tieu_de} aria-describedby={errors.tieu_de?'title-error':undefined} placeholder="Bạn cần làm gì?"/>
      {errors.tieu_de&&<p className="inline-error" id="title-error" role="alert">{errors.tieu_de}</p>}
      <label htmlFor="mon_hoc">Môn học</label>
      <input id="mon_hoc" value={draft.mon_hoc} onChange={e=>set('mon_hoc',e.target.value)} placeholder="Tên môn học"/>
      <label htmlFor="dia_diem">Địa điểm</label>
      <input id="dia_diem" value={draft.dia_diem || ''} onChange={e=>set('dia_diem',e.target.value)} placeholder="Phòng học hoặc nền tảng nộp bài"/>
      <fieldset className="priority-fieldset">
        <legend>Mức ưu tiên</legend>
        <div className="priority-options">
          {(['high','medium','low'] as const).map(level=><label key={level} className={`priority-option level-${level} ${(draft.priority || 'medium')===level?'selected':''}`}><input type="radio" name="priority" value={level} checked={(draft.priority || 'medium')===level} onChange={()=>set('priority',level)}/>{PRIORITY_LABELS[level]}</label>)}
        </div>
      </fieldset>
      <div className={`deadline-field ${needsDeadline?'is-ambiguous':''}`}>
        {needsDeadline && <p className="ambiguous-banner" role="status"><TriangleAlert size={14} aria-hidden="true"/><span>Vui lòng chọn hạn nộp chính xác trước khi lưu{item.rawDeadlineText ? ` (Tin gốc ghi: “${item.rawDeadlineText}”)` : ''}.</span></p>}
        <label htmlFor="thoi_gian">Hạn nộp <span className="required">*</span></label>
        <input id="thoi_gian" type="datetime-local" value={draft.thoi_gian ? inputDate(epoch(draft.thoi_gian)) : ''} onChange={e=>set('thoi_gian',e.target.value ? new Date(epoch(e.target.value)).toISOString() : '')} aria-invalid={!!errors.thoi_gian} aria-describedby="deadline-help deadline-error"/>
        <p id="deadline-help" className="hint">{!item.thoi_gian?'Thông báo chưa có hạn rõ ràng. Hãy tự bổ sung ngày và giờ.':'Đối chiếu với thông báo gốc và sửa nếu cần.'} Giờ Việt Nam (UTC+7).</p>
        {errors.thoi_gian&&<p className="inline-error" id="deadline-error" role="alert">{errors.thoi_gian}</p>}
      </div>
      <label htmlFor="requirements">Yêu cầu</label>
      <textarea id="requirements" rows={4} value={draft.requirements} onChange={e=>set('requirements',e.target.value)}/>
      <fieldset><legend><Bell size={16}/>Nhắc trước hạn</legend><div className="reminder-options">{([72,48,24,2,1,0.5] as ReminderLeadHours[]).map(hours=><label className={draft.nhac_truoc_gio===hours?'selected':''} key={hours}><input type="radio" name="nhac_truoc_gio" value={hours} checked={draft.nhac_truoc_gio===hours} onChange={()=>set('nhac_truoc_gio',hours)}/>{formatReminderLead(hours)}</label>)}</div></fieldset>
      <label className="repeat-toggle-row"><input type="checkbox" checked={effectiveMaxReminders(draft) > 1} onChange={e=>{const on=e.target.checked; setDraft(prev=>({...prev, repeatReminder: on, maxReminders: on ? (prev.maxReminders && prev.maxReminders >= 2 ? prev.maxReminders : 2) : 1, secondReminderBeforeMinutes: prev.secondReminderBeforeMinutes || 30}));}}/><span><strong>Nhắc lặp lại (tối đa 2 hoặc 3 lần)</strong><small>Tự ngừng khi hoàn thành, hủy hoặc quá hạn; không bao giờ nhắc trùng mốc.</small></span></label>
      {effectiveMaxReminders(draft) > 1 && <div className="repeat-config-grid">
        <div className="repeat-config-group"><span>Số lần tối đa</span><div className="repeat-chip-row">{([2,3] as MaxReminders[]).map(count=><button type="button" key={count} className={`repeat-chip ${effectiveMaxReminders(draft)===count?'selected':''}`} aria-pressed={effectiveMaxReminders(draft)===count} onClick={()=>setDraft(prev=>({...prev, repeatReminder:true, maxReminders:count}))}>{count} lần</button>)}</div></div>
        <div className="repeat-config-group"><span>Mốc nhắc cuối trước hạn</span><div className="repeat-chip-row">{([15,30,60] as FinalReminderMinutes[]).map(mins=><button type="button" key={mins} className={`repeat-chip ${effectiveFinalReminderMinutes(draft)===mins?'selected':''}`} aria-pressed={effectiveFinalReminderMinutes(draft)===mins} onClick={()=>setDraft(prev=>({...prev, repeatReminder:true, secondReminderBeforeMinutes:mins}))}>{formatFinalReminder(mins)}</button>)}</div></div>
      </div>}
      {draft.thoi_gian&&Number.isFinite(epoch(draft.thoi_gian))&&(() => { const schedule=getReminderSchedule(draft); return <p className="reminder-preview"><Clock3 size={16}/>Bạn sẽ được nhắc lúc <strong>{formatDate(schedule[0] ?? reminderTime(draft))}</strong>{schedule.slice(1).map((ts,idx)=><React.Fragment key={idx}> · Lần {idx+2} lúc <strong>{formatDate(ts)}</strong></React.Fragment>)}{reminderTime(draft)<=now&&<small>Giờ nhắc đã tới. Lời nhắc sẽ xuất hiện ngay sau khi lưu.</small>}</p>; })()}
      <div className="form-actions"><button className="button primary" type="submit"><Check size={18}/>{edit?'Lưu thay đổi':'Lưu nhiệm vụ'}</button><button className="button secondary" type="button" onClick={onCancel}>Hủy</button>{!edit&&<button className="button text destructive" type="button" onClick={onDrop}>Bỏ đề xuất</button>}</div>
    </form>
    {confirmAction && <div className="confirm-modal-shade" onClick={()=>setConfirmAction(null)}><div className="confirm-modal panel" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title" onClick={e=>e.stopPropagation()}>
      <h2 id="confirm-modal-title">{confirmAction==='drop'?'Bỏ qua đề xuất này?':'Rời khỏi khi chưa lưu?'}</h2>
      <p>{confirmAction==='drop'?'Đề xuất sẽ bị gỡ khỏi mục Chờ xác nhận. Thông báo gốc vẫn được giữ lại trong danh sách Thông báo.':'Bạn đang có thay đổi chưa lưu trong biểu mẫu. Nếu rời khỏi ngay, các chỉnh sửa sẽ bị hủy.'}</p>
      <div className="confirm-modal-actions">
        <button type="button" className="button secondary" onClick={()=>setConfirmAction(null)}>{confirmAction==='drop'?'Ở lại':'Tiếp tục chỉnh sửa'}</button>
        <button type="button" className="button primary destructive-confirm" onClick={()=>{const action=confirmAction;setConfirmAction(null);if(action==='drop')onDrop();else onCancel();}}>{confirmAction==='drop'?'Xác nhận bỏ qua':'Rời khỏi không lưu'}</button>
      </div>
    </div></div>}
  </div>;
}
function TaskDetail({task,notice,cachedSummary,conflictHistory,onCacheSummary,onBack,onEdit,onComplete}: {task:Task;notice?:Notice;cachedSummary?:NoticeSummary;conflictHistory:ResolvedConflict[];onCacheSummary:(id:string,summary:NoticeSummary)=>void;onBack:()=>void;onEdit:()=>void;onComplete:()=>void}) {
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const priority: Priority = task.priority || 'medium';
  const schedule = getReminderSchedule(task);
  const decisionLabels: Record<ResolvedConflict['status'], string> = { kept_old: 'Giữ cũ', used_new: 'Cập nhật mới', custom: 'Tự nhập' };
  const extraChanges = (task.thay_doi || []).filter(c => c.truong === 'thoi_gian' && !conflictHistory.some(h => h.newNoticeId === c.thong_bao_id && h.chosenDeadline === c.gia_tri_moi));
  const totalHistoryCount = conflictHistory.length + extraChanges.length;
  return <div className="narrow detail-page"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Về danh sách</button><div className="eyebrow">S04 · CHI TIẾT NHIỆM VỤ</div><div className="detail-title"><span className="course-label">{task.mon_hoc||'Chưa chọn môn học'}</span><h1>{task.tieu_de}</h1><div className="detail-pills"><span className={`status-pill ${task.completed?'done':''}`}>{task.completed?<CircleCheck size={15}/>:<Clock3 size={15}/>} {task.trang_thai==='da_huy'?'Đã hủy':task.completed?'Đã hoàn thành':'Chưa hoàn thành'}</span><span className={`priority-pill level-${priority}`}>Ưu tiên: {PRIORITY_LABELS[priority]}</span></div></div><SmartSummaryWidget notice={notice} cached={cachedSummary} onCache={onCacheSummary}/><section className="panel detail-card"><div className="detail-dates"><div><span><Clock3 size={17}/>Hạn nộp</span><strong>{formatDate(task.thoi_gian)}</strong></div><div><span><Bell size={17}/>Nhắc trước {formatReminderLead(task.nhac_truoc_gio)}</span><strong>{formatDate(reminderTime(task))}</strong>{schedule.length > 1&&<small className="repeat-detail-note">Nhắc lặp tối đa {schedule.length} lần · Mốc cuối trước hạn {formatFinalReminder(effectiveFinalReminderMinutes(task))} ({currentReminderStage(task)}/{schedule.length})</small>}</div></div>{task.completed&&<p className="completed-note"><CheckCheck size={17}/>Nhiệm vụ đã hoàn thành và được loại khỏi lượt nhắc.</p>}<h2>Yêu cầu cần thực hiện</h2><p className="requirements-text">{task.requirements||'Chưa có yêu cầu bổ sung.'}{task.dia_diem && <span> · {task.dia_diem}</span>}{task.thay_doi?.map((c,i)=><span className="change-history" key={i}>{c.gia_tri_cu} → {c.gia_tri_moi}</span>)}</p><div className="detail-source"><span>Nguồn thông báo</span>{notice&&<Badge nguon={notice.nguon}/>}</div><div className="form-actions"><button disabled={task.trang_thai==='da_huy'} className={`button ${task.completed?'secondary':'primary'}`} onClick={onComplete}><CircleCheck size={18}/>{task.completed?'Đánh dấu chưa hoàn thành':'Đánh dấu hoàn thành'}</button><button className="button secondary" onClick={onEdit}><Pencil size={16}/>Chỉnh sửa</button></div></section>{totalHistoryCount > 0 && <section className="panel conflict-history-section" aria-label="Lịch sử đối chiếu mâu thuẫn"><div className="section-title"><div><GitCompareArrows size={18}/><h2>Lịch sử thay đổi hạn nộp</h2><span className="count">{totalHistoryCount}</span></div></div><ul className="deadline-history-list">{conflictHistory.map(entry=><li key={entry.id} className="deadline-history-item"><div className="history-item-head"><span className="history-decision">{decisionLabels[entry.status]}</span><Badge nguon={entry.newSource}/><small className="history-resolved-at">Xử lý lúc {formatDate(Date.parse(entry.resolvedAt))}</small></div><div className="history-item-dates"><span>{formatDate(entry.oldDeadline)}</span><ArrowRight size={13} aria-hidden="true"/><strong>{formatDate(entry.chosenDeadline)}</strong></div><button type="button" className="diff-expand-btn" onClick={()=>setExpandedHistoryId(expandedHistoryId===entry.id?null:entry.id)}>{expandedHistoryId===entry.id?'Ẩn đối chiếu chi tiết':'Xem đối chiếu nguồn'}</button>{expandedHistoryId===entry.id && <ConflictDiffViewer oldDeadline={entry.oldDeadline} oldSource={entry.oldSource} oldReceivedAt={entry.oldReceivedAt} oldSnippet={entry.oldSnippet} newDeadline={entry.newDeadline} newSource={entry.newSource} newReceivedAt={entry.newReceivedAt} newSnippet={entry.newSnippet} chosenDeadline={entry.chosenDeadline} status={entry.status}/>}</li>)}{extraChanges.map((c,i)=><li key={`change-${i}`} className="deadline-history-item"><div className="history-item-head"><span className="history-decision">Cập nhật</span><small className="history-resolved-at">{formatDate(Date.parse(c.luc))}</small></div><div className="history-item-dates"><span>{formatDate(c.gia_tri_cu)}</span><ArrowRight size={13} aria-hidden="true"/><strong>{formatDate(c.gia_tri_moi)}</strong></div></li>)}</ul></section>}<Original notice={notice}/><button className="button text list-return" onClick={onBack}><ArrowLeft size={16}/>Về danh sách</button></div>;
}
function CustomNotice({enabled,onSend,onClose}:{enabled:Source[];onSend:(fields:{nguon:Source;nguoi_gui:string;tieu_de:string;noi_dung:string})=>Promise<void>;onClose:()=>void}) {
  const [busy,setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} className="custom-notice panel" aria-label="Gửi thông báo tự nhập" onCancel={onClose}><form className="task-form" onSubmit={async e=>{e.preventDefault(); const form = new FormData(e.currentTarget); const nguon = String(form.get('nguon')) as Source; const noi_dung = String(form.get('noi_dung')||'').trim(); if (!enabled.includes(nguon)||!noi_dung) return; setBusy(true); try {await onSend({nguon,nguoi_gui:String(form.get('nguoi_gui')||'').trim(),tieu_de:String(form.get('tieu_de')||'').trim()||'Thông báo tự nhập',noi_dung});} finally {setBusy(false);}}}><h2>Gửi thông báo tự nhập</h2><label htmlFor="custom-source">Nguồn</label><select id="custom-source" name="nguon" required>{enabled.map(source=><option key={source} value={source}>{sourceLabel(source)}</option>)}</select><label htmlFor="custom-sender">Người gửi</label><input id="custom-sender" name="nguoi_gui" maxLength={200}/><label htmlFor="custom-title">Tiêu đề</label><input id="custom-title" name="tieu_de" maxLength={500}/><label htmlFor="custom-body">Nội dung</label><textarea id="custom-body" name="noi_dung" required maxLength={10000} rows={4}/><div className="form-actions"><button className="button primary" type="submit" disabled={busy}>{busy?'Đang gửi…':'Gửi'}</button><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Hủy</button></div></form></dialog>;
}
function ConflictModal({conflict,now,onResolve,onClose}: {conflict:DeadlineConflict; now:number; onResolve:(resolution:{mode:'kept_old'|'used_new'|'custom'; customDeadline?:string})=>void; onClose:()=>void}) {
  const [customMode,setCustomMode] = useState(false);
  const [customValue,setCustomValue] = useState(inputDate(epoch(conflict.newDeadline)));
  const [customError,setCustomError] = useState('');
  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const ms = epoch(customValue);
    if (!customValue || !Number.isFinite(ms)) { setCustomError('Hãy chọn ngày và giờ hợp lệ.'); return; }
    if (ms <= now) { setCustomError('Hạn nộp không thể ở quá khứ.'); return; }
    onResolve({ mode: 'custom', customDeadline: new Date(ms).toISOString() });
  };
  return <div className="confirm-modal-shade" onClick={onClose}>
    <section className="conflict-modal panel" role="dialog" aria-modal="true" aria-labelledby="conflict-modal-title" onClick={e=>e.stopPropagation()}>
      <div className="conflict-modal-head">
        <div>
          <span className="conflict-kicker"><TriangleAlert size={13} aria-hidden="true"/>PHÁT HIỆN MÂU THUẪN HẠN NỘP</span>
          <h2 id="conflict-modal-title">{conflict.taskTitle}</h2>
          {conflict.mon_hoc && <small>{conflict.mon_hoc}</small>}
        </div>
        <button type="button" className="icon-button" aria-label="Đóng bảng đối chiếu mâu thuẫn" onClick={onClose}><X size={19}/></button>
      </div>
      <ConflictDiffViewer
        oldDeadline={conflict.oldDeadline}
        oldSource={conflict.oldSource}
        oldReceivedAt={conflict.oldReceivedAt}
        oldSnippet={conflict.oldSnippet}
        newDeadline={conflict.newDeadline}
        newSource={conflict.newSource}
        newReceivedAt={conflict.newReceivedAt}
        newSnippet={conflict.newSnippet}
        status={conflict.status}
      />
      {customMode && <form className="conflict-custom-form" onSubmit={submitCustom}>
        <label htmlFor="conflict-custom-input">Chọn hạn nộp cuối cùng (UTC+7)</label>
        <input id="conflict-custom-input" type="datetime-local" value={customValue} onChange={e=>{setCustomValue(e.target.value);setCustomError('');}} aria-invalid={!!customError}/>
        {customError && <p className="inline-error" role="alert">{customError}</p>}
        <div className="conflict-custom-actions">
          <button type="submit" className="button primary"><Check size={16}/>Lưu hạn tự chọn</button>
          <button type="button" className="button text" onClick={()=>{setCustomMode(false);setCustomError('');}}>Quay lại</button>
        </div>
      </form>}
      <div className="conflict-actions">
        <button type="button" className="button secondary" onClick={()=>onResolve({mode:'kept_old'})}>Giữ hạn cũ</button>
        <button type="button" className="button primary" onClick={()=>onResolve({mode:'used_new'})}>Cập nhật theo hạn mới</button>
        <button type="button" className="button secondary" onClick={()=>{setCustomMode(true);setCustomError('');}}>Nhập hạn tự chọn</button>
      </div>
      <small className="conflict-note">Đóng cửa sổ này nếu bạn muốn xử lý sau — hạn hiện tại sẽ được giữ nguyên.</small>
    </section>
  </div>;
}
function Missing({go}: {go:()=>void}) {return <div className="narrow"><h1>Nội dung không còn trong demo.</h1><p>Đề xuất có thể đã được xử lý hoặc demo đã được đặt lại.</p><button className="button primary" onClick={go}>Về danh sách</button></div>;}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

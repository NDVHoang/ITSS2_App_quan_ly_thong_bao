import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, Bell, BellRing, BookOpen, Check, CheckCheck, ChevronRight, Circle, CircleCheck, Clock3, FastForward, BatteryFull, Signal, Wifi, LayoutDashboard, Link2, ListTodo, MapPin, MessageSquare, Pencil, RotateCcw, Settings2, ShieldCheck, Sparkles, TriangleAlert, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SOURCES, STORAGE_KEY, createStore, epoch, fireReminders, formatDate, inputDate, isUrgent, loadStore, receive, reminderKey, reminderTime, sortedTasks, startDemo, timeOnly, urgentFixture, simulationFixture } from './model';
import type { Notice, Source, Store, Suggestion, Task } from './model';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './style.css';
import './app-frame.css';

const interview = new URLSearchParams(location.search).get('interview') === '1';
const sourceClass = (source: Source) => source.toLowerCase();
function SourceIcon({source}: {source: Source}) { return <span aria-hidden="true" className={`source-icon ${sourceClass(source)}`}>{source === 'Teams' ? 'T' : source === 'Gmail' ? 'M' : source === 'Zalo' ? 'Z' : 'e'}</span>; }
function Badge({source}: {source: Source}) { return <span className="source-badge"><SourceIcon source={source}/>{source}</span>; }
function SectionTitle({icon: Icon, title, count, children}: {icon: LucideIcon; title: string; count?: number; children?: React.ReactNode}) { return <div className="section-title"><div><Icon size={19}/><h2>{title}</h2>{count !== undefined && <span className="count">{count}</span>}</div>{children}</div>; }
function Empty({children}: {children: React.ReactNode}) { return <div className="empty"><CircleCheck size={28}/><p>{children}</p></div>; }
function App() {
  const [data, setData] = useState<Store>(loadStore);
  const [route, setRoute] = useState(() => location.hash.slice(1) || (loadStore().onboarded ? '/s02' : '/s01'));
  const [toast, setToast] = useState('');
  const [storageError, setStorageError] = useState(false);
  const resetPending = useRef(false);
  const receivedIds = useRef(new Set(data.notices.map(n => n.id)));
  const wasOnboarded = useRef(data.onboarded);
  const [banners, setBanners] = useState<Notice[]>([]);
  const banner = banners[0];
  const visibleData = {...data, notices: data.notices.filter(n => !banners.some(b => b.id === n.id)), suggestions: data.suggestions.filter(s => !banners.some(b => b.id === s.noticeId))};
  const mainRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const screen = route.split('/')[1];
  const go = (path: string) => { if (location.hash.slice(1) !== path) location.hash = path; else { setRoute(path); scrollRef.current?.scrollTo(0,0); } };
  const message = (text: string) => setToast(text);
  useEffect(() => { const changed = () => { setRoute(location.hash.slice(1) || '/s02'); }; window.addEventListener('hashchange', changed); return () => window.removeEventListener('hashchange', changed); }, []);
  useEffect(() => { scrollRef.current?.scrollTo(0, 0); mainRef.current?.focus({preventScroll:true}); }, [route]);
  useEffect(() => { try { if (resetPending.current && !data.onboarded) localStorage.removeItem(STORAGE_KEY); else { resetPending.current = false; localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } setStorageError(false); } catch { setStorageError(true); } }, [data]);
  useLayoutEffect(() => {
    // Initial fixture loading is not a delivery; all later accepted notices use this queue.
    if (wasOnboarded.current) {
      const incoming = data.notices.filter(n => !receivedIds.current.has(n.id));
      if (incoming.length) { setToast(''); setBanners(prev => [...prev, ...incoming]); }
    }
    receivedIds.current = new Set(data.notices.map(n => n.id));
    wasOnboarded.current = data.onboarded;
  }, [data.notices, data.onboarded]);
  useEffect(() => {
    if (!banner) return;
    if (isUrgent(banner.body) && document.visibilityState === 'visible' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate([200, 100, 200]); } catch { /* Restricted browsers still show the banner. */ }
    }
    const timer = setTimeout(() => setBanners(prev => prev.slice(1)), 2800);
    return () => clearTimeout(timer);
  }, [banner]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 4000); return () => clearTimeout(timer); }, [toast]);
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
    setData(prev => edit ? {...prev, tasks: prev.tasks.map(t => t.id === draft.id ? {...t, ...draft, ...(reminderKey(t) !== reminderKey(draft) ? {notifiedFor: undefined, reminderReceivedAt: undefined} : {})} : t)} : {...prev, suggestions: prev.suggestions.filter(s => s.id !== draft.id), consumed: [...new Set([...prev.consumed, draft.noticeId])], tasks: [...prev.tasks, {...draft, id: `task-${draft.noticeId}`, completed: false}]});
    go(edit ? `/s04/${draft.id}` : '/s02'); message(edit ? 'Đã cập nhật nhiệm vụ và giờ nhắc.' : 'Đã lưu nhiệm vụ. Nhịp học sẽ nhắc bạn trước hạn.');
  };
  const warp = () => { const pending = data.tasks.filter(t => !t.completed && t.notifiedFor !== reminderKey(t)).sort((a,b) => reminderTime(a) - reminderTime(b)); if (!pending.length) { message('Không có lượt nhắc mới. Hãy lưu nhiệm vụ hoặc sửa hạn nộp.'); return; } const target = Math.max(Date.now() + data.clockOffset, reminderTime(pending[0])); setData(prev => fireReminders({...prev, clockOffset: target - Date.now()}, target)); go('/s02'); message('Đã tua đến giờ nhắc gần nhất.'); };
  const reset = () => { setBanners([]); resetPending.current = true; setData(createStore()); go('/s01'); message('Đã đặt lại demo. Sẵn sàng cho lượt trải nghiệm mới.'); };
  const simulate = (kind: Parameters<typeof simulationFixture>[0]) => {
    if (!data.onboarded) return;
    setData(prev => receive(prev, [simulationFixture(kind, Date.now() + prev.clockOffset)]));
    go('/s02');
    if (!data.enabled.includes('Teams')) message('Nguồn Teams đang tắt. Thông báo mô phỏng đã được lọc.');
  };
  let content: React.ReactNode;
  if (screen === 's01') content = <Setup key={route} data={data} onSources={enabled => setData(prev => ({...prev, enabled}))} onFinish={finishSetup} onBack={() => go('/s02')}/>;
  else if (screen === 's03') {
    const edit = route.split('/')[2] === 'edit'; const id = route.split('/')[3];
    const item = (edit ? data.tasks : data.suggestions).find(t => t.id === id);
    content = item ? <TaskForm key={route} item={item} notice={noticeFor(item.noticeId)} edit={edit} now={Date.now()+data.clockOffset} onSave={draft => save(draft,edit)} onCancel={() => go(edit ? `/s04/${id}` : '/s02')} onDrop={() => { setData(prev => ({...prev,suggestions:prev.suggestions.filter(s => s.id !== id), consumed:[...new Set([...prev.consumed, item.noticeId])]})); go('/s02'); message('Đã bỏ đề xuất. Thông báo gốc vẫn được giữ.'); }}/> : <Missing go={() => go('/s02')}/>;
  } else if (screen === 's04') { const task = data.tasks.find(t => t.id === route.split('/')[2]); content = task ? <TaskDetail task={task} notice={noticeFor(task.noticeId)} onBack={() => go('/s02')} onEdit={() => go(`/s03/edit/${task.id}`)} onComplete={() => complete(task.id)}/> : <Missing go={() => go('/s02')}/>; }
  else content = <Home data={visibleData} onSetup={() => go('/s01')} onSuggestion={id => go(`/s03/new/${id}`)} onTask={id => go(`/s04/${id}`)} onComplete={complete} onRead={id => setData(prev => ({...prev,notices:prev.notices.map(n => n.id === id ? {...n,read:true} : n)}))}/>;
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
      <div className="simulation-actions">
        <button className="button secondary" disabled={!data.onboarded} onClick={() => simulate('regular')}><Bell size={18}/>Gửi thông báo</button>
        <button className="button secondary" disabled={!data.onboarded} onClick={() => simulate('assignment')}><ListTodo size={18}/>Gửi thông báo bài tập</button>
        <button className="button secondary destructive" disabled={!data.onboarded} onClick={() => simulate('urgent')}><TriangleAlert size={18}/>Gửi thông báo khẩn cấp</button>
        <button className="button text" onClick={reset}><RotateCcw size={18}/>Đặt lại demo</button>
      </div>
      <small>Rung khi tab đang hiển thị và thiết bị hỗ trợ. Reset xoá dữ liệu của demo này.</small>
    </section></div>
    <div className="device-area"><p className="device-caption">CHẠM ĐỂ TRẢI NGHIỆM</p>
    <div className={`phone-frame screen-${screen}`}>
      {banner && <div key={banner.id} className={`phone-banner ${isUrgent(banner.body) ? 'banner-urgent' : ''}`} role={isUrgent(banner.body) ? 'alert' : 'status'} aria-label="Thông báo hệ thống mô phỏng"><div className="banner-source"><SourceIcon source={banner.source}/><span>{banner.source}</span>{isUrgent(banner.body) && <TriangleAlert size={17}/>}<small>Vừa nhận</small></div><strong>{banner.sender || `Thông báo từ ${banner.source}`}</strong><b>{banner.title}</b><p>{banner.body}</p></div>}
      <div className="device-status" aria-hidden="true"><strong>9:41</strong><span className="device-camera"/><div><Signal size={14}/><Wifi size={14}/><BatteryFull size={18}/></div></div>
      <div className="app-shell"><header className="topbar"><a href={data.onboarded ? '#/s02' : '#/s01'} className="mobile-brand"><span><BookOpen size={21}/></span>nhịp học.</a><span className="demo-label"><span/>Dữ liệu mô phỏng</span></header>
      <div className="app-scroll" ref={scrollRef}><main tabIndex={-1} ref={mainRef}>
        {storageError && <p className="inline-error" role="alert">Trình duyệt không cho lưu dữ liệu. Dữ liệu hiện tại chỉ giữ đến khi tải lại trang.</p>}{content}
        {interview && <section className="interview-panel" aria-label="Chế độ phỏng vấn"><div><strong>Chế độ phỏng vấn</strong><small>Đồng hồ mô phỏng: {formatDate(Date.now()+data.clockOffset)}</small></div><button className="button secondary" onClick={warp}><FastForward size={16}/>Tua đến giờ nhắc</button><button className="button secondary" onClick={reset}><RotateCcw size={16}/>Đặt lại demo</button></section>}
        <footer>nhịp học. <span>Việc học trong tầm tay</span></footer>
      </main></div>
      {data.onboarded && (screen === 's01' || screen === 's02') && <nav className="bottom-nav" aria-label="Điều hướng ứng dụng"><a href="#/s02" className={screen === 's02' ? 'active' : ''} aria-current={screen === 's02' ? 'page' : undefined}><LayoutDashboard size={21}/><span>Trang chủ</span></a><a href="#/s01" className={screen === 's01' ? 'active' : ''} aria-current={screen === 's01' ? 'page' : undefined}><Settings2 size={21}/><span>Nguồn tin</span></a></nav>}
      {toast && <div className="toast" role="status"><CircleCheck size={19}/><span>{toast}</span><button aria-label="Đóng thông báo trạng thái" onClick={() => setToast('')}><X size={16}/></button></div>}
      </div><div className="device-home" aria-hidden="true"><span/></div>
    </div><p className="device-hint">Bản trải nghiệm MVP · Dữ liệu được lưu trên trình duyệt của bạn</p></div>
  </div>;

}
function Setup({data,onSources,onFinish,onBack}: {data: Store; onSources:(enabled:Source[])=>void; onFinish: (mode: Store['mode'], enabled: Source[])=>void; onBack:()=>void}) {
  const selected = data.enabled;
  const [granted,setGranted] = useState(data.onboarded && data.mode === 'custom');
  const descriptions: Record<Source,string> = {Teams:'Lớp học, bài tập và thay đổi lịch học',Gmail:'Email từ giảng viên và nhà trường',Zalo:'Thông báo trong nhóm lớp',eHust:'Thông tin từ cổng đào tạo'};
  return <div className="narrow setup"><div className="eyebrow">S01 · BẮT ĐẦU TỪ ĐÂY</div><h1>Đón thông báo.<br/><span>Chủ động việc học.</span></h1><p className="page-intro">Chọn nơi bạn thường nhận thông tin. Nhịp học sẽ giúp bạn nhận ra điều quan trọng và lưu lại việc cần làm.</p><section className="panel setup-panel"><div className="section-title"><div><Link2 size={20}/><h2>Nguồn thông báo của bạn</h2></div><span className="muted">{selected.length}/4 đã chọn</span></div><div className="source-options">{SOURCES.map(source => <label className={`source-option ${selected.includes(source) ? 'selected' : ''}`} key={source}><SourceIcon source={source}/><span><strong>{source}</strong><small>{descriptions[source]}</small></span><input type="checkbox" checked={selected.includes(source)} onChange={() => {onSources(selected.includes(source) ? selected.filter(s=>s!==source) : [...selected,source]);setGranted(false);}}/></label>)}</div><div className="privacy-note"><ShieldCheck size={21}/><p><strong>Bạn đang dùng bản mô phỏng</strong><br/>Không đăng nhập, không đọc tài khoản thật. Quyền và thông báo đều được giả lập ngay trên trình duyệt.</p></div><button className={`button permission ${granted ? 'granted' : ''}`} onClick={() => {setGranted(true);}}>{granted ? <CheckCheck size={18}/> : <ShieldCheck size={18}/>}Cấp quyền mô phỏng{granted && <span>Đã cấp</span>}</button>{selected.length === 0 && <p className="hint">Bạn đã tắt tất cả nguồn. S02 sẽ không nhận thông báo mới.</p>}<div className="setup-actions"><button className="button primary" onClick={() => onFinish('custom',selected)}>Tiếp tục<ArrowRight size={18}/></button><button className="button text" onClick={() => onFinish('demo',[...SOURCES])}>Để sau</button></div>{data.onboarded && <button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Quay lại trang chủ</button>}</section><p className="under-note"><ShieldCheck size={14}/>Cấu hình được lưu riêng trên trình duyệt này.</p></div>;
}
function Home({data,onSetup,onSuggestion,onTask,onComplete,onRead}: {data: Store; onSetup:()=>void; onSuggestion:(id:string)=>void; onTask:(id:string)=>void; onComplete:(id:string)=>void; onRead:(id:string)=>void}) {
  const [open,setOpen] = useState<string|null>(null);
  const expandedRef = useRef<HTMLElement>(null);
  useEffect(() => { if (open) { expandedRef.current?.focus({preventScroll:true}); expandedRef.current?.scrollIntoView({block:'nearest',behavior:'instant'}); } }, [open]);
  const [noticeFilter,setNoticeFilter] = useState('all');
  const [taskFilter,setTaskFilter] = useState('all');
  const urgent = data.notices.filter(n=>isUrgent(n.body));
  const unread = urgent.filter(n=>!n.read);
  const reminders = data.tasks.filter(t=>!t.completed && t.notifiedFor === reminderKey(t));
  const currentNotice = data.notices.find(n=>n.id===open);
  const tasks = sortedTasks(data.tasks).filter(t=>taskFilter === 'all' || (taskFilter === 'done' ? t.completed : !t.completed));
  const now = Date.now()+data.clockOffset;
  const date = new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',weekday:'long',day:'numeric',month:'long'}).format(now);
  const displayedNotices = data.notices.filter(n=>noticeFilter === 'all' || (noticeFilter === 'urgent' ? isUrgent(n.body) : !isUrgent(n.body)));
  return <><div className="page-heading"><div><div className="eyebrow date-label">{date}</div><h1>Một ngày học tập <span>chủ động.</span></h1><p className="page-intro">Nắm thay đổi kịp lúc, giữ việc cần làm trong tầm tay.</p></div><button className="button secondary settings-button" onClick={onSetup}><Settings2 size={17}/>Thiết lập nguồn và quyền</button></div>
  <div className="overview-stats"><div><span className="stat-icon green"><ListTodo size={21}/></span><div><strong>{data.tasks.filter(t=>!t.completed).length}</strong><span>Việc cần làm</span></div></div><div><span className="stat-icon amber"><Sparkles size={21}/></span><div><strong>{data.suggestions.length.toString().padStart(2,'0')}</strong><span>Chờ bạn xác nhận</span></div></div><div><span className="stat-icon coral"><BellRing size={21}/></span><div><strong>{unread.length.toString().padStart(2,'0')}</strong><span>Cảnh báo chưa đọc</span></div></div><div className="source-stat"><span className="live-dot"/><div><strong>{data.enabled.length} nguồn đang bật</strong><span>{data.enabled.join(' · ') || 'Chưa bật nguồn nào'}</span></div></div></div>
  {reminders.length > 0 && <section className="reminder-panel" role="alert" aria-label="Lời nhắc trước hạn"><SectionTitle icon={BellRing} title="Đến giờ nhắc bạn" count={reminders.length}/>{reminders.map(t=><button className="reminder-row" key={t.id} onClick={()=>onTask(t.id)}><Bell size={20}/><span><strong>{t.title}</strong><small>{now >= epoch(t.deadline) ? 'Đã đến hạn nộp' : `Nhắc trước ${t.reminder === 1 ? '1 giờ' : '1 ngày'}`} · Hạn {formatDate(t.deadline)}</small></span><ChevronRight size={18}/></button>)}</section>}
  {currentNotice && <section ref={expandedRef} tabIndex={-1} className="panel expanded-notice" aria-label="Nội dung thông báo"><div className="section-title"><div><MessageSquare size={18}/><h2>Nội dung thông báo</h2></div><button className="icon-button" aria-label="Đóng nội dung thông báo" onClick={()=>setOpen(null)}><X size={19}/></button></div><Badge source={currentNotice.source}/><span className="received">Nhận lúc {formatDate(Date.parse(currentNotice.receivedAt))} · {currentNotice.read ? 'Đã đọc' : 'Chưa đọc'}</span><h3>{currentNotice.title}</h3><p>{currentNotice.body}</p>{currentNotice.oldInfo && <div className="room-change"><div><small>THÔNG TIN CŨ</small><s>{currentNotice.oldInfo}</s></div><ArrowRight size={22}/><div><small>PHÒNG MỚI · CẦN ĐẾN</small><strong>{currentNotice.newInfo}</strong></div><MapPin size={28}/></div>}<button className="button secondary" disabled={currentNotice.read} onClick={()=>onRead(currentNotice.id)}><CheckCheck size={17}/>{currentNotice.read ? 'Đã đọc thông báo' : 'Đánh dấu đã đọc'}</button></section>}
  <div className="dashboard-columns"><div className="primary-column"><details className="suggestions-disclosure"><summary>Chờ xác nhận · {data.suggestions.length}</summary><section className="section-block"><SectionTitle icon={Sparkles} title="Chờ xác nhận" count={data.suggestions.length}><span className="section-caption">Từ thông báo đến việc cần làm</span></SectionTitle>{data.suggestions.length ? <div className="suggestion-list">{data.suggestions.map(s=>{const n=data.notices.find(n=>n.id===s.noticeId);return <button className="suggestion-card" key={s.id} onClick={()=>onSuggestion(s.id)}><div className="suggestion-top"><span className="course-label">{s.course}</span>{n&&<Badge source={n.source}/>}</div><h3>{s.title}</h3><p>{s.requirements}</p><div className="suggestion-bottom"><span className={s.deadline ? '' : 'needs-date'}><Clock3 size={14}/>{s.deadline ? `Hạn ${formatDate(s.deadline)}` : 'Cần bổ sung hạn nộp'}</span><span className="review-link">Kiểm tra<ArrowRight size={15}/></span></div></button>})}</div>:<Empty>Bạn đã xem hết đề xuất. Việc đã lưu nằm ngay bên dưới.</Empty>}</section>
  </details><details className="tasks-disclosure"><summary>Nhiệm vụ đã lưu · {data.tasks.length}</summary><section className="section-block"><SectionTitle icon={ListTodo} title="Nhiệm vụ đã lưu" count={data.tasks.length}/><div className="task-toolbar"><div className="tabs" aria-label="Lọc nhiệm vụ">{[['all','Tất cả'],['active','Cần làm'],['done','Hoàn thành']].map(([key,label])=><button className={taskFilter===key?'selected':''} aria-pressed={taskFilter===key} key={key} onClick={()=>setTaskFilter(key)}>{label}</button>)}</div><span className="sort-label"><Clock3 size={13}/>Hạn gần nhất</span></div><div className="panel task-list">{tasks.length ? tasks.map(t=><div className={`task-row ${t.completed?'completed':''}`} key={t.id}><button className="check-task" aria-label={`${t.completed ? 'Đánh dấu chưa hoàn thành' : 'Hoàn thành nhanh'}: ${t.title}`} onClick={()=>onComplete(t.id)}>{t.completed?<CircleCheck size={23}/>:<Circle size={23}/>}</button><button className="task-main" onClick={()=>onTask(t.id)}><span className="task-course">{t.course}</span><strong>{t.title}</strong><span className={`task-due ${epoch(t.deadline)<now&&!t.completed?'overdue':''}`}><Clock3 size={13}/>{formatDate(t.deadline)}{t.completed&&<span className="completed-label">Đã hoàn thành</span>}</span></button><button className="icon-button" aria-label={`Xem chi tiết: ${t.title}`} onClick={()=>onTask(t.id)}><ChevronRight size={19}/></button></div>):<Empty>{data.tasks.length ? 'Chưa có nhiệm vụ trong mục này.' : 'Chưa có nhiệm vụ nào. Xác nhận một đề xuất để bắt đầu.'}</Empty>}</div></section>
  </details><div className="gentle-note"><span><BookOpen size={25}/></span><p>Mỗi việc nhỏ được ghi lại,<br/><strong>là một điều bớt phải nhớ.</strong></p><span className="gentle-decoration" aria-hidden="true">✳</span></div></div>
  <aside className="notifications-column"><section className="panel notifications"><SectionTitle icon={Bell} title="Thông báo" count={data.notices.length}/><div className="tabs notice-tabs" aria-label="Lọc thông báo">{[['all','Tất cả'],['urgent','Tin khẩn'],['normal','Tin thường']].map(([key,label])=><button key={key} className={noticeFilter===key?'selected':''} aria-pressed={noticeFilter===key} onClick={()=>setNoticeFilter(key)}>{label}</button>)}</div><div className="notification-list">{displayedNotices.length ? displayedNotices.map(n=><button key={n.id} className={`notification-item ${isUrgent(n.body) ? 'urgent-notification' : ''} ${open===n.id?'opened':''}`} onClick={()=>setOpen(open===n.id?null:n.id)} aria-expanded={open===n.id}><SourceIcon source={n.source}/><div><span className="notification-source">{n.source}<small>{timeOnly(n.receivedAt)}</small></span><strong>{n.title}</strong><p>{n.body}</p><span className={`notice-status ${isUrgent(n.body)?'urgent-status':''}`}>{isUrgent(n.body) && <TriangleAlert size={14}/>} {isUrgent(n.body)?'Tin khẩn · Ưu tiên cao':'Thông báo thường'}{!n.read&&<i/>}</span></div></button>):<p className="mini-empty">Chưa có thông báo trong mục này.</p>}</div><div className="notification-foot"><span className="live-dot"/>Cập nhật từ các nguồn đã bật</div></section><div className="how-it-works"><ShieldCheck size={18}/><p><strong>Bạn luôn là người quyết định</strong>Đề xuất chỉ trở thành nhiệm vụ sau khi bạn kiểm tra và lưu.</p></div></aside></div></>;
}
function Original({notice}: {notice?:Notice}) { return notice ? <div className="original-notice"><div><MessageSquare size={17}/><strong>Thông báo gốc</strong><Badge source={notice.source}/></div><p>{notice.body}</p><small>Nhận lúc {formatDate(Date.parse(notice.receivedAt))}</small></div> : null; }
function TaskForm({item,notice,edit,now,onSave,onCancel,onDrop}: {item:Suggestion;notice?:Notice;edit:boolean;now:number;onSave:(draft:Suggestion)=>void;onCancel:()=>void;onDrop:()=>void}) {
  const [draft,setDraft] = useState({...item}); const [errors,setErrors] = useState<Record<string,string>>({});
  const set = (key:keyof Suggestion,value:string|number) => {setDraft(prev=>({...prev,[key]:value}));setErrors(prev=>({...prev,[key]:''}));};
  const submit = (e:React.FormEvent) => {e.preventDefault();const next:Record<string,string>={};if(!draft.title.trim())next.title='Hãy nhập tên nhiệm vụ.';const deadline=epoch(draft.deadline);if(!draft.deadline||!Number.isFinite(deadline)||inputDate(deadline)!==draft.deadline)next.deadline='Hãy nhập đầy đủ ngày và giờ hợp lệ.';else if(deadline<=now)next.deadline='Hạn nộp cần ở sau thời gian hiện tại của demo.';setErrors(next);if(Object.keys(next).length){document.getElementById(Object.keys(next)[0])?.focus();return;}onSave({...draft,title:draft.title.trim()});};
  return <div className="narrow form-page"><button className="back-link" onClick={onCancel}><ArrowLeft size={16}/>Quay lại {edit?'chi tiết nhiệm vụ':'trang chủ'}</button><div className="eyebrow">S03 · {edit?'ĐIỀU CHỈNH KẾ HOẠCH':'TỪ THÔNG BÁO ĐẾN NHIỆM VỤ'}</div><h1>{edit?'Chỉnh sửa nhiệm vụ':'Kiểm tra một chút,'}{!edit&&<><br/><span>an tâm hơn nhiều.</span></>}</h1><p className="page-intro">{edit?'Cập nhật việc cần làm. Giờ nhắc sẽ thay đổi theo hạn nộp mới.':'Thông tin đã được điền từ thông báo. Bạn kiểm tra và bổ sung trước khi lưu nhé.'}</p><Original notice={notice}/><form className="panel task-form" noValidate onSubmit={submit}><div className="form-section-heading"><ListTodo size={20}/><h2>Thông tin nhiệm vụ</h2><span>* Bắt buộc</span></div><label htmlFor="title">Tên nhiệm vụ <span className="required">*</span></label><input id="title" value={draft.title} onChange={e=>set('title',e.target.value)} aria-invalid={!!errors.title} aria-describedby={errors.title?'title-error':undefined} placeholder="Bạn cần làm gì?"/>{errors.title&&<p className="inline-error" id="title-error" role="alert">{errors.title}</p>}<label htmlFor="course">Môn học</label><input id="course" value={draft.course} onChange={e=>set('course',e.target.value)} placeholder="Tên môn học"/><label htmlFor="requirements">Yêu cầu</label><textarea id="requirements" rows={4} value={draft.requirements} onChange={e=>set('requirements',e.target.value)}/><label htmlFor="deadline">Hạn nộp <span className="required">*</span></label><input id="deadline" type="datetime-local" value={draft.deadline} onChange={e=>set('deadline',e.target.value)} aria-invalid={!!errors.deadline} aria-describedby="deadline-help deadline-error"/><p id="deadline-help" className="hint">{!item.deadline?'Thông báo chưa có hạn rõ ràng. Hãy tự bổ sung ngày và giờ.':'Đối chiếu với thông báo gốc và sửa nếu cần.'} Giờ Việt Nam (UTC+7).</p>{errors.deadline&&<p className="inline-error" id="deadline-error" role="alert">{errors.deadline}</p>}<fieldset><legend><Bell size={16}/>Nhắc trước hạn</legend><div className="reminder-options">{[1,24].map(hours=><label className={draft.reminder===hours?'selected':''} key={hours}><input type="radio" name="reminder" value={hours} checked={draft.reminder===hours} onChange={()=>set('reminder',hours)}/>{hours===1?'1 giờ':'1 ngày'}</label>)}</div></fieldset>{draft.deadline&&Number.isFinite(epoch(draft.deadline))&&<p className="reminder-preview"><Clock3 size={16}/>Bạn sẽ được nhắc lúc <strong>{formatDate(reminderTime(draft))}</strong>{reminderTime(draft)<=now&&<small>Giờ nhắc đã tới. Lời nhắc sẽ xuất hiện ngay sau khi lưu.</small>}</p>}<div className="form-actions"><button className="button primary" type="submit"><Check size={18}/>{edit?'Lưu thay đổi':'Lưu nhiệm vụ'}</button><button className="button secondary" type="button" onClick={onCancel}>Hủy</button>{!edit&&<button className="button text destructive" type="button" onClick={onDrop}>Bỏ đề xuất</button>}</div></form></div>;
}
function TaskDetail({task,notice,onBack,onEdit,onComplete}: {task:Task;notice?:Notice;onBack:()=>void;onEdit:()=>void;onComplete:()=>void}) { return <div className="narrow detail-page"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/>Về danh sách</button><div className="eyebrow">S04 · CHI TIẾT NHIỆM VỤ</div><div className="detail-title"><span className="course-label">{task.course||'Chưa chọn môn học'}</span><h1>{task.title}</h1><span className={`status-pill ${task.completed?'done':''}`}>{task.completed?<CircleCheck size={15}/>:<Clock3 size={15}/>} {task.completed?'Đã hoàn thành':'Chưa hoàn thành'}</span></div><section className="panel detail-card"><div className="detail-dates"><div><span><Clock3 size={17}/>Hạn nộp</span><strong>{formatDate(task.deadline)}</strong></div><div><span><Bell size={17}/>Nhắc trước {task.reminder===1?'1 giờ':'1 ngày'}</span><strong>{formatDate(reminderTime(task))}</strong></div></div>{task.completed&&<p className="completed-note"><CheckCheck size={17}/>Nhiệm vụ đã hoàn thành và được loại khỏi lượt nhắc.</p>}<h2>Yêu cầu cần thực hiện</h2><p className="requirements-text">{task.requirements||'Chưa có yêu cầu bổ sung.'}</p><div className="detail-source"><span>Nguồn thông báo</span>{notice&&<Badge source={notice.source}/>}</div><div className="form-actions"><button className={`button ${task.completed?'secondary':'primary'}`} onClick={onComplete}><CircleCheck size={18}/>{task.completed?'Đánh dấu chưa hoàn thành':'Đánh dấu hoàn thành'}</button><button className="button secondary" onClick={onEdit}><Pencil size={16}/>Chỉnh sửa</button></div></section><Original notice={notice}/><button className="button text list-return" onClick={onBack}><ArrowLeft size={16}/>Về danh sách</button></div>; }
function Missing({go}: {go:()=>void}) {return <div className="narrow"><h1>Nội dung không còn trong demo.</h1><p>Đề xuất có thể đã được xử lý hoặc demo đã được đặt lại.</p><button className="button primary" onClick={go}>Về danh sách</button></div>;}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

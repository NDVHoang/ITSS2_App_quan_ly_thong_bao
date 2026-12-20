import { useEffect, useRef, useState } from 'react';
import { Bell, Grid2X2, ListTodo, RotateCcw, TriangleAlert, X } from 'lucide-react';

interface SimulationControlProps {
  onboarded: boolean;
  teamsEnabled: boolean;
  sourcesEnabled: boolean;
  onSimulate: (kind: 'regular' | 'assignment' | 'urgent') => void;
  onReset: () => void;
  onConflict: () => void;
  onCustom: () => void;
}

export function SimulationControl({onboarded, teamsEnabled, sourcesEnabled, onSimulate, onReset, onConflict, onCustom}: SimulationControlProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); trigger.current?.focus({preventScroll: true}); };
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus({preventScroll: true});
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus({preventScroll: true}); }
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [open]);
  const run = (action: () => void) => { action(); close(); };
  return <>
    {open && <div className="simulation-shade" onClick={close}>
      <section id="phone-simulation" className="phone-simulation" role="dialog" aria-labelledby="phone-simulation-title" aria-describedby="phone-simulation-status" onClick={event => event.stopPropagation()}>
        <div className="phone-simulation-heading"><div><h2 id="phone-simulation-title">Mô phỏng</h2><small>Demo — ngoài app</small></div><button ref={closeButton} className="icon-button" aria-label="Đóng bảng mô phỏng" onClick={close}><X size={20}/></button></div>
        <p id="phone-simulation-status">{onboarded ? (teamsEnabled ? 'Gửi từ Teams · Nguồn đang bật.' : 'Teams đang tắt · Thông báo gửi thử sẽ bị lọc.') : 'Hoàn tất thiết lập trong điện thoại để gửi thông báo.'}</p>
        <div className="simulation-actions"><button className="button secondary" disabled={!onboarded || !sourcesEnabled} onClick={() => {close(); onCustom();}}>Gửi thông báo tự nhập</button>
          <button className="button secondary" disabled={!onboarded} onClick={() => run(() => onSimulate('regular'))}><Bell size={18}/>Gửi thông báo</button>
          <button className="button secondary destructive" disabled={!onboarded} onClick={() => run(() => onSimulate('urgent'))}><TriangleAlert size={18}/>Gửi thông báo khẩn cấp</button>
          <button className="button secondary" disabled={!onboarded} onClick={() => run(() => onSimulate('assignment'))}><ListTodo size={18}/>Gửi thông báo bài tập</button>
          <button className="button secondary" disabled={!onboarded} onClick={() => run(onConflict)}><TriangleAlert size={18}/>Gửi tin mâu thuẫn hạn nộp</button>
          <button className="button text" onClick={() => run(onReset)}><RotateCcw size={18}/>Đặt lại demo</button>
        </div>
      </section>
    </div>}
    <div className="simulation-dock"><button ref={trigger} className="virtual-home" aria-label="Mở bảng điều khiển mô phỏng" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'phone-simulation' : undefined} onClick={() => open ? close() : setOpen(true)}><Grid2X2 size={22} aria-hidden="true"/></button></div>
  </>;
}

import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Radio,
  RefreshCw,
  RotateCcw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { isRealtimeConfigured, type ConnectionStatus } from './realtime';

interface ReceiverRoomPanelProps {
  connection: ConnectionStatus;
  analyzingCount: number;
  receivedCount: number;
  onboarded: boolean;
  onResetSession: () => void;
  onReconnect: () => void;
}

const connectionLabels: Record<ConnectionStatus, string> = {
  disconnected: 'Chưa kết nối',
  connecting: 'Đang kết nối…',
  connected: 'Đang nghe Sender',
  reconnecting: 'Đang kết nối lại…',
  error: 'Mất kết nối Realtime',
};

export function ReceiverRoomPanel({
  connection,
  analyzingCount,
  receivedCount,
  onboarded,
  onResetSession,
  onReconnect,
}: ReceiverRoomPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const configured = isRealtimeConfigured();

  const senderUrl = `${location.origin}${location.pathname}#/sender`;

  const copySenderLink = async () => {
    try {
      await navigator.clipboard.writeText(senderUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard restrictions */
    }
  };

  if (!configured) {
    return (
      <section className="panel realtime-panel" aria-labelledby="realtime-title">
        <div className="realtime-header">
          <div className="realtime-heading">
            <Radio size={18} />
            <h2 id="realtime-title">Chế độ Demo Realtime</h2>
          </div>
          <span className="realtime-pill error">Chưa cấu hình</span>
        </div>
        <p className="realtime-note">
          Cần cấu hình <code>VITE_SUPABASE_URL</code> và{' '}
          <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> để nhận tin realtime từ Sender.
        </p>
      </section>
    );
  }

  if (collapsed) {
    return (
      <section className="panel realtime-panel collapsed" aria-label="Trạng thái realtime">
        <div className="realtime-collapsed-bar">
          <div className="realtime-collapsed-info">
            <span className={`realtime-dot ${connection}`} aria-hidden="true" />
            <strong>{connectionLabels[connection]}</strong>
            <span className="realtime-sub">· {receivedCount} tin</span>
          </div>
          <button
            type="button"
            className="button text"
            onClick={() => setCollapsed(false)}
            aria-label="Mở bảng trạng thái realtime"
          >
            Mở rộng <ChevronDown size={15} />
          </button>
        </div>
        {analyzingCount > 0 && (
          <p className="realtime-analyzing" role="status">
            Đang phân tích {analyzingCount} thông báo tự nhập…
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="panel realtime-panel" aria-labelledby="realtime-title">
      <div className="realtime-header">
        <div className="realtime-heading">
          <Radio size={18} />
          <h2 id="realtime-title">Nhận tin Realtime</h2>
        </div>
        <div className="realtime-header-actions">
          <span className={`realtime-pill ${connection}`}>
            {connection === 'connected' ? <Wifi size={13} /> : <WifiOff size={13} />}
            {connectionLabels[connection]}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Thu gọn bảng trạng thái realtime"
            onClick={() => setCollapsed(true)}
          >
            <ChevronUp size={17} />
          </button>
        </div>
      </div>

      {!onboarded ? (
        <p className="realtime-hint">
          Hoàn tất bước chọn nguồn (S01) trong khung điện thoại để tự động nhận mọi thông báo từ
          Sender (không cần nhập mã).
        </p>
      ) : (
        <div className="realtime-paired-status" role="status">
          <span className="live-dot" aria-hidden="true" />
          <div>
            <strong>Tự động nhận từ Sender</strong>
            <small>Đã tiếp nhận {receivedCount} thông báo trong phiên này.</small>
          </div>
        </div>
      )}

      {analyzingCount > 0 && (
        <p className="realtime-analyzing" role="status">
          Đang phân tích {analyzingCount} thông báo tự nhập bằng AI…
        </p>
      )}

      <div className="realtime-footer-actions">
        <button type="button" className="button secondary" onClick={() => void copySenderLink()}>
          {copied ? <Check size={14} /> : <Link2 size={14} />}
          {copied ? 'Đã chép link Sender' : 'Chép link Sender'}
        </button>
        {(connection === 'error' || connection === 'disconnected') && (
          <button type="button" className="button secondary" onClick={onReconnect}>
            <RefreshCw size={14} />
            Kết nối lại
          </button>
        )}
        <button type="button" className="button text destructive" onClick={onResetSession}>
          <RotateCcw size={14} />
          Làm sạch phiên demo
        </button>
      </div>
    </section>
  );
}

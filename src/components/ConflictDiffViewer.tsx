import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Clock3, ShieldCheck } from 'lucide-react';
import { epoch, formatDate, getSourceTrust, isOfficialSource, sourceLabel } from '../model';
import type { DeadlineConflict, Source } from '../model';

export type ConflictDiffViewerProps = {
  oldDeadline: string;
  oldSource: Source;
  oldReceivedAt: string;
  oldSnippet: string;
  newDeadline: string;
  newSource: Source;
  newReceivedAt: string;
  newSnippet: string;
  chosenDeadline?: string;
  status?: DeadlineConflict['status'];
};

export function formatDeadlineDelta(oldDeadline: string, newDeadline: string): { label: string; isEarlier: boolean } {
  const oldMs = epoch(oldDeadline);
  const newMs = epoch(newDeadline);
  if (!Number.isFinite(oldMs) || !Number.isFinite(newMs)) {
    return { label: 'Chênh lệch hạn', isEarlier: false };
  }
  const diffMs = newMs - oldMs;
  const isEarlier = diffMs < 0;
  if (diffMs === 0) return { label: 'Cùng hạn nộp', isEarlier: false };
  const minutes = Math.floor(Math.abs(diffMs) / 60000);
  const span = [
    minutes >= 1440 && `${Math.floor(minutes / 1440)} ngày`,
    minutes % 1440 >= 60 && `${Math.floor(minutes % 1440 / 60)} giờ`,
    minutes % 60 > 0 && `${minutes % 60} phút`,
  ].filter(Boolean).join(' ') || 'dưới 1 phút';
  return {
    label: isEarlier ? `Sớm hơn ${span}` : `Lùi thêm +${span}`,
    isEarlier,
  };
}

const DEADLINE_HIGHLIGHT_RE =
  /((?:hạn\s*(?:nộp|chót)|deadline|nộp\s*trước|gia\s*hạn\s*(?:đến|sang)|trước)\s*\d{1,2}[:h]\d{0,2}[^.,;\n]{0,24}|\b\d{1,2}[:h]\d{2}(?:\s*,?\s*(?:ngày\s*)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)?|\b(?:ngày\s*)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b)/gi;

export function highlightDeadlineSegments(text: string): Array<{ text: string; highlight: boolean }> {
  if (!text) return [];
  const parts: Array<{ text: string; highlight: boolean }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(DEADLINE_HIGHLIGHT_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ text: text.slice(lastIndex, idx), highlight: false });
    }
    parts.push({ text: match[0], highlight: true });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), highlight: false });
  }
  return parts;
}

export function extractFocusedDeadlineSentence(text: string): { focused: string; isTruncated: boolean } {
  const cleaned = (text || '').trim();
  if (!cleaned) return { focused: '', isTruncated: false };
  const sentences = cleaned
    .replace(/\r\n/g, '\n')
    .split(/(?:\n+|(?<=[.!?])\s+)/)
    .map(s => s.trim())
    .filter(Boolean);
  if (sentences.length <= 1) {
    return { focused: cleaned, isTruncated: cleaned.length > 110 };
  }
  const deadlineSentence =
    sentences.find(s => DEADLINE_HIGHLIGHT_RE.test(s)) ||
    sentences.find(s => /hạn|deadline|nộp|đổi|gia hạn/i.test(s)) ||
    sentences[0];
  DEADLINE_HIGHLIGHT_RE.lastIndex = 0;
  return {
    focused: deadlineSentence,
    isTruncated: deadlineSentence.length < cleaned.length,
  };
}

function MiniSourceBadge({ nguon }: { nguon: Source }) {
  const cls = nguon.toLowerCase();
  const letter = nguon === 'Teams' ? 'T' : nguon === 'Gmail' ? 'M' : nguon === 'Zalo' ? 'Z' : nguon === 'eHust' ? 'e' : nguon === 'Slack' ? 'S' : 'Ms';
  const trust = getSourceTrust(nguon);
  return (
    <div className="diff-source-stack">
      <span className="source-badge">
        <span aria-hidden="true" className={`source-icon ${cls}`}>{letter}</span>
        {sourceLabel(nguon)}
      </span>
      <span className={`trust-pill ${trust}`}>
        {trust === 'official' && <ShieldCheck size={10} aria-hidden="true"/>}
        {trust === 'official' ? 'Nguồn chính thức' : 'Trao đổi lớp/nhóm'}
      </span>
    </div>
  );
}

function HighlightedQuote({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const { focused, isTruncated } = extractFocusedDeadlineSentence(text);
  const display = expanded ? text : focused;
  const segments = highlightDeadlineSegments(display);
  return (
    <div className="diff-quote-wrap">
      <p className={`diff-quote-text ${expanded ? 'is-expanded' : 'is-compact'}`}>
        {segments.map((seg, i) =>
          seg.highlight ? (
            <mark key={i} className="deadline-mark">{seg.text}</mark>
          ) : (
            <React.Fragment key={i}>{seg.text}</React.Fragment>
          ),
        )}
      </p>
      {isTruncated && (
        <button type="button" className="diff-expand-btn" onClick={() => setExpanded(prev => !prev)}>
          {expanded ? 'Thu gọn' : 'Xem toàn văn'}
        </button>
      )}
    </div>
  );
}

const STATUS_LABELS: Record<Exclude<DeadlineConflict['status'], 'pending'>, string> = {
  kept_old: 'Giữ hạn cũ',
  used_new: 'Cập nhật mới',
  custom: 'Tự nhập',
};

export function ConflictDiffViewer({
  oldDeadline,
  oldSource,
  oldReceivedAt,
  oldSnippet,
  newDeadline,
  newSource,
  newReceivedAt,
  newSnippet,
  chosenDeadline,
  status,
}: ConflictDiffViewerProps) {
  const delta = formatDeadlineDelta(oldDeadline, newDeadline);
  const hasMixedTrust = isOfficialSource(oldSource) !== isOfficialSource(newSource);

  return (
    <div className="conflict-diff-viewer">
      <div className={`diff-timeline ${delta.isEarlier ? 'is-earlier' : 'is-later'}`} aria-label="Trục so sánh mốc thời gian">
        <div className="diff-node old-node">
          <span className="diff-node-dot" aria-hidden="true"/>
          <span className="diff-node-label">Hạn cũ</span>
          <strong>{formatDate(oldDeadline)}</strong>
        </div>
        <div className="diff-connector">
          <span className={`diff-delta-badge ${delta.isEarlier ? 'earlier' : 'later'}`}>
            {delta.isEarlier ? <ArrowLeft size={11} aria-hidden="true"/> : <ArrowRight size={11} aria-hidden="true"/>}
            <span>{delta.label}</span>
          </span>
          <span className="diff-connector-line" aria-hidden="true"/>
        </div>
        <div className="diff-node new-node">
          <span className="diff-node-dot" aria-hidden="true"/>
          <span className="diff-node-label">Hạn mới</span>
          <strong>{formatDate(newDeadline)}</strong>
        </div>
      </div>

      {hasMixedTrust && (
        <p className="diff-trust-hint" role="note">
          <ShieldCheck size={13} aria-hidden="true"/>
          <span>Nên ưu tiên đối chiếu kỹ với nguồn chính thức trước khi cập nhật.</span>
        </p>
      )}

      {status && status !== 'pending' && chosenDeadline && (
        <div className="diff-resolution-pill">
          <Clock3 size={12} aria-hidden="true"/>
          <span>Quyết định: <strong>{STATUS_LABELS[status]}</strong> ({formatDate(chosenDeadline)})</span>
        </div>
      )}

      <div className="conflict-compare">
        <div className="conflict-col old-col">
          <span className="conflict-col-label">Hạn hiện tại</span>
          <strong className="diff-col-due">{formatDate(oldDeadline)}</strong>
          <div className="conflict-col-meta">
            <MiniSourceBadge nguon={oldSource}/>
            <small>Nhận {formatDate(Date.parse(oldReceivedAt))}</small>
          </div>
          <HighlightedQuote text={oldSnippet}/>
        </div>
        <div className={`conflict-col new-col ${delta.isEarlier ? 'urgent-new' : ''}`}>
          <span className="conflict-col-label">Hạn mới phát hiện</span>
          <strong className="diff-col-due">{formatDate(newDeadline)}</strong>
          <div className="conflict-col-meta">
            <MiniSourceBadge nguon={newSource}/>
            <small>Nhận {formatDate(Date.parse(newReceivedAt))}</small>
          </div>
          <HighlightedQuote text={newSnippet}/>
        </div>
      </div>
    </div>
  );
}

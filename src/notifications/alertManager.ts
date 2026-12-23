import type { Notice } from '../model';
import {
  getAudioState,
  playNotificationSound,
  stopCurrentSound,
  tryResumeAudio,
  unlockAudio,
  type SoundAlertType,
} from './audio';
import { isVibrationSupported, stopVibration, triggerVibration } from './vibration';

export type AlertLevel = 'normal' | SoundAlertType;

export interface AlertOutcomeContext {
  createdConflict: boolean;
  createdSuggestion: boolean;
}

/**
 * Priority order: URGENT > DEADLINE CONFLICT > TASK > NORMAL.
 * Determined strictly by actual classification & business outcome (never by presetId).
 */
export function classifyAlertLevel(notice: Notice, outcome: AlertOutcomeContext): AlertLevel {
  if (notice.khan) return 'urgent';
  if (outcome.createdConflict) return 'conflict';
  if (outcome.createdSuggestion) return 'task';
  return 'normal';
}

const alertedEventIds = new Set<string>();
let initialized = false;

export function initializeAlertSystem(isSoundEnabled?: () => boolean): () => void {
  if (initialized || typeof document === 'undefined') return () => {};
  initialized = true;
  const onVisibility = () => {
    if (document.visibilityState === 'visible' && getAudioState() === 'suspended') {
      void tryResumeAudio();
    }
  };
  const onGesture = () => {
    if (isSoundEnabled && !isSoundEnabled()) return;
    if (getAudioState() !== 'running') {
      void unlockAudio();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('pointerdown', onGesture, { passive: true });
  document.addEventListener('keydown', onGesture, { passive: true });
  return () => {
    initialized = false;
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('pointerdown', onGesture);
    document.removeEventListener('keydown', onGesture);
  };
}

export function resetAlertMemory(seedIds?: Iterable<string>): void {
  alertedEventIds.clear();
  if (seedIds) {
    for (const id of seedIds) alertedEventIds.add(id);
  }
}

export function stopCurrentAlert(): void {
  stopCurrentSound();
  stopVibration();
}

export interface NotifyUserParams {
  eventId: string;
  level: AlertLevel;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onAudioBlocked?: () => void;
}

export function notifyUser({
  eventId,
  level,
  soundEnabled,
  vibrationEnabled,
  onAudioBlocked,
}: NotifyUserParams): void {
  if (alertedEventIds.has(eventId)) return;
  alertedEventIds.add(eventId);

  if (level === 'normal') return;

  if (soundEnabled) {
    void playNotificationSound(level).catch(() => {
      onAudioBlocked?.();
    });
  }

  if (vibrationEnabled) {
    triggerVibration(level);
  }
}

export async function testAlertFeedback(options: {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}): Promise<{ ok: boolean; message: string }> {
  if (!options.soundEnabled && !options.vibrationEnabled) {
    return {
      ok: false,
      message: 'Cả âm thanh và rung đang tắt. Hãy bật ít nhất một tùy chọn để thử.',
    };
  }

  const parts: string[] = [];
  let audioOk = true;

  if (options.soundEnabled) {
    const unlocked = await unlockAudio();
    if (unlocked) {
      try {
        await playNotificationSound('urgent');
        parts.push('Đã kích hoạt và phát còi siren thử');
      } catch {
        audioOk = false;
        parts.push('Trình duyệt chưa cho phép phát âm thanh');
      }
    } else {
      audioOk = false;
      parts.push('Trình duyệt chưa cho phép kích hoạt âm thanh');
    }
  }

  if (options.vibrationEnabled) {
    if (!isVibrationSupported()) {
      parts.push('thiết bị/trình duyệt này không hỗ trợ rung');
    } else {
      const sent = triggerVibration('task');
      parts.push(
        sent
          ? 'đã gửi lệnh rung thử tới thiết bị (kiểm tra chế độ rung của máy)'
          : 'trình duyệt chưa chấp nhận lệnh rung lúc này',
      );
    }
  }

  return {
    ok: audioOk,
    message: `${parts.join('; ')}.`,
  };
}

export { getAudioState, isVibrationSupported, playNotificationSound, triggerVibration, unlockAudio };

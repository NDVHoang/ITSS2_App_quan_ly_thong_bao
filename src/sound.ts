export {
  getAudioState,
  playNotificationSound,
  stopCurrentSound,
  unlockAudio as unlockSound,
} from './notifications/audio';
import { playNotificationSound } from './notifications/audio';

export async function playUrgentSound() {
  return playNotificationSound('urgent');
}

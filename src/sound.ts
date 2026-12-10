// One shared context; resume synchronously from the checkbox gesture to satisfy autoplay rules.
let context: AudioContext | undefined;
export async function unlockSound() {
  context ||= new AudioContext();
  if (context.state !== 'running') await context.resume();
  if (context.state !== 'running') throw new Error('Âm thanh bị chặn');
  const buffer = context.createBuffer(1, 1, context.sampleRate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}
export async function playUrgentSound() {
  if (!context || context.state !== 'running') throw new Error('Cần tương tác để bật âm thanh');
  const tone = context.createOscillator();
  const volume = context.createGain();
  // One alert per notification: two groups of three short, alternating pitches.
  // Schedule on the audio clock so background timer throttling cannot distort the rhythm.
  const start = context.currentTime + .02;
  const pulses = [[0, 880], [.20, 1320], [.40, 880], [.72, 1320], [.92, 880], [1.12, 1560]] as const;
  tone.type = 'triangle';
  volume.gain.setValueAtTime(0, context.currentTime);
  for (const [offset, frequency] of pulses) {
    const at = start + offset;
    tone.frequency.setValueAtTime(frequency, at);
    // Quick attack and release avoid clicks; the peak stays below full-scale volume.
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(.28, at + .008);
    volume.gain.setValueAtTime(.28, at + .10);
    volume.gain.linearRampToValueAtTime(0, at + .16);
  }
  tone.connect(volume);
  volume.connect(context.destination);
  tone.onended = () => {tone.disconnect(); volume.disconnect();};
  tone.start(start);
  tone.stop(start + 1.30);
}

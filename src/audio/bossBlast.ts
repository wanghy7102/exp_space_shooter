const sampleRate = 24000;
const radiansPerHz = (2 * Math.PI) / sampleRate;

/** Render one short stereo cue. Both lengths leave a margin before the next beat or silence. */
export function bossBlast(
  context: AudioContext,
  final: boolean,
  sector: number,
  node: number,
): AudioBuffer {
  const duration = final ? 1.04 : 0.34;
  const buffer = context.createBuffer(2, sampleRate * duration, sampleRate);
  // Keep the bass centered and coherent on headphones and mono speakers.
  const pitch = 1 + (sector - 3) * 0.055 + (final ? 0 : (node - 2) * 0.09);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    renderChannel(buffer.getChannelData(channel), pitch, final);
  }
  return buffer;
}

/** Layer a sharp casing fracture, a descending pressure wave and a slower roar. */
function renderChannel(
  samples: Float32Array,
  pitch: number,
  final: boolean,
): void {
  const bassHz = (final ? 43 : 79) * pitch;
  const level = final ? 0.54 : 0.29;
  let phase = 0;
  let roar = 0;
  let rumble = 0;
  for (let i = 0; i < samples.length; i++) {
    // Normalized time keeps the decay relative to the beat, independent of pitch.
    const t = i / samples.length;
    const noise = Math.random() * 2 - 1;
    const snap = Math.exp(-65 * t);
    const body = Math.exp(-7 * t);
    phase += radiansPerHz * bassHz * (1 + 3 * Math.exp(-24 * t));
    const pressure = Math.sin(phase) + 0.32 * Math.sin(phase * 2);
    // Cascaded one-pole filters darken the debris as the shock front passes.
    roar += (noise - roar) * (0.06 + 0.37 * body) * pitch;
    rumble += (roar - rumble) * 0.035;
    const fracture = (noise - roar) * snap;
    const blast = (pressure * 0.65 + roar * 2) * body;
    const tail = rumble * 6 * Math.exp(-3.5 * t);
    const fade = Math.min(1, i / 24, (samples.length - 1 - i) / 480);
    samples[i] = level * fade * Math.tanh(fracture + blast + tail);
  }
}

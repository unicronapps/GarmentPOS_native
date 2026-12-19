/**
 * Creates the checkout sounds in android/app/src/main/res/raw.
 * Run `node scripts/generate-sounds.js` after changing a sound.
 */
const { Buffer } = require('buffer');
const fs = require('fs');
const path = require('path');

const RATE = 44100;
const OUT = path.join(__dirname, '../android/app/src/main/res/raw');
const TAU = 2 * Math.PI;

/** Short fades at both ends, because a sudden start or stop clicks. */
const fade = (t, length, edge = 0.004) =>
  Math.max(0, Math.min(1, t / edge, (length - t) / edge));

/** Rounded square wave: the hard, buzzy tone of a small piezo speaker. */
const piezo = (frequency, t) => Math.tanh(3 * Math.sin(TAU * frequency * t));

/** Same numbers on every run, so the files only change when a sound does. */
function createNoise() {
  let seed = 1;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
}
const noise = createNoise();

const tone = (frequency, start, length) => t =>
  t < start || t > start + length
    ? 0
    : piezo(frequency, t - start) * fade(t - start, length);

const success = tone(2600, 0, 0.11);

const buzz1 = tone(420, 0, 0.14);
const buzz2 = tone(420, 0.2, 0.22);
const error = t => buzz1(t) + buzz2(t);

/** Drawer clunk: a burst of noise that dies away quickly. */
const clunk = (t, start) =>
  t < start ? 0 : noise() * Math.exp(-(t - start) * 70);

/** Small bell; the uneven overtones are what makes it sound like metal. */
const bell = (t, start, frequency) => {
  const at = t - start;
  if (at < 0) {
    return 0;
  }
  return [
    [1, 1, 5],
    [2.76, 0.5, 8],
    [5.4, 0.2, 14],
  ].reduce(
    (sum, [ratio, level, decay]) =>
      sum +
      level * Math.sin(TAU * frequency * ratio * at) * Math.exp(-at * decay),
    0,
  );
};
const sale = t =>
  (0.7 * clunk(t, 0) +
    0.5 * clunk(t, 0.09) +
    0.8 * bell(t, 0.1, 1870) +
    0.8 * bell(t, 0.19, 2490)) *
  fade(t, 0.95, 0.002);

function write(name, length, sound) {
  const samples = Array.from({ length: Math.round(length * RATE) }, (_, i) =>
    sound(i / RATE),
  );
  const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) =>
    data.writeInt16LE(Math.round((s / peak) * 0.9 * 32767), i * 2),
  );

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(OUT, name), Buffer.concat([header, data]));
}

write('scan_success.wav', 0.11, success);
write('scan_error.wav', 0.42, error);
write('sale_complete.wav', 0.95, sale);

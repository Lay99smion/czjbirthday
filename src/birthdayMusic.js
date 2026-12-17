// Happy Birthday in C major, with the pickup notes and phrase lengths intact.
const SCORE = [
  [67, .5], [67, .5], [69, 1], [67, 1], [72, 1], [71, 2],
  [67, .5], [67, .5], [69, 1], [67, 1], [74, 1], [72, 2],
  [67, .5], [67, .5], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2],
  [77, .5], [77, .5], [76, 1], [72, 1], [74, 1], [72, 3],
];
const BEAT_SECONDS = 60 / 108;

export function createBirthdayMusic() {
  let context = null;
  let master = null;
  let frame = 0;
  let running = false;
  let playRequest = 0;
  let noteIndex = 0;
  let nextNoteAt = 0;
  const sources = new Set();
  const awardSources = new Set();

  function playNote(midi, when, duration) {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(.12, when + .014);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + duration + .32);
    envelope.connect(master);

    const overtone = context.createGain();
    overtone.gain.value = .18;
    overtone.connect(envelope);
    let ended = 0;
    for (const harmonic of [1, 2]) {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency * harmonic, when);
      oscillator.connect(harmonic === 1 ? envelope : overtone);
      sources.add(oscillator);
      oscillator.onended = () => {
        sources.delete(oscillator);
        oscillator.disconnect();
        if (++ended === 2) { envelope.disconnect(); overtone.disconnect(); }
      };
      oscillator.start(when);
      oscillator.stop(when + duration + .36);
    }
  }

  function tick() {
    if (!running) return;
    while (nextNoteAt < context.currentTime + .12) {
      const [midi, beats] = SCORE[noteIndex];
      const duration = beats * BEAT_SECONDS;
      playNote(midi, nextNoteAt, duration * .86);
      nextNoteAt += duration;
      noteIndex++;
      if (noteIndex === SCORE.length) {
        noteIndex = 0;
        nextNoteAt += 1.8;
      }
    }
    frame = requestAnimationFrame(tick);
  }

  async function unlock() {
    // Unlock effects without starting the birthday song during the cake opening.
    if (!context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error("Web Audio is unavailable");
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = .42;
      master.connect(context.destination);
    }
    await context.resume();
    return context.state === "running";
  }

  async function start() {
    const request = ++playRequest;
    if (!await unlock() || request !== playRequest || document.hidden || running) return;
    nextNoteAt = Math.max(nextNoteAt, context.currentTime + .04);
    running = true;
    tick();
  }

  function stopPlayback() {
    playRequest++;
    running = false;
    cancelAnimationFrame(frame);
    frame = 0;
    for (const source of sources) {
      try { source.stop(); } catch { /* Already ended. */ }
    }
    sources.clear();
    awardSources.clear();
  }

  function pause() {
    stopPlayback();
    if (context?.state === "running") context.suspend();
  }

  function reset() {
    pause();
    noteIndex = 0;
    nextNoteAt = 0;
  }

  function trackEffect(source, ...nodes) {
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      awardSources.delete(source);
      source.disconnect();
      for (const node of nodes) node.disconnect();
    };
  }

  function playNoise(when, { duration, frequency, endFrequency, peak, attack = .008, type = "lowpass", output = master }) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = .65;
    filter.frequency.setValueAtTime(frequency, when);
    filter.frequency.exponentialRampToValueAtTime(endFrequency, when + duration);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(peak, when + attack);
    envelope.gain.exponentialRampToValueAtTime(peak * .28, when + duration * .55);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    trackEffect(source, filter, envelope);
    source.start(when);
    source.stop(when + duration);
  }

  function playFirework(when, detail, lift) {
    const panner = context.createStereoPanner?.();
    const output = panner || master;
    if (panner) {
      panner.pan.value = detail.pan ?? 0;
      panner.connect(master);
    }
    const tone = context.createOscillator();
    const envelope = context.createGain();
    const large = detail.large;
    const length = lift ? .25 : large ? .88 : .58;
    const pitch = lift ? 710 + Math.random() * 150 : 110 + Math.random() * 25;
    tone.frequency.setValueAtTime(pitch, when);
    tone.frequency.exponentialRampToValueAtTime(lift ? pitch * 2.2 : 45, when + length * .72);
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(lift ? .038 : large ? .37 : .25, when + (lift ? .13 : .007));
    envelope.gain.exponentialRampToValueAtTime(.0001, when + length);
    tone.connect(envelope);
    envelope.connect(output);
    // The tone outlasts the noise voices, so it also owns their shared panner.
    trackEffect(tone, envelope, ...(panner ? [panner] : []));
    tone.start(when);
    tone.stop(when + length + .015);
    if (lift) {
      playNoise(when, { duration: .24, frequency: 600, endFrequency: 2400, peak: .18, attack: .11, type: "bandpass", output });
      return;
    }
    playNoise(when, { duration: .38, frequency: 3600, endFrequency: 150, peak: large ? .67 : .47, attack: .003, output });
    playNoise(when + .105, { duration: .28, frequency: 680, endFrequency: 160, peak: .21, output });
    const pops = large ? 10 : 5;
    for (let i = 0; i < pops; i++) {
      const offset = .14 + (i + Math.random()) / pops * (length - .21);
      playNoise(when + offset, { duration: .024 + Math.random() * .04, frequency: 3300 + Math.random() * 1700,
        endFrequency: 1100, peak: .24 * (1 - offset / length), attack: .002, type: "bandpass", output });
    }
  }

  function stopAwardEffects() {
    for (const source of awardSources) {
      try { source.stop(); } catch { /* A scheduled cue can already have ended. */ }
      sources.delete(source);
    }
    awardSources.clear();
  }

  function playAwardHorn(midi, when, duration, peak) {
    const horn = context.createOscillator();
    horn.type = "sawtooth";
    horn.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), when);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = .6;
    filter.frequency.setValueAtTime(900, when);
    filter.frequency.exponentialRampToValueAtTime(2600, when + .045);
    filter.frequency.exponentialRampToValueAtTime(1100, when + duration + .15);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(peak, when + .025);
    envelope.gain.exponentialRampToValueAtTime(peak * .8, when + duration);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + duration + .18);
    horn.connect(filter);
    filter.connect(envelope);
    envelope.connect(master);
    trackEffect(horn, filter, envelope);
    awardSources.add(horn);
    horn.start(when);
    horn.stop(when + duration + .2);
  }

  function playAwardFanfare(when, index) {
    const chord = [[60, 64, 67], [62, 67, 71], [64, 67, 72]][index] || [60, 64, 67];
    // Two short brass calls resolve into a held chord.
    for (const [offset, duration, peak] of [[0, .15, .035], [.23, .15, .04], [.5, .78, .045]]) {
      for (const midi of chord) playAwardHorn(midi, when + offset, duration, peak);
    }
  }

  function effect(kind, detail = 0) {
    if (!context || context.state !== "running" || document.hidden) return;
    const when = context.currentTime;
    if (kind === "cake-rise") {
      const midi = [60, 64, 67, 72, 76][detail];
      if (midi === undefined) return;
      // A soft bell rises with each tier, with a quieter octave above it.
      playNote(midi, when, .62);
      playNote(midi + 12, when + .13, .28);
      return;
    }
    if (kind === "cake-star") {
      // A brighter, longer shimmer marks the top star switching on.
      for (const [index, midi] of [84, 88, 91, 96].entries()) {
        playNote(midi, when + index * .085, 1.1 - index * .12);
      }
      return;
    }
    if (kind === "blow") {
      playNoise(when, { duration: .85, frequency: 1100, endFrequency: 420, peak: .5, attack: .12, type: "bandpass" });
      return;
    }
    if (kind === "firework" || kind === "firework-lift") {
      playFirework(when, detail, kind === "firework-lift");
      return;
    }
    if (kind === "award") {
      playAwardFanfare(when, detail);
      return;
    }
    const notes = {
      lid: [[60, 0], [67, .08]],
      ribbon: [[76, 0], [79, .06], [83, .12]],
      paper: [[72, 0], [79, .09], [84, .18]],
      star: [[88, 0], [91, .08]],
    }[kind] || [[84, 0]];
    for (const [midi, offset] of notes) playNote(midi, when + offset, .12);
    // The ribbon and tissue get two differently filtered, very quiet rustles.
    if (!["ribbon", "paper"].includes(kind)) return;
    const duration = kind === "ribbon" ? .18 : .32;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const rustle = context.createBufferSource();
    rustle.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = kind === "ribbon" ? 2600 : 900;
    const gain = context.createGain();
    gain.gain.value = .055;
    rustle.connect(filter); filter.connect(gain); gain.connect(master);
    sources.add(rustle);
    rustle.onended = () => { sources.delete(rustle); rustle.disconnect(); filter.disconnect(); gain.disconnect(); };
    rustle.start(when); rustle.stop(when + duration);
  }

  function dispose() {
    pause();
    context?.close();
  }

  return { unlock, start, pause, stopPlayback, reset, dispose, effect, stopAwardEffects };
}

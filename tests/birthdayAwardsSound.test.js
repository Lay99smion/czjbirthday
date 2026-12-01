import assert from "node:assert/strict";
import { test } from "node:test";
import { createBirthdayMusic } from "../src/birthdayMusic.js";

function installAudio(t) {
  const contexts = [];
  const param = () => ({
    value: 0,
    values: [],
    setValueAtTime(value, when) { this.values.push([value, when]); },
    exponentialRampToValueAtTime(value, when) { this.values.push([value, when]); },
  });
  class AudioContextMock {
    state = "suspended";
    currentTime = 10;
    sampleRate = 12000;
    destination = {};
    sources = [];
    constructor() { contexts.push(this); }
    async resume() { this.state = "running"; }
    async suspend() { this.state = "suspended"; }
    async close() { this.state = "closed"; }
    createGain() { return { gain: param(), connect() {}, disconnect() {} }; }
    createBiquadFilter() { return { frequency: param(), Q: param(), connect() {}, disconnect() {} }; }
    createBuffer(numberOfChannels, length, sampleRate) {
      const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
      return { numberOfChannels, length, duration: length / sampleRate, getChannelData: (index) => channels[index] };
    }
    source(kind) {
      const source = {
        kind, frequency: param(), stops: [],
        connect() {}, disconnect() {},
        start(when) { this.started = when; },
        stop(when) { this.stops.push(when); },
      };
      this.sources.push(source);
      return source;
    }
    createOscillator() { return this.source("oscillator"); }
    createBufferSource() { return this.source("buffer"); }
  }
  for (const [key, value] of Object.entries({
    cancelAnimationFrame() {},
    window: { AudioContext: AudioContextMock },
    document: { hidden: false },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  return contexts;
}

test("each award plays only brass voices; stopping awards preserves unrelated effects", async (t) => {
  const contexts = installAudio(t);
  const music = createBirthdayMusic();
  music.effect("award", 0);
  assert.equal(contexts.length, 0, "effects wait for audio to be unlocked");
  await music.unlock();
  const context = contexts[0];
  assert.equal(context.sources.length, 0, "the ceremony can unlock without a birthday song");
  const firstChime = context.sources.length;
  music.effect("star");
  const chimes = context.sources.slice(firstChime);
  for (let index = 0; index < 3; index++) {
    const firstFanfare = context.sources.length;
    music.effect("award", index);
    const horns = context.sources.slice(firstFanfare);
    assert.equal(horns.length, 9);
    assert.ok(horns.every((horn) => horn.kind === "oscillator" && horn.type === "sawtooth"), "no percussion, cymbals or applause are scheduled");
    assert.deepEqual([...new Set(horns.map((horn) => horn.started))], [10, 10.23, 10.5]);
    music.stopAwardEffects();
    assert.ok(horns.every((source) => source.stops.includes(undefined)), "skip/replay cancels all brass voices");
  }
  assert.ok(chimes.every((source) => !source.stops.includes(undefined)), "other page effects are not cancelled");
  music.dispose();
});

test("mute, backgrounding and disposal silence both playing and scheduled ceremony sounds", async (t) => {
  const contexts = installAudio(t);
  const music = createBirthdayMusic();
  await music.unlock();
  const context = contexts[0];
  music.effect("award", 0);
  music.pause();
  assert.equal(context.state, "suspended");
  assert.ok(context.sources.every((source) => source.stops.includes(undefined)));
  const mutedCount = context.sources.length;
  music.effect("award", 0);
  assert.equal(context.sources.length, mutedCount);
  await music.unlock();
  document.hidden = true;
  music.effect("award", 1);
  assert.equal(context.sources.length, mutedCount);
  document.hidden = false;
  music.effect("award", 0);
  assert.equal(context.sources.length, mutedCount + 9);
  music.dispose();
  assert.equal(context.state, "closed");
  assert.ok(context.sources.every((source) => source.stops.includes(undefined)));
});

test("switching from the birthday song to ceremony effects keeps the shared audio context running", async (t) => {
  const contexts = installAudio(t);
  const music = createBirthdayMusic();
  await music.unlock();
  const context = contexts[0];
  music.effect("star");
  music.stopPlayback();
  assert.equal(context.state, "running", "stopping the song must not suspend the ceremony's output");
  assert.ok(context.sources.every((source) => source.stops.includes(undefined)));
  const before = context.sources.length;
  music.effect("award", 0);
  assert.equal(context.sources.length, before + 9);
  music.dispose();
});

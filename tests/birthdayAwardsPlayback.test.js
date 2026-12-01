import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { parse, compileScript } from "@vue/compiler-sfc";
import * as Vue from "vue";

const filename = new URL("../src/components/BirthdayAwards.vue", import.meta.url);
const { descriptor } = parse(fs.readFileSync(filename, "utf8"));
const compiled = compileScript(descriptor, { id: "awards-playback-test" });
const setupCode = compiled.content
  .replace(/import\s+\{[^}]+\}\s+from\s+["']vue["'];?/g, "")
  .replace("export default", "return");

function mountCeremony(t, options = {}) {
  const frames = new Map();
  let frameId = 0;
  let now = 0;
  for (const [key, value] of Object.entries({
    requestAnimationFrame: (cb) => { frames.set(++frameId, cb); return frameId; },
    cancelAnimationFrame: (id) => frames.delete(id),
    document: { hidden: false, activeElement: null },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  const mounted = [], unmounted = [], events = [];
  const names = ["computed", "nextTick", "onBeforeUnmount", "onMounted", "ref", "watch"];
  const api = { ...Vue, onMounted: (cb) => mounted.push(cb), onBeforeUnmount: (cb) => unmounted.push(cb) };
  const component = new Function(...names, setupCode)(...names.map((name) => api[name]));
  const props = Vue.reactive({ name: "陈照敬", completed: false, paused: false, soundOn: true, ...options });
  const scope = Vue.effectScope();
  const state = scope.run(() => component.setup(props, { expose() {}, emit: (...event) => events.push(event) }));
  mounted.forEach((cb) => cb());
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    unmounted.forEach((cb) => cb());
    scope.stop();
  };
  t.after(() => scope.stop());
  return {
    props, state, events, frames, dispose,
    advance(milliseconds) {
      for (let passed = 0; passed < milliseconds; passed += 50) {
        now += Math.min(50, milliseconds - passed);
        const batch = [...frames.values()]; frames.clear();
        batch.forEach((cb) => cb(now));
      }
    },
  };
}

test("the ceremony unlocks sound during the button gesture and waits for audio before starting its timeline", async (t) => {
  let inGesture = false;
  let calls = 0;
  let ready;
  const ceremony = mountCeremony(t, { prepareSound() {
    assert.equal(inGesture, true, "resume must be requested by the actual button click");
    calls++;
    return new Promise((resolve) => { ready = resolve; });
  } });
  inGesture = true;
  const started = ceremony.state.startCeremony();
  inGesture = false;
  assert.equal(calls, 1);
  assert.equal(ceremony.state.preparingSound.value, true);
  assert.equal(ceremony.frames.size, 0, "no cue is consumed while audio is suspended");
  await ceremony.state.startCeremony();
  assert.equal(calls, 1, "a second click cannot start competing preparation");
  ready(true);
  await started;
  assert.equal(ceremony.state.status.value, "running");
  ceremony.advance(350);
  assert.deepEqual(ceremony.events.filter(([event]) => event === "sound"), [], "the lead-in has no drumroll");
  ceremony.advance(1200);
  assert.deepEqual(ceremony.events.filter(([event]) => event === "sound").at(-1), ["sound", "award", 0]);
  ceremony.advance(18000);
  assert.deepEqual(ceremony.events.filter(([event]) => event === "sound"), [
    ["sound", "award", 0], ["sound", "award", 1], ["sound", "award", 2],
  ]);
  ceremony.dispose();
});

test("a blocked audio start stays retryable and preview uses the same audio preparation", async (t) => {
  let allowed = false;
  let attempts = 0;
  const ceremony = mountCeremony(t, { prepareSound: async () => { attempts++; return allowed; } });
  await ceremony.state.startCeremony();
  assert.equal(ceremony.state.status.value, "idle");
  assert.equal(ceremony.frames.size, 0);
  assert.ok(ceremony.state.soundError.value.includes("试听音效"));
  allowed = true;
  await ceremony.state.previewSound();
  assert.equal(attempts, 2);
  assert.equal(ceremony.state.soundError.value, "");
  assert.deepEqual(ceremony.events.at(-1), ["sound", "award", 2]);
  await ceremony.state.startCeremony();
  assert.equal(ceremony.state.status.value, "running");
  ceremony.dispose();
});

test("leaving while audio resumes cannot start a detached ceremony or play delayed preview sounds", async (t) => {
  let ready;
  const ceremony = mountCeremony(t, { prepareSound: () => new Promise((resolve) => { ready = resolve; }) });
  const preview = ceremony.state.previewSound();
  ceremony.dispose();
  ready(true);
  await preview;
  assert.equal(ceremony.frames.size, 0);
  assert.equal(ceremony.events.filter(([event]) => event === "sound").length, 0);
});

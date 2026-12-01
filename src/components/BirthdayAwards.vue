<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

const props = defineProps({
  name: String,
  completed: Boolean,
  paused: Boolean,
  soundOn: { type: Boolean, default: true },
  prepareSound: Function,
});
const emit = defineEmits(["ready", "sound", "stop-sound", "back", "next"]);

// 每项留出阅读时间，揭晓时播放一段铜管号角。
const awards = [
  {
    title: "羽毛球界隐藏高手奖",
    shortTitle: "隐藏高手奖",
    citation:
      "民间林丹，今天先放下球拍，拿起蛋糕。\n新的一岁，继续把热爱打得漂亮。",
    symbol: "racket",
  },
  {
    title: "最帅气最善良的颜值奖",
    shortTitle: "帅气十足奖",
    citation:
      "长大归长大，帅气可爱这件事继续保持。\n愿你一直有童心，也一直有开心的理由。",
    symbol: "crayon",
  },
  {
    title: "小弟认证好大哥奖",
    shortTitle: "认证好大哥",
    citation: "能认识你，真的很高兴，也很幸运。\n往后，也要做很好很好的朋友。",
    symbol: "heart",
  },
];
const REVEAL_AT = [1500, 7500, 13500];
const COMPLETE_AT = 19500;
const status = ref(props.completed ? "complete" : "idle");
const current = ref(props.completed ? awards.length - 1 : -1);
const revealedCount = ref(props.completed ? awards.length : 0);
const selectedAward = ref(null);
const root = ref(null);
const heading = ref(null);
const nextButton = ref(null);
const reducedMotion = ref(false);
const preparingSound = ref(false);
const soundError = ref("");
const finished = computed(() => status.value === "complete");
const announcement = computed(() => {
  if (finished.value && selectedAward.value !== null)
    return {
      key: `review-${selectedAward.value}`,
      label: "小弟特别颁发 · 这份荣誉属于你",
      ...awards[selectedAward.value],
    };
  if (finished.value)
    return {
      key: "complete",
      label: "轻点奖杯，可以重读颁奖词",
      title: `恭喜你，${props.name}。`,
      citation: "三个奖项，一份专属的偏爱。\n新的一岁，继续自在地做自己吧。",
    };
  if (current.value >= 0)
    return {
      key: current.value,
      label:
        current.value === awards.length - 1
          ? "这一项，颁给你"
          : "掌声有请，本次获奖的是",
      ...awards[current.value],
    };
  return {
    key: "waiting",
    label:
      status.value === "running"
        ? "灯光就位 · 掌声准备"
        : "不用提名，你已经是最佳人选",
    title:
      status.value === "running"
        ? "有请今晚唯一的获奖者。"
        : "有三个奖，想颁给你。",
    citation: "大哥，准备好上台领奖了吗？",
  };
});
const dust = Array.from({ length: 18 }, (_, i) => ({
  left: `${8 + ((i * 29) % 84)}%`,
  top: `${16 + ((i * 17) % 65)}%`,
  animationDelay: `${(i % 7) * -0.6}s`,
}));
let frame = 0;
let elapsed = 0;
let previousTime = null;
let motionQuery;
let soundRequest = 0;
let disposed = false;

async function prepareAudio() {
  soundError.value = "";
  if (!props.soundOn || !props.prepareSound) return true;
  const request = ++soundRequest;
  preparingSound.value = true;
  let timeout;
  try {
    // This call stays in the click handler, before any await, for mobile audio policies.
    const ready = await Promise.race([
      props.prepareSound(),
      new Promise((resolve) => { timeout = setTimeout(() => resolve(false), 2000); }),
    ]);
    if (disposed || request !== soundRequest || props.paused) return false;
    if (!ready) soundError.value = "声音还没开启，点「试听音效」再试一次。";
    return Boolean(ready);
  } catch {
    if (!disposed && request === soundRequest) soundError.value = "声音暂时没能播放，点「试听音效」再试一次。";
    return false;
  } finally {
    clearTimeout(timeout);
    if (request === soundRequest) preparingSound.value = false;
  }
}

async function previewSound() {
  if (preparingSound.value || !props.soundOn) return;
  emit("stop-sound");
  if (await prepareAudio()) emit("sound", "award", awards.length - 1);
}

function stopSequence() {
  cancelAnimationFrame(frame);
  frame = 0;
  previousTime = null;
}

function finishCeremony(withSound = false) {
  const ownsFocus = root.value?.contains(document.activeElement);
  stopSequence();
  emit("stop-sound");
  revealedCount.value = awards.length;
  current.value = awards.length - 1;
  selectedAward.value = null;
  status.value = "complete";
  emit("ready");
  if (withSound) previewSound();
  if (ownsFocus)
    nextTick(() => nextButton.value?.focus({ preventScroll: true }));
}

function tick(now) {
  if (status.value !== "running") return;
  const delta = previousTime === null ? 0 : Math.min(now - previousTime, 100);
  previousTime = now;
  // Reading time freezes when another surprise is open or the tab is hidden.
  if (!props.paused && !document.hidden) {
    elapsed += delta;
    const index = REVEAL_AT.reduce(
      (latest, time, i) => (elapsed >= time ? i : latest),
      -1,
    );
    if (index > current.value) {
      current.value = index;
      revealedCount.value = index + 1;
      emit("sound", "award", index);
    }
    if (elapsed >= COMPLETE_AT) {
      finishCeremony();
      return;
    }
  }
  frame = requestAnimationFrame(tick);
}

async function startCeremony() {
  if (status.value === "running" || preparingSound.value) return;
  stopSequence();
  emit("stop-sound");
  if (!await prepareAudio() || disposed) return;
  if (reducedMotion.value) {
    finishCeremony();
    emit("sound", "award", awards.length - 1);
    return;
  }
  elapsed = 0;
  selectedAward.value = null;
  current.value = -1;
  revealedCount.value = 0;
  status.value = "running";
  frame = requestAnimationFrame(tick);
}

function onMotionChange(event) {
  reducedMotion.value = event.matches;
  if (event.matches && status.value === "running") finishCeremony();
}

watch(
  () => props.paused,
  (paused) => {
    if (paused) {
      soundRequest++;
      preparingSound.value = false;
      emit("stop-sound");
    }
  },
);

watch(() => props.soundOn, (enabled) => {
  if (!enabled) {
    soundRequest++;
    preparingSound.value = false;
    emit("stop-sound");
  }
});

onMounted(() => {
  motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotion.value = motionQuery.matches;
  motionQuery.addEventListener("change", onMotionChange);
  heading.value?.focus({ preventScroll: true });
});

onBeforeUnmount(() => {
  disposed = true;
  soundRequest++;
  stopSequence();
  emit("stop-sound");
  motionQuery?.removeEventListener("change", onMotionChange);
});
</script>

<template>
  <section
    ref="root"
    class="scene-page awards-page"
    :class="{ 'lights-on': status !== 'idle', 'ceremony-complete': finished }"
    aria-labelledby="awards-title"
    @touchstart.stop
    @touchend.stop
  >
    <div class="stage-content awards-content">
      <header class="awards-heading">
        <span class="awards-kicker">A LITTLE CEREMONY FOR YOU</span>
        <h2 id="awards-title" ref="heading" tabindex="-1">
          大哥，<em>请上台领奖。</em>
        </h2>
        <p>今晚的掌声，全都属于你。</p>
      </header>

      <div class="awards-theater">
        <div class="theater-arch" aria-hidden="true"></div>
        <div class="theater-curtain curtain-left" aria-hidden="true"></div>
        <div class="theater-curtain curtain-right" aria-hidden="true"></div>
        <div class="theater-lights" aria-hidden="true">
          <i v-for="n in 7" :key="n"></i>
        </div>
        <div class="theater-beam beam-left" aria-hidden="true"></div>
        <div class="theater-beam beam-right" aria-hidden="true"></div>
        <div class="theater-dust" aria-hidden="true">
          <i v-for="(style, i) in dust" :key="i" :style="style"></i>
        </div>
        <span class="theater-marquee" aria-hidden="true"
          >THE {{ name }} AWARDS</span
        >
        <div class="theater-floor" aria-hidden="true"></div>

        <ol class="awards-podiums" aria-label="今晚的三个专属奖项">
          <li
            v-for="(award, i) in awards"
            :key="award.symbol"
            class="award-podium"
            :class="{
              revealed: i < revealedCount,
              'in-spotlight': finished ? selectedAward === i : current === i,
            }"
            :aria-hidden="i >= revealedCount"
          >
            <div class="award-halo" aria-hidden="true"></div>
            <button
              class="award-display"
              type="button"
              :disabled="!finished"
              :aria-label="`重读${award.title}的颁奖词`"
              :aria-pressed="selectedAward === i"
              @click="selectedAward = selectedAward === i ? null : i"
            >
              <svg
                class="award-trophy"
                viewBox="0 0 120 150"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    :id="`award-gold-${i}`"
                    x1="24"
                    y1="24"
                    x2="95"
                    y2="135"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stop-color="#fff0bb" />
                    <stop offset=".28" stop-color="#e7c271" />
                    <stop offset=".52" stop-color="#fff0ba" />
                    <stop offset="1" stop-color="#a3763d" />
                  </linearGradient>
                </defs>
                <g
                  :stroke="`url(#award-gold-${i})`"
                  stroke-width="2.5"
                  stroke-linejoin="round"
                >
                  <path
                    d="M33 39H20v12c0 17 11 25 25 25M87 39h13v12c0 17-11 25-25 25"
                    stroke-width="5"
                  />
                  <path
                    d="M60 88v25M45 116h30l9 13H36l9-13Z"
                    :fill="`url(#award-gold-${i})`"
                  />
                  <path
                    d="M31 25h58v30c0 23-14 39-29 39S31 78 31 55V25Z"
                    :fill="`url(#award-gold-${i})`"
                  />
                  <path
                    d="M38 32v23c0 15 6 26 13 31"
                    stroke="#fff5d1"
                    stroke-opacity=".65"
                    stroke-linecap="round"
                  />
                </g>
                <circle
                  cx="60"
                  cy="55"
                  r="19"
                  fill="#614525"
                  fill-opacity=".18"
                  stroke="#7d552d"
                  stroke-opacity=".3"
                />
                <g
                  stroke="#76542c"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <g
                    v-if="award.symbol === 'racket'"
                    transform="rotate(35 60 55)"
                  >
                    <ellipse cx="60" cy="49" rx="8" ry="11" />
                    <path
                      d="M60 60v11M56 41v16m4-19v22m4-19v16m-11-12h14m-15 5h16m-14 5h12"
                      stroke-width="1.2"
                    />
                  </g>
                  <g
                    v-else-if="award.symbol === 'crayon'"
                    transform="rotate(32 60 55)"
                  >
                    <path
                      d="m55 43 5-8 5 8v27H55V43ZM55 47h10M55 63h10M60 35v4"
                    />
                    <path d="M58 50v10" stroke="#fff2bd" />
                  </g>
                  <path
                    v-else
                    d="M60 68S44 58 47 49c2-7 10-7 13-1 3-6 11-6 13 1 3 9-13 19-13 19Z"
                    fill="#8c5e32"
                    stroke="none"
                  />
                </g>
                <rect
                  x="29"
                  y="129"
                  width="62"
                  height="12"
                  rx="2"
                  fill="#3a3040"
                  stroke="#d2b376"
                  stroke-width="1.5"
                />
                <path d="M42 135h36" stroke="#d8bd85" stroke-opacity=".55" />
                <path
                  class="trophy-glint"
                  d="M90 19v12m-6-6h12"
                  stroke="#fff3cf"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
              <span class="award-short-title">{{
                i < revealedCount ? award.shortTitle : "等待揭晓"
              }}</span>
            </button>
            <div class="podium-plinth" aria-hidden="true"><span>✦</span></div>
          </li>
        </ol>
        <span class="theater-signature" aria-hidden="true"
          >特别颁发给 {{ name }}</span
        >
      </div>

      <div class="awards-announcement" aria-live="polite" aria-atomic="true">
        <Transition name="award-copy" mode="out-in">
          <div :key="announcement.key">
            <span class="award-announcement-label">{{
              announcement.label
            }}</span>
            <h3>{{ announcement.title }}</h3>
            <p>{{ announcement.citation }}</p>
          </div>
        </Transition>
      </div>

      <div class="awards-actions">
        <button
          v-if="finished"
          ref="nextButton"
          class="awards-primary"
          type="button"
          @click="emit('next')"
        >
          颁奖结束，请寿星许愿 <span aria-hidden="true">✦</span>
        </button>
        <button
          v-else
          class="awards-primary"
          type="button"
          :disabled="status === 'running' || preparingSound"
          @click="startCeremony"
        >
          <span aria-hidden="true">✦</span>
          {{ preparingSound ? "正在开启音效…" : status === "running" ? "颁奖进行中…" : "开始颁奖" }}
        </button>
        <div class="awards-secondary-actions">
          <button type="button" @click="emit('back')">返回拼图</button>
          <span aria-hidden="true">·</span>
          <button v-if="finished" type="button" :disabled="preparingSound" @click="startCeremony">
            再颁一次
          </button>
          <button v-else type="button" :disabled="preparingSound" @click="finishCeremony(true)">
            直接看全部
          </button>
          <template v-if="status !== 'running' && soundOn">
            <span aria-hidden="true">·</span>
            <button type="button" :disabled="preparingSound" @click="previewSound">试听音效</button>
          </template>
        </div>
        <p v-if="!soundOn || soundError" class="awards-sound-hint" role="status">{{ !soundOn ? '音效已关闭，点右上角音符可以开启。' : soundError }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.awards-page {
  display: block;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding: max(78px, calc(env(safe-area-inset-top) + 66px)) 24px
    max(26px, calc(env(safe-area-inset-bottom) + 18px));
  color: #f4e9d6;
  background: radial-gradient(ellipse at 50% 40%, #5550391c, transparent 68%);
}
.awards-content {
  max-width: 780px;
}
.awards-kicker {
  color: #c5b48f;
  font-size: 12px;
  letter-spacing: 0.22em;
}
.awards-heading h2 {
  margin: 13px 0 9px;
  font:
    500 clamp(27px, 5vw, 38px)/1.5 "Songti SC",
    "Noto Serif SC",
    serif;
  letter-spacing: 0.045em;
}
.awards-heading h2:focus {
  outline: none;
}
.awards-heading h2 em {
  color: #f1d49a;
  font-style: normal;
}
.awards-heading p {
  margin: 0;
  color: #b9b9c8;
  font-size: 16px;
  letter-spacing: 0.08em;
}
.awards-theater {
  position: relative;
  isolation: isolate;
  height: clamp(240px, 34dvh, 330px);
  max-width: 640px;
  margin: 24px auto 0;
}
.theater-arch {
  position: absolute;
  inset: 0 2% 17px;
  z-index: -2;
  overflow: hidden;
  border: 1px solid #bba16b55;
  border-radius: 46% 46% 7px 7px;
  background: radial-gradient(ellipse at 50% 80%, #b2925215, #0c1327 72%);
  box-shadow:
    inset 0 0 0 7px #d3b87508,
    inset 0 0 0 8px #c3a26824,
    0 12px 60px #0002;
}
.theater-curtain {
  position: absolute;
  z-index: -1;
  top: 36%;
  bottom: 19px;
  width: 16%;
  opacity: 0.75;
  background: repeating-linear-gradient(
    95deg,
    #342331,
    #17172a 20%,
    #442c38 39%,
    #1c1a2b 60%
  );
  border-bottom: 1px solid #9f7a5c44;
}
.curtain-left {
  left: calc(2% + 9px);
  border-radius: 0 0 72% 0;
  clip-path: polygon(0 0, 100% 0, 65% 100%, 0 100%);
}
.curtain-right {
  right: calc(2% + 9px);
  transform: scaleX(-1);
  border-radius: 0 0 72% 0;
  clip-path: polygon(0 0, 100% 0, 65% 100%, 0 100%);
}
.theater-lights {
  position: absolute;
  top: 12%;
  left: 19%;
  right: 19%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.theater-lights i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #bca27360;
  transition:
    background 1s,
    box-shadow 1s;
}
.theater-lights i:nth-child(2),
.theater-lights i:nth-child(6) {
  translate: 0 -8px;
}
.theater-lights i:nth-child(3),
.theater-lights i:nth-child(5) {
  translate: 0 -12px;
}
.theater-lights i:nth-child(4) {
  translate: 0 -14px;
}
.lights-on .theater-lights i {
  background: #ffe4a5;
  box-shadow:
    0 0 10px #ffd785b3,
    0 0 24px #edc87b66;
}
.theater-beam {
  position: absolute;
  z-index: -1;
  top: 11%;
  bottom: 30px;
  width: 62%;
  opacity: 0;
  pointer-events: none;
  clip-path: polygon(49% 0, 51% 0, 100% 100%, 0 100%);
  background: linear-gradient(#ffe6a729, #f6d29207);
  transform-origin: 50% 0;
  transition:
    opacity 1.4s,
    transform 1.8s;
}
.beam-left {
  left: -9%;
  transform: rotate(-13deg);
}
.beam-right {
  right: -9%;
  transform: rotate(13deg);
}
.lights-on .beam-left {
  opacity: 1;
  transform: rotate(-24deg);
}
.lights-on .beam-right {
  opacity: 1;
  transform: rotate(24deg);
}
.theater-dust {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 1s;
}
.lights-on .theater-dust {
  opacity: 0.7;
}
.theater-dust i {
  position: absolute;
  width: 2px;
  height: 2px;
  background: #edce8d;
  border-radius: 50%;
  box-shadow: 0 0 5px #ffda88;
}
.lights-on .theater-dust i {
  animation: awardDust 4s ease-in-out infinite alternate;
}
.theater-marquee {
  position: absolute;
  top: 23%;
  left: 10%;
  right: 10%;
  color: #d1b783;
  font:
    12px/1.6 Georgia,
    serif;
  letter-spacing: 0.2em;
}
.theater-floor {
  position: absolute;
  z-index: -1;
  bottom: 4px;
  left: 0;
  right: 0;
  height: 48px;
  border: 1px solid #c7a16a33;
  border-radius: 50%;
  background: radial-gradient(ellipse at 50% 20%, #d7b57224, #141629 70%);
  box-shadow:
    0 7px 0 #0b1022,
    0 8px 0 #be996238;
}
.awards-podiums {
  position: absolute;
  inset: 32% 15% 25px;
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 8%;
  list-style: none;
  padding: 0;
  margin: 0;
}
.award-podium {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  max-width: 135px;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
}
.award-display {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: inherit;
}
.award-display:disabled {
  cursor: default;
}
.award-trophy {
  position: relative;
  z-index: 1;
  display: block;
  flex-shrink: 1;
  min-height: 0;
  width: 100%;
  max-width: 120px;
  height: calc(100% - 42px);
  opacity: 0.14;
  filter: grayscale(1);
  transform: translateY(9px) scale(0.9);
  transition:
    opacity 0.9s,
    filter 0.9s,
    transform 0.9s cubic-bezier(0.2, 0.7, 0.3, 1);
}
.revealed .award-trophy {
  opacity: 0.8;
  filter: drop-shadow(0 0 7px #efc87b22);
  transform: none;
}
.in-spotlight .award-trophy,
.ceremony-complete .award-trophy {
  opacity: 1;
  filter: drop-shadow(0 0 12px #efc87b44);
}
.award-halo {
  position: absolute;
  inset: 4% -35% 15%;
  opacity: 0;
  background: radial-gradient(ellipse, #dfbc5e30, transparent 67%);
  transition: opacity 1s;
}
.in-spotlight .award-halo,
.ceremony-complete .award-halo {
  opacity: 1;
}
.award-short-title {
  position: relative;
  z-index: 1;
  display: block;
  flex-shrink: 0;
  padding: 4px 0 8px;
  color: #868b9c;
  font-size: 14px;
  line-height: 1.5;
  white-space: nowrap;
  transition: color 0.7s;
}
.revealed .award-short-title {
  color: #e6d0a3;
}
.podium-plinth {
  position: relative;
  flex-shrink: 0;
  width: 100%;
  height: 18px;
  border: 1px solid #ba976a44;
  border-radius: 50% 50% 3px 3px / 5px 5px 3px 3px;
  background: linear-gradient(90deg, #1c1c30, #3c3240, #1c1c30);
  box-shadow: 0 4px 8px #0004;
  color: #b79565;
  font-size: 10px;
  line-height: 18px;
}
.trophy-glint {
  opacity: 0;
}
.in-spotlight .trophy-glint {
  animation: trophyGlint 1.8s 0.4s ease-in-out 2;
}
.theater-signature {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -5px;
  color: #ae9672;
  font-size: 12px;
  letter-spacing: 0.16em;
}
.awards-announcement {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 152px;
  margin-top: 18px;
}
.award-announcement-label {
  color: #b8a684;
  font-size: 14px;
  line-height: 1.6;
}
.awards-announcement h3 {
  margin: 10px 0;
  color: #f4dba9;
  font:
    500 clamp(23px, 4.8vw, 30px)/1.5 "Songti SC",
    "Noto Serif SC",
    serif;
  letter-spacing: 0.035em;
}
.awards-announcement p {
  margin: 0;
  color: #c4c2cc;
  font-size: 16px;
  line-height: 1.85;
  white-space: pre-line;
}
.awards-actions {
  margin: 14px auto 0;
}
.awards-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 13px;
  min-height: 48px;
  padding: 10px 29px;
  border: 1px solid #f0d49b;
  border-radius: 99px;
  background: linear-gradient(110deg, #e4bf7f, #fae6b9, #e7c88f);
  box-shadow: 0 5px 24px #cfa55e13;
  color: #30283a;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.045em;
  transition:
    box-shadow 0.2s,
    background 0.2s;
}
.awards-primary:not(:disabled):hover {
  box-shadow: 0 0 25px #eac88430;
}
.awards-primary:disabled {
  cursor: default;
  border-color: #b89e6f55;
  background: #e2c58b0e;
  box-shadow: none;
  color: #ceb68b;
}
.awards-secondary-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 17px;
  margin-top: 6px;
  color: #7f7d8d;
}
.awards-secondary-actions button {
  min-height: 44px;
  padding: 8px 4px;
  border: 0;
  background: none;
  color: #b6b3c4;
  font-size: 14px;
}
.awards-secondary-actions button:hover {
  color: #efdab1;
}
.award-copy-enter-active,
.award-copy-leave-active {
  transition:
    opacity 0.3s,
    transform 0.3s;
}
.award-copy-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.award-copy-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
.awards-secondary-actions button:disabled {
  cursor: default;
  opacity: .5;
}
.awards-sound-hint {
  margin: 0;
  color: #d9c59c;
  font-size: 14px;
  line-height: 1.7;
}
@keyframes awardDust {
  to {
    opacity: 0.2;
    transform: translate(4px, -9px);
  }
}
@keyframes trophyGlint {
  0%,
  100% {
    opacity: 0;
    transform: scale(0.6);
    transform-origin: 90px 25px;
  }
  50% {
    opacity: 1;
    transform: scale(1);
    transform-origin: 90px 25px;
  }
}
@media (min-width: 900px) and (min-height: 820px) {
  .awards-page {
    display: flex;
  }
  .awards-theater {
    height: 340px;
    margin-top: 30px;
  }
}
@media (max-width: 480px) {
  .awards-page {
    padding-left: 20px;
    padding-right: 20px;
  }
  .awards-kicker {
    font-size: 11px;
    letter-spacing: 0.17em;
  }
  .awards-heading h2 {
    font-size: clamp(25px, 6.8vw, 31px);
  }
  .awards-theater {
    margin-top: 22px;
  }
  .awards-podiums {
    left: 12%;
    right: 12%;
    gap: 6%;
  }
  .theater-marquee {
    font-size: 10px;
    letter-spacing: 0.15em;
  }
  .award-short-title {
    font-size: 12px;
  }
  .awards-announcement {
    min-height: 157px;
    margin-top: 14px;
  }
  .awards-announcement h3 {
    font-size: clamp(21px, 5.6vw, 25px);
  }
}
@media (max-height: 740px) {
  .awards-theater {
    height: 220px;
    margin-top: 16px;
  }
  .awards-heading h2 {
    margin: 7px 0;
  }
  .awards-announcement {
    margin-top: 14px;
    min-height: 144px;
  }
  .awards-announcement h3 {
    margin: 7px 0;
  }
  .awards-actions {
    margin-top: 8px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .awards-page *,
  .awards-page *::before,
  .awards-page *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>

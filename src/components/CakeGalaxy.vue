<script setup>
import { onMounted, onBeforeUnmount, ref } from "vue";
import { createCakeGalaxyField } from "../cakeGalaxyField";
import { createNightSkyLayers } from "../nightSky";

const emit = defineEmits(["rotate"]);
const field = ref(null);
const dust = ref(null);
const rings = ref([]);
const meteorPass = ref(0);
const stars = createNightSkyLayers();
let galaxy;
let gesture;
let angle = 0;
let sequence = 0;

function down(event) {
  if (!event.isPrimary || event.button !== 0 || event.target.closest("button, a, input")) return;
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, angle, axis: null };
  field.value.setPointerCapture(event.pointerId);
}

function move(event) {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (!gesture.axis && Math.hypot(dx, dy) > 7) {
    gesture.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
  }
  if (gesture.axis === "x") {
    angle = gesture.angle + dx * Math.PI * 2 / Math.max(300, field.value.clientWidth * 0.8);
    galaxy?.rotate(angle);
    emit("rotate", angle);
  }
}

function up(event) {
  if (gesture?.id !== event.pointerId) return;
  move(event);
  if (!gesture.axis) {
    const rect = field.value.getBoundingClientRect();
    const ring = { id: ++sequence, x: event.clientX - rect.left, y: event.clientY - rect.top + field.value.scrollTop };
    rings.value = [...rings.value.slice(-7), ring];
  }
  gesture = null;
}

function cancel(event) {
  if (gesture?.id === event.pointerId) gesture = null;
}

onMounted(() => {
  galaxy = createCakeGalaxyField(dust.value);
});
onBeforeUnmount(() => galaxy?.destroy());
</script>

<template>
  <section ref="field" class="cake-galaxy" @pointerdown="down" @pointermove="move" @pointerup="up"
    @lostpointercapture="cancel" @pointercancel="cancel">
    <div class="galaxy-sky" aria-hidden="true">
      <i v-for="(star, index) in stars" :key="index" class="stars" :style="star"></i>
      <canvas ref="dust"></canvas>
      <i class="meteor"></i><i class="meteor distant"></i>
    </div>
    <slot />
    <div class="near-meteor-layer" aria-hidden="true">
      <div class="near-meteor-path" :class="'pass-' + meteorPass">
        <i class="near-meteor" @animationiteration="meteorPass = (meteorPass + 1) % 3"><b></b></i>
      </div>
    </div>
    <div class="shimmers" aria-hidden="true">
      <i v-for="ring in rings" :key="ring.id" class="ripple" :style="{ left: ring.x + 'px', top: ring.y + 'px' }"
        @animationend.self="rings = rings.filter(item => item.id !== ring.id)">
        <b v-for="n in 8" :key="n" :style="{ '--ray': n * 45 + 'deg' }"></b>
      </i>
    </div>
  </section>
</template>

<style scoped>
.cake-galaxy { touch-action: pan-y; user-select: none; -webkit-user-select: none; cursor: grab; }
.cake-galaxy:active { cursor: grabbing; }
.galaxy-sky, .shimmers { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.galaxy-sky {
  z-index: 0;
  background: radial-gradient(ellipse 70% 10% at 48% 68%, #6979b526, transparent 94%),
    radial-gradient(ellipse at 48% 78%, #101825, transparent 54%), #020307;
}
.galaxy-sky::after {
  content: ""; position: absolute; inset: 0; opacity: .72;
  background: radial-gradient(circle at 19% 16%, #f5dca575, transparent 2px),
    radial-gradient(circle at 19% 16%, #dbbb772b, transparent 9px),
    radial-gradient(circle at 78% 24%, #d3e8ffb0, transparent 2px),
    radial-gradient(circle at 78% 24%, #94bcf335, transparent 10px),
    radial-gradient(circle at 86% 61%, #aabaf733, transparent 7px),
    radial-gradient(circle at 12% 79%, #d4ae7726, transparent 11px);
  animation: distant-glow 7s ease-in-out infinite alternate;
}
@keyframes distant-glow { to { opacity: .35 }
}
.galaxy-sky canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.stars {
  position: absolute; top: 0; left: 0; border-radius: 50%; box-shadow: var(--star-shadows);
  width: var(--star-size); height: var(--star-size);
  animation: twinkle var(--star-duration) var(--star-delay) ease-in-out infinite alternate;
}
@keyframes twinkle { from { opacity: .4 } to { opacity: .95 } }
.meteor {
  position: absolute; left: 81%; top: 13%; width: clamp(65px, 11vw, 145px); height: 1.5px;
  transform-origin: left center; opacity: 0;
  background: linear-gradient(90deg, #fff6dc, #a0c9ffae 19%, transparent);
  filter: drop-shadow(0 0 3px #a4cfff);
  animation: shoot 6.8s 1s linear infinite;
}
.meteor::before { content: ''; position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #fff4cf; }
.distant { left: 43%; top: 18%; width: 65px; animation-duration: 9.7s; animation-delay: 3.6s; }
@keyframes shoot {
  0% { opacity: 0; transform: rotate(-27deg) translateX(0) }
  3% { opacity: .92 }
  17%, 100% { opacity: 0; transform: rotate(-27deg) translateX(clamp(-360px, -44vw, -150px)) }
}
.near-meteor-layer {
  position: absolute; inset: 0; z-index: 3; overflow: hidden; pointer-events: none;
}
.near-meteor-path {
  position: absolute; top: 51%; left: 50%; transform: rotate(-27deg);
}
.near-meteor-path.pass-1 { top: 58%; transform: rotate(-18deg); }
.near-meteor-path.pass-2 { top: 46%; transform: rotate(-34deg); }
.near-meteor {
  position: absolute; width: clamp(108px, 32vw, 268px); height: 4px; opacity: 0;
  transform-origin: left center; border-radius: 100% 0 0 100%;
  background: linear-gradient(90deg, #fff7d9, #d5eaff 9%, #9ebeffbb 26%, #9585c947 62%, transparent);
  animation: near-meteor-flight 12s 4.8s linear infinite;
}
.near-meteor::before {
  content: ''; position: absolute; left: -5px; top: -3px; width: 11px; height: 10px;
  border-radius: 50%; background: #fff8df;
  box-shadow: 0 0 5px 2px #ffe4ad, 0 0 12px 5px #c5dfffab, 0 0 25px 8px #888fef50;
}
.near-meteor::after {
  content: ''; position: absolute; inset: -3px 0; border-radius: 50%;
  background: linear-gradient(90deg, #f8dcab80, #97baff55 25%, transparent 85%); filter: blur(3px);
}
.near-meteor b {
  position: absolute; left: 22%; top: -2px; width: 2px; height: 2px; border-radius: 50%;
  background: #fff2d4; box-shadow: 14px 5px 2px #bbd8ff, 26px 1px 1px #e7d7b8, 42px -3px 1px #acbcdf;
}
@keyframes near-meteor-flight {
  0% { opacity: 0; transform: translateX(76vw); }
  2% { opacity: .98; }
  11% { opacity: .94; }
  17%,100% { opacity: 0; transform: translateX(calc(-80vw - 268px)); }
}
:global(.page-hidden) .near-meteor { animation-play-state: paused; }
.shimmers { z-index: 4; }
.ripple {
  position: absolute; width: 1px; height: 1px; color: #d8edff;
  animation: shimmer 950ms ease-out forwards;
}
.ripple::before, .ripple::after {
  content: ''; position: absolute; inset: -36px; border: 1px solid #d5edffd9;
  border-radius: 50%; box-shadow: 0 0 8px #a6ccff80, inset 0 0 7px #a6ccff50;
  animation: spread 950ms ease-out both;
}
.ripple::after { inset: -26px; animation-delay: 80ms; border-color: #ffdfb8; }
.ripple b { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #fff4d9;
  box-shadow: 0 0 4px #eacaff; animation: scatter 890ms ease-out both; }
@keyframes spread { from { transform: scale(.12) } to { transform: scale(1.3) } }
@keyframes shimmer { 0%, 30% { opacity: .95 } to { opacity: 0 } }
@keyframes scatter { from { transform: rotate(var(--ray)) translateX(4px) } to { transform: rotate(var(--ray)) translateX(44px) } }
:global(.page-hidden) .galaxy-sky i { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .meteor, .near-meteor-layer { display: none; }
  .galaxy-sky::after, .stars, .ripple::before, .ripple::after, .ripple b { animation: none; }
  .ripple { animation-duration: 260ms; }
  .ripple::before { inset: -12px; } .ripple::after { inset: -8px; }
}
</style>

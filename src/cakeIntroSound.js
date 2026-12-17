import { CAKE_BURSTS } from "./cakeIntroFireworks.js";

// The two closing blooms share one louder report.
const fireworkCues = CAKE_BURSTS.flatMap((burst, index) => {
  if (burst.at === CAKE_BURSTS[index - 1]?.at) return [];
  const detail = { pan: (burst.x - 0.5) * 1.4, large: burst.size >= 0.24 };
  const cues = [{ at: burst.at, kind: "firework", detail }];
  if (index % 3 === 0 || index === CAKE_BURSTS.length - 2) {
    cues.push({ at: Math.max(0, burst.at - 0.3), kind: "firework-lift", detail });
  }
  return cues;
}).sort((a, b) => a.at - b.at);

// Consume cues from the rendered frame, so pauses and slow devices stay in sync.
export function createCakeIntroSoundTrack(play, reducedMotion = false) {
  let nextTier = 0;
  let starPlayed = false;
  let nextFirework = 0;

  return {
    update(state) {
      if (!reducedMotion) {
        while (nextTier < 5 && state.lights >= Math.max(0.015, nextTier * 0.18)) {
          play("cake-rise", nextTier);
          nextTier++;
        }
      }
      if (!starPlayed && state.star >= 0.015) {
        starPlayed = true;
        play("cake-star");
      }
      while (!reducedMotion && nextFirework < fireworkCues.length && state.fireworksTime >= fireworkCues[nextFirework].at) {
        const cue = fireworkCues[nextFirework++];
        if (state.fireworksTime - cue.at < 0.15) play(cue.kind, cue.detail);
      }
    },
  };
}

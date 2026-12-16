/**
 * Whisper-Quiet Web Audio Tactile Micro-Tick Synthesizer (Zero External Files).
 *
 * Used strictly as a desktop / non-vibrating device counterpart to physical
 * `navigator.vibrate()` during the "Lokesh Naidu." background color wave:
 *  - Soft filtered sine + warm harmonic envelope (18ms–28ms)
 *  - Ultra-low gain gently rising from 0.012 -> 0.038 as tile fillRatio climbs 0 -> 1
 *  - Pitch gently warms from 220Hz -> 390Hz, concluding with a muted harmonic tap at 100%
 *  - Never triggers before user gesture unlocks AudioContext, never plays when disabled
 *    or prefers-reduced-motion: reduce, and skips Android devices that physically vibrate.
 */

import { isReducedMotionPreferred, readStoredHapticsEnabled } from "./haptics";

export interface TactileTickSpec {
  gain: number;
  frequencyHz: number;
  overtoneHz: number;
  durationSec: number;
  filterCutoffHz: number;
}

export interface PlayTactileTickOptions {
  enabled?: boolean;
  reducedMotion?: boolean;
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

/**
 * Pure envelope & pitch curve calculator for unit-testable audio synthesis.
 */
export function computeTactileTickSpec(
  fillRatio: number,
  isComplete: boolean,
): TactileTickSpec {
  const ratio = clamp01(fillRatio);
  if (isComplete) {
    return {
      gain: 0.036,
      frequencyHz: 390,
      overtoneHz: 585,
      durationSec: 0.03,
      filterCutoffHz: 1450,
    };
  }
  return {
    gain: Number((0.012 + ratio * 0.026).toFixed(4)),
    frequencyHz: Math.round(220 + ratio * 170),
    overtoneHz: Math.round((220 + ratio * 170) * 1.5),
    durationSec: Number((0.018 + ratio * 0.01).toFixed(4)),
    filterCutoffHz: Math.round(920 + ratio * 480),
  };
}

/**
 * Determines whether Web Audio tactile ticks should play on this device:
 * - Devices lacking `navigator.vibrate` (desktop Safari/Firefox, iOS) -> true
 * - Desktop fine-pointer devices without coarse touch hardware (where `navigator.vibrate`
 *   is typically a silent stub with no physical motor) -> true
 * - Mobile/tablet coarse-pointer devices with `navigator.vibrate` -> false (use hardware vibration)
 */
export function shouldUseAudioTactileFallback(): boolean {
  if (typeof window === "undefined") return false;
  const hasVibrate =
    typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  if (!hasVibrate) return true;

  try {
    if (typeof window.matchMedia !== "function") return false;
    const isFine = window.matchMedia("(pointer: fine)").matches;
    const isCoarse = window.matchMedia("(pointer: coarse)").matches;
    return isFine && !isCoarse;
  } catch {
    return false;
  }
}

let sharedCtx: AudioContext | null = null;
let audioUnlocked = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Lazily creates and resumes the shared AudioContext inside an explicit user gesture.
 * Safe no-op on SSR or browsers without Web Audio.
 */
export function unlockTactileAudio(): boolean {
  if (typeof window === "undefined") return false;
  if (!shouldUseAudioTactileFallback()) return false;

  try {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return false;
    if (!sharedCtx) {
      sharedCtx = new Ctor();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume().then(() => {
        audioUnlocked = true;
      }).catch(() => {});
    } else if (sharedCtx.state === "running") {
      audioUnlocked = true;
    }
    audioUnlocked = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a whisper-quiet synthesized tactile tick if AudioContext is unlocked,
 * haptics are enabled, reduced motion is off, and device uses desktop/non-vibrating fallback.
 */
export function playTactileTick(
  fillRatio: number,
  isComplete: boolean,
  options?: PlayTactileTickOptions,
): boolean {
  const enabled = options?.enabled ?? readStoredHapticsEnabled();
  if (!enabled) return false;

  const reducedMotion = options?.reducedMotion ?? isReducedMotionPreferred();
  if (reducedMotion) return false;

  if (!shouldUseAudioTactileFallback()) return false;
  if (!sharedCtx || !audioUnlocked || sharedCtx.state !== "running") return false;

  try {
    const spec = computeTactileTickSpec(fillRatio, isComplete);
    const now = sharedCtx.currentTime;
    const end = now + spec.durationSec;

    const filter = sharedCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(spec.filterCutoffHz, now);
    filter.Q.setValueAtTime(0.7, now);

    const masterGain = sharedCtx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(spec.gain, now + 0.003);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, end);

    const osc = sharedCtx.createOscillator();
    osc.type = isComplete ? "triangle" : "sine";
    osc.frequency.setValueAtTime(spec.frequencyHz, now);
    osc.frequency.exponentialRampToValueAtTime(
      spec.frequencyHz * (isComplete ? 1.06 : 0.88),
      end,
    );

    osc.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(sharedCtx.destination);
    osc.start(now);
    osc.stop(end + 0.004);

    if (isComplete) {
      const harmonicOsc = sharedCtx.createOscillator();
      const harmonicGain = sharedCtx.createGain();
      harmonicOsc.type = "sine";
      harmonicOsc.frequency.setValueAtTime(spec.overtoneHz, now + 0.004);
      harmonicGain.gain.setValueAtTime(0.0001, now + 0.004);
      harmonicGain.gain.exponentialRampToValueAtTime(0.015, now + 0.009);
      harmonicGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.008);
      harmonicOsc.connect(harmonicGain);
      harmonicGain.connect(sharedCtx.destination);
      harmonicOsc.start(now + 0.004);
      harmonicOsc.stop(end + 0.01);
    }

    return true;
  } catch {
    return false;
  }
}

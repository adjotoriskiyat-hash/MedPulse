import type { RppgAppAdapterSource, RppgSession } from "@elata-biosciences/rppg-web";

export type FingertipPpgStatus =
  | "idle"
  | "no_finger"
  | "settling"
  | "measuring"
  | "captured"
  | "error";

export type FaceRppgStatus =
  | "idle"
  | "starting"
  | "warming_up"
  | "measuring"
  | "captured"
  | "degraded"
  | "error";

export const CAPTURE_TARGET_SAMPLES = {
  face: 10,
  fingertip: 4,
} as const;

export const MIN_MANUAL_CAPTURE_SAMPLES = 3;
export const FACE_DIP_TOLERANCE_MS = 3000;

export const FINGERTIP_PPG_CONFIG = {
  hopSec: 1,
  settleSec: 2,
  driftEnterFraction: 0.2,
  driftExitFraction: 0.28,
  driftFloorCounts: 12,
  bounceGraceSec: 1.5,
  minRed: 35,
  minRedShare: 0.42,
  minIbiCount60s: 5,
  minBpm: 40,
  maxBpm: 180,
} as const;

export type FingertipTorchState =
  | "unknown"
  | "active"
  | "retrying"
  | "blackout"
  | "unsupported";

export interface TorchBlackoutState {
  hadBrightFinger: boolean;
  darkSinceMs: number | null;
  reapplyAttempted: boolean;
  blackoutConfirmed: boolean;
}

export type TorchBlackoutAction = "none" | "attempt_reapply" | "blackout_stop";

export const TORCH_BLACKOUT_DARK_THRESHOLD = 12;
export const TORCH_BLACKOUT_BRIGHT_RED_THRESHOLD = 35;
export const TORCH_BLACKOUT_HOLD_MS = 1500;

export function createInitialTorchBlackoutState(): TorchBlackoutState {
  return {
    hadBrightFinger: false,
    darkSinceMs: null,
    reapplyAttempted: false,
    blackoutConfirmed: false,
  };
}

/**
 * Pure state transition for detecting sudden Android thermal torch shutoff.
 * Distinguishes pitch-black torch blackout (R/G/B all < 12 after a bright red finger was seen)
 * from lifting a finger into ambient room light.
 */
export function evaluateTorchBlackoutSample(input: {
  nowMs: number;
  redMean: number;
  greenMean: number;
  blueMean: number;
  prevState: TorchBlackoutState;
}): { nextState: TorchBlackoutState; action: TorchBlackoutAction } {
  const { nowMs, redMean, greenMean, blueMean, prevState } = input;
  if (prevState.blackoutConfirmed) {
    return { nextState: prevState, action: "none" };
  }

  const isBrightRed = redMean >= TORCH_BLACKOUT_BRIGHT_RED_THRESHOLD;
  if (isBrightRed) {
    return {
      nextState: {
        ...prevState,
        hadBrightFinger: true,
        darkSinceMs: null,
      },
      action: "none",
    };
  }

  const isPitchBlack =
    redMean < TORCH_BLACKOUT_DARK_THRESHOLD &&
    greenMean < TORCH_BLACKOUT_DARK_THRESHOLD &&
    blueMean < TORCH_BLACKOUT_DARK_THRESHOLD;

  if (!prevState.hadBrightFinger || !isPitchBlack) {
    return {
      nextState: {
        ...prevState,
        darkSinceMs: null,
      },
      action: "none",
    };
  }

  const darkSinceMs = prevState.darkSinceMs ?? nowMs;
  if (nowMs - darkSinceMs < TORCH_BLACKOUT_HOLD_MS) {
    return {
      nextState: {
        ...prevState,
        darkSinceMs,
      },
      action: "none",
    };
  }

  if (!prevState.reapplyAttempted) {
    return {
      nextState: {
        ...prevState,
        darkSinceMs: nowMs,
        reapplyAttempted: true,
      },
      action: "attempt_reapply",
    };
  }

  return {
    nextState: {
      ...prevState,
      darkSinceMs,
      blackoutConfirmed: true,
    },
    action: "blackout_stop",
  };
}

/**
 * Build per-capability manual lock constraints for exposure/white-balance while preserving
 * `torch: true` in the same constraint object so Android Camera2 does not extinguish the flash.
 */
export function buildExposureLockConstraintSets(
  capabilities: Record<string, unknown> | null | undefined,
  preserveTorch: boolean
): Array<Record<string, unknown>> {
  if (!capabilities || typeof capabilities !== "object") {
    return [];
  }
  const sets: Array<Record<string, unknown>> = [];
  for (const key of ["exposureMode", "whiteBalanceMode"] as const) {
    const supported = capabilities[key];
    if (Array.isArray(supported) && supported.includes("manual")) {
      sets.push(
        preserveTorch ? { [key]: "manual", torch: true } : { [key]: "manual" }
      );
    }
  }
  return sets;
}

export type OpticalBadgeTone = "good" | "active" | "error" | "idle";

export interface OpticalStatusBadge {
  label: string;
  tone: OpticalBadgeTone;
}

/** Derive status pill copy and tone for Face rPPG mode. */
export function getFaceStatusBadge(status: FaceRppgStatus): OpticalStatusBadge {
  switch (status) {
    case "captured":
      return { label: "Captured", tone: "good" };
    case "measuring":
      return { label: "Signal locked", tone: "good" };
    case "warming_up":
      return { label: "Warming up (~10s)", tone: "active" };
    case "starting":
      return { label: "Starting camera", tone: "active" };
    case "degraded":
      return { label: "Adjust lighting", tone: "active" };
    case "error":
      return { label: "Unavailable", tone: "error" };
    default:
      return { label: "Ready", tone: "idle" };
  }
}

/** Derive status pill copy and tone for Fingertip PPG mode. */
export function getFingertipStatusBadge(
  status: FingertipPpgStatus,
  qualityGood: boolean
): OpticalStatusBadge {
  switch (status) {
    case "captured":
      return { label: "Captured", tone: "good" };
    case "measuring":
      return qualityGood
        ? { label: "Good signal", tone: "good" }
        : { label: "Measuring", tone: "active" };
    case "settling":
      return { label: "Settling (~2s)", tone: "active" };
    case "no_finger":
      return { label: "Place fingertip", tone: "active" };
    case "error":
      return { label: "Unavailable", tone: "error" };
    default:
      return { label: "Ready", tone: "idle" };
  }
}

/** Map `@sontakey/ppg-js` state machine values onto normalized UI hook states. */
export function mapFingertipState(rawState: string): FingertipPpgStatus {
  switch (rawState) {
    case "NO_FINGER":
      return "no_finger";
    case "SETTLING":
      return "settling";
    case "MEASURING":
      return "measuring";
    default:
      return "no_finger";
  }
}

/** Return a rounded integer BPM only when the quality gate passed and value is physiological. */
export function sanitizeOpticalBpm(
  bpm: number | null | undefined,
  qualityPassed: boolean,
  minBpm = 35,
  maxBpm = 220
): number | null {
  if (!qualityPassed || typeof bpm !== "number" || !Number.isFinite(bpm)) {
    return null;
  }
  const rounded = Math.round(bpm);
  if (rounded < minBpm || rounded > maxBpm) {
    return null;
  }
  return rounded;
}

/** Compute an outlier-resistant rounded median BPM from valid physiological samples. */
export function computeMedianBpm(samples: readonly number[]): number | null {
  const valid = samples
    .filter((v) => typeof v === "number" && Number.isFinite(v) && v >= 35 && v <= 220)
    .sort((a, b) => a - b);

  if (valid.length === 0) {
    return null;
  }

  const mid = Math.floor(valid.length / 2);
  const median =
    valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
  return Math.round(median);
}

/** Compute bounded 0..100 spot-check capture progress percentage. */
export function computeCaptureProgress(
  sampleCount: number,
  targetSamples: number
): number {
  if (!Number.isFinite(sampleCount) || !Number.isFinite(targetSamples) || targetSamples <= 0) {
    return 0;
  }
  const pct = Math.round((Math.max(0, sampleCount) / targetSamples) * 100);
  return Math.max(0, Math.min(100, pct));
}

/** Clamp a 0..1 ratio to an integer 0..100 percentage. */
export function toQualityPercent(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return Math.round(Math.max(0, Math.min(1, value)) * 100);
}

/** Convert a streaming list of waveform samples into an SVG polyline points string. */
export function buildWaveformPoints(
  samples: readonly number[],
  width = 280,
  height = 84,
  padding = 8
): string {
  if (samples.length < 2) {
    return "";
  }

  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const s of samples) {
    if (!Number.isFinite(s)) continue;
    if (s < min) min = s;
    if (s > max) max = s;
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return "";
  }

  const range = max - min;
  const usableHeight = Math.max(1, height - padding * 2);
  const stepX = width / Math.max(1, samples.length - 1);

  return samples
    .map((value, idx) => {
      const safeVal = Number.isFinite(value) ? value : min;
      const norm = range > 1e-6 ? (safeVal - min) / range : 0.5;
      const x = (idx * stepX).toFixed(1);
      const y = (height - padding - norm * usableHeight).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
}

/** Translate browser camera/media exceptions into concise user-facing guidance. */
export function formatCameraError(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const withGuidance = err as { guidance?: unknown; message?: unknown; name?: unknown };
    if (typeof withGuidance.guidance === "string" && withGuidance.guidance.trim()) {
      return withGuidance.guidance.trim();
    }
    if (withGuidance.name === "NotAllowedError" || withGuidance.name === "PermissionDeniedError") {
      return "Camera permission was denied. Allow camera access in your browser settings and try again.";
    }
    if (withGuidance.name === "NotFoundError" || withGuidance.name === "DevicesNotFoundError") {
      return "No compatible camera was found on this device.";
    }
    if (withGuidance.name === "NotReadableError" || withGuidance.name === "TrackStartError") {
      return "Camera is currently in use by another app or tab. Close it and try again.";
    }
    if (typeof withGuidance.message === "string" && withGuidance.message.trim()) {
      return withGuidance.message.trim();
    }
  }
  return fallback;
}

/**
 * Wrap an `RppgSession` for `RppgAppAdapter` so `video_frame` (`faceMesh: "off"`)
 * sessions omit `getLastFaceBox` instead of returning `null`.
 * Otherwise `@elata-biosciences/rppg-web`'s `RppgAppAdapter` treats `null` as a
 * missing MediaPipe face box and permanently holds `canPublish = false`.
 */
export function createRppgAdapterSource(
  session: Pick<
    RppgSession,
    | "state"
    | "lastError"
    | "faceTrackingMode"
    | "getMetrics"
    | "getDiagnostics"
    | "getTraceSnapshot"
    | "getLastFaceBox"
    | "getLastBlendshapes"
  >
): RppgAppAdapterSource {
  const base: RppgAppAdapterSource = {
    get state() {
      return session.state;
    },
    get lastError() {
      return session.lastError;
    },
    getMetrics: () => session.getMetrics(),
    getDiagnostics: () => session.getDiagnostics(),
    getTraceSnapshot: (maxPoints?: number) => session.getTraceSnapshot(maxPoints),
  };

  if (session.faceTrackingMode === "face_mesh") {
    base.getLastFaceBox = () => session.getLastFaceBox();
    base.getLastBlendshapes = () => session.getLastBlendshapes();
  }

  return base;
}

/** Normalize wasm-bindgen default init export so string URLs use `{ module_or_path }` without deprecation warnings. */
export function normalizeWasmModuleExport<
  T extends { default?: unknown; RppgPipeline?: unknown; WasmRppgPipeline?: unknown }
>(mod: T): T {
  const rawInit = mod.default;
  if (typeof rawInit !== "function") {
    return mod;
  }
  return {
    ...mod,
    default: (arg?: unknown) => {
      if (typeof arg === "string" || arg instanceof URL) {
        return (rawInit as (opts: { module_or_path: string | URL }) => unknown)({
          module_or_path: arg,
        });
      }
      return (rawInit as (value?: unknown) => unknown)(arg);
    },
  };
}


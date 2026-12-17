import type { RppgAppAdapterSource, RppgSession } from "@elata-biosciences/rppg-web";

export type FingertipPpgStatus =
  | "idle"
  | "no_finger"
  | "settling"
  | "measuring"
  | "error";

export type FaceRppgStatus =
  | "idle"
  | "starting"
  | "warming_up"
  | "measuring"
  | "degraded"
  | "error";

export type OpticalBadgeTone = "good" | "active" | "error" | "idle";

export interface OpticalStatusBadge {
  label: string;
  tone: OpticalBadgeTone;
}

/** Derive status pill copy and tone for Face rPPG mode. */
export function getFaceStatusBadge(status: FaceRppgStatus): OpticalStatusBadge {
  switch (status) {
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
    case "measuring":
      return qualityGood
        ? { label: "Good signal", tone: "good" }
        : { label: "Measuring", tone: "active" };
    case "settling":
      return { label: "Settling (~6s)", tone: "active" };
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
  qualityPassed: boolean
): number | null {
  if (!qualityPassed || typeof bpm !== "number" || !Number.isFinite(bpm)) {
    return null;
  }
  const rounded = Math.round(bpm);
  if (rounded < 35 || rounded > 220) {
    return null;
  }
  return rounded;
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


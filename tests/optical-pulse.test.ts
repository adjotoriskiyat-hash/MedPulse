import fs from "fs";
import path from "path";
import { createRppgAppAdapter } from "@elata-biosciences/rppg-web";
import { describe, expect, it } from "vitest";
import {
  buildExposureLockConstraintSets,
  buildWaveformPoints,
  CAPTURE_TARGET_SAMPLES,
  computeCaptureProgress,
  computeMedianBpm,
  createInitialTorchBlackoutState,
  createRppgAdapterSource,
  evaluateTorchBlackoutSample,
  FINGERTIP_PPG_CONFIG,
  formatCameraError,
  getFaceStatusBadge,
  getFingertipStatusBadge,
  mapFingertipState,
  normalizeWasmModuleExport,
  sanitizeOpticalBpm,
  toQualityPercent,
} from "@/lib/optical-pulse-utils";

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Optical Pulse Preview helpers and guardrails", () => {
  it("withholds BPM whenever quality gate fails or value is non-physiological", () => {
    expect(sanitizeOpticalBpm(72.4, true)).toBe(72);
    expect(sanitizeOpticalBpm(72.6, true)).toBe(73);
    expect(sanitizeOpticalBpm(72, false)).toBeNull();
    expect(sanitizeOpticalBpm(0, true)).toBeNull();
    expect(sanitizeOpticalBpm(25, true)).toBeNull();
    expect(sanitizeOpticalBpm(260, true)).toBeNull();
    expect(sanitizeOpticalBpm(Number.NaN, true)).toBeNull();
    expect(sanitizeOpticalBpm(null, true)).toBeNull();
  });

  it("maps fingertip states, status badges, and quality percentages cleanly", () => {
    expect(mapFingertipState("NO_FINGER")).toBe("no_finger");
    expect(mapFingertipState("SETTLING")).toBe("settling");
    expect(mapFingertipState("MEASURING")).toBe("measuring");

    expect(getFaceStatusBadge("measuring")).toEqual({
      label: "Signal locked",
      tone: "good",
    });
    expect(getFaceStatusBadge("warming_up").tone).toBe("active");
    expect(getFaceStatusBadge("error").tone).toBe("error");

    expect(getFingertipStatusBadge("measuring", true)).toEqual({
      label: "Good signal",
      tone: "good",
    });
    expect(getFingertipStatusBadge("measuring", false).tone).toBe("active");

    expect(
      getFaceStatusBadge("captured")
    ).toEqual({ label: "Captured", tone: "good" });
    expect(
      getFingertipStatusBadge("captured", true)
    ).toEqual({ label: "Captured", tone: "good" });

    expect(toQualityPercent(0.846)).toBe(85);
    expect(toQualityPercent(-0.2)).toBe(0);
    expect(toQualityPercent(1.5)).toBe(100);
    expect(toQualityPercent(undefined)).toBeNull();
  });

  it("builds valid SVG polyline points and translates camera errors cleanly", () => {
    expect(buildWaveformPoints([])).toBe("");
    expect(buildWaveformPoints([1])).toBe("");
    const points = buildWaveformPoints([0, 5, 10], 200, 80, 10);
    expect(points.split(" ")).toHaveLength(3);
    expect(points).toContain("0.0,70.0");
    expect(points).toContain("200.0,10.0");

    expect(
      formatCameraError({ guidance: "Move closer to the lens." }, "Fallback")
    ).toBe("Move closer to the lens.");
    expect(formatCameraError({ name: "NotAllowedError" }, "Fallback")).toContain(
      "permission was denied"
    );
    expect(formatCameraError(null, "Fallback")).toBe("Fallback");
  });

  it("enforces <200 line limit on every React component and keeps optical preview isolated", () => {
    const componentsDir = path.join(process.cwd(), "src", "components");
    const tsxFiles = collectTsxFiles(componentsDir);
    expect(tsxFiles.length).toBeGreaterThan(0);

    for (const filePath of tsxFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const lines = content.replace(/\r?\n$/, "").split(/\r?\n/).length;
      expect(
        lines,
        `${path.relative(process.cwd(), filePath)} has ${lines} lines (must be < 200)`
      ).toBeLessThan(200);
    }

    const previewFiles = [
      path.join(componentsDir, "pulseguard", "OpticalPulsePreviewCard.tsx"),
      path.join(componentsDir, "pulseguard", "OpticalPreviewViewport.tsx"),
      path.join(componentsDir, "pulseguard", "OpticalReadoutPanel.tsx"),
    ];
    for (const file of previewFiles) {
      const src = fs.readFileSync(file, "utf8");
      expect(src).not.toContain("var(--");
      expect(src).not.toContain("#6D28D9");
      expect(src).not.toContain("alarm-audio");
      expect(src).not.toContain("/api/");
    }

    expect(
      fs.existsSync(path.join(process.cwd(), "public", "pkg", "rppg_wasm.js"))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(process.cwd(), "public", "pkg", "rppg_wasm_bg.wasm"))
    ).toBe(true);

    // Ensure <video> includes autoplay + muted + playsInline and Stop/Cancel is never disabled while starting
    const viewportSrc = fs.readFileSync(
      path.join(componentsDir, "pulseguard", "OpticalPreviewViewport.tsx"),
      "utf8"
    );
    expect(viewportSrc).toContain("autoPlay");
    expect(viewportSrc).toContain("muted");
    expect(viewportSrc).toContain("playsInline");

    const readoutSrc = fs.readFileSync(
      path.join(componentsDir, "pulseguard", "OpticalReadoutPanel.tsx"),
      "utf8"
    );
    expect(readoutSrc).not.toContain("disabled={isStarting}");
  });

  it("unblocks RppgAppAdapter publishing in faceMesh:'off' (video_frame) mode and normalises WASM init args", () => {
    type SessionLike = Parameters<typeof createRppgAdapterSource>[0];
    const mockVideoFrameSession: SessionLike = {
      state: {
        status: "running",
        phase: "none",
        terminal: false,
        reason: null,
        errorCode: null,
        errorStage: null,
      },
      lastError: null,
      faceTrackingMode: "video_frame",
      getMetrics: () => ({
        bpm: 72,
        baseline_bpm: 71,
        confidence: 0.85,
        signal_quality: 0.78,
        skin_ratio_mean: 0.42,
        motion_mean: 0.01,
      }),
      getDiagnostics: () => ({
        framesSeen: 300,
        framesWithFaceRoi: 0,
        framesWithFallbackRoi: 300,
        framesWithMultiRoi: 0,
        samplesPushed: 300,
        droppedFrames: 0,
        lastDropReason: null,
        lastTimestampMs: 10_000,
        lastIntensity: 120,
        lastSkinRatio: 0.42,
        lastClipRatio: 0,
        lastMotion: 0.01,
        lastProcessorMethod: "rgb_meta",
        lastRoiSource: "fallback_roi",
        framesWithFusion: 0,
        lastFusionWeights: null,
        lastFusedSnr: null,
        backendMode: "wasm",
        estimationAvailable: true,
        faceTrackingMode: "video_frame",
        roiSource: "fallback_roi",
        processorMethod: "rgb_meta",
        totalSamplesReceived: 300,
        windowSampleCount: 300,
        windowDurationMs: 10_000,
        lastSampleTimestampMs: 10_000,
        lastSampleAgeMs: 33,
        lastSample: null,
        processorIssues: [],
        issues: [],
        processorFailure: null,
        state: {
          status: "running",
          phase: "none",
          terminal: false,
          reason: null,
          errorCode: null,
          errorStage: null,
        },
        lastError: null,
      }),
      getTraceSnapshot: () => ({
        sampleRate: 30,
        windowSec: 10,
        totalSamplesReceived: 300,
        windowSampleCount: 300,
        windowDurationMs: 10_000,
        durationSec: 10,
        points: [],
        lastSample: null,
        backendFailure: null,
      }),
      getLastFaceBox: () => null,
      getLastBlendshapes: () => null,
    };

    // Raw session with getLastFaceBox() => null gets stuck in needs_face
    const rawAdapter = createRppgAppAdapter({ affect: false });
    const rawSnapshot = rawAdapter.getSnapshot(mockVideoFrameSession);
    expect(rawSnapshot.canPublish).toBe(false);
    expect(rawSnapshot.publishBpm).toBeNull();

    // Wrapped video_frame source omits getLastFaceBox so skin-ratio gating publishes BPM
    const wrappedAdapter = createRppgAppAdapter({ affect: false });
    const wrappedSource = createRppgAdapterSource(mockVideoFrameSession);
    expect(wrappedSource.getLastFaceBox).toBeUndefined();
    const wrappedSnapshot = wrappedAdapter.getSnapshot(wrappedSource);
    expect(wrappedSnapshot.canPublish).toBe(true);
    expect(wrappedSnapshot.publishBpm).toBe(72);

    // face_mesh sessions retain getLastFaceBox
    const faceMeshWrapped = createRppgAdapterSource({
      ...mockVideoFrameSession,
      faceTrackingMode: "face_mesh",
    });
    expect(typeof faceMeshWrapped.getLastFaceBox).toBe("function");

    // WASM default init string arg is normalised to { module_or_path }
    let capturedArg: unknown = null;
    const normalized = normalizeWasmModuleExport({
      default: (arg: unknown) => {
        capturedArg = arg;
      },
    });
    (normalized.default as (arg: unknown) => void)("/pkg/rppg_wasm_bg.wasm");
    expect(capturedArg).toEqual({ module_or_path: "/pkg/rppg_wasm_bg.wasm" });
  });

  it("computes outlier-resistant median BPM and bounded capture progress", () => {
    // Rejects high/low spikes via median and filters out non-physiological values
    expect(computeMedianBpm([70, 72, 71, 145, 73, 42, 72])).toBe(72);
    expect(computeMedianBpm([68, 70, 74, 180])).toBe(72);
    expect(computeMedianBpm([10, 300, Number.NaN])).toBeNull();
    expect(computeMedianBpm([])).toBeNull();

    // Capture progress clamps cleanly to 0..100
    expect(computeCaptureProgress(0, CAPTURE_TARGET_SAMPLES.face)).toBe(0);
    expect(computeCaptureProgress(5, CAPTURE_TARGET_SAMPLES.face)).toBe(50);
    expect(computeCaptureProgress(10, CAPTURE_TARGET_SAMPLES.face)).toBe(100);
    expect(computeCaptureProgress(15, CAPTURE_TARGET_SAMPLES.face)).toBe(100);
    expect(computeCaptureProgress(2, CAPTURE_TARGET_SAMPLES.fingertip)).toBe(50);
    expect(computeCaptureProgress(4, CAPTURE_TARGET_SAMPLES.fingertip)).toBe(100);
    expect(computeCaptureProgress(-2, CAPTURE_TARGET_SAMPLES.fingertip)).toBe(0);
    expect(computeCaptureProgress(3, 0)).toBe(0);
  });

  it("uses Android-tolerant fingertip settling config and detects sudden torch blackout without false positives", () => {
    expect(FINGERTIP_PPG_CONFIG.settleSec).toBe(2);
    expect(FINGERTIP_PPG_CONFIG.driftEnterFraction).toBeGreaterThanOrEqual(0.18);
    expect(FINGERTIP_PPG_CONFIG.driftExitFraction).toBeGreaterThan(
      FINGERTIP_PPG_CONFIG.driftEnterFraction
    );
    expect(CAPTURE_TARGET_SAMPLES.fingertip).toBe(4);
    expect(
      sanitizeOpticalBpm(38, true, FINGERTIP_PPG_CONFIG.minBpm, FINGERTIP_PPG_CONFIG.maxBpm)
    ).toBeNull();
    expect(
      sanitizeOpticalBpm(185, true, FINGERTIP_PPG_CONFIG.minBpm, FINGERTIP_PPG_CONFIG.maxBpm)
    ).toBeNull();
    expect(
      sanitizeOpticalBpm(74, true, FINGERTIP_PPG_CONFIG.minBpm, FINGERTIP_PPG_CONFIG.maxBpm)
    ).toBe(74);

    // 1. Bright red finger detected first
    let state = createInitialTorchBlackoutState();
    let res = evaluateTorchBlackoutSample({
      nowMs: 1000,
      redMean: 180,
      greenMean: 20,
      blueMean: 15,
      prevState: state,
    });
    expect(res.action).toBe("none");
    expect(res.nextState.hadBrightFinger).toBe(true);
    state = res.nextState;

    // 2. Lifting finger into ambient room light must NOT trigger torch blackout
    res = evaluateTorchBlackoutSample({
      nowMs: 3000,
      redMean: 25,
      greenMean: 30,
      blueMean: 28,
      prevState: state,
    });
    expect(res.action).toBe("none");
    expect(res.nextState.darkSinceMs).toBeNull();
    state = res.nextState;

    // 3. Sudden pitch-black frame lasting >= 1.5s triggers ONE torch reapply attempt
    res = evaluateTorchBlackoutSample({
      nowMs: 4000,
      redMean: 2,
      greenMean: 2,
      blueMean: 2,
      prevState: state,
    });
    expect(res.action).toBe("none");
    state = res.nextState;

    res = evaluateTorchBlackoutSample({
      nowMs: 5600,
      redMean: 1,
      greenMean: 1,
      blueMean: 1,
      prevState: state,
    });
    expect(res.action).toBe("attempt_reapply");
    expect(res.nextState.reapplyAttempted).toBe(true);
    state = res.nextState;

    // 4. Staying pitch black for another >= 1.5s after reapply confirms blackout_stop
    res = evaluateTorchBlackoutSample({
      nowMs: 7200,
      redMean: 1,
      greenMean: 1,
      blueMean: 1,
      prevState: state,
    });
    expect(res.action).toBe("blackout_stop");
    expect(res.nextState.blackoutConfirmed).toBe(true);

    // 5. Exposure/white-balance lock preserves torch:true in the same constraint call on Android Camera2
    expect(
      buildExposureLockConstraintSets(
        { exposureMode: ["continuous", "manual"], whiteBalanceMode: ["continuous", "manual"] },
        true
      )
    ).toEqual([
      { exposureMode: "manual", torch: true },
      { whiteBalanceMode: "manual", torch: true },
    ]);
    expect(
      buildExposureLockConstraintSets({ exposureMode: ["manual"] }, false)
    ).toEqual([{ exposureMode: "manual" }]);
    expect(buildExposureLockConstraintSets({ exposureMode: ["continuous"] }, true)).toEqual([]);

    // 6. Blackout sampler checks both videoWidth === 0 and videoHeight === 0
    const hookSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "hooks", "useFingertipPpg.ts"),
      "utf8"
    );
    expect(hookSrc).toContain("videoEl.videoWidth === 0");
    expect(hookSrc).toContain("videoEl.videoHeight === 0");
  });
});

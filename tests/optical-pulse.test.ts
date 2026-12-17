import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildWaveformPoints,
  formatCameraError,
  getFaceStatusBadge,
  getFingertipStatusBadge,
  mapFingertipState,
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
  });
});

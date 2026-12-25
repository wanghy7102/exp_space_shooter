import { describe, expect, it } from "vitest";
import { pickupConfig } from "../../src/config/campaign";
import { getSectorProgress } from "../../src/config/sectorBounds";
import {
  advancePanoramaProgress,
  computeBackdropY,
  panoramaConfig,
} from "../../src/rendering/SectorPanorama";

describe("M18 layered scrolling panoramas and pickup bounds", () => {
  it("maps sector progress from lower crop (-320) to upper crop (0) so scenery travels downward", () => {
    expect(panoramaConfig.backdropWidth).toBe(720);
    expect(panoramaConfig.backdropHeight).toBe(960);
    expect(panoramaConfig.backdropOffsetX).toBe(-120);
    expect(computeBackdropY(0, false)).toBe(-320);
    expect(computeBackdropY(0.5, false)).toBe(-160);
    expect(computeBackdropY(1, false)).toBe(0);
    // Steady monotonic increase in backdrop Y means planets travel downward.
    expect(computeBackdropY(0.25, false)).toBeGreaterThan(
      computeBackdropY(0, false),
    );
    expect(computeBackdropY(0.75, false)).toBeGreaterThan(
      computeBackdropY(0.25, false),
    );
  });

  it("slows panorama scroll during boss combat and holds a stationary frame under reduced motion", () => {
    const normalStep = advancePanoramaProgress(0, 1, false, false);
    const bossStep = advancePanoramaProgress(0, 1, true, false);
    expect(normalStep).toBeGreaterThan(0);
    expect(bossStep).toBeCloseTo(
      normalStep * panoramaConfig.bossInterpFactor,
      6,
    );
    // Never jumps backwards within a sector.
    expect(advancePanoramaProgress(0.6, 0.4, false, false)).toBe(0.6);
    // Reduced motion stays stationary at the midpoint composition.
    expect(advancePanoramaProgress(0, 1, false, true)).toBe(
      panoramaConfig.reducedMotionProgress,
    );
    expect(computeBackdropY(0, true)).toBe(-160);
    expect(computeBackdropY(1, true)).toBe(-160);
  });

  it("keeps sector progress monotonic across every sector boundary", () => {
    expect(getSectorProgress(1)).toBe(0);
    expect(getSectorProgress(9)).toBe(1);
    expect(getSectorProgress(10)).toBe(0);
    expect(getSectorProgress(20)).toBe(1);
    expect(getSectorProgress(66)).toBe(0);
    expect(getSectorProgress(84)).toBe(1);
  });

  it("preserves exact pickup collision bounds (10x10 half-extents)", () => {
    expect(pickupConfig.halfWidth).toBe(10);
    expect(pickupConfig.halfHeight).toBe(10);
    expect(pickupConfig.width).toBe(20);
    expect(pickupConfig.height).toBe(20);
  });
});

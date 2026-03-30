import { describe, it, expect } from "vitest";
import { haversineMiles } from "./geo";

describe("haversineMiles", () => {
  it("returns 0 for same point", () => {
    expect(haversineMiles(39.7392, -104.9903, 39.7392, -104.9903)).toBe(0);
  });

  it("calculates distance between Denver and Colorado Springs", () => {
    // Denver: 39.7392, -104.9903 | Colorado Springs: 38.8339, -104.8214
    const dist = haversineMiles(39.7392, -104.9903, 38.8339, -104.8214);
    expect(dist).toBeGreaterThan(60);
    expect(dist).toBeLessThan(70);
  });

  it("calculates distance between New York and Los Angeles", () => {
    // NY: 40.7128, -74.0060 | LA: 34.0522, -118.2437
    const dist = haversineMiles(40.7128, -74.006, 34.0522, -118.2437);
    expect(dist).toBeGreaterThan(2400);
    expect(dist).toBeLessThan(2500);
  });

  it("handles negative latitudes and longitudes", () => {
    // Should still return a positive distance
    const dist = haversineMiles(-33.8688, 151.2093, -37.8136, 144.9631);
    expect(dist).toBeGreaterThan(0);
  });
});

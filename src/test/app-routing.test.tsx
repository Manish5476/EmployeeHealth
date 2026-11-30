import { describe, expect, it } from "vitest";
import { router } from "@/router";

describe("Static Hash App Routing", () => {
  it("matches dashboard page for /", () => {
    const matches = router.matchRoutes("/");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.pathname).toBe("/");
  });

  it("matches emergency view route for /e/$token", () => {
    const matches = router.matchRoutes("/e/sample_emergency_token");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.routeId).toContain("/e");
  });

  it("matches family emergency view route for /e/$token/f/$suffix", () => {
    const matches = router.matchRoutes("/e/EMP-102/f/F1");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.routeId).toContain("/e/$token/f/$suffix");
  });

  it("matches legacy card emergency route for /c/$token", () => {
    const matches = router.matchRoutes("/c/sample_card_token");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.routeId).toContain("/c/$token");
  });

  it("matches employees directory route for /employees", () => {
    const matches = router.matchRoutes("/employees");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.pathname).toBe("/employees");
  });

  it("matches cards studio route for /cards", () => {
    const matches = router.matchRoutes("/cards");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.pathname).toBe("/cards");
  });

  it("matches super admin access route for /admin-access", () => {
    const matches = router.matchRoutes("/admin-access");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.at(-1)?.pathname).toBe("/admin-access");
  });
});

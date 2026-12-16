import { describe, expect, it } from "vitest";
import { customerHealth, isGenericLabel } from "@/lib/customer-health";

const h = (recentNegative: number, recentPositive: number, name = "Acme Co") => customerHealth({ name, recentNegative, recentPositive });

describe("customerHealth (explainable rule, last 30 days)", () => {
  it.each([
    [3, 0, "at_risk"],
    [2, 1, "at_risk"],
    [2, 2, "watch"],
    [2, 3, "watch"],
    [1, 0, "watch"],
    [1, 5, "watch"],
    [0, 1, "happy"],
    [0, 4, "happy"],
    [0, 0, "unknown"],
  ] as const)("%i negative, %i positive → %s", (neg, pos, expected) => expect(h(neg, pos).health).toBe(expected));

  it("always explains itself in plain words", () => {
    expect(h(3, 1).reason).toBe("3 negative items in the last 30 days, against 1 positive.");
    expect(h(1, 0).reason).toBe("1 negative item in the last 30 days.");
    expect(h(0, 2).reason).toBe("2 positive items and nothing negative in the last 30 days.");
    expect(h(0, 0).reason).toMatch(/No classified feedback/);
  });

  it("does not judge generic labels, which describe many people rather than one account", () => {
    for (const name of ["iOS user", "Android user", "iPad user", "Verified buyer", "Anonymous", "Unknown"]) {
      expect(isGenericLabel(name), name).toBe(true);
      expect(h(9, 0, name).health).toBe("unknown");
    }
    for (const name of ["Acme Co", "Brightside Dental", "forum: dev_marta", "Prospect: Orbit Media"])
      expect(isGenericLabel(name), name).toBe(false);
  });
});

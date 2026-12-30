import { describe, expect, it } from "vitest";
import { nextDispatchDate } from "../src/lib/dispatch";

const XMAS = [
  "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28",
  "2026-12-31", "2027-01-01", "2027-01-02",
];

describe("nextDispatchDate (Part 2)", () => {
  it("same day when approved on a weekday morning (winter, GMT)", () => {
    expect(nextDispatchDate(new Date("2027-01-11T09:00:00Z"))).toBe("2027-01-11");
  });
  it("next day when approved in the afternoon", () => {
    expect(nextDispatchDate(new Date("2027-01-11T12:30:00Z"))).toBe("2027-01-12");
  });
  it("Friday afternoon goes out on Monday", () => {
    expect(nextDispatchDate(new Date("2027-01-15T13:00:00Z"))).toBe("2027-01-18");
  });
  it("weekend approvals go out on Monday", () => {
    expect(nextDispatchDate(new Date("2027-01-16T09:00:00Z"))).toBe("2027-01-18");
  });
  it("skips closure dates", () => {
    expect(nextDispatchDate(new Date("2026-12-22T13:00:00Z"), XMAS)).toBe("2026-12-29");
  });
  // Add your own tests below (summer time, exactly 12:00, ...).

  describe("midday cut-off in winter (UK time = UTC)", () => {
    it.each([
      ["midnight", "2027-01-11T00:00:00Z", "2027-01-11"],
      ["11:59", "2027-01-11T11:59:59.999Z", "2027-01-11"],
      ["exactly 12:00", "2027-01-11T12:00:00Z", "2027-01-12"],
    ])("%s", (_, approvedAt, expected) => {
      expect(nextDispatchDate(new Date(approvedAt))).toBe(expected);
    });
  });

  // 1 July 2026 is a Wednesday. In summer, UK time is one hour ahead of UTC.
  describe("midday cut-off in summer (UK time = UTC + 1)", () => {
    it.each([
      ["11:59", "2026-07-01T10:59:00Z", "2026-07-01"],
      ["exactly 12:00", "2026-07-01T11:00:00Z", "2026-07-02"],
      ["00:30, when it is still yesterday in UTC", "2026-07-01T23:30:00Z", "2026-07-02"],
    ])("%s", (_, approvedAt, expected) => {
      expect(nextDispatchDate(new Date(approvedAt))).toBe(expected);
    });
  });

  // In 2026 the clocks go forward on Sunday 29 March and back on Sunday 25 October.
  describe("around the clock changes", () => {
    it.each([
      ["Friday 12:00 before they go forward", "2026-03-27T12:00:00Z", "2026-03-30"],
      ["Monday 11:59 after they go forward", "2026-03-30T10:59:00Z", "2026-03-30"],
      ["Monday 12:00 after they go forward", "2026-03-30T11:00:00Z", "2026-03-31"],
      ["Friday 12:00 before they go back", "2026-10-23T11:00:00Z", "2026-10-26"],
      ["Monday 11:59 after they go back", "2026-10-26T11:59:00Z", "2026-10-26"],
      ["Monday 12:00 after they go back", "2026-10-26T12:00:00Z", "2026-10-27"],
    ])("%s", (_, approvedAt, expected) => {
      expect(nextDispatchDate(new Date(approvedAt))).toBe(expected);
    });
  });

  describe("closures and year end", () => {
    it("moves on when approved in the morning of a closed day", () => {
      expect(nextDispatchDate(new Date("2026-12-24T09:00:00Z"), XMAS)).toBe("2026-12-29");
    });
    it("skips a closed Monday straight after a weekend", () => {
      expect(nextDispatchDate(new Date("2026-08-28T13:00:00Z"), ["2026-08-31"])).toBe("2026-09-01");
    });
    it("crosses into the new year", () => {
      expect(nextDispatchDate(new Date("2026-12-31T13:00:00Z"))).toBe("2027-01-01");
    });
    it("crosses into the new year past a bank holiday and a weekend", () => {
      expect(nextDispatchDate(new Date("2026-12-30T13:00:00Z"), XMAS)).toBe("2027-01-04");
    });
  });
});

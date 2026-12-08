import { describe, expect, it } from "vitest";
import { holdTriggers, parseTimes, prnEligibility, slotState, slotsForDay, currentShiftWindow, atTime } from "@/lib/schedule";
import { careLevelFor, planFromScores } from "@/lib/assessment";

const H = 3600000;

describe("parseTimes", () => {
  it("sorts, pads and drops junk", () => {
    expect(parseTimes("20:00, 8:00,junk, 13:30")).toEqual(["08:00", "13:30", "20:00"]);
  });
});

describe("slotState", () => {
  const now = new Date("2026-03-10T09:00:00");
  it("is UPCOMING more than 60 min before", () => expect(slotState(new Date("2026-03-10T10:01:00"), undefined, "ACTIVE", now)).toBe("UPCOMING"));
  it("is DUE inside the window", () => {
    expect(slotState(new Date("2026-03-10T10:00:00"), undefined, "ACTIVE", now)).toBe("DUE");
    expect(slotState(new Date("2026-03-10T08:00:00"), undefined, "ACTIVE", now)).toBe("DUE");
  });
  it("is LATE after the window", () => expect(slotState(new Date("2026-03-10T07:59:00"), undefined, "ACTIVE", now)).toBe("LATE"));
  it("shows the documented status when there is one", () => expect(slotState(new Date("2026-03-10T07:00:00"), { status: "REFUSED" }, "ACTIVE", now)).toBe("REFUSED"));
  it("shows ON_HOLD for held orders", () => expect(slotState(new Date("2026-03-10T09:00:00"), undefined, "ON_HOLD", now)).toBe("ON_HOLD"));
});

describe("slotsForDay", () => {
  const order = { type: "SCHEDULED", times: "08:00,20:00", startDate: new Date("2026-03-10T12:00:00"), endDate: new Date("2026-03-12T10:00:00"), status: "ACTIVE" };
  it("includes the start day's times", () => expect(slotsForDay(order, new Date("2026-03-10T00:00:00")).length).toBe(2));
  it("stops after the end date", () => expect(slotsForDay(order, new Date("2026-03-12T00:00:00")).map((d) => d.getHours())).toEqual([8]));
  it("is empty for PRN", () => expect(slotsForDay({ ...order, type: "PRN" }, new Date("2026-03-11T00:00:00"))).toEqual([]));
});

describe("prnEligibility", () => {
  const now = new Date("2026-03-10T12:00:00");
  it("allows the first dose", () => expect(prnEligibility({ prnMinHours: 6, prnMaxPerDay: 3 }, [], now).ok).toBe(true));
  it("blocks inside the minimum interval", () => {
    const r = prnEligibility({ prnMinHours: 6, prnMaxPerDay: null }, [new Date(now.getTime() - 5 * H)], now);
    expect(r.ok).toBe(false);
    expect(r.nextAt?.getTime()).toBe(now.getTime() + H);
  });
  it("blocks at the 24h max", () => {
    const given = [1, 8, 15].map((h) => new Date(now.getTime() - h * H));
    expect(prnEligibility({ prnMinHours: null, prnMaxPerDay: 3 }, given, now).ok).toBe(false);
  });
  it("ignores doses older than 24h for the max", () => {
    const given = [1, 8, 25].map((h) => new Date(now.getTime() - h * H));
    expect(prnEligibility({ prnMinHours: null, prnMaxPerDay: 3 }, given, now).ok).toBe(true);
  });
});

describe("holdTriggers", () => {
  const o = { holdPulseBelow: 60, holdSbpBelow: 100, holdBgBelow: 70 };
  it("trips on low values", () => expect(holdTriggers(o, { pulse: 55, bpSys: 95, bg: 65 })).toHaveLength(3));
  it("does not trip at the threshold", () => expect(holdTriggers(o, { pulse: 60, bpSys: 100, bg: 70 })).toHaveLength(0));
});

describe("currentShiftWindow", () => {
  it("puts 2 AM in the previous day's night shift", () => {
    const w = currentShiftWindow(new Date("2026-03-10T02:00:00"));
    expect(w.shift).toBe("night");
    expect(w.shiftDate.getDate()).toBe(9);
  });
  it("day shift at 9 AM", () => expect(currentShiftWindow(atTime(new Date("2026-03-10T00:00:00"), "09:00")).shift).toBe("day"));
});

describe("assessment", () => {
  it("maps scores to care levels", () => {
    expect(careLevelFor(0)).toBe(1);
    expect(careLevelFor(13)).toBe(3);
    expect(careLevelFor(36)).toBe(5);
  });
  it("builds plan lines only for domains above 0", () => {
    const plan = planFromScores({ BATHING: 2, DRESSING: 0, FALL_RISK: 3 });
    expect(plan.map((p) => p.domain)).toEqual(["BATHING", "FALL_RISK"]);
  });
});

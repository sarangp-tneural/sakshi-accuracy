import { describe, expect, it } from "vitest";
import { batchProgress, boxAt, candidateColor, hitCandidate, nextToReview, personNote, pollNeeded, reviewList, statsLine } from "./person";

const track = [[1.0, 0.1, 0.1, 0.2, 0.3], [2.0, 0.3, 0.1, 0.4, 0.3], [3.0, 0.3, 0.5, 0.4, 0.7]];

describe("boxAt", () => {
  it("interpolates between the two nearest boxes", () => {
    const b = boxAt(track, 1.5)!;
    expect(b[0]).toBeCloseTo(0.2); expect(b[1]).toBeCloseTo(0.1); expect(b[2]).toBeCloseTo(0.3); expect(b[3]).toBeCloseTo(0.3);
    expect(boxAt(track, 2.5)![1]).toBeCloseTo(0.3);
  });
  it("is exact on a recorded time and holds the edge box for a moment beyond it", () => {
    expect(boxAt(track, 2.0)).toEqual([0.3, 0.1, 0.4, 0.3]);
    expect(boxAt(track, 0.9)).toEqual([0.1, 0.1, 0.2, 0.3]);
    expect(boxAt(track, 3.2)).toEqual([0.3, 0.5, 0.4, 0.7]);
  });
  it("is null well outside the track or for an empty one", () => {
    expect(boxAt(track, 0.5)).toBeNull();
    expect(boxAt(track, 3.5)).toBeNull();
    expect(boxAt([], 1)).toBeNull();
    expect(boxAt([[1, 0, 0, 1, 1]], 1)).toEqual([0, 0, 1, 1]);
  });
});

describe("hitCandidate", () => {
  const c = [{ rank: 1, box: [0.1, 0.1, 0.5, 0.9] }, { rank: 2, box: [0.3, 0.3, 0.4, 0.5] }, { rank: 3, box: [0.7, 0.1, 0.9, 0.9] }];
  it("finds the box under the click", () => {
    expect(hitCandidate(c, 0.15, 0.2)).toBe(1);
    expect(hitCandidate(c, 0.8, 0.5)).toBe(3);
  });
  it("prefers the smaller box when they overlap (the person in front)", () => {
    expect(hitCandidate(c, 0.35, 0.4)).toBe(2);
  });
  it("is null when the click is on nobody", () => {
    expect(hitCandidate(c, 0.6, 0.5)).toBeNull();
    expect(hitCandidate([], 0.5, 0.5)).toBeNull();
  });
});

describe("review and polling", () => {
  const marks = [{ id: 5, time_s: 30 }, { id: 2, time_s: 10 }, { id: 9, time_s: 20 }];
  it("lists marks needing a choice in video order", () => {
    expect(reviewList(marks, [5, 2])).toEqual([2, 5]);
    expect(reviewList(marks, [])).toEqual([]);
    expect(reviewList(marks, [77])).toEqual([]);
  });
  it("steps to the next one and wraps", () => {
    expect(nextToReview([2, 5], null)).toBe(2);
    expect(nextToReview([2, 5], 2)).toBe(5);
    expect(nextToReview([2, 5], 5)).toBe(2);
    expect(nextToReview([2, 5], 99)).toBe(2);
    expect(nextToReview([], 1)).toBeNull();
  });
  it("polls while something runs or a mark was just made, not otherwise", () => {
    expect(pollNeeded([3], null, 1000)).toBe(true);
    expect(pollNeeded([], 1000, 20_000)).toBe(true);
    expect(pollNeeded([], 1000, 40_000)).toBe(false);
    expect(pollNeeded([], null, 40_000)).toBe(false);
  });
  it("colours by rank and says what is going on", () => {
    expect(candidateColor(1)).not.toBe(candidateColor(2));
    expect(candidateColor(5)).toBe(candidateColor(1));
    expect(personNote("none", true, 0)).toMatch(/nobody/i);
    expect(personNote("none", null, 0)).toMatch(/not looked/i);
    expect(personNote("needs_choice", false, 2)).toMatch(/click/i);
    expect(personNote("chosen", true, 2)).toBe("");
  });
});

describe("stats and batches", () => {
  it("says how often the first pick was right", () => {
    expect(statsLine({ total: 0, auto: 0, confirmed: 0, corrected: 0, first_pick_right: null })).toBeNull();
    const t = statsLine({ total: 10, auto: 5, confirmed: 3, corrected: 2, first_pick_right: 0.8 })!;
    expect(t).toContain("8 of 10"); expect(t).toContain("80%"); expect(t).toContain("5 saved by itself"); expect(t).toContain("2 corrected");
  });
  it("follows a batch from the marks still being looked at", () => {
    expect(batchProgress(40, 40)).toEqual({ done: 0, total: 40, finished: false });
    expect(batchProgress(40, 12)).toEqual({ done: 28, total: 40, finished: false });
    expect(batchProgress(40, 0)).toEqual({ done: 40, total: 40, finished: true });
    expect(batchProgress(5, 9).done).toBe(0); // marks made meanwhile never push it below zero
  });
});


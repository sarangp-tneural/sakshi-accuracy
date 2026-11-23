import { describe, expect, it } from "vitest";
import { parseMarkingsFile } from "./markingsFile";

describe("parseMarkingsFile", () => {
  it("accepts an export and lists the distinct markings", () => {
    const r = parseMarkingsFile(JSON.stringify({ version: 1, marks: [{ time_s: 1, label: "A" }, { time_s: 2, label: "A " }, { time_s: 3, label: "B" }] }));
    expect(r).toMatchObject({ ok: true, marks: 3, labels: ["A", "B"] });
  });
  it("rejects bad input with a message", () => {
    for (const t of ["nope", "null", "{}", JSON.stringify({ version: 2, marks: [] }), JSON.stringify({ version: 1 }),
      JSON.stringify({ version: 1, marks: [{ time_s: -1, label: "A" }] }), JSON.stringify({ version: 1, marks: [{ time_s: 1, label: " " }] })]) {
      const r = parseMarkingsFile(t);
      expect(r.ok).toBe(false);
    }
  });
});

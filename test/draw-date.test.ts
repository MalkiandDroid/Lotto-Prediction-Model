import assert from "node:assert/strict";
import test from "node:test";
import { formatDrawDate } from "../client/src/lib/draw-date";

test("draw dates retain their calendar day in Puerto Rico, New York and other timezones", () => {
  const previous = process.env.TZ;
  try {
    for (const timezone of ["America/Puerto_Rico", "America/New_York", "America/Los_Angeles", "UTC", "Pacific/Kiritimati"]) {
      process.env.TZ = timezone;
      assert.equal(formatDrawDate("2026-11-18", "en-US"), "11/18/2026", timezone);
      assert.equal(formatDrawDate("2026-11-18T00:00:00.000Z", "en-US"), "11/18/2026", timezone);
      assert.equal(formatDrawDate("2026-01-01", "en-US"), "1/1/2026", timezone);
      assert.equal(formatDrawDate("2026-03-08", "en-US"), "3/8/2026", timezone);
      assert.equal(formatDrawDate("2026-11-01", "en-US"), "11/1/2026", timezone);
      assert.equal(formatDrawDate("2024-02-29", "en-US"), "2/29/2024", timezone);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("full date labels and locale formatting preserve the official draw date", () => {
  assert.equal(formatDrawDate("2026-11-18", "en-US", { dateStyle: "full" }), "Wednesday, November 18, 2026");
  assert.equal(formatDrawDate("2026-11-18", "en-GB"), "18/11/2026");
});

test("invalid and missing date labels are not silently moved to another day", () => {
  for (const value of ["", "not-a-date", "2026-02-30", "2026-13-01", "11/18/2026"]) {
    assert.equal(formatDrawDate(value, "en-US"), value);
  }
});

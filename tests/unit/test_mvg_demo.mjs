import assert from "node:assert/strict";
import test from "node:test";
import { submitMvgVote } from "../../lib/mvgDemo.ts";
import { getMvgScheduleError, MVG_2027_SCHEDULE } from "../../lib/mvgSchedule.ts";

test("demo voting never invokes the production vote action", async () => {
  let calls = 0;
  const result = await submitMvgVote(true, async () => {
    calls += 1;
    return { ok: true };
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(calls, 0);
});

test("normal voting invokes the production action and preserves its result", async () => {
  let calls = 0;
  const result = await submitMvgVote(false, async () => {
    calls += 1;
    return { ok: false, message: "rejected" };
  });
  assert.deepEqual(result, { ok: false, message: "rejected" });
  assert.equal(calls, 1);
});

test("the 2027 voting window remains unchanged", () => {
  assert.ok(getMvgScheduleError(MVG_2027_SCHEDULE, new Date("2026-11-30T14:59:59.999Z")));
  assert.equal(getMvgScheduleError(MVG_2027_SCHEDULE, new Date("2026-11-30T15:00:00.000Z")), null);
  assert.equal(getMvgScheduleError(MVG_2027_SCHEDULE, new Date("2027-11-30T14:59:59.999Z")), null);
  assert.ok(getMvgScheduleError(MVG_2027_SCHEDULE, new Date("2027-11-30T15:00:00.000Z")));
});

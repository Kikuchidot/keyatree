import test from "node:test";
import assert from "node:assert/strict";
import {
  getVoteCountsByPeriod, getVotesForEmployee, listMvgRemovalRequests, listSentMvgVotes,
  removeOrRequestMvgVote, reviewMvgRemoval,
} from "../../lib/mvgStore.ts";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const hour = 60 * 60 * 1000;
const sender = { id: "sender-account", name: "申請者" };
const admin = { id: "admin-account", name: "審査者" };

function storageFixture(context, rows) {
  const originals = new Map(rows.map(({ id, age, owner = "sender", legacy = false }) => {
    const timestamp = new Date(NOW - age).toISOString();
    return [id, { timestamp, value: {
      id, period: "2027", fromEmployeeId: owner, fromEmployeeName: sender.name, toEmployeeId: "receiver",
      toEmployeeName: "受信者", message: id, votedAt: "2026-12-07", ...(legacy ? {} : { submittedAt: timestamp }),
    } }];
  }));
  const audit = new Map();
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-key";
  context.after(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  });
  context.mock.timers.enable({ apis: ["Date"], now: NOW });
  context.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    if (url.pathname === "/storage/v1/object/list/mvg-votes") {
      const { prefix } = JSON.parse(options.body);
      return Response.json(prefix === "votes"
        ? [...originals].map(([id, { timestamp }]) => ({ name: `${id}.json`, created_at: timestamp }))
        : [...audit.keys()].map((name) => ({ name })));
    }
    const name = decodeURIComponent(url.pathname.split("/").at(-1));
    if (options.method === "POST") {
      assert.match(url.pathname, /\/vote-removals\//);
      assert.equal(new Headers(options.headers).get("x-upsert"), "false");
      if (audit.has(name)) return Response.json({ statusCode: "409", error: "Duplicate", message: "Already exists" }, { status: 409 });
      audit.set(name, JSON.parse(options.body));
      return Response.json({ Key: `mvg-votes/vote-removals/${name}` });
    }
    if (url.pathname.includes("/vote-removals/")) return Response.json(audit.get(name));
    return Response.json(originals.get(name.replace(/\.json$/, "")).value);
  });
  return { originals, audit };
}

test("the owner can remove only the three newest sends within 24 hours, even after one is removed", async (context) => {
  const { audit } = storageFixture(context, [
    { id: "latest", age: hour }, { id: "second", age: hour * 2 }, { id: "third", age: hour * 3 },
    { id: "fourth", age: hour * 4 }, { id: "other", age: hour / 2, owner: "other" },
  ]);
  assert.deepEqual((await listSentMvgVotes("sender")).filter(({ canRemoveNow }) => canRemoveNow).map(({ id }) => id), ["latest", "second", "third"]);
  assert.equal((await removeOrRequestMvgVote("sender", sender, "other", "remove", "")).status, 403);
  assert.equal((await removeOrRequestMvgVote("sender", sender, "latest", "request", "")).status, 409);
  assert.equal((await removeOrRequestMvgVote("sender", sender, "latest", "remove", "")).status, "removed");
  assert.equal(audit.get("latest.removal.json").actor.id, sender.id);
  assert.equal((await removeOrRequestMvgVote("sender", sender, "fourth", "remove", "")).status, 409);
  assert.equal((await getVotesForEmployee("receiver")).some(({ id }) => id === "latest"), false);
  assert.equal((await getVoteCountsByPeriod("2027"))[0].count, 4);
});

test("24-hour boundary uses storage creation time for legacy votes; review is audited and immutable", async (context) => {
  const { originals, audit } = storageFixture(context, [
    { id: "boundary", age: hour * 24, legacy: true }, { id: "expired", age: hour * 24 + 1, legacy: true },
    { id: "older", age: hour * 48 },
  ]);
  assert.deepEqual((await listSentMvgVotes("sender")).map(({ canRemoveNow }) => canRemoveNow), [true, false, false]);
  assert.equal((await removeOrRequestMvgVote("sender", sender, "expired", "remove", "")).status, 409);
  assert.equal((await removeOrRequestMvgVote("sender", sender, "expired", "request", "誤送信")).status, "pending");
  assert.equal((await removeOrRequestMvgVote("sender", sender, "older", "request", "")).status, "pending");
  assert.equal((await getVotesForEmployee("receiver")).length, 3);
  assert.equal((await listMvgRemovalRequests()).find(({ voteId }) => voteId === "expired").reason, "誤送信");
  assert.equal((await reviewMvgRemoval(admin, "older", "reject")).status, "rejected");
  const attempts = await Promise.all([reviewMvgRemoval(admin, "expired", "approve"), reviewMvgRemoval(admin, "expired", "reject")]);
  assert.equal(attempts.filter(({ ok }) => ok).length, 1);
  assert.equal(attempts.filter(({ status }) => status === 409).length, 1);
  const status = attempts.find(({ ok }) => ok).status;
  assert.equal((await listSentMvgVotes("sender")).find(({ id }) => id === "expired").status, status);
  assert.equal((await getVotesForEmployee("receiver")).length, status === "approved" ? 2 : 3);
  assert.equal(audit.get("expired.decision.json").actor.id, admin.id);
  assert.equal(audit.get("expired.decision.json").at, new Date(NOW).toISOString());
  assert.equal(originals.size, 3);
});

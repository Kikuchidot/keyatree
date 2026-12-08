import test from "node:test";
import assert from "node:assert/strict";
import { getVotesForEmployee } from "../../lib/mvgStore.ts";

function vote(id, toEmployeeId, votedAt, period) {
  return { id, toEmployeeId, votedAt, period, fromEmployeeName: "テスト投票者", message: "ありがとう" };
}

test("received votes include every storage page and year, newest first, for the recipient only", async (context) => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-key";
  context.after(() => {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  });
  const files = new Map([
    ...Array.from({ length: 98 }, (_, index) => {
      const id = `other-${index}`;
      return [`${id}.json`, vote(id, "other", "2027-01-04", "2027")];
    }),
    ["old.json", vote("old", "owner", "2026-11-01", "2026")],
    ["earlier.json", vote("earlier", "owner", "2027-01-02T00:30:00+09:00", "2027")],
    ["newest.json", vote("newest", "owner", "2027-01-01T23:45:00Z", "2027")],
  ]);
  const offsets = [];
  context.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    if (url.pathname === "/storage/v1/object/list/mvg-votes" && JSON.parse(options.body).prefix === "vote-removals") return Response.json([]);

    if (url.pathname === "/storage/v1/object/list/mvg-votes") {
      const { offset, limit } = JSON.parse(options.body);
      offsets.push(offset);
      return Response.json([...files.keys()].slice(offset, offset + limit).map((name) => ({ name })));
    }
    assert.match(url.pathname, /^\/storage\/v1\/object\/mvg-votes\/votes\//);
    return Response.json(files.get(url.pathname.split("/").at(-1)));
  });
  assert.deepEqual((await getVotesForEmployee("owner")).map(({ id }) => id), ["newest", "earlier", "old"]);
  assert.deepEqual(offsets, [0, 100]);
});

import assert from "node:assert/strict";
import test from "node:test";
import { createSignedSessionToken, verifySignedSessionToken } from "../../lib/sessionToken.ts";

const session = {
  id: "acc_test",
  employeeId: "s_test",
  name: "テスト",
  email: "test@example.invalid",
  permissionId: "admin",
  permissionName: "管理者",
};

test("signed session tokens preserve authenticated identity", async () => {
  process.env.SESSION_SECRET = "unit-test-signing-key";
  const token = await createSignedSessionToken(session);
  assert.ok(token);
  const verified = await verifySignedSessionToken(token);
  assert.equal(verified?.id, session.id);
  assert.equal(verified?.employeeId, session.employeeId);
  assert.equal(verified?.permissionId, session.permissionId);
});

test("unsigned JSON and missing tokens are rejected", async () => {
  process.env.SESSION_SECRET = "unit-test-signing-key";
  assert.equal(await verifySignedSessionToken(JSON.stringify(session)), null);
  assert.equal(await verifySignedSessionToken(encodeURIComponent(JSON.stringify(session))), null);
  assert.equal(await verifySignedSessionToken(undefined), null);
});

test("payload and signature tampering are rejected", async () => {
  process.env.SESSION_SECRET = "unit-test-signing-key";
  const token = await createSignedSessionToken(session);
  assert.ok(token);
  const [payload, signature] = token.split(".");
  assert.equal(await verifySignedSessionToken(`${payload}x.${signature}`), null);
  assert.equal(await verifySignedSessionToken(`${payload}.${signature.slice(0, -1)}x`), null);
});

test("expired signed tokens are rejected", async () => {
  process.env.SESSION_SECRET = "unit-test-signing-key";
  const now = Date.now;
  Date.now = () => 1_000_000;
  try {
    const token = await createSignedSessionToken(session);
    assert.ok(token);
    Date.now = () => 1_000_000 + 8 * 60 * 60 * 1000 + 1;
    assert.equal(await verifySignedSessionToken(token), null);
  } finally {
    Date.now = now;
  }
});

test("signed sessions support an unlinked account without granting an employee identity", async () => {
  process.env.SESSION_SECRET = "unit-test-signing-key";
  const token = await createSignedSessionToken({
    id: "acc_unlinked",
    name: "未紐付け管理者",
    email: "unlinked@example.invalid",
    employeeId: "",
    permissionId: "admin",
  });
  assert.ok(token);
  const verified = await verifySignedSessionToken(token);
  assert.equal(verified?.id, "acc_unlinked");
  assert.equal(verified?.employeeId, "");
});

test("production authentication fails closed without a signing key", async () => {
  const env = { ...process.env };
  delete process.env.SESSION_SECRET;
  delete process.env.EVALUATION_SESSION_SECRET;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NODE_ENV = "production";
  try {
    assert.equal(await createSignedSessionToken(session), null);
    assert.equal(await verifySignedSessionToken("payload.signature"), null);
  } finally {
    process.env = env;
  }
});

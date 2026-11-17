export type SignedSession = {
  id: string;
  name: string;
  email: string;
  permissionId?: string;
  permissionName?: string;
  employeeId?: string;
  expires: number;
};

const developmentState = globalThis as typeof globalThis & { keyatreeSessionSecret?: string };

function secret(): string | undefined {
  const configured = process.env.SESSION_SECRET || process.env.EVALUATION_SESSION_SECRET;
  if (configured) return configured;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.NODE_ENV === "production") return undefined;
  developmentState.keyatreeSessionSecret ??= crypto.randomUUID() + crypto.randomUUID();
  return developmentState.keyatreeSessionSecret;
}

function encode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function key(): Promise<CryptoKey | null> {
  const value = secret();
  if (!value) return null;
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(value),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSignedSessionToken(
  session: Omit<SignedSession, "expires">,
): Promise<string | null> {
  const signingKey = await key();
  if (!signingKey) return null;
  const payload = encode(new TextEncoder().encode(JSON.stringify({
    ...session,
    expires: Date.now() + 8 * 60 * 60 * 1000,
  })));
  const signature = await crypto.subtle.sign("HMAC", signingKey, new TextEncoder().encode(payload));
  return `${payload}.${encode(new Uint8Array(signature))}`;
}

export async function verifySignedSessionToken(token: string | undefined): Promise<SignedSession | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const signingKey = await key();
  if (!signingKey) return null;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      signingKey,
      decode(parts[1]),
      new TextEncoder().encode(parts[0]),
    );
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(decode(parts[0]))) as SignedSession;
    if (typeof session.id !== "string" || !session.id ||
        (session.employeeId !== undefined && typeof session.employeeId !== "string") ||
        typeof session.name !== "string" || !session.name ||
        typeof session.email !== "string" || !session.email ||
        !Number.isFinite(session.expires) || session.expires <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

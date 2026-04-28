export type SessionPayload = {
  u: string; // username
  r: "admin" | "user";
  exp: number; // epoch seconds
};

function b64urlEncodeBytes(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  const b64 = btoa(s);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecodeToBytes(b64url: string) {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSha256(secret: string, msg: Uint8Array) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, msg);
  return new Uint8Array(sig);
}

export async function signSession(payload: SessionPayload, secret: string) {
  const json = JSON.stringify(payload);
  const body = b64urlEncodeBytes(new TextEncoder().encode(json));
  const sigBytes = await hmacSha256(secret, new TextEncoder().encode(body));
  const sig = b64urlEncodeBytes(sigBytes);
  return `${body}.${sig}`;
}

export async function verifySession(token: string, secret: string): Promise<SessionPayload | null> {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = await hmacSha256(secret, new TextEncoder().encode(body));
  const provided = b64urlDecodeToBytes(sig);
  if (provided.length !== expected.length) return null;
  // constant-time-ish compare
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ provided[i];
  if (diff !== 0) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(b64urlDecodeToBytes(body))) as SessionPayload;
  } catch {
    return null;
  }
  if (!payload?.u || !payload?.r || !payload?.exp) return null;
  if (typeof payload.exp !== "number") return null;
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp < now) return null;
  if (payload.r !== "admin" && payload.r !== "user") return null;
  return payload;
}


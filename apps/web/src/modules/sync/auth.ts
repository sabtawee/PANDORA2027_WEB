import "server-only";
import { SYNC_SIGNATURE_HEADER, SYNC_TIMESTAMP_HEADER, verifySyncSignature } from "@pandora/shared/crypto";

export function clientIp(req: Request): string | null {
  const h = req.headers;
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
}

/**
 * Checks that a request really comes from the sync agent: HMAC signature
 * (SYNC_SECRET) and, when SYNC_IP_ALLOWLIST is set, the caller's IP.
 * Returns null when OK, or an error Response to send back.
 */
export function verifyAgentRequest(req: Request, body: string): Response | null {
  const secret = process.env.SYNC_SECRET;
  // Fail closed: without a secret the sync API is off.
  if (!secret || secret.length < 32) return Response.json({ error: "sync disabled" }, { status: 503 });

  const allow = (process.env.SYNC_IP_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allow.length) {
    const ip = clientIp(req);
    if (!ip || !allow.includes(ip)) return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const ok = verifySyncSignature(
    secret,
    req.headers.get(SYNC_TIMESTAMP_HEADER),
    req.headers.get(SYNC_SIGNATURE_HEADER),
    req.method,
    url.pathname + url.search,
    body,
  );
  return ok ? null : Response.json({ error: "bad signature" }, { status: 401 });
}

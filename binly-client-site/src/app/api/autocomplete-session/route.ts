import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ensureMongo } from "@/lib/mongo";

const BROWSER_SESSIONS_URL = "https://autocomplete.dev/v1/browser-sessions";
const UPSTREAM_TIMEOUT_MS = 5000;
const MAX_SESSION_SECONDS = 900;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function cleanOrigin(value: string | undefined): string | null {
  const trimmed = value?.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.origin === trimmed ? trimmed : null;
  } catch {
    return null;
  }
}

function websiteOrigin(): string | null {
  const configured = cleanOrigin(process.env.AUTOCOMPLETE_WEBSITE_ORIGIN);
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return null;
  return cleanOrigin(process.env.BETTER_AUTH_URL) || "http://localhost:3000";
}

export async function POST(request: Request) {
  const requestHeaders = await headers();
  await ensureMongo();
  const session = await auth.api.getSession({ headers: requestHeaders });
  const user = session?.user as { id?: string; active?: boolean | null } | undefined;
  if (!user?.id || user.active === false) {
    return json({ error: "unauthorized" }, 401);
  }

  const origin = websiteOrigin();
  if (!origin || request.headers.get("origin") !== origin) {
    return json({ error: "forbidden" }, 403);
  }

  const apiKey = process.env.AUTOCOMPLETE_API_KEY;
  if (!apiKey) {
    return json({ error: "not_configured" }, 503);
  }

  const userId = createHash("sha256").update(user.id, "utf8").digest("hex");
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let upstream: Response;
  try {
    upstream = await fetch(BROWSER_SESSIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ user_id: userId, origin }),
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
  } catch {
    return json({ error: "autocomplete_unavailable" }, 502);
  } finally {
    clearTimeout(timer);
  }

  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => {});
    return json({ error: "autocomplete_unavailable" }, 502);
  }

  const payload = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
  const token = payload?.token;
  const expiresAt = payload?.expires_at;
  const expiresIn = payload?.expires_in;
  if (
    typeof token !== "string" ||
    !token ||
    token.length > 16384 ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt) ||
    typeof expiresIn !== "number" ||
    !Number.isFinite(expiresIn) ||
    expiresIn < 0 ||
    expiresIn > MAX_SESSION_SECONDS
  ) {
    return json({ error: "autocomplete_unavailable" }, 502);
  }

  const transitSeconds = (Date.now() - startedAt) / 1000;
  const remainingSeconds = expiresIn - transitSeconds;
  if (remainingSeconds <= 0) {
    return json({ error: "autocomplete_unavailable" }, 502);
  }

  return json({ token, expires_at: expiresAt, expires_in: remainingSeconds });
}
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { ensureMongo, getMongoDb } from "@/lib/mongo";

const SETUP_LOCK_ID = "initial-admin-setup";
const SETUP_LOCK_TTL_MS = 60_000;

export async function GET() {
  try {
    await ensureMongo();
    const existingAdmin = await getMongoDb().collection("user").findOne({ role: "admin" });
    return NextResponse.json({ configured: Boolean(existingAdmin) });
  } catch (err: unknown) {
    console.error("Admin setup status failed:", err);
    return NextResponse.json({ error: "Setup status unavailable" }, { status: 500 });
  }
}

// One-time secure initial setup: creates the first Admin account only when none exists.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";

  if (name.length < 2 || name.length > 100) {
    return NextResponse.json({ error: "Full name must be between 2 and 100 characters" }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "Password must be between 8 and 128 characters" }, { status: 400 });
  }
  if (phone && !/^[+\d][\d\s-]{6,}$/.test(phone)) {
    return NextResponse.json({ error: "Enter a valid phone number" }, { status: 400 });
  }

  try {
    await ensureMongo();
    const db = getMongoDb();
    const locks = db.collection<{ _id: string; owner: string; expiresAt: Date }>("_locks");
    const owner = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SETUP_LOCK_TTL_MS);

    // Acquire a short-lived lock so two simultaneous setup requests cannot both create an Admin.
    let locked = false;
    try {
      await locks.insertOne({ _id: SETUP_LOCK_ID, owner, expiresAt });
      locked = true;
    } catch (err: unknown) {
      if ((err as { code?: number })?.code !== 11000) throw err;
      const takeover = await locks.findOneAndUpdate(
        { _id: SETUP_LOCK_ID, expiresAt: { $lte: now } },
        { $set: { owner, expiresAt } },
        { returnDocument: "after" }
      );
      locked = Boolean(takeover);
    }
    if (!locked) {
      return NextResponse.json(
        { error: "Admin setup is already in progress. Please try again in a moment." },
        { status: 409 }
      );
    }

    try {
      const existingAdmin = await db.collection("user").findOne({ role: "admin" });
      if (existingAdmin) {
        return NextResponse.json(
          { error: "Admin setup is already complete. Please log in instead." },
          { status: 403 }
        );
      }

      let result;
      try {
        result = await auth.api.signUpEmail({
          body: { name, email, password, phone },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Setup failed";
        return NextResponse.json({ error: message || "Setup failed" }, { status: 400 });
      }

      let promoted = false;
      try {
        const updated = await db.collection("user").updateOne(
          { _id: new ObjectId(result.user.id) },
          { $set: { role: "admin", phone, active: true } }
        );
        if (updated.matchedCount !== 1) throw new Error("Could not finalize admin account");
        promoted = true;
      } finally {
        if (!promoted) {
          const userId = new ObjectId(result.user.id);
          await db.collection("user").deleteOne({ _id: userId }).catch(() => {});
          await db.collection("account").deleteMany({ userId: { $in: [result.user.id, userId] } }).catch(() => {});
          await db.collection("session").deleteMany({ userId: { $in: [result.user.id, userId] } }).catch(() => {});
        }
      }

      return NextResponse.json({ ok: true, email: result.user.email });
    } finally {
      await locks.deleteOne({ _id: SETUP_LOCK_ID, owner }).catch(() => {});
    }
  } catch (err: unknown) {
    console.error("Admin setup failed:", err);
    return NextResponse.json({ error: "Setup failed. Please try again." }, { status: 500 });
  }
}

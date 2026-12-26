import { NextRequest, NextResponse } from "next/server";
import { MongoClient, ObjectId } from "mongodb";
import { auth } from "@/lib/auth";

// One-time secure initial setup: creates the first Admin account only when none exists.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { name, email, password, phone = "" } = body || {};
  if (!name || !email || !password || String(password).length < 8) {
    return NextResponse.json(
      { error: "Name, email and a password of at least 8 characters are required" },
      { status: 400 }
    );
  }
  const client = new MongoClient(process.env.MONGODB_URI!);
  try {
    await client.connect();
    const db = client.db(process.env.DB_NAME || "Binly");
    const existingAdmin = await db.collection("user").findOne({ role: "admin" });
    if (existingAdmin) {
      return NextResponse.json(
        { error: "Admin setup is already complete. Please log in instead." },
        { status: 403 }
      );
    }
    const result = await auth.api.signUpEmail({
      body: { name, email: String(email).toLowerCase(), password, phone },
    });
    await db.collection("user").updateOne(
      { _id: new ObjectId(result.user.id) },
      { $set: { role: "admin", phone, active: true } }
    );
    return NextResponse.json({ ok: true, email: result.user.email });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Setup failed";
    return NextResponse.json({ error: message || "Setup failed" }, { status: 400 });
  } finally {
    await client.close();
  }
}

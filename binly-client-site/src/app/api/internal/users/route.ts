import { NextRequest, NextResponse } from "next/server";
import { MongoClient, ObjectId } from "mongodb";
import { auth } from "@/lib/auth";

// Internal endpoint: only the Binly Express server (shared secret) can create staff accounts.
export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-internal-secret") || "";
  if (!secret || secret !== process.env.INTERNAL_SECRET) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const { name, email, password, phone = "", role = "customer" } = body || {};
  if (!name || !email || !password) {
    return NextResponse.json({ error: "Name, email and password are required" }, { status: 400 });
  }
  if (!["customer", "operator", "admin"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  const client = new MongoClient(process.env.MONGODB_URI!);
  try {
    const result = await auth.api.signUpEmail({
      body: { name, email: String(email).toLowerCase(), password, phone },
    });

    // Ensure the requested role/phone are stored (create hook defaults new users to customer)
    await client.connect();
    const db = client.db(process.env.DB_NAME || "Binly");
    await db.collection("user").updateOne(
      { _id: new ObjectId(result.user.id) },
      { $set: { role, phone, active: true } }
    );
    return NextResponse.json({ id: result.user.id, email: result.user.email, role });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create account";
    return NextResponse.json({ error: message || "Failed to create account" }, { status: 400 });
  } finally {
    await client.close().catch(() => {});
  }
}

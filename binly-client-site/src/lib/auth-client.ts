import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, jwtClient } from "better-auth/client/plugins";
import type { auth } from "./auth";

const baseURL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");

export const authClient = createAuthClient({
  baseURL,
  plugins: [jwtClient(), inferAdditionalFields<typeof auth>()],
});

export const { signIn, signUp, signOut, useSession } = authClient;

export type AppUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: "customer" | "operator" | "admin";
  phone?: string;
  active?: boolean;
};

export async function getBearerToken(): Promise<string | null> {
  try {
    const res = await authClient.token();
    const data = (res as { data?: { token?: string } })?.data;
    return data?.token || null;
  } catch {
    return null;
  }
}

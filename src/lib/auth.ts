import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, hasDb } from "@/db";
import * as schema from "@/db/schema";
import { verifyPin } from "@/lib/pin";

export { hashPin, verifyPin } from "@/lib/pin";

export const SESSION_COOKIE = "supertimku_session";
const SESSION_DAYS = 7;

export type SessionUser = {
  id: number;
  nama: string;
  username: string;
  role: "owner" | "hrd" | "karyawan";
};

export async function createSession(userId: number): Promise<string> {
  if (!db) throw new Error("Database belum terhubung");
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(schema.userSessions).values({ token, userId, expiresAt });
  return token;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  if (!hasDb || !db) return null;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select()
    .from(schema.userSessions)
    .where(eq(schema.userSessions.token, token))
    .limit(1);
  if (rows.length === 0) return null;
  if (rows[0].expiresAt.getTime() < Date.now()) return null;
  const users = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, rows[0].userId))
    .limit(1);
  if (users.length === 0 || users[0].aktif !== 1) return null;
  return {
    id: users[0].id,
    nama: users[0].nama,
    username: users[0].username,
    role: users[0].role as SessionUser["role"],
  };
}

/** Nama yang dicatat di activity_log: nama pengguna yang login, bukan "Ifa" tetap. */
export async function actorName(): Promise<string> {
  const u = await getSessionUser();
  return u ? `${u.nama} (${u.role === "owner" ? "Owner" : u.role === "hrd" ? "HRD" : "Karyawan"})` : "—";
}

export async function requireHrd(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw new Error("Belum login — masuk dulu lewat /login.");
  if (u.role !== "owner" && u.role !== "hrd")
    throw new Error("Peran Anda tidak boleh mengubah data rekrutmen.");
  return u;
}

export async function setSessionCookie(token: string) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function destroySession() {
  if (!db) return;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(schema.userSessions).where(eq(schema.userSessions.token, token));
  }
  await clearSessionCookie();
}

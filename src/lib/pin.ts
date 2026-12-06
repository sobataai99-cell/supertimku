import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);

/**
 * Hash PIN dengan scrypt + salt acak per pengguna (Node crypto bawaan,
 * tanpa dependensi baru). Format: scrypt$<salt hex>$<hash hex>.
 * PIN aslinya tidak pernah disimpan di mana pun.
 * Modul ini sengaja TIDAK mengimpor apa pun dari Next.js supaya bisa
 * dipakai skrip seed (tsx) di luar runtime Next.
 */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = (await scrypt(pin, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  const actual = (await scrypt(pin, salt, 64)) as Buffer;
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

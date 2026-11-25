import "server-only";
import { decrypt, devKey, encrypt, keyFromHex } from "./encryption";
import { env } from "./env";

function key(): Buffer {
  if (env.TOKEN_ENCRYPTION_KEY) return keyFromHex(env.TOKEN_ENCRYPTION_KEY);
  if (env.NODE_ENV === "production") throw new Error("TOKEN_ENCRYPTION_KEY is required in production");
  return devKey();
}

export const encryptToken = (plaintext: string) => encrypt(plaintext, key());
export const decryptToken = (payload: string) => decrypt(payload, key());

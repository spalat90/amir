import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** AES-256-GCM for tokens at rest: "iv.ciphertext.tag", each base64url. Tampering fails decryption. */
export class TokenCipher {
  private readonly key: Buffer;

  constructor(base64Key: string) {
    this.key = Buffer.from(base64Key, "base64");
    if (this.key.length !== 32) throw new Error("TokenCipher needs a 32-byte key");
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return [iv, data, cipher.getAuthTag()].map((b) => b.toString("base64url")).join(".");
  }

  decrypt(sealed: string): string {
    const [iv, data, tag] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
    if (!iv || !data || !tag) throw new Error("Not an encrypted token");
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  }
}

import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { MAX_IMAGE_BYTES, MediaError, MIME_BY_EXT, sniff } from "./storage";

/**
 * Private uploads (top-up slips): stored outside UPLOAD_DIR so /media never
 * serves them. Only admin routes read them back (app/admin/slips/...).
 */
export function privateDir() {
  return path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), "uploads-private"));
}

const FOLDERS = new Set(["slips"]);

/** Returns a key like "slips/<random>.jpg". */
export async function savePrivateImage(file: FormDataEntryValue | null, folder: string): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new MediaError("กรุณาแนบรูป");
  if (!FOLDERS.has(folder)) throw new MediaError("bad folder");
  if (file.size > MAX_IMAGE_BYTES) throw new MediaError("รูปใหญ่เกิน 2 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) throw new MediaError("รองรับเฉพาะ PNG, JPG, WebP, GIF");
  const name = `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}.${type.ext}`;
  await mkdir(path.join(privateDir(), folder), { recursive: true });
  await writeFile(path.join(privateDir(), folder, name), buf, { flag: "wx" });
  return `${folder}/${name}`;
}

export async function readPrivateImage(key: string): Promise<{ body: Buffer; mime: string } | null> {
  if (!/^[a-z]+\/[a-z0-9-]+\.(png|jpg|webp|gif)$/.test(key) || !FOLDERS.has(key.split("/")[0])) return null;
  const root = privateDir();
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) return null;
  try {
    return { body: await readFile(full), mime: MIME_BY_EXT[full.split(".").pop()!] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

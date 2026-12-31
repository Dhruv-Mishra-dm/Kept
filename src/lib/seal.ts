/**
 * Locks what the phone and the computer send each other over Wi-Fi (AES-256-GCM). The key comes from the QR code
 * and is never sent. `about` ties a message to its purpose: an answer only opens for the question it belongs to.
 */
const text = new TextEncoder();
const NONCE = 12;

export const newKey = () => encode(crypto.getRandomValues(new Uint8Array(32)));
export const isKey = (key: string) => /^[\w-]{43}$/.test(key);

const imported = (key: string) => crypto.subtle.importKey("raw", decode(key), "AES-GCM", false, ["encrypt", "decrypt"]);

export async function seal(key: string, about: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(NONCE));
  const locked = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(about) }, await imported(key), text.encode(JSON.stringify(value)));
  const all = new Uint8Array(NONCE + locked.byteLength);
  all.set(iv);
  all.set(new Uint8Array(locked), NONCE);
  return encode(all);
}

/** Throws if the key is wrong or anything was changed on the way. */
export async function open<T>(key: string, about: string, sealed: string): Promise<T> {
  const all = decode(sealed);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, NONCE), additionalData: text.encode(about) }, await imported(key), all.subarray(NONCE));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

/** Base64 in the form that is safe in an address. */
function encode(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
const decode = (s: string) => Uint8Array.from(atob(s.trim().replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

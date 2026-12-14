const HEX = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, '0'));

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => HEX[byte]).join('');

/** A short random token (hex), used for new group ids. */
export function randomToken(length: number): string {
    return toHex(crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2)))).slice(0, length);
}

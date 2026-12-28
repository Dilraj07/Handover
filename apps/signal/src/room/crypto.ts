const WORD_LIST = [
  'amber', 'anchor', 'apple', 'arch', 'arrow', 'aspen', 'badge', 'birch',
  'bridge', 'brook', 'canyon', 'cedar', 'chalk', 'cliff', 'cloud', 'clover',
  'cobalt', 'comet', 'copper', 'coral', 'crane', 'crest', 'daisy', 'delta',
  'drift', 'ember', 'fable', 'field', 'flame', 'flint', 'flora', 'forest',
  'frost', 'garden', 'glade', 'grain', 'grove', 'harbor', 'hazel', 'hearth',
  'hill', 'ivory', 'jade', 'kelp', 'kite', 'lantern', 'larch', 'ledge',
  'linen', 'lotus', 'maple', 'meadow', 'mist', 'moss', 'north', 'oak',
  'olive', 'onyx', 'orchid', 'otter', 'panel', 'pebble', 'pine', 'plume',
  'pond', 'prism', 'quartz', 'raven', 'reed', 'ridge', 'river', 'robin',
  'sage', 'sand', 'scale', 'shell', 'shore', 'slate', 'spark', 'spruce',
  'stone', 'summit', 'swift', 'thistle', 'tide', 'timber', 'trail', 'tulip',
  'vale', 'violet', 'walnut', 'wave', 'willow', 'wind', 'wren', 'yarrow',
] as const;

const textEncoder = new TextEncoder();

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function randomHex(byteLength: number): string {
  const bytes = randomBytes(byteLength);
  let out = '';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function randomBase64Url(byteLength: number): string {
  return toBase64Url(randomBytes(byteLength));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  const bytes = new Uint8Array(digest);
  let out = '';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  if (aBytes.length !== bBytes.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= (aBytes[i] as number) ^ (bBytes[i] as number);
  }
  return diff === 0;
}

export function generatePairingPhrase(): string {
  const buf = new Uint32Array(3);
  crypto.getRandomValues(buf);
  const w0 = WORD_LIST[(buf[0] as number) % WORD_LIST.length] as string;
  const w1 = WORD_LIST[(buf[1] as number) % WORD_LIST.length] as string;
  const w2 = WORD_LIST[(buf[2] as number) % WORD_LIST.length] as string;
  return `${w0}-${w1}-${w2}`;
}

export function roomCookieName(roomId: string): string {
  return `ho_room_${roomId}`;
}

export function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const rawPart of parts) {
    const idx = rawPart.indexOf('=');
    if (idx === -1) continue;
    const key = rawPart.slice(0, idx).trim();
    if (key === name) {
      const value = rawPart.slice(idx + 1).trim();
      return value.length > 0 ? value : null;
    }
  }
  return null;
}

export function buildRoomCookie(input: {
  roomId: string;
  token: string;
  maxAgeSeconds: number;
  secure: boolean;
}): string {
  const attrs = [
    `${roomCookieName(input.roomId)}=${input.token}`,
    `Path=/api/v1/rooms/${input.roomId}`,
    `Max-Age=${Math.max(0, Math.floor(input.maxAgeSeconds))}`,
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (input.secure) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}

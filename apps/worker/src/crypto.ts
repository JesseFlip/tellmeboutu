import { CODE_ALPHABET, CODE_LENGTH } from '@putyouat/shared/api'

const text = new TextEncoder()
const hex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')

export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', text.encode(s)))

export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)))

/**
 * The same key always gives the same token, so a new player whose first
 * response was lost gets their cookie on retry. No token is ever stored.
 */
export const tokenFor = (secret: string, key: string) => keyedHash(secret, `player-token:${key}`)

export async function keyedHash(secret: string, value: string) {
  const k = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', k, text.encode(value)))
}

export function randomCode() {
  let code = ''
  // Bytes past the last full run of the alphabet are thrown away, so every letter is equally likely.
  const limit = 256 - (256 % CODE_ALPHABET.length)
  while (code.length < CODE_LENGTH)
    for (const b of crypto.getRandomValues(new Uint8Array(16)))
      if (b < limit && code.length < CODE_LENGTH) code += CODE_ALPHABET[b % CODE_ALPHABET.length]
  return code
}

/** Unambiguous pairing-code alphabet: no 0/O, 1/I/L (ADR-0023 §1). */
const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const PAIRING_CODE_LENGTH = 8
const CREDENTIAL_BYTES = 32
/** Largest multiple of the alphabet size below 256, so `byte % size` stays uniform. */
const UNBIASED_LIMIT = 256 - (256 % PAIRING_ALPHABET.length)

/** Device credentials and pairing codes are stored only as this sha256 hex digest. */
export function hashDeviceSecret(value: string): string {
	return new Bun.CryptoHasher('sha256').update(value).digest('hex')
}

/** 32 random bytes, base64url without padding (43 characters). */
export function generateDeviceCredential(): string {
	return Buffer.from(crypto.getRandomValues(new Uint8Array(CREDENTIAL_BYTES))).toString('base64url')
}

export function generatePairingCode(): string {
	let code = ''
	while (code.length < PAIRING_CODE_LENGTH) {
		for (const byte of crypto.getRandomValues(new Uint8Array(PAIRING_CODE_LENGTH * 2))) {
			if (byte < UNBIASED_LIMIT && code.length < PAIRING_CODE_LENGTH) {
				code += PAIRING_ALPHABET[byte % PAIRING_ALPHABET.length]
			}
		}
	}
	return code
}

/** What a person types: case and separators (space, hyphen) do not matter. */
export function normalizePairingCode(input: string): string {
	return input.replaceAll(/[\s-]/gu, '').toUpperCase()
}

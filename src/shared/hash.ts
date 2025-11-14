function textEncoder() {
  return new TextEncoder()
}

export async function hashString(value: string) {
  const buffer = textEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function hashDataUrl(dataUrl: string) {
  return hashString(dataUrl)
}

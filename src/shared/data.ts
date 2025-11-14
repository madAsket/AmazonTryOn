export interface InlineImageData {
  mimeType: string
  data: string
}

export function dataUrlToInlineData(dataUrl: string): InlineImageData {
  const [meta = '', data = ''] = dataUrl.split(',')
  const mimeMatch = /data:(.*?);base64/.exec(meta)
  const mimeType = mimeMatch && mimeMatch[1] ? mimeMatch[1] : 'image/png'
  return { mimeType, data }
}

export function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = ''
  const bytes = new Uint8Array(buffer)
  const len = bytes.byteLength
  for (let i = 0; i < len; i += 1) {
    const code = bytes[i] ?? 0
    binary += String.fromCharCode(code)
  }
  return btoa(binary)
}

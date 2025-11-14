export const GEMINI_API_KEY = 'AIzaSyBtSecWbajClj0aw7xyy1LzcMh-ydsykgw'

export const GEMINI_MODEL = 'gemini-2.5-flash-image'
// export const GEMINI_MODEL = 'emini-2.5-flash-image-preview'

export const STORAGE_KEYS = {
  userPhoto: 'userPhoto',
  generationResults: 'generationResults',
} as const

export const FILE_LIMITS = {
  maxBytes: 8 * 1024 * 1024,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
}

export const EXTENSION_NAME = 'TryOn Amazon'

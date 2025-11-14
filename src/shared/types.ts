export interface StoredPhoto {
  dataUrl: string
  mimeType: string
  name: string
  hash: string
  updatedAt: number
}

export interface GenerationCacheEntry {
  key: string
  productUrl: string
  productImageUrl: string
  userPhotoHash: string
  dataUrl: string
  createdAt: number
  prompt: string
  model: string
}

export const MessageType = {
  GenerateImage: 'GENERATE_IMAGE',
} as const

export type MessageTypeValue = (typeof MessageType)[keyof typeof MessageType]

export interface GenerateImagePayload {
  cacheKey: string
  productImageUrl: string
  productUrl: string
  productTitle: string
  userPhoto: StoredPhoto
  forceRegenerate?: boolean
  imageAspectRatio?: string
}

export interface GenerateImageResponse {
  success: boolean
  entry?: GenerationCacheEntry
  cacheHit?: boolean
  error?: string
}

export interface StorageShape {
  userPhoto?: StoredPhoto
  generationResults?: Record<string, GenerationCacheEntry>
  settings?: ExtensionSettings
}
export interface ExtensionSettings {
  apiKey?: string
}

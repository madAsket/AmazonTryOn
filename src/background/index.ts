import { GoogleGenAI } from '@google/genai'
import { GEMINI_MODEL } from '../shared/constants'
import { dataUrlToInlineData, arrayBufferToBase64 } from '../shared/data'
import type {
  GenerateImagePayload,
  GenerationCacheEntry,
  GenerateImageResponse,
} from '../shared/types'
import { MessageType } from '../shared/types'
import { getStorageValue, mergeGenerationResults } from '../shared/storage'

let cachedApiKey: string | null = null
let cachedClient: GoogleGenAI | null = null

async function getApiKey() {
  const settings = (await getStorageValue('settings')) ?? {}
  const key = settings?.apiKey?.trim()
  if (!key) {
    throw new Error('Add your Gemini API key inside the extension popup before generating.')
  }
  return key
}

function ensureClient(apiKey: string) {
  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient
  }
  cachedApiKey = apiKey
  cachedClient = new GoogleGenAI({ apiKey })
  return cachedClient
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== MessageType.GenerateImage) {
    return
  }

  const payload = message.payload as GenerateImagePayload
  handleGeneration(payload)
    .then(({ entry, cacheHit }) => {
      const response: GenerateImageResponse = { success: true, entry, cacheHit }
      sendResponse(response)
    })
    .catch((error: Error) => {
      console.error('Gemini generation failed', error)
      const response: GenerateImageResponse = { success: false, error: error.message }
      sendResponse(response)
    })

  return true
})

async function handleGeneration(payload: GenerateImagePayload) {
  const {
    userPhoto,
    productImageUrl,
    productUrl,
    productTitle,
    cacheKey,
    forceRegenerate,
    imageAspectRatio,
  } = payload

  if (!userPhoto?.dataUrl) {
    throw new Error('User photo is missing. Upload it inside the popup and try again.')
  }

  if (!productImageUrl) {
    throw new Error('Unable to read the active product image on this page.')
  }

  const existing = (await getStorageValue('generationResults')) ?? {}
  if (!forceRegenerate && cacheKey && existing[cacheKey]) {
    return { entry: existing[cacheKey], cacheHit: true }
  }

  const apiKey = await getApiKey()
  const client = ensureClient(apiKey)
  const userImage = dataUrlToInlineData(userPhoto.dataUrl)
  const productImage = await downloadImageAsInline(productImageUrl)
  const prompt = buildPrompt(productTitle)
  const generated = await requestGemini(client, prompt, userImage, productImage, imageAspectRatio)

  const entry: GenerationCacheEntry = {
    key: cacheKey,
    productUrl,
    productImageUrl,
    userPhotoHash: userPhoto.hash,
    dataUrl: `data:${generated.mimeType};base64,${generated.data}`,
    createdAt: Date.now(),
    prompt,
    model: GEMINI_MODEL,
  }

  await mergeGenerationResults(entry)
  return { entry, cacheHit: false }
}

async function downloadImageAsInline(url: string) {
  if (url.startsWith('data:')) {
    const [, data = ''] = url.split(',')
    const match = /^data:(.*?);/i.exec(url)
    return { mimeType: match?.[1] || 'image/png', data }
  }
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('Failed to fetch the Amazon product image')
  }
  const buffer = await response.arrayBuffer()
  const mimeType = response.headers.get('content-type') || 'image/jpeg'
  return { mimeType, data: arrayBufferToBase64(buffer) }
}

async function requestGemini(
  client: GoogleGenAI,
  prompt: string,
  userImage: { mimeType: string; data: string },
  productImage: { mimeType: string; data: string },
  aspectRatio?: string,
) {
  const config: Record<string, unknown> = {
    responseModalities: ['Image'],
    temperature: 0.2,
  }

  if (aspectRatio) {
    config.imageConfig = { aspectRatio }
  }
  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `${prompt}\nUse the first inline image as the person reference and the second inline image as the clothing reference. Replace ONLY the outfit while keeping the same body, pose, lighting and face. Match fabrics, textures and accessories from the product image, and deliver a clean full-body composition.`,
          },
          { inlineData: userImage },
          {
            text: 'Reference garment from the Amazon listing. Mirror these materials, drape, proportions, scale, and print placement one-to-one. Maintain logo sizes and their distances from seams exactly as shown.',
          },
          { inlineData: productImage },
        ],
      },
    ],
    config,
  })

  const rawResponse = response as any
  const parts =
    rawResponse?.parts ??
    rawResponse?.candidates?.find((candidate: any) => Array.isArray(candidate?.content?.parts))
      ?.content?.parts ??
    []

  const inlinePart = parts.find((part: any) => part?.inlineData)?.inlineData

  if (!inlinePart?.data) {
    throw new Error('Gemini response did not return an image')
  }

  return {
    mimeType: inlinePart.mimeType ?? 'image/png',
    data: inlinePart.data as string,
  }
}

function buildPrompt(productTitle: string) {
  const cleanTitle = productTitle?.trim() || 'Amazon outfit'
  return `You are TryOn for Amazon. Create a hyper realistic try-on render using the shopper photo and dress them in: ${cleanTitle}. Preserve face identity, pose, body shape and scene lighting. Ensure clothing seams, buttons, prints, logos, and their relative scale/placement match the Amazon listing pixel-for-pixel.`
}

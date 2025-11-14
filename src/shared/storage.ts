import type { GenerationCacheEntry, StorageShape } from './types'
import { STORAGE_KEYS } from './constants'

const STORAGE_AREA =
  typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null

function ensureFallbackStore() {
  if (typeof window === 'undefined') {
    throw new Error('Chrome storage is not available in this context.')
  }
  return window.localStorage
}

export async function getStorageValue<K extends keyof StorageShape>(
  key: K,
): Promise<StorageShape[K]> {
  if (STORAGE_AREA) {
    const result = await STORAGE_AREA.get(key as string)
    return result[key as string] as StorageShape[K]
  }
  const fallback = ensureFallbackStore()
  const raw = fallback.getItem(key as string)
  return raw ? (JSON.parse(raw) as StorageShape[K]) : undefined
}

export async function setStorageValue<K extends keyof StorageShape>(
  key: K,
  value: StorageShape[K],
) {
  if (STORAGE_AREA) {
    await STORAGE_AREA.set({ [key]: value })
    return
  }
  const fallback = ensureFallbackStore()
  fallback.setItem(key as string, JSON.stringify(value))
}

export async function removeStorageValue<K extends keyof StorageShape>(key: K) {
  if (STORAGE_AREA) {
    await STORAGE_AREA.remove(key as string)
    return
  }
  const fallback = ensureFallbackStore()
  fallback.removeItem(key as string)
}

export async function mergeGenerationResults(
  entry: GenerationCacheEntry,
): Promise<Record<string, GenerationCacheEntry>> {
  const existing = (await getStorageValue('generationResults')) ?? {}
  const next = { ...existing, [entry.key]: entry }
  await setStorageValue('generationResults', next)
  return next
}

export type StorageListener<K extends keyof StorageShape> = (
  newValue: StorageShape[K],
  oldValue: StorageShape[K],
) => void

export function observeStorageKey<K extends keyof StorageShape>(
  key: K,
  listener: StorageListener<K>,
): () => void {
  const handler: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (
    changes,
    areaName,
  ) => {
    if (areaName !== 'local' || !(key in changes)) return
    const change = changes[key]
    if (!change) return
    listener(change.newValue as StorageShape[K], change.oldValue as StorageShape[K])
  }

  if (STORAGE_AREA) {
    chrome.storage.onChanged.addListener(handler)
    return () => chrome.storage.onChanged.removeListener(handler)
  }

  return () => {}
}

export function storageKeys() {
  return STORAGE_KEYS
}

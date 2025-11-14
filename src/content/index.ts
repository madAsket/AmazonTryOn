import type {
  GenerationCacheEntry,
  GenerateImagePayload,
  GenerateImageResponse,
  StoredPhoto,
} from '../shared/types'
import { MessageType } from '../shared/types'
import { getStorageValue, observeStorageKey } from '../shared/storage'
import { normalizeProductImageUrl, extractProductId, isAmazonProductPage } from './utils'

const STYLE_ID = 'tryon-style'
const SELECTORS = [
  '#imgTagWrapperId img',
  '#main-image-container img#landingImage',
  '#main-image-container img',
  '#ppd img.a-dynamic-image',
  '.image.item img',
  '.a-dynamic-image',
]

const ASPECT_RATIOS = [
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '16:9', value: 16 / 9 },
  { label: '9:16', value: 9 / 16 },
  { label: '21:9', value: 21 / 9 },
]

const ICONS = {
  wand: `<?xml version="1.0" encoding="UTF-8"?><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M12 3v3"/><path d="M5.6 5.6l2.1 2.1"/><path d="M3 12h3"/><path d="M5.6 18.4l2.1-2.1"/><path d="M12 18v3"/><path d="M18.4 18.4l-2.1-2.1"/><path d="M18 12h3"/><path d="M18.4 5.6l-2.1 2.1"/><path d="M15 9l-6 6"/><path d="M9 9l6 6"/></svg>`,
  refresh:
    '<?xml version="1.0" encoding="UTF-8"?><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><polyline points="1 4 1 10 7 10"/><polyline points="23 20 23 14 17 14"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10"/><path d="M3.51 15A9 9 0 0 0 18.36 18.36L23 14"/></svg>',
}

class TryOnController {
  private userPhoto: StoredPhoto | null = null
  private imageEl: HTMLImageElement | null = null
  private overlayEl: HTMLDivElement | null = null
  private statusEl: HTMLDivElement | null = null
  private generateButton: HTMLButtonElement | null = null
  private refreshButton: HTMLButtonElement | null = null
  private productImageUrl: string | null = null
  private cacheKey: string | null = null
  private cacheEntry: GenerationCacheEntry | null = null
  private currentView: 'original' | 'generated' = 'original'
  private generating = false
  private originalSource: { src: string; srcset?: string } | null = null
  private domObserver?: MutationObserver
  private imageLoadHandler = () => this.handleImageLoad()
  private statusTimeout?: number

  async init() {
    if (!isAmazonProductPage()) return
    this.ensureStyles()
    await this.bootstrapStorage()
    this.observeDom()
    void this.syncImageTarget()
  }

  private async bootstrapStorage() {
    this.userPhoto = (await getStorageValue('userPhoto')) ?? null
    observeStorageKey('userPhoto', (value) => {
      this.userPhoto = value ?? null
      this.updateButtonState()
      void this.syncCacheEntry()
    })
    observeStorageKey('generationResults', () => {
      void this.syncCacheEntry()
    })
  }

  private observeDom() {
    this.domObserver = new MutationObserver(() => {
      void this.syncImageTarget()
    })
    this.domObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'class'],
    })
  }

  private async syncImageTarget() {
    const nextImage = this.findPrimaryImage()
    if (!nextImage) return

    if (this.imageEl === nextImage) {
      this.ensureOverlayExists()
      return
    }

    this.detachOverlay()
    this.imageEl = nextImage
    this.originalSource = { src: nextImage.src, srcset: nextImage.srcset ?? '' }
    this.imageEl.addEventListener('load', this.imageLoadHandler)
    this.productImageUrl = this.resolveImageSource(nextImage)
    this.currentView = 'original'
    this.ensureOverlayExists()
    await this.syncCacheEntry()
  }

  private findPrimaryImage() {
    for (const selector of SELECTORS) {
      const candidate = document.querySelector<HTMLImageElement>(selector)
      if (candidate && candidate.naturalWidth > 100) {
        return candidate
      }
    }
    return null
  }

  private handleImageLoad() {
    if (!this.imageEl) return
    if (this.imageEl.src.startsWith('data:')) return
    this.originalSource = { src: this.imageEl.src, srcset: this.imageEl.srcset ?? '' }
    this.productImageUrl = this.resolveImageSource(this.imageEl)
    this.currentView = 'original'
    void this.syncCacheEntry()
  }

  private resolveImageSource(image: HTMLImageElement) {
    const hires = image.getAttribute('data-old-hires')
      || image.dataset.oldHires
      || image.dataset.oldHiRes
    const candidate = hires && hires.startsWith('http') ? hires : ''
    const fallback = image.getAttribute('data-a-hires')
    return (
      candidate ||
      fallback ||
      image.currentSrc ||
      image.src ||
      image.getAttribute('data-src') ||
      ''
    )
  }

  private ensureOverlayExists() {
    if (!this.imageEl || this.overlayEl) return
    const host = this.imageEl.parentElement
    if (!host) return

    const computed = window.getComputedStyle(host)
    if (computed.position === 'static') {
      host.style.position = 'relative'
    }

    this.overlayEl = document.createElement('div')
    this.overlayEl.className = 'tryon-overlay'

    const controls = document.createElement('div')
    controls.className = 'tryon-controls'

    this.generateButton = document.createElement('button')
    this.generateButton.className = 'tryon-btn'
    this.generateButton.type = 'button'
    this.generateButton.innerHTML = ICONS.wand
    this.generateButton.title = 'Generate try-on preview'
    this.generateButton.addEventListener('click', () => this.handlePrimaryAction())

    this.refreshButton = document.createElement('button')
    this.refreshButton.className = 'tryon-btn tryon-btn--ghost'
    this.refreshButton.type = 'button'
    this.refreshButton.innerHTML = ICONS.refresh
    this.refreshButton.title = 'Show generated / original'
    this.refreshButton.addEventListener('click', () => this.toggleView())

    controls.appendChild(this.generateButton)
    controls.appendChild(this.refreshButton)

    this.statusEl = document.createElement('div')
    this.statusEl.className = 'tryon-status tryon-hidden'

    this.overlayEl.appendChild(controls)
    this.overlayEl.appendChild(this.statusEl)
    host.appendChild(this.overlayEl)
    this.updateButtonState()
  }

  private detachOverlay() {
    if (this.imageEl) {
      this.imageEl.removeEventListener('load', this.imageLoadHandler)
    }
    if (this.overlayEl?.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl)
    }
    this.overlayEl = null
    this.statusEl = null
    this.generateButton = null
    this.refreshButton = null
    this.cacheEntry = null
    this.cacheKey = null
    this.productImageUrl = null
    this.currentView = 'original'
    this.imageEl = null
    this.originalSource = null
  }

  private updateButtonState() {
    if (!this.generateButton) return
    const hasPhoto = Boolean(this.userPhoto)
    const hasPreview = Boolean(this.cacheEntry)

    this.generateButton.disabled = this.generating || !hasPhoto
    this.generateButton.dataset.state = this.generating
      ? 'loading'
      : hasPreview
        ? 'regenerate'
        : 'generate'

    this.generateButton.title = this.getButtonTitle()
    if (this.refreshButton) {
      this.refreshButton.style.display = hasPreview ? 'flex' : 'none'
      this.refreshButton.disabled = this.generating || !hasPreview
      this.refreshButton.dataset.view = this.currentView
      this.refreshButton.title =
        this.currentView === 'generated' ? 'Show original photo' : 'Show generated preview'
    }
  }

  private getButtonTitle() {
    if (this.generating) return 'Generating preview...'
    if (!this.userPhoto) return 'Upload your photo inside the TryOn Amazon popup'
    if (!this.cacheEntry) return 'Generate try-on preview'
    return 'Generate a fresh try-on preview'
  }

  private async handlePrimaryAction() {
    if (this.generating) return
    if (!this.userPhoto) {
      this.setStatus('Upload your photo in the extension popup first', 'info')
      return
    }
    const force = Boolean(this.cacheEntry)
    await this.startGeneration(force)
  }

  private async startGeneration(force: boolean) {
    if (!this.imageEl || !this.userPhoto) return
    this.setGeneratingState(true)
    this.setStatus('Generating preview...', 'info', true)
    try {
      const payload = await this.buildPayload()
      if (!payload) throw new Error('Missing product data')
      payload.forceRegenerate = force
      const response = await sendGenerationRequest(payload)
      if (!response?.success || !response.entry) {
        throw new Error(response?.error || 'Gemini request failed')
      }
      this.cacheEntry = response.entry
      this.cacheKey = response.entry.key
      this.showGenerated()
      this.setStatus(force ? 'Preview refreshed' : 'Preview ready', 'success')
    } catch (error) {
      console.error('TryOn generation failed', error)
      this.setStatus((error as Error).message ?? 'Failed to generate preview', 'error', true)
    } finally {
      this.setGeneratingState(false)
    }
  }

  private async buildPayload(): Promise<GenerateImagePayload | null> {
    if (!this.userPhoto || !this.productImageUrl) return null
    const normalized = normalizeProductImageUrl(this.productImageUrl)
    const productId = extractProductId() ?? window.location.pathname
    this.cacheKey = `${this.userPhoto.hash}::${productId}::${normalized}`
    const productTitle = this.getProductTitle()
    return {
      cacheKey: this.cacheKey,
      productImageUrl: this.productImageUrl,
      productUrl: window.location.href,
      productTitle,
      userPhoto: this.userPhoto,
      imageAspectRatio: this.getImageAspectRatio(),
    }
  }

  private getImageAspectRatio() {
    if (!this.imageEl) return undefined
    const width = this.imageEl.naturalWidth
    const height = this.imageEl.naturalHeight
    if (!width || !height) return undefined
    const ratio = width / height
    let bestLabel: string | undefined
    let minDiff = Number.POSITIVE_INFINITY
    for (const candidate of ASPECT_RATIOS) {
      const diff = Math.abs(candidate.value - ratio)
      if (diff < minDiff) {
        minDiff = diff
        bestLabel = candidate.label
      }
    }
    return bestLabel
  }

  private getProductTitle() {
    const node = document.querySelector('#productTitle')
    const text = node?.textContent?.trim()
    return text && text.length > 1 ? text : document.title
  }

  private async syncCacheEntry() {
    if (!this.userPhoto || !this.productImageUrl) {
      this.cacheEntry = null
      this.updateButtonState()
      return
    }
    const normalized = normalizeProductImageUrl(this.productImageUrl)
    const productId = extractProductId() ?? window.location.pathname
    this.cacheKey = `${this.userPhoto.hash}::${productId}::${normalized}`
    const results = (await getStorageValue('generationResults')) ?? {}
    this.cacheEntry = results[this.cacheKey] ?? null
    if (this.cacheEntry && this.currentView === 'generated') {
      this.applyGeneratedImage(this.cacheEntry.dataUrl)
    }
    this.updateButtonState()
  }

  private toggleView() {
    if (!this.cacheEntry) return
    if (this.currentView === 'generated') {
      this.showOriginal()
    } else {
      this.showGenerated()
    }
  }

  private showGenerated() {
    if (!this.cacheEntry || !this.imageEl) return
    this.applyGeneratedImage(this.cacheEntry.dataUrl)
    this.currentView = 'generated'
    this.updateButtonState()
  }

  private applyGeneratedImage(dataUrl: string) {
    if (!this.imageEl) return
    if (!this.originalSource) {
      this.originalSource = { src: this.imageEl.src, srcset: this.imageEl.srcset ?? '' }
    }
    this.imageEl.dataset.tryonVariant = 'generated'
    this.imageEl.src = dataUrl
    this.imageEl.removeAttribute('srcset')
  }

  private showOriginal() {
    if (!this.imageEl || !this.originalSource) return
    this.imageEl.dataset.tryonVariant = 'original'
    this.imageEl.src = this.originalSource.src
    if (this.originalSource.srcset) {
      this.imageEl.srcset = this.originalSource.srcset
    }
    this.currentView = 'original'
    this.setStatus('Showing original photo', 'info')
    this.updateButtonState()
  }

  private setGeneratingState(next: boolean) {
    this.generating = next
    if (this.generateButton) {
      this.generateButton.dataset.loading = next ? 'true' : 'false'
    }
    this.updateButtonState()
  }

  private setStatus(message: string, kind: 'info' | 'error' | 'success', persist = false) {
    if (!this.statusEl) return
    this.statusEl.textContent = message
    this.statusEl.dataset.variant = kind
    this.statusEl.classList.remove('tryon-hidden')
    if (this.statusTimeout) {
      window.clearTimeout(this.statusTimeout)
    }
    if (!persist) {
      this.statusTimeout = window.setTimeout(() => this.clearStatus(), 3200)
    }
  }

  private clearStatus() {
    if (!this.statusEl) return
    this.statusEl.classList.add('tryon-hidden')
    this.statusEl.textContent = ''
  }

  private ensureStyles() {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
      .tryon-overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 2147483640;
      }
      .tryon-controls {
        position: absolute;
        top: 12px;
        left: 12px;
        display: flex;
        gap: 6px;
        pointer-events: none;
        z-index: 2147483641;
      }
      .tryon-btn {
        width: 34px;
        height: 34px;
        margin-bottom:5px;
        border-radius: 18px;
        border: 1px solid rgba(255, 255, 255, 0.6);
        background: rgba(5, 5, 5, 0.55);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        pointer-events: auto;
        transition: background 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
      }
      .tryon-btn svg {
        width: 18px;
        height: 18px;
      }
      .tryon-btn:disabled {
        opacity: 0.4;
        cursor: default;
      }
      .tryon-btn:not(:disabled):hover {
        background: rgba(15, 15, 15, 0.7);
        transform: translateY(-1px);
      }
      .tryon-btn--ghost {
        border-color: rgba(255, 255, 255, 0.35);
        background: rgba(5, 5, 5, 0.25);
      }
      .tryon-status {
        position: absolute;
        left: 50%;
        transform: translate(-50%, 0);
        padding: 6px 16px !important;
        border-radius: 20px;
        background: rgba(5, 5, 5, 0.65);
        color: #fff;
        font-size: 12px;
        pointer-events: none;
        transition: opacity 0.2s ease;
        max-width: 100%;
        width: auto;
        min-width: 120px;
        text-align: center;
        z-index: 2147483641;
        height: auto !important;
        top: 50%;
      }
      .tryon-status[data-variant="error"] {
        background: rgba(255, 68, 68, 0.85);
      }
      .tryon-status[data-variant="success"] {
        background: rgba(34, 197, 94, 0.85);
      }
      .tryon-hidden {
        opacity: 0;
      }
    `
    document.head.appendChild(style)
  }
}

async function sendGenerationRequest(payload: GenerateImagePayload) {
  return new Promise<GenerateImageResponse>((resolve, reject) => {
    chrome.runtime.sendMessage({ type: MessageType.GenerateImage, payload }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message))
        return
      }
      resolve(response as GenerateImageResponse)
    })
  })
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  void new TryOnController().init()
} else {
  window.addEventListener('DOMContentLoaded', () => void new TryOnController().init(), {
    once: true,
  })
}

const DEFAULTS = {
  maxBytes: 200 * 1024,
  maxDimension: 1600,
  minDimension: 320,
}

export function dataUrlByteSize(dataUrl: string) {
  const base64 = dataUrl.split(',')[1] ?? ''
  if (!base64) return 0
  const padding = base64.match(/=+$/)?.[0].length ?? 0
  return Math.floor((base64.length * 3) / 4 - padding)
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('file_read_error'))
    reader.readAsDataURL(file)
  })
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image_load_error'))
    image.src = source
  })
}

function redrawScaledImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
) {
  ctx.canvas.width = width
  ctx.canvas.height = height
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(image, 0, 0, width, height)
}

export async function optimizeImage(file: File, maxBytes = DEFAULTS.maxBytes) {
  const originalDataUrl = await fileToDataUrl(file)
  if (dataUrlByteSize(originalDataUrl) <= maxBytes) {
    return { dataUrl: originalDataUrl, mimeType: file.type || 'image/png' }
  }

  const image = await loadImage(originalDataUrl)
  const originalWidth = image.naturalWidth || image.width
  const originalHeight = image.naturalHeight || image.height
  if (!originalWidth || !originalHeight) {
    return { dataUrl: originalDataUrl, mimeType: file.type || 'image/png' }
  }

  const maxDimension = DEFAULTS.maxDimension
  let scale = Math.min(1, maxDimension / Math.max(originalWidth, originalHeight))
  let workingWidth = Math.max(
    DEFAULTS.minDimension,
    Math.round(originalWidth * scale),
  )
  let workingHeight = Math.max(
    DEFAULTS.minDimension,
    Math.round(originalHeight * scale),
  )

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return { dataUrl: originalDataUrl, mimeType: file.type || 'image/png' }
  }

  const redraw = () => redrawScaledImage(ctx, image, workingWidth, workingHeight)
  redraw()

  let quality = 0.88
  let compressed = canvas.toDataURL('image/jpeg', quality)
  let attempts = 0

  while (dataUrlByteSize(compressed) > maxBytes && attempts < 25) {
    attempts += 1
    if (quality > 0.5) {
      quality = Math.max(0.42, quality - 0.05)
    } else if (Math.max(workingWidth, workingHeight) > DEFAULTS.minDimension * 1.5) {
      workingWidth = Math.max(
        DEFAULTS.minDimension,
        Math.round(workingWidth * 0.9),
      )
      workingHeight = Math.max(
        DEFAULTS.minDimension,
        Math.round(workingHeight * 0.9),
      )
      redraw()
    } else {
      break
    }
    compressed = canvas.toDataURL('image/jpeg', quality)
  }

  // If still too big, fall back to original but at least avoid infinite loop
  if (dataUrlByteSize(compressed) > maxBytes) {
    return { dataUrl: compressed, mimeType: 'image/jpeg' }
  }

  return { dataUrl: compressed, mimeType: 'image/jpeg' }
}

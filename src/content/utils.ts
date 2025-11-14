export function normalizeProductImageUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl, window.location.origin)
    url.searchParams.sort?.()
    url.hash = ''
    return url.toString()
  } catch {
    return rawUrl
  }
}

export function extractProductId() {
  const dpMatch = window.location.pathname.match(/\/dp\/([A-Z0-9]{5,})/i)
  if (dpMatch && dpMatch[1]) return dpMatch[1].toUpperCase()
  const gpMatch = window.location.pathname.match(/\/gp\/product\/([A-Z0-9]{5,})/i)
  if (gpMatch && gpMatch[1]) return gpMatch[1].toUpperCase()
  return null
}

export function isAmazonProductPage() {
  if (/\/dp\//.test(window.location.pathname)) return true
  if (/\/gp\/product\//.test(window.location.pathname)) return true
  return Boolean(document.querySelector('#dp-container, #ppd, #productTitle'))
}

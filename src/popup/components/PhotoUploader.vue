<template>
  <section class="uploader">
    <header class="uploader-head">
      <p class="uploader-title">Фото для примерки</p>
      <span class="uploader-caption">до 8 МБ, JPG/PNG/WebP/HEIC</span>
    </header>

    <div class="uploader-card" :class="{ 'is-loading': loading, 'is-saving': saving }">
      <div v-if="previewUrl" class="preview" :style="{ backgroundImage: `url(${previewUrl})` }">
        <button class="replace-btn" type="button" @click="triggerPicker" :disabled="saving">
          Изменить
        </button>
      </div>
      <div v-else class="placeholder">
        <p>Загрузите фото, где чётко видно одежду и позу.</p>
        <button class="primary" type="button" @click="triggerPicker" :disabled="saving">
          Выбрать файл
        </button>
      </div>

      <input
        ref="fileInput"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/heic"
        class="sr-only"
        @change="handleFile"
      />

      <footer class="uploader-footer">
        <div class="meta">
          <span v-if="updatedLabel">Обновлено {{ updatedLabel }}</span>
          <span v-else>Фото ещё не выбрано</span>
        </div>
        <button
          v-if="previewUrl"
          class="ghost"
          type="button"
          @click="clearPhoto"
          :disabled="saving"
        >
          Очистить
        </button>
      </footer>
    </div>

    <p v-if="errorMessage" class="error">{{ errorMessage }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { FILE_LIMITS } from '../../shared/constants'
import type { StoredPhoto } from '../../shared/types'
import {
  getStorageValue,
  removeStorageValue,
  setStorageValue,
} from '../../shared/storage'
import { hashDataUrl } from '../../shared/hash'
import { optimizeImage } from '../../shared/image'

const emit = defineEmits<{ 'photo-loaded': [boolean] }>()

const previewUrl = ref<string | null>(null)
const updatedAt = ref<number | null>(null)
const loading = ref(true)
const saving = ref(false)
const errorMessage = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

onMounted(async () => {
  await hydrate()
})

async function hydrate() {
  const stored = await getStorageValue('userPhoto')
  applyStored(stored)
  loading.value = false
}

function applyStored(stored?: StoredPhoto | null) {
  previewUrl.value = stored?.dataUrl ?? null
  updatedAt.value = stored?.updatedAt ?? null
  emit('photo-loaded', Boolean(stored?.dataUrl))
}

function triggerPicker() {
  fileInput.value?.click()
}

async function handleFile(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return

  errorMessage.value = ''
  if (file.size > FILE_LIMITS.maxBytes) {
    errorMessage.value = 'Файл слишком большой. Выберите изображение до 8 МБ.'
    return
  }
  if (file.type && !FILE_LIMITS.allowedMimeTypes.includes(file.type)) {
    errorMessage.value = 'Неподдерживаемый формат. Используйте JPG, PNG, WebP или HEIC.'
    return
  }

  saving.value = true
  try {
    const optimized = await optimizeImage(file, 200 * 1024)
    const hash = await hashDataUrl(optimized.dataUrl)
    const stored: StoredPhoto = {
      dataUrl: optimized.dataUrl,
      mimeType: optimized.mimeType,
      name: file.name,
      hash,
      updatedAt: Date.now(),
    }
    await setStorageValue('userPhoto', stored)
    applyStored(stored)
  } catch (error) {
    console.error('Failed to store user photo', error)
    errorMessage.value = 'Не удалось сохранить фото. Попробуйте другой файл.'
  } finally {
    saving.value = false
  }
}

async function clearPhoto() {
  saving.value = true
  try {
    await removeStorageValue('userPhoto')
    applyStored(null)
  } finally {
    saving.value = false
  }
}

const formatter = new Intl.RelativeTimeFormat('ru', { numeric: 'auto' })
const minute = 60 * 1000
const hour = 60 * minute
const day = 24 * hour

const updatedLabel = computed(() => {
  if (!updatedAt.value) return ''
  const diff = Date.now() - updatedAt.value
  if (diff < minute) return 'только что'
  if (diff < hour) return formatter.format(-Math.round(diff / minute), 'minute')
  if (diff < day) return formatter.format(-Math.round(diff / hour), 'hour')
  return formatter.format(-Math.round(diff / day), 'day')
})
</script>

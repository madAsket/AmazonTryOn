<template>
  <section class="api-card">
    <header class="api-card__head">
      <div>
        <p class="api-card__title">Gemini API ключ</p>
        <p class="api-card__caption">Сохраняется только локально на устройстве.</p>
      </div>
      <span class="status-dot" :class="{ online: Boolean(apiKey?.length) }" />
    </header>

    <div class="api-card__body">
      <label class="api-input">
        <span>API Key</span>
        <input
          type="password"
          v-model.trim="apiKey"
          :placeholder="placeholder"
          :disabled="saving"
        />
      </label>
      <div class="api-card__actions">
        <button class="primary" type="button" @click="save" :disabled="saving || !dirty">
          Сохранить
        </button>
        <button class="ghost" type="button" @click="clearKey" :disabled="saving || !apiKey">
          Очистить
        </button>
      </div>
    </div>

    <p v-if="message" class="api-message" :data-variant="messageVariant">
      {{ message }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getStorageValue, removeStorageValue, setStorageValue } from '../../shared/storage'

const apiKey = ref('')
const initialKey = ref('')
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'success' | 'error'>('success')
const placeholder = 'AIza...'

const dirty = computed(() => apiKey.value !== initialKey.value)

onMounted(async () => {
  const settings = await getStorageValue('settings')
  apiKey.value = settings?.apiKey ?? ''
  initialKey.value = apiKey.value
})

async function save() {
  saving.value = true
  message.value = ''
  try {
    const nextKey = apiKey.value.trim()
    if (nextKey) {
      await setStorageValue('settings', { apiKey: nextKey })
    } else {
      await removeStorageValue('settings')
    }
    apiKey.value = nextKey
    initialKey.value = nextKey
    message.value = 'Ключ сохранён. Можно генерировать.'
    messageVariant.value = 'success'
  } catch (error) {
    console.error('Failed to save API key', error)
    message.value = 'Не удалось сохранить ключ. Попробуйте ещё раз.'
    messageVariant.value = 'error'
  } finally {
    saving.value = false
    if (message.value) {
      window.setTimeout(() => {
        message.value = ''
      }, 3200)
    }
  }
}

function clearKey() {
  apiKey.value = ''
  void save()
}
</script>

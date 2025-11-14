<template>
  <main class="popup-shell">
    <header class="popup-header">
      <div>
        <p class="popup-title">TryOn Amazon</p>
        <p class="popup-subtitle">Gemini Nano Banana · gemini-2.5-flash-image</p>
      </div>
      <span class="status-dot" :class="{ online: photoLoaded }" title="Storage status"></span>
    </header>

    <PhotoUploader @photo-loaded="handlePhotoLoaded" />

    <section class="hint-block">
      <p>Как это работает:</p>
      <ol>
        <li>Загрузите свою фотографию (лучше портрет или до пояса).</li>
        <li>Откройте карточку товара Amazon и нажмите иконку в левом верхнем углу фото.</li>
        <li>Переключайтесь между оригиналом и результатом или перегенерируйте картинку.</li>
      </ol>
    </section>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import PhotoUploader from './components/PhotoUploader.vue'

const photoLoaded = ref(false)

function handlePhotoLoaded(state: boolean) {
  photoLoaded.value = state
}
</script>

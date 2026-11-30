<!-- frontend/src/components/mapa/ModeSelect.vue -->
<script setup>
import { IDIOMAS, NOMBRES, cambiarIdioma, enlace, idioma, tr } from '../../i18n/idioma.js'
const emit = defineEmits(['elegir-modo'])
</script>

<template>
  <div class="mode-select">
    <div class="idiomas" role="group" :aria-label="tr('Idioma')">
      <button v-for="i in IDIOMAS" :key="i" type="button" :lang="i" :aria-pressed="i === idioma" @click="cambiarIdioma(i)">{{ NOMBRES[i] }}</button>
    </div>
    <h1>{{ tr('Crónicas de Civilización') }}</h1>
    <p class="subtitle">{{ tr('Elegí cómo querés jugar') }}</p>
    <div class="mode-cards">
      <button class="mode-card" @click="emit('elegir-modo', 'narrativo')">
        <h2>{{ tr('📖 Modo narrativo') }}</h2>
        <p>{{ tr('Historia colaborativa guiada por un narrador, con o sin IA.') }}</p>
      </button>
      <button class="mode-card" @click="emit('elegir-modo', 'mapa')">
        <h2>{{ tr('🗺️ Modo mapa') }} <span class="beta">{{ tr('beta') }}</span></h2>
        <p>{{ tr('Estrategia por turnos sobre un mapa de casillas.') }}</p>
      </button>
    </div>
    <a class="volver" :href="enlace('https://juegos-nick.vercel.app')">{{ tr('Volver a los juegos') }}</a>
  </div>
</template>

<style scoped>
.mode-select {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
  color: #ecf0f1;
  text-align: center;
  padding: 2rem;
}

.idiomas {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  justify-content: center;
}

.idiomas button {
  padding: 0.5rem 1rem;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: transparent;
  color: #ecf0f1;
  cursor: pointer;
}

.idiomas button[aria-pressed='true'] {
  background: #ecf0f1;
  color: #1f2937;
  font-weight: 700;
}

.subtitle {
  color: #bdc3c7;
  margin: 0;
}

.mode-cards {
  display: flex;
  gap: 1.5rem;
  flex-wrap: wrap;
  justify-content: center;
}

.mode-card {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  padding: 2rem;
  width: 260px;
  color: #ecf0f1;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}

.mode-card:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: #3498db;
}

.mode-card h2 {
  margin: 0 0 0.5rem 0;
  font-size: 1.2rem;
}

.mode-card p {
  margin: 0;
  color: #bdc3c7;
  font-size: 0.9rem;
}

.volver {
  color: #3498db;
}

.beta {
  font-size: 0.6rem;
  background: #e74c3c;
  padding: 2px 6px;
  border-radius: 4px;
  vertical-align: middle;
  margin-left: 4px;
}
</style>

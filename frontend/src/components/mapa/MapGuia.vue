<!-- frontend/src/components/mapa/MapGuia.vue -->
<script setup>
import { ref } from 'vue'
import { tr } from '../../i18n/idioma.js'

// Se muestra una sola vez por navegador, hasta que se completa o se salta.
const PREF = 'mapa.guiaVista'
const PASOS = [
  tr('Tocá tu capital y reclutá un guerrero.'),
  tr('Tocá al guerrero y después una casilla marcada para moverlo. Así explorás y reclamás tierra.'),
  tr('Tocá una casilla tuya sin ciudad para fundar otra, si te alcanzan los recursos.'),
  tr('Cuando no quieras hacer nada más, tocá «Terminar turno». El resto está en ℹ️ Manual.')
]

const paso = ref(0)
const visible = ref(localStorage.getItem(PREF) !== 'si')
const cerrar = () => {
  visible.value = false
  localStorage.setItem(PREF, 'si')
}
const seguir = () => {
  if (paso.value === PASOS.length - 1) cerrar()
  else paso.value++
}
</script>

<template>
  <aside v-if="visible" class="guia" aria-live="polite">
    <p><strong>{{ tr('Primeros pasos {0}/{1}.', [paso + 1, PASOS.length]) }}</strong> {{ PASOS[paso] }}</p>
    <div class="botones">
      <button v-if="paso < PASOS.length - 1" type="button" @click="cerrar">{{ tr('Saltar guía') }}</button>
      <button type="button" class="seguir" @click="seguir">{{ paso === PASOS.length - 1 ? tr('Listo') : tr('Siguiente') }}</button>
    </div>
  </aside>
</template>

<style scoped>
.guia {
  position: absolute;
  z-index: 3;
  left: 0.5rem;
  right: 0.5rem;
  /* Arriba: abajo tapaba el boton "Mi capital". */
  top: 0.5rem;
  max-width: 24rem;
  margin: 0 auto;
  padding: 0.6rem 0.8rem;
  font-size: 0.9rem;
  color: rgb(var(--t-texto));
  background: rgb(var(--t-flotante) / 0.95);
  border: 1px solid rgb(var(--t-tinta) / 0.25);
  border-radius: calc(var(--t-radio) * 8px);
}
.guia p { margin: 0 0 0.4rem; line-height: 1.4; }
.botones { display: flex; justify-content: flex-end; gap: 0.5rem; }
.botones button {
  min-height: 44px;
  padding: 0 0.9rem;
  cursor: pointer;
  color: rgb(var(--t-texto));
  background: transparent;
  border: 1px solid rgb(var(--t-tinta) / 0.25);
  border-radius: calc(var(--t-radio) * 6px);
}
.botones .seguir { color: rgb(var(--t-sobre-cta)); background: rgb(var(--t-cta)); border: none; font-weight: bold; }
</style>

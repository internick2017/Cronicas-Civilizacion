// Aviso de "te toca": sonido, vibracion y titulo de la pestaña. El sonido y su interruptor viven en fiesta.js.
import { watch, onUnmounted } from 'vue'
import { tr } from '../../i18n/idioma.js'
import { Fiesta } from '../../composables/fiesta.js'

// `meToca` es un computed booleano. El sonido suena solo cuando PASA a ser mi turno.
export function useAvisoTurno(meToca) {
  const titulo = document.title
  watch(meToca, (ahora) => {
    document.title = ahora ? tr('🔔 Te toca · {0}', [titulo]) : titulo
  }, { immediate: true })
  watch(meToca, (ahora) => {
    if (ahora) Fiesta.turno()
  })
  onUnmounted(() => {
    document.title = titulo
  })
}

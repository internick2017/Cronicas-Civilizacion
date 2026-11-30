// Aviso de "te toca": sonido, vibracion y titulo de la pestaña.
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { tr } from '../../i18n/idioma.js'

const PREF = 'mapa.sonidoTurno'
export const sonidoTurno = ref(localStorage.getItem(PREF) !== 'no')
watch(sonidoTurno, (si) => localStorage.setItem(PREF, si ? 'si' : 'no'))

let audio = null
// El navegador (sobre todo en iPhone) solo deja sonar si el audio se abrio dentro de un toque.
const abrirAudio = () => {
  const Contexto = window.AudioContext || window.webkitAudioContext
  if (!Contexto) return
  audio ??= new Contexto()
  if (audio.state === 'suspended') audio.resume()
}

const sonar = () => {
  navigator.vibrate?.([120, 80, 120])
  if (!audio) return
  ;[660, 880].forEach((hz, i) => {
    const desde = audio.currentTime + i * 0.18
    const oscilador = audio.createOscillator()
    const volumen = audio.createGain()
    oscilador.frequency.value = hz
    volumen.gain.setValueAtTime(0.15, desde)
    volumen.gain.exponentialRampToValueAtTime(0.001, desde + 0.16)
    oscilador.connect(volumen).connect(audio.destination)
    oscilador.start(desde)
    oscilador.stop(desde + 0.17)
  })
}

// `meToca` es un computed booleano. El sonido suena solo cuando PASA a ser mi turno.
export function useAvisoTurno(meToca) {
  const titulo = document.title
  watch(meToca, (ahora) => {
    document.title = ahora ? tr('🔔 Te toca · {0}', [titulo]) : titulo
  }, { immediate: true })
  watch(meToca, (ahora) => {
    if (ahora && sonidoTurno.value) sonar()
  })
  onMounted(() => window.addEventListener('pointerdown', abrirAudio))
  onUnmounted(() => {
    window.removeEventListener('pointerdown', abrirAudio)
    document.title = titulo
  })
}

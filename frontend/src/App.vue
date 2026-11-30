<script setup>
import { ref, onMounted } from 'vue'
import StoryLobby from './components/StoryLobby.vue'
import StorySession from './components/StorySession.vue'
import ModeSelect from './components/mapa/ModeSelect.vue'
import MapLobby from './components/mapa/MapLobby.vue'
import MapSession from './components/mapa/MapSession.vue'
import { useMapApi } from './composables/useMapApi.js'
import { restaurarLocal } from './online/anfitrion.js'
import { transporteActivo, usarTransporte } from './online/transporte.js'
import { tr } from './i18n/idioma.js'

// App state
const currentMode = ref(null) // null | 'narrativo' | 'mapa'
const currentView = ref('lobby') // 'lobby' or 'session'
const currentSession = ref(null)
const currentPlayer = ref(null)
const errorMessage = ref('')

// Validate and load saved session
const loadSavedSession = async () => {
  try {
    const savedSession = localStorage.getItem('cronicas-session')
    const savedPlayer = localStorage.getItem('cronicas-player')
    
    if (savedSession && savedPlayer) {
      const session = JSON.parse(savedSession)
      const player = JSON.parse(savedPlayer)
      
      // Validate that the session still exists and is active
      const response = await fetch(`/api/narrative/sessions/${session.id}`)
      const result = await response.json()
      
      if (result.success && result.data.isActive) {
        // Check if player is still in the session
        const playerInSession = result.data.players && result.data.players.some(p => p.id === player.id)
        
        if (playerInSession) {
          currentSession.value = result.data // Use updated session data
          currentPlayer.value = player
          currentMode.value = 'narrativo'
          currentView.value = 'session'
          return
        }
      }
      
      // Session invalid, clear saved data
      clearSavedSession()
    }
  } catch (error) {
    console.warn('Error loading saved session:', error)
    clearSavedSession()
  }
}

// Save session/player to localStorage
const saveSession = (session, player) => {
  try {
    localStorage.setItem('cronicas-session', JSON.stringify(session))
    localStorage.setItem('cronicas-player', JSON.stringify(player))
  } catch (error) {
    console.warn('Error saving session:', error)
  }
}

// Clear saved session
const clearSavedSession = () => {
  localStorage.removeItem('cronicas-session')
  localStorage.removeItem('cronicas-player')
}

// --- Restaurar sesion de mapa guardada -----------------------------------
// MapSession.vue guarda estas 4 claves en cada onMounted (ver guardarSesion),
// pero hasta ahora nadie las leia: un F5 a mitad de partida dejaba al
// jugador varado, porque el token solo se emite una vez al unirse y unirse
// de nuevo a una partida ya iniciada se rechaza (PARTIDA_YA_INICIADA). Aca
// se intenta re-entrar con las credenciales guardadas; si la partida ya no
// existe o el token ya no es valido, se limpia la sesion guardada y se
// vuelve al inicio en vez de dejar una pantalla rota.
const { vista: pedirVistaMapa } = useMapApi()

const limpiarSesionMapaGuardada = () => {
  localStorage.removeItem('cronicas-mapa-id')
  localStorage.removeItem('cronicas-mapa-codigo')
  localStorage.removeItem('cronicas-mapa-jugadorId')
  localStorage.removeItem('cronicas-mapa-token')
}

const loadSavedMapSession = async () => {
  const id = localStorage.getItem('cronicas-mapa-id')
  const codigo = localStorage.getItem('cronicas-mapa-codigo')
  const jugadorId = localStorage.getItem('cronicas-mapa-jugadorId')
  const token = localStorage.getItem('cronicas-mapa-token')

  if (!id || !codigo || !jugadorId || !token) return false

  try {
    // Una partida "sin conexion" vive en la copia de este navegador: hay que reabrir su anfitrion
    // antes de pedir la vista, porque no existe ningun servidor al que preguntarle.
    if (!transporteActivo()) {
      const local = await restaurarLocal(id)
      if (local) usarTransporte(local)
    }
    const vista = await pedirVistaMapa(id, jugadorId, token)

    // Una partida terminada, o una donde a este jugador ya lo eliminaron, no es
    // algo a lo que quiera volver: se limpia y no se ofrece.
    const yo = vista.jugadores?.find(j => j.id === jugadorId)
    if (vista.estado === 'terminado' || (yo && yo.activo === false)) {
      limpiarSesionMapaGuardada()
      return false
    }

    // OJO: restaurar ya NO significa entrar. Antes esto ponia currentMode en
    // 'mapa' y te metia directo en la partida guardada, asi que abrir el juego
    // te dejaba dentro de una partida vieja (a veces esperando el turno de
    // alguien que no iba a volver) en vez de mostrarte el menu. Ahora la partida
    // queda OFRECIDA y entrar es una decision del jugador; el F5 en medio de una
    // partida sigue sin echar a nadie, que es para lo que se hizo esto.
    partidaGuardada.value = { id, codigo, jugadorId, token, vista }
    return true
  } catch (error) {
    console.warn('No se pudo restaurar la sesion de mapa guardada:', error)

    // El interceptor de useMapApi.js rechaza con `error.response?.data || error`:
    // - Si el backend respondio (aunque sea con un error), `response.data` es
    //   el JSON { codigo, mensaje } armado por manejarError() en mapRoutes.js.
    //   Su presencia (un string en `.codigo`) es justamente lo que distingue
    //   "el backend nos dijo algo" de "no llego respuesta".
    // - Si fue un error de red (backend caido, sin conexion, timeout), axios
    //   nunca recibe response y lo que se propaga es el Error crudo: no tiene
    //   `.codigo`, tiene en cambio `.message`/`.isAxiosError`/`.code` (ej.
    //   'ERR_NETWORK', 'ECONNABORTED'), que es un campo DISTINTO al `.codigo`
    //   de dominio que manda el backend.
    //
    // Solo se limpia la sesion guardada cuando el backend identifico, con
    // certeza, que la partida no existe o que el token ya no sirve. Ante
    // cualquier otra cosa (error de red, timeout, 500 generico) NO se borra
    // nada: es preferible dejar la sesion y que el jugador reintente
    // recargando, a destruir su unica forma de volver a entrar (el token se
    // emite una unica vez al unirse).
    const identificaSesionInvalida =
      error?.codigo === 'PARTIDA_NO_ENCONTRADA' || error?.codigo === 'TOKEN_INVALIDO'

    if (identificaSesionInvalida) {
      limpiarSesionMapaGuardada()
    }

    // De cualquier forma (se haya limpiado o no) no hay sesion que restaurar
    // ahora: cae al selector de modo normal en vez de una pantalla rota. Si
    // no se limpio, las claves siguen en localStorage para el proximo intento.
    return false
  }
}

// Methods
const elegirModo = (modo) => {
  currentMode.value = modo
}

// Map mode state
const mapaPartida = ref(null) // { id, codigo, jugadorId, token, vista } | null
// Partida guardada en este navegador que sigue viva, ofrecida en el menu.
const partidaGuardada = ref(null)

const continuarPartidaGuardada = () => {
  mapaPartida.value = partidaGuardada.value
  currentMode.value = 'mapa'
  partidaGuardada.value = null
}

const descartarPartidaGuardada = () => {
  limpiarSesionMapaGuardada()
  partidaGuardada.value = null
}

const handlePartidaUnida = (datos) => {
  mapaPartida.value = datos
}

const handleSessionCreated = (sessionData) => {
  // Session created successfully
  // For now, just show success message
  // In a real app, you might want to auto-join the creator
}

const handleSessionJoined = (data) => {
  currentSession.value = data.session
  currentPlayer.value = data.player
  currentView.value = 'session'
  
  // Save to localStorage for persistence across reloads
  saveSession(data.session, data.player)
}

const handleSessionEnded = (sessionData) => {
  currentSession.value = null
  currentPlayer.value = null
  currentView.value = 'lobby'
  
  // Clear saved session
  clearSavedSession()
}

const handleError = (error) => {
  errorMessage.value = error
}

const clearError = () => {
  errorMessage.value = ''
}

// Lifecycle
onMounted(async () => {
  // Se intenta primero restaurar una sesion de mapa guardada; si no hay
  // ninguna (o no se pudo restaurar), se cae al intento de sesion narrativa,
  // igual que antes.
  // Se busca la partida de mapa guardada para OFRECERLA, no para entrar. La
  // sesion narrativa se intenta igual: las dos pueden convivir.
  await loadSavedMapSession()
  loadSavedSession()
})
</script>

<template>
  <div id="app" class="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
    <!-- Error Toast -->
    <div v-if="errorMessage" class="error-toast">
      <div class="error-icon">⚠️</div>
      <span>{{ errorMessage }}</span>
      <button @click="clearError" class="close-error">✕</button>
    </div>

    <!-- Mode selection -->
    <template v-if="currentMode === null">
      <!-- Partida a medio jugar en este navegador. Se ofrece, no se impone. -->
      <div v-if="partidaGuardada" class="partida-guardada">
        <div class="partida-guardada-texto">
          <strong>{{ tr('Tenés una partida empezada') }}</strong>
          <span>{{ tr('{0}, ronda {1}', [partidaGuardada.vista?.nombre || tr('Partida de mapa'), partidaGuardada.vista?.turno]) }}</span>
        </div>
        <div class="partida-guardada-botones">
          <button class="btn-continuar" @click="continuarPartidaGuardada">{{ tr('Continuar') }}</button>
          <button class="btn-descartar" @click="descartarPartidaGuardada">{{ tr('Descartar') }}</button>
        </div>
      </div>

      <ModeSelect @elegir-modo="elegirModo" />
    </template>

    <!-- Narrative mode -->
    <template v-else-if="currentMode === 'narrativo'">
      <StoryLobby
        v-if="currentView === 'lobby'"
        @session-created="handleSessionCreated"
        @session-joined="handleSessionJoined"
        @error="handleError"
      />

      <StorySession
        v-else-if="currentView === 'session'"
        :session-id="currentSession?.id"
        :current-player-id="currentPlayer?.id"
        @session-ended="handleSessionEnded"
        @error="handleError"
      />
    </template>

    <!-- Map mode -->
    <template v-else-if="currentMode === 'mapa'">
      <MapLobby
        v-if="!mapaPartida"
        @partida-unida="handlePartidaUnida"
      />
      <MapSession
        v-else
        :partida-inicial="mapaPartida"
        @error="handleError"
        @salir="mapaPartida = null"
      />
    </template>
  </div>
</template>

<style>
/* Global styles */
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

#app {
  min-height: 100vh;
}

/* Placeholder shown while a mode's real view is not mounted yet */
.loading-placeholder {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #bdc3c7;
}

/* Error toast */
.error-toast {
  position: fixed;
  top: 20px;
  right: 20px;
  background: rgba(231, 76, 60, 0.9);
  color: white;
  padding: 15px 20px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
  z-index: 1001;
  animation: slideIn 0.3s ease;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.close-error {
  background: none;
  border: none;
  color: white;
  cursor: pointer;
  font-size: 1.2em;
  padding: 0;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.3s ease;
}

.close-error:hover {
  background: rgba(255, 255, 255, 0.2);
}

/* Scrollbar styling */
::-webkit-scrollbar {
  width: 8px;
}

::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 4px;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.3);
  border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.5);
}

/* Responsive design */
@media (max-width: 768px) {
  .error-toast {
    left: 20px;
    right: 20px;
    top: 20px;
  }
}

.partida-guardada {
  max-width: 640px;
  margin: 1.5rem auto 0;
  padding: 0.9rem 1.1rem;
  border: 1px solid rgba(46, 204, 113, 0.4);
  border-radius: 12px;
  background: rgba(46, 204, 113, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  color: #ecf0f1;
}

.partida-guardada-texto {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.9rem;
}

.partida-guardada-texto span { color: #bdc3c7; }

.partida-guardada-botones { display: flex; gap: 0.5rem; }

.btn-continuar,
.btn-descartar {
  padding: 0.45rem 0.9rem;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.85rem;
  border: 1px solid transparent;
}

.btn-continuar { background: #27ae60; color: white; }
.btn-descartar { background: transparent; border-color: rgba(255,255,255,0.25); color: #bdc3c7; }
</style>

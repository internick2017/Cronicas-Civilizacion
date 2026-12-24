<!-- frontend/src/components/mapa/MapLobby.vue -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useMapApi } from '../../composables/useMapApi.js'
import MapMecanicas from './MapMecanicas.vue'
import MapTamano from './MapTamano.vue'
import MapTema from './MapTema.vue'
import MapSalaOnline from './MapSalaOnline.vue'
import { dificultadParaVos, anotarPartida } from './nivelMaquina.js'
import { TEMAS, tema } from '../../mapa/temas.js'
import { idioma, tr } from '../../i18n/idioma.js'

const emit = defineEmits(['partida-unida'])

const { crearPartida, unirse, iniciar, listarPartidas, obtenerConstantes } = useMapApi()

const nombrePartida = ref('')

// Las tres formas de entrar. Solo se ve una: antes eran paneles apilados y
// "Jugar contra la maquina" quedaba a tres pantallas de scroll.
const MODOS = [
  { valor: 'solo', etiqueta: tr('🤖 Jugar solo') },
  { valor: 'crear', etiqueta: tr('👥 Crear partida') },
  { valor: 'unirse', etiqueta: tr('🔑 Unirse') },
]
const modo = ref('solo')

// Parametros de la partida, elegidos al crearla. Los valores por defecto son los
// historicos (60% de la tierra, mapa de 20, sin limite), asi que quien no toca
// nada juega exactamente lo de siempre.
// Numero libre dentro de los limites del backend (llegan con las constantes).
const limitesPorcentaje = ref({ min: 10, max: 100 })
const limitesRondas = ref({ min: 10, max: 500 })
const porcentajeVictoria = ref(60)
const tamanoMapa = ref(20)
// Mapa rectangular: sin la casilla tildada el alto no se manda y el mapa sale cuadrado.
const rectangular = ref(false)
const altoMapa = ref(20)
// Los limites reales los manda el backend (llegan con las constantes); estos son
// solo el respaldo si esa llamada falla.
const limitesTamano = ref({ min: 10, max: 60 })
const limiteRondas = ref(null)
const CRITERIOS = [
  { valor: 'territorio', etiqueta: tr('Más territorio') },
  { valor: 'economia', etiqueta: tr('Mejor economía') },
  { valor: 'fortificaciones', etiqueta: tr('Mejores fortificaciones') },
]
const criterioFinal = ref('territorio')
// Casilla "Sin limite": mientras esta tildada limiteRondas vale null; al destildarla
// arranca en 60, que da para una partida de verdad.
const sinLimite = computed({
  get: () => limiteRondas.value === null,
  set: (v) => { limiteRondas.value = v ? null : 60 },
})
// Al salir del campo se corrige al rango, igual que MapTamano.
const fijarEntero = (crudo, { min, max }, defecto) => {
  const n = Math.round(Number(crudo))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defecto
}
// Apagado por defecto: un mapa de islas es otro juego (mitad del mundo es mar y
// hay que cruzarlo en transporte), asi que se elige, no se hereda.
const islas = ref(false)
// Todas prendidas: quien quiera otro juego apaga las que no le interesan. Es un
// solo estado para los dos paneles (Jugar solo y Crear partida).
const mecanicas = ref({
  ciencia: true, cultura: true, armada: true, alianzas: true, moneda: true, capital: true, gobierno: true,
  razas: true, problemas: true, levantamientos: true, fronteras: true, niebla: true,
  eventos: false, // opcionales: empiezan apagados
})
// Vacio = todos: el backend completa lo que falta. La lista llega con las constantes.
const poderes = ref({})
const listaPoderes = ref([])
const resumenMecanicas = computed(() => {
  const valores = Object.values(mecanicas.value)
  const prendidas = valores.filter(Boolean).length
  return prendidas === valores.length ? tr('todas') : tr('{0} de {1}##cuenta', [prendidas, valores.length])
})

// Por defecto todos juegan a la vez; "por turnos" queda para quien lo prefiera.
const MODOS_TURNO = [
  { valor: 'simultaneo', etiqueta: tr('Todos a la vez') },
  { valor: 'secuencial', etiqueta: tr('De a uno') },
]
const modoTurno = ref('simultaneo')

// Cuantas maquinas juegan. Solo: al menos una (si no, no hay rival). En una
// partida con gente: las que quieras sumar, o ninguna. El tope real lo pone el
// backend (ver MapGameService#crearPartida).
const BOTS_SOLO = [1, 2, 3, 4, 5]
const BOTS_CON_GENTE = [0, 1, 2, 3, 4]
const botsSolo = ref(1)
const botsConGente = ref(0)

const configElegida = () => ({
  modoTurno: modoTurno.value,
  porcentajeVictoria: porcentajeVictoria.value,
  tamanoMapa: tamanoMapa.value,
  altoMapa: rectangular.value ? altoMapa.value : null,
  limiteRondas: limiteRondas.value,
  criterioFinal: criterioFinal.value,
  islas: islas.value,
  mecanicas: { ...mecanicas.value },
  poderes: { ...poderes.value },
})
const nombreJugador = ref('')
const codigoUnirse = ref('')
const partidasActivas = ref([])
const cargando = ref(false)
const error = ref('')
// La espera puede durar veinte segundos: el boton tiene que decir que esta pasando algo.
const rotulo = (texto) => (cargando.value ? tr('Preparando el mundo…') : texto)

// Se leen del backend (no se hardcodean acá) para no duplicar ni las
// dificultades disponibles ni sus descripciones: si el balance cambia, esta
// pantalla no queda desactualizada. dificultadIA arranca en null y se fija
// al default recien cuando llega la respuesta.
const dificultadesIA = ref([])
const dificultadIA = ref(null)
// Jugando solo hay una opcion mas, que no es del backend: elige una de las suyas segun como te fue.
const dificultadSolo = ref('adaptativa')
const opcionesSolo = computed(() => [
  { tipo: 'adaptativa', nombre: tr('Se adapta a vos'), descripcion: tr('Si ganás, la próxima es más difícil; si perdés, más fácil.') },
  ...dificultadesIA.value,
])

// Razas: tambien salen del backend, con sus bonos, para no duplicar numeros que
// cambian con el balance. Se elige al unirse (crear, jugar solo o unirse con codigo).
// Cargos: el Jefe de Estado lleva las relaciones con otros paises; el Jefe de
// Gobierno, lo interno. Se puede asumir uno o los dos; lo que no asumas lo lleva
// la maquina. Sin ninguno sos un ciudadano: la maquina gobierna y vos apoyas o protestas.
const esJefeEstado = ref(true)
const esJefeGobierno = ref(true)
const cargosElegidos = () => [
  ...(esJefeEstado.value ? ['estado'] : []),
  ...(esJefeGobierno.value ? ['gobierno'] : [])
]

const razas = ref([])
const raza = ref(null)
const resumenPerfil = computed(() => {
  const elegida = razas.value.find(r => r.tipo === raza.value)
  const cargo = esJefeEstado.value && esJefeGobierno.value ? tr('Estado y Gobierno')
    : esJefeEstado.value ? tr('Estado')
      : esJefeGobierno.value ? tr('Gobierno') : tr('ciudadano')
  return [elegida && `${elegida.icono} ${elegida.nombre}`, cargo].filter(Boolean).join(' · ')
})

const NOMBRE_RECURSO = {
  food: tr('comida'), gold: tr('oro'), wood: tr('madera'), stone: tr('piedra'), science: tr('ciencia'), culture: tr('cultura')
}
const signo = (n) => (n > 0 ? `+${n}` : `${n}`)

// Resume lo que gana y lo que paga una raza, en el orden en que se leen mejor:
// primero las ventajas. Devuelve [{ texto, bueno }] para colorearlas.
const efectosDe = (r) => {
  const efectos = []
  for (const [recurso, fraccion] of Object.entries(r.produccionPorcentual ?? {})) {
    efectos.push({ texto: `${signo(Math.round(fraccion * 100))}% ${NOMBRE_RECURSO[recurso] ?? recurso}`, bueno: fraccion > 0 })
  }
  if (r.bonoAtaqueUnidades) efectos.push({ texto: tr('{0} ataque', [signo(r.bonoAtaqueUnidades)]), bueno: r.bonoAtaqueUnidades > 0 })
  if (r.bonoDefensaUnidades) efectos.push({ texto: tr('{0} defensa de tropas', [signo(r.bonoDefensaUnidades)]), bueno: r.bonoDefensaUnidades > 0 })
  if (r.bonoDefensaCiudad) efectos.push({ texto: tr('{0}% defensa de ciudades', [signo(Math.round(r.bonoDefensaCiudad * 100))]), bueno: r.bonoDefensaCiudad > 0 })
  if (r.visionExtra) efectos.push({ texto: tr('{0} visión', [signo(r.visionExtra)]), bueno: r.visionExtra > 0 })
  return efectos.sort((a, b) => Number(b.bueno) - Number(a.bueno))
}

// Cuando el jugador CREA una partida no entra directo: queda en esta sala de espera
// con el codigo a la vista, porque hasta que alguien llame a `iniciar` el mapa esta
// 100% cubierto por la niebla y no habria nada que mirar.
const salaDeEspera = ref(null) // { id, codigo, jugadorId, token, vista } | null

const cargarPartidas = async () => {
  try {
    partidasActivas.value = (await listarPartidas()).filter(p => p.estado === 'esperando')
  } catch {
    // lista opcional; si falla, se muestra vacia sin bloquear el lobby
    partidasActivas.value = []
  }
}

// `crypto.randomUUID` SOLO existe en contexto seguro (HTTPS o localhost). Al abrir el
// juego por HTTP desde la IP de la red (tablets, celulares) es `undefined` y reventaba
// antes de llamar a `unirse`, con el mensaje enganosos "No se pudo crear la partida".
// El respaldo no necesita ser criptografico: es un id de jugador, no un secreto.
const nuevoId = () =>
  window.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`

const unirseAPartida = async (idOCodigo, codigoConocido = null) => {
  const jugadorId = nuevoId()
  const { vista, token } = await unirse(idOCodigo, {
    id: jugadorId,
    nombre: nombreJugador.value,
    civilizacion: nombreJugador.value,
    raza: raza.value,
    cargos: cargosElegidos()
  })
  return { id: vista.id, codigo: codigoConocido ?? idOCodigo, jugadorId, token, vista }
}

const crear = async () => {
  if (!nombrePartida.value || !nombreJugador.value) {
    error.value = tr('Completá el nombre de la partida y tu nombre.')
    return
  }
  error.value = ''
  cargando.value = true
  try {
    const { id, codigo } = await crearPartida({
      nombre: nombrePartida.value,
      bots: botsConGente.value,
      dificultadIA: dificultadIA.value,
      config: { ...configElegida(), idioma },
    })
    salaDeEspera.value = await unirseAPartida(id, codigo)
    await cargarPartidas()
  } catch (err) {
    error.value = err.mensaje || tr('No se pudo crear la partida.')
  } finally {
    cargando.value = false
  }
}

// Jugar contra la maquina no necesita sala de espera: el bot se agrega solo
// al unirse (ver MapGameService#_unirse), asi que apenas el humano entra ya
// hay 2 jugadores y se puede arrancar directo, sin un codigo que mostrarle a
// nadie ni un boton "iniciar" esperando a alguien que nunca va a llegar.
const jugarContraIA = async () => {
  if (!nombreJugador.value) {
    error.value = tr('Ingresá tu nombre antes de jugar.')
    return
  }
  error.value = ''
  cargando.value = true
  const seAdapta = dificultadSolo.value === 'adaptativa'
  try {
    const { id, codigo } = await crearPartida({
      nombre: nombrePartida.value || tr('Partida en solitario'),
      contraIA: true,
      bots: botsSolo.value,
      dificultadIA: seAdapta ? dificultadParaVos() : dificultadSolo.value,
      config: { ...configElegida(), idioma },
    })
    const sesion = await unirseAPartida(id, codigo)
    await iniciar(id)
    if (seAdapta) anotarPartida(id)
    emit('partida-unida', sesion)
  } catch (err) {
    error.value = err.mensaje || tr('No se pudo iniciar la partida contra la máquina.')
  } finally {
    cargando.value = false
  }
}

const iniciarPartida = async () => {
  error.value = ''
  cargando.value = true
  try {
    await iniciar(salaDeEspera.value.id)
    emit('partida-unida', salaDeEspera.value)
  } catch (err) {
    error.value = err.mensaje || tr('No se pudo iniciar la partida.')
  } finally {
    cargando.value = false
  }
}

const unirseConCodigo = async (codigo) => {
  if (!nombreJugador.value) {
    error.value = tr('Ingresá tu nombre antes de unirte.')
    return
  }
  error.value = ''
  cargando.value = true
  try {
    emit('partida-unida', await unirseAPartida(codigo, codigo))
  } catch (err) {
    error.value = err.mensaje || tr('No se pudo unir a la partida.')
  } finally {
    cargando.value = false
  }
}

const cargarConstantes = async () => {
  try {
    const {
      dificultadesIA: lista, razas: listaRazas, limitesTamanoMapa, poderes: todosLosPoderes,
      limitesPorcentajeVictoria, limitesRondas: limitesDeRondas,
    } = await obtenerConstantes()
    listaPoderes.value = todosLosPoderes || []
    if (limitesTamanoMapa) limitesTamano.value = limitesTamanoMapa
    if (limitesPorcentajeVictoria) limitesPorcentaje.value = limitesPorcentajeVictoria
    if (limitesDeRondas) limitesRondas.value = limitesDeRondas
    dificultadesIA.value = lista || []
    dificultadIA.value = lista?.find(d => d.porDefecto)?.tipo ?? lista?.[0]?.tipo ?? null
    razas.value = listaRazas || []
    raza.value = razas.value[0]?.tipo ?? null
  } catch {
    // Sin la lista, los selectores no se muestran: crearPartida ya cae al
    // default del backend si dificultadIA llega null/invalido, y unirse sin
    // raza juega sin bonos (como antes de que existieran).
    dificultadesIA.value = []
    razas.value = []
  }
}

// Al entrar o salir de una sala online cambia QUIEN responde (el servidor o el navegador del
// anfitrion), asi que las constantes y la lista de partidas se piden de nuevo.
const alCambiarSala = async () => {
  cargarConstantes()
  await cargarPartidas()
}

onMounted(async () => {
  cargarConstantes()
  await cargarPartidas()
  // Si alguien de la casa ya creo una partida, lo probable es que vengas a unirte.
  if (partidasActivas.value.length) modo.value = 'unirse'
})
</script>

<template>
  <div class="map-lobby">
    <h1>{{ tr('🗺️ Modo mapa') }}</h1>

    <div v-if="error" class="lobby-error" role="alert">{{ error }}</div>

    <!-- Sala de espera: ya creo la partida, espera a los demas antes de iniciar -->
    <section v-if="salaDeEspera" class="panel">
      <h2>{{ tr('Partida creada') }}</h2>
      <p class="ayuda">{{ tr('Pasales este código para que se unan:') }}</p>
      <p class="codigo">{{ salaDeEspera.codigo }}</p>
      <p class="ayuda">
        {{ tr('Cuando estén todos adentro, iniciá la partida. El mapa recién se descubre al iniciar.') }}
      </p>
      <button class="btn-primary" :disabled="cargando" :aria-busy="cargando" @click="iniciarPartida">
        {{ rotulo(tr('Iniciar partida')) }}
      </button>
    </section>

    <template v-else>
      <label class="field campo-nombre">
        {{ tr('Tu nombre / civilización') }}
        <input v-model="nombreJugador" type="text" :placeholder="tr('Incas')" />
      </label>

      <MapSalaOnline @cambio="alCambiarSala" />

      <div class="modos" role="tablist" :aria-label="tr('Cómo querés jugar')">
        <button
          v-for="m in MODOS"
          :key="m.valor"
          role="tab"
          :aria-selected="modo === m.valor"
          :class="['modo', { elegido: modo === m.valor }]"
          @click="modo = m.valor"
        >{{ m.etiqueta }}</button>
      </div>

      <details class="panel plegable">
        <summary>{{ tr('Apariencia') }} <small>{{ TEMAS.find(t => t.id === tema).nombre }}</small></summary>
        <MapTema />
      </details>

      <details class="panel plegable">
        <summary>{{ tr('Tu raza y cargo') }} <small>{{ resumenPerfil }}</small></summary>
        <h3 class="titulo-mecanicas">{{ tr('Tu cargo') }}</h3>
        <div class="cargo-lista">
          <label class="cargo-opcion" :class="{ elegida: esJefeEstado }">
            <input v-model="esJefeEstado" type="checkbox" />
            <span class="raza-nombre">{{ tr('🌐 Jefe de Estado') }}</span>
            <small>{{ tr('Llevás las relaciones con otros países: guerra, ejércitos y alianzas.') }}</small>
          </label>
          <label class="cargo-opcion" :class="{ elegida: esJefeGobierno }">
            <input v-model="esJefeGobierno" type="checkbox" />
            <span class="raza-nombre">{{ tr('🏛️ Jefe de Gobierno') }}</span>
            <small>{{ tr('Llevás lo interno: ciudades, edificios, ciencia, cultura, gobierno y moneda.') }}</small>
          </label>
        </div>
        <small v-if="!esJefeEstado && !esJefeGobierno" class="cargo-nota">
          {{ tr('🧑 Ciudadano: la máquina gobierna tu país y los turnos pasan solos. Vos salís a apoyar o a protestar.') }}
        </small>
        <small v-else class="cargo-nota">{{ tr('Lo que no asumas lo lleva la máquina por vos al terminar tu turno.') }}</small>

        <!-- La raza vale para las tres formas de entrar (solo, crear, unirse). Cada
             una gana algo y paga algo: por eso se muestran las dos cosas. -->
        <template v-if="razas.length && (modo === 'unirse' || mecanicas.razas)">
          <h3 class="titulo-mecanicas">{{ tr('Tu raza') }}</h3>
          <div class="raza-lista" role="radiogroup" :aria-label="tr('Raza')">
            <label
              v-for="r in razas"
              :key="r.tipo"
              class="raza-opcion"
              :class="{ elegida: raza === r.tipo }"
            >
              <input type="radio" name="raza" :value="r.tipo" v-model="raza" />
              <span class="raza-nombre">{{ r.icono }} {{ r.nombre }}</span>
              <small>{{ r.descripcion }}</small>
              <span class="raza-efectos">
                <span
                  v-for="ef in efectosDe(r)"
                  :key="ef.texto"
                  :class="['efecto', ef.bueno ? 'efecto-bueno' : 'efecto-malo']"
                >{{ ef.texto }}</span>
              </span>
            </label>
          </div>
        </template>
      </details>

      <!-- Un solo estado para los dos caminos (Jugar solo y Crear partida). Al
           unirse manda la partida ajena, asi que ahi no se ofrece. -->
      <details v-if="modo !== 'unirse'" class="panel plegable">
        <summary>{{ tr('Mapa y mecánicas') }} <small>{{ tamanoMapa }}×{{ rectangular ? altoMapa : tamanoMapa }}, {{ resumenMecanicas }}</small></summary>
        <h3 class="titulo-mecanicas">{{ tr('Tamaño del mapa') }}</h3>
        <MapTamano
          v-model="tamanoMapa" :min="limitesTamano.min" :max="limitesTamano.max"
          :lado="rectangular ? 'ancho' : null" :otro="rectangular ? altoMapa : null"
        />
        <label class="field field-check">
          <input v-model="rectangular" type="checkbox" />
          <span>{{ tr('Mapa rectangular (ancho y alto distintos)') }}</span>
        </label>
        <MapTamano
          v-if="rectangular"
          v-model="altoMapa" :min="limitesTamano.min" :max="limitesTamano.max"
          lado="alto" :otro="tamanoMapa"
        />
        <label class="field">
          {{ tr('Dominación para ganar (% del mundo, {0} a {1})', [limitesPorcentaje.min, limitesPorcentaje.max]) }}
          <input
            type="number" inputmode="numeric" :min="limitesPorcentaje.min" :max="limitesPorcentaje.max"
            :value="porcentajeVictoria"
            @change="porcentajeVictoria = fijarEntero($event.target.value, limitesPorcentaje, 60); $event.target.value = porcentajeVictoria"
          />
        </label>
        <p v-if="porcentajeVictoria >= 90" class="ayuda-config">
          {{ tr('Con un porcentaje tan alto la partida puede no terminar nunca: conviene poner un límite de rondas.') }}
        </p>
        <label class="field field-check">
          <input v-model="sinLimite" type="checkbox" />
          <span>{{ tr('Sin límite de rondas') }}</span>
        </label>
        <label v-if="!sinLimite" class="field">
          {{ tr('Rondas exactas ({0} a {1})', [limitesRondas.min, limitesRondas.max]) }}
          <input
            type="number" inputmode="numeric" :min="limitesRondas.min" :max="limitesRondas.max"
            :value="limiteRondas"
            @change="limiteRondas = fijarEntero($event.target.value, limitesRondas, 60); $event.target.value = limiteRondas"
          />
        </label>
        <label v-if="!sinLimite" class="field">
          {{ tr('Al llegar al límite gana quien tenga') }}
          <select v-model="criterioFinal">
            <option v-for="c in CRITERIOS" :key="c.valor" :value="c.valor">{{ c.etiqueta }}</option>
          </select>
        </label>
        <p class="ayuda-config">
          {{ tr('Sin límite de rondas la partida solo termina por dominación o siendo el último en pie.') }}
        </p>
        <label class="field field-check">
          <input v-model="islas" type="checkbox" />
          <span>{{ tr('Mapa de islas') }}</span>
        </label>
        <p class="ayuda-config">
          {{ tr('La mitad del mundo es mar y cada uno empieza en una isla distinta. Para tocar al rival hay que construir un puerto y cruzar en transporte. Si la semilla no da dos islas grandes, la partida arranca como una normal.') }}
        </p>
        <h3 class="titulo-mecanicas">{{ tr('Mecánicas') }}</h3>
        <MapMecanicas v-model="mecanicas" v-model:poderes="poderes" :lista-poderes="listaPoderes" />
      </details>

      <section v-if="modo === 'solo'" class="panel panel-ia">
        <p class="ayuda">{{ tr('Sin esperar a nadie: la máquina controla a tus rivales.') }}</p>
        <label class="field">
          {{ tr('Rivales') }}
          <select v-model.number="botsSolo">
            <option v-for="n in BOTS_SOLO" :key="n" :value="n">{{ n === 1 ? tr('1 máquina') : tr('{0} máquinas', [n]) }}</option>
          </select>
        </label>

        <div v-if="dificultadesIA.length" class="dificultad-lista" role="radiogroup" :aria-label="tr('Dificultad')">
          <label
            v-for="d in opcionesSolo"
            :key="d.tipo"
            class="dificultad-opcion"
            :class="{ elegida: dificultadSolo === d.tipo }"
          >
            <input type="radio" name="dificultadIA" :value="d.tipo" v-model="dificultadSolo" />
            <span class="dificultad-nombre">{{ d.nombre }}</span>
            <small>{{ d.descripcion }}</small>
          </label>
        </div>

        <button class="btn-primary" :disabled="cargando" :aria-busy="cargando" @click="jugarContraIA">
          {{ rotulo(tr('Jugar contra la máquina')) }}
        </button>
      </section>

      <section v-if="modo === 'crear'" class="panel">
        <label class="field">
          {{ tr('Nombre de la partida') }}
          <input v-model="nombrePartida" type="text" :placeholder="tr('Mi partida')" />
        </label>
        <label class="field">
          {{ tr('Máquinas') }}
          <select v-model.number="botsConGente">
            <option v-for="n in BOTS_CON_GENTE" :key="n" :value="n">
              {{ n === 0 ? tr('Ninguna (solo personas)') : n === 1 ? tr('1 máquina') : tr('{0} máquinas', [n]) }}
            </option>
          </select>
        </label>
        <label v-if="botsConGente > 0 && dificultadesIA.length" class="field">
          {{ tr('Dificultad de las máquinas') }}
          <select v-model="dificultadIA">
            <option v-for="d in dificultadesIA" :key="d.tipo" :value="d.tipo">{{ d.nombre }}</option>
          </select>
        </label>
        <p class="ayuda-config">
          {{ tr('Las máquinas juegan como un jugador más, junto con las personas que se unan con el código.') }}
        </p>
        <label class="field">
          {{ tr('Turnos') }}
          <select v-model="modoTurno">
            <option v-for="m in MODOS_TURNO" :key="m.valor" :value="m.valor">{{ m.etiqueta }}</option>
          </select>
        </label>
        <p class="ayuda-config">
          {{ tr('Todos a la vez: cada uno mueve cuando quiere y la ronda termina cuando todos tocaron "Terminar turno". De a uno: se juega por orden, como antes.') }}
        </p>
        <button class="btn-primary" :disabled="cargando" :aria-busy="cargando" @click="crear">{{ rotulo(tr('Crear')) }}</button>
      </section>

      <template v-if="modo === 'unirse'">
        <section class="panel">
          <label class="field">
            {{ tr('Código de la partida') }}
            <input v-model="codigoUnirse" type="text" maxlength="6" :placeholder="tr('ABC123')" />
          </label>
          <button
            class="btn-primary"
            :disabled="cargando || !codigoUnirse"
            :aria-busy="cargando"
            @click="unirseConCodigo(codigoUnirse)"
          >
            {{ rotulo(tr('Unirse')) }}
          </button>
        </section>

        <section v-if="partidasActivas.length > 0" class="panel">
          <h2>{{ tr('Partidas esperando jugadores') }}</h2>
          <ul class="partidas-lista">
            <li v-for="p in partidasActivas" :key="p.id">
              <span>{{ p.nombre }} ({{ p.codigo }})</span>
              <button class="btn-secondary" :disabled="cargando" @click="unirseConCodigo(p.codigo)">
                {{ tr('Unirse') }}
              </button>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
/* Fija como la partida: el fondo del tema cubre el degradado general de la app. */
.map-lobby {
  position: fixed;
  inset: 0;
  z-index: 1;
  overflow-y: auto;
  background: rgb(var(--t-fondo));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem 2rem 2rem;
  color: rgb(var(--t-texto));
}

.panel {
  background: rgb(var(--t-tinta) / 0.05);
  border: 1px solid rgb(var(--t-tinta) / 0.1);
  border-radius: calc(var(--t-radio) * 12px);
  padding: 1.25rem;
  width: 100%;
  max-width: 420px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
}

.field input, .field select {
  background: rgb(var(--t-control));
  border: 1px solid rgb(var(--t-tinta) / 0.15);
  border-radius: calc(var(--t-radio) * 6px);
  padding: 0.5rem;
  min-height: 44px;
  color: rgb(var(--t-texto));
}

.campo-nombre { width: 100%; max-width: 420px; margin-bottom: 0; }

.modos { display: flex; gap: 0.3rem; width: 100%; max-width: 420px; }
.modo {
  flex: 1; min-height: 44px; border-radius: calc(var(--t-radio) * 6px); cursor: pointer; font-size: 0.85rem;
  background: rgb(var(--t-tinta) / 0.06); color: rgb(var(--t-texto)); border: 1px solid rgb(var(--t-tinta) / 0.15);
}
.modo.elegido { border-color: rgb(var(--t-exito)); background: rgb(var(--t-exito) / 0.18); }

.plegable { padding: 0 1.25rem; }
.plegable[open] { padding-bottom: 1rem; }
.plegable summary {
  display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;
  min-height: 44px; padding: 0.4rem 0; cursor: pointer; font-weight: 600;
}
.plegable summary small { color: rgb(var(--t-texto-suave)); font-weight: 400; margin-left: auto; }

.codigo {
  font-size: 2rem;
  font-weight: bold;
  letter-spacing: 0.3rem;
  color: rgb(var(--t-info));
  margin: 0.5rem 0;
  text-align: center;
}

.ayuda {
  color: rgb(var(--t-texto-suave));
  font-size: 0.85rem;
  margin: 0.25rem 0;
}

/* Se separa visualmente del resto: es el camino mas rapido (un solo click,
   sin nombre de partida ni codigo que compartir), asi que conviene que se
   note distinto en vez de mezclarse con "crear" y "unirse". */
.panel-ia {
  border-color: rgb(var(--t-exito) / 0.35);
  background: rgb(var(--t-exito) / 0.08);
}

.field-check { flex-direction: row; align-items: center; gap: 0.5rem; }
.field-check input { width: auto; }

.titulo-mecanicas {
  margin: 0.75rem 0 0.25rem;
  font-size: 1rem;
}

.ayuda-config {
  margin: 0.25rem 0 0.75rem;
  font-size: 0.8rem;
  color: rgb(var(--t-texto-tenue));
}

.dificultad-lista {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0.5rem 0 0.9rem;
}

.dificultad-opcion {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 0.5rem;
  align-items: baseline;
  background: rgb(var(--t-tinta) / 0.05);
  border: 1px solid rgb(var(--t-tinta) / 0.12);
  border-radius: calc(var(--t-radio) * 8px);
  padding: 0.45rem 0.6rem;
  cursor: pointer;
  font-size: 0.85rem;
}

.dificultad-opcion.elegida {
  border-color: rgb(var(--t-exito) / 0.6);
  background: rgb(var(--t-exito) / 0.12);
}

.dificultad-nombre { font-weight: 600; }
.dificultad-opcion small { grid-column: 2; opacity: 0.7; }

.cargo-lista { display: flex; flex-direction: column; gap: 0.4rem; }
.cargo-opcion {
  display: grid; grid-template-columns: auto 1fr; column-gap: 0.5rem; align-items: center;
  padding: 0.5rem 0.6rem; border-radius: calc(var(--t-radio) * 6px); border: 1px solid rgb(var(--t-tinta) / 0.2); cursor: pointer;
}
.cargo-opcion.elegida { border-color: rgb(var(--t-exito)); background: rgb(var(--t-exito) / 0.12); }
.cargo-opcion small { grid-column: 2; opacity: 0.7; }
.cargo-nota { opacity: 0.7; }
.raza-lista {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.raza-opcion {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 0.5rem;
  row-gap: 0.2rem;
  align-items: baseline;
  background: rgb(var(--t-tinta) / 0.05);
  border: 1px solid rgb(var(--t-tinta) / 0.12);
  border-radius: calc(var(--t-radio) * 8px);
  padding: 0.5rem 0.6rem;
  cursor: pointer;
  font-size: 0.85rem;
}

.raza-opcion.elegida {
  border-color: rgb(var(--t-info) / 0.7);
  background: rgb(var(--t-info) / 0.14);
}

.raza-nombre { font-weight: 600; }
.raza-opcion small { grid-column: 2; opacity: 0.7; }
.raza-efectos { grid-column: 2; display: flex; flex-wrap: wrap; gap: 0.3rem; }
.efecto { font-size: 0.75rem; border-radius: calc(var(--t-radio) * 4px); padding: 0.05rem 0.4rem; }
.efecto-bueno { background: rgb(var(--t-exito) / 0.18); color: rgb(var(--t-exito)); }
.efecto-malo { background: rgb(var(--t-peligro) / 0.18); color: rgb(var(--t-peligro)); }

.btn-primary {
  background: rgb(var(--t-cta));
  color: rgb(var(--t-sobre-cta));
  border: none;
  border-radius: calc(var(--t-radio) * 6px);
  padding: 0.6rem 1rem;
  min-height: 44px;
  width: 100%;
  cursor: pointer;
}

.btn-primary:disabled {
  opacity: 0.75;
  cursor: not-allowed;
}

.btn-secondary {
  background: rgb(var(--t-tinta) / 0.1);
  color: rgb(var(--t-texto));
  border: 1px solid rgb(var(--t-tinta) / 0.15);
  border-radius: calc(var(--t-radio) * 6px);
  padding: 0.4rem 0.8rem;
  min-height: 44px;
  cursor: pointer;
}

.partidas-lista {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.partidas-lista li {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.lobby-error {
  background: rgb(var(--t-peligro) / 0.15);
  color: rgb(var(--t-peligro));
  border-radius: calc(var(--t-radio) * 6px);
  padding: 0.6rem 1rem;
  max-width: 420px;
}

@media (max-width: 640px) {
  .map-lobby { padding: 1rem; gap: 0.75rem; }
}
</style>

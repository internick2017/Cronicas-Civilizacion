<!-- frontend/src/components/mapa/MapCiudadMenu.vue -->
<script setup>
import { computed, ref } from 'vue'
import { recursoDe, textoCosto as textoCostoEn, textoFalta } from './recursos.js'
import { tr } from '../../i18n/idioma.js'

const props = defineProps({
  vista: { type: Object, required: true },
  jugadorId: { type: String, required: true },
  posicion: { type: Object, required: true },
  constantes: { type: Object, required: true } // {edificios: [...], unidades: [...], tecnologias: [...]}
})
const emit = defineEmits(['construir', 'reclutar', 'mejorar', 'renombrar', 'hacerCapital', 'cerrar'])

// Los costos NO se copian del backend: llegan por prop desde MapSession, que
// los pide a GET /api/map/constantes. Una sola fuente de verdad.
// Sirven solo para DESHABILITAR botones; el backend vuelve a validar todo.
// Lo que existe en el modo de esta partida lo dice el backend (vista.reglas): un edificio que
// produce algo que no existe (la biblioteca sin ciencia) no se ofrece.
const reglas = computed(() => props.vista.reglas ?? { tecnologias: true, mejorasCiudad: true, recursosActivos: null })
const existe = (recurso) => !reglas.value.recursosActivos || reglas.value.recursosActivos.includes(recurso)
const EDIFICIOS = computed(() =>
  (props.constantes.edificios || []).filter(e => Object.keys(e.produccion || {}).every(existe)))
const UNIDADES = computed(() => (props.constantes.unidades || []).filter(u => reglas.value.armada !== false || u.tipo !== 'warship'))

const tile = computed(() =>
  props.vista.mapa[props.posicion.y * props.vista.config.tamanoMapa + props.posicion.x]
)
const recursos = computed(() =>
  props.vista.jugadores.find(j => j.id === props.jugadorId)?.recursos || {}
)
// Los precios en oro se leen en la moneda propia del jugador.
const moneda = computed(() => props.vista.jugadores.find(j => j.id === props.jugadorId)?.moneda ?? null)
const textoCosto = (costo) => textoCostoEn(costo, moneda.value)
const tieneBarracks = computed(() => (tile.value?.ciudad?.edificios || []).includes('barracks'))
const tienePuerto = computed(() => (tile.value?.ciudad?.edificios || []).includes('port'))

// El mar pegado a esta ciudad. Se mira el terreno de los cuatro vecinos
// ortogonales, igual que `esCostera` en el dominio, y por la misma definicion:
// el rio NO cuenta, porque se vadea y no se navega.
const marAdyacente = computed(() => {
  const t = props.vista.config.tamanoMapa
  const h = props.vista.config.altoMapa ?? t
  const { x, y } = props.posicion
  return [[0, -1], [0, 1], [-1, 0], [1, 0]]
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter(p => p.x >= 0 && p.y >= 0 && p.x < t && p.y < h)
    .map(p => props.vista.mapa[p.y * t + p.x])
    .filter(tile => tile?.terreno === 'water')
})
const esCostera = computed(() => marAdyacente.value.length > 0)
const yaConstruido = (edificio) => (tile.value?.ciudad?.edificios || []).includes(edificio)
const misTecnologias = computed(() =>
  props.vista.jugadores.find(j => j.id === props.jugadorId)?.tecnologias || []
)
const nombreTecnologia = (tipo) =>
  (props.constantes.tecnologias || []).find(t => t.tipo === tipo)?.nombre || tipo

// La inflacion (problema social) encarece todo. El backend manda el multiplicador
// del jugador y redondea HACIA ARRIBA, igual que escalarCosto en el dominio.
const multiplicador = computed(() =>
  props.vista.jugadores.find(j => j.id === props.jugadorId)?.multiplicadorCostos ?? 1
)
const escalar = (costo) =>
  multiplicador.value === 1
    ? costo
    : Object.fromEntries(Object.entries(costo).map(([r, m]) => [r, Math.ceil(m * multiplicador.value - 1e-9)]))

const falta = (costo) => textoFalta(costo, recursos.value, moneda.value)

// Abre en lo mas urgente: sin tropa en la casilla, reclutar. Con guarnicion no
// se puede reclutar tierra, asi que construir.
const PESTANAS = [
  { valor: 'construir', etiqueta: tr('Construir') },
  { valor: 'reclutar', etiqueta: tr('Reclutar') },
  { valor: 'ciudad', etiqueta: tr('Ciudad') },
]
const pestana = ref(tile.value?.ejercito ? 'construir' : 'reclutar')

// Nada que cueste recursos se compra con un solo toque: el primero lo deja
// PENDIENTE y muestra que se va a gastar y cuanto queda; el segundo confirma.
const pendiente = ref(null) // { titulo, costo, confirmar } | null
const pedir = (titulo, costo, confirmar) => { pendiente.value = { titulo, costo, confirmar } }
const confirmar = () => {
  const compra = pendiente.value
  pendiente.value = null
  compra?.confirmar()
}
const quedaTras = (costo) =>
  Object.entries(costo)
    .map(([r, m]) => `${recursoDe(r, moneda.value)?.icono ?? r} ${(recursos.value[r] || 0) - m}`)
    .join(' · ')

const motivoEdificio = (ed) => {
  if (yaConstruido(ed.tipo)) return tr('ya construido')
  if (ed.requiereCosta && !esCostera.value) return tr('requiere mar al lado')
  if (reglas.value.tecnologias && ed.requiereTecnologia && !misTecnologias.value.includes(ed.requiereTecnologia)) {
    return tr('requiere {0}', [nombreTecnologia(ed.requiereTecnologia)])
  }
  return falta(escalar(ed.costo))
}

// El cuartel abarata y potencia lo reclutado EN esa ciudad (ver el
// comentario en constantes.js#CUARTEL): sin esto el boton mostraria el
// precio y el movimiento de lista aunque el backend vaya a cobrar/dar otra
// cosa, y lo que dice que falta podria estar mal si el precio real (con descuento)
// si te alcanza.
const cuartel = computed(() => props.constantes.cuartel || null)
// El buque queda FUERA del bono del cuartel, igual que en reglas/militar.js:
// un cuartel entrena tropa, no marineros. Si la vista lo aplicara igual,
// mostraria un precio que el backend no va a cobrar.
const conBonoCuartel = (u) => tieneBarracks.value && cuartel.value && !u.naval
const conDescuento = (costo, fraccion) =>
  Object.fromEntries(Object.entries(costo).map(([r, m]) => [r, Math.round(m * (1 - fraccion))]))
// El estado de excepcion abarata la tropa despues del cuartel, igual que reglas/militar.js.
const enEmergencia = computed(() =>
  (props.vista.jugadores.find(j => j.id === props.jugadorId)?.emergenciaHasta ?? -1) >= props.vista.turno)
const costoReal = (costoBase, u) => {
  const conCuartel = conBonoCuartel(u) ? conDescuento(costoBase, cuartel.value.descuentoReclutar) : costoBase
  return escalar(enEmergencia.value
    ? conDescuento(conCuartel, props.constantes.efectosPoderes.emergencia.descuentoReclutar)
    : conCuartel)
}
const movimientoReal = (u) =>
  u.movimiento + (conBonoCuartel(u) ? cuartel.value.bonoMovimiento : 0)

const motivoUnidad = (u) => {
  // Un buque no ocupa la casilla de la ciudad, nace en el mar de al lado: que
  // haya guarnicion parada en la ciudad no lo bloquea (ver reglas/militar.js).
  if (!u.naval && tile.value?.ejercito) return tr('casilla ocupada')
  if (u.requiereBarracks && !tieneBarracks.value) return tr('requiere cuartel')
  if (u.requierePuerto && !tienePuerto.value) return tr('requiere puerto')
  if (u.naval && !marAdyacente.value.some(m => !m.ejercito)) return tr('sin mar libre donde botarlo')
  if (reglas.value.tecnologias && u.requiereTecnologia && !misTecnologias.value.includes(u.requiereTecnologia)) {
    return tr('requiere {0}', [nombreTecnologia(u.requiereTecnologia)])
  }
  return falta(costoReal(u.costo, u))
}

// Mejorar el nivel es repetible (a diferencia de construir un edificio): el
// costo crece con el nivel actual, calculado del mismo modo que el backend
// (COSTO_MEJORA_CIUDAD(nivel) = base * nivel), asi el numero mostrado nunca
// se desincroniza de lo que realmente va a cobrar el servidor.
const nivelActual = computed(() => tile.value?.ciudad?.nivel ?? 1)
const costoMejora = computed(() => {
  const base = props.constantes.costoMejoraCiudadPorNivel || {}
  return escalar(Object.fromEntries(Object.entries(base).map(([r, m]) => [r, m * nivelActual.value])))
})
const motivoMejora = computed(() => falta(costoMejora.value))

// Renombrar es gratis. El limite de largo es el del backend
// (LARGO_MAXIMO_NOMBRE_CIUDAD en reglas/ciudades.js): aca solo evita que el
// input deje escribir de mas, el backend vuelve a validar.
const LARGO_MAXIMO_NOMBRE = 30
const nombreNuevo = ref(tile.value?.ciudad?.nombre ?? '')
const nombreLimpio = computed(() => nombreNuevo.value.trim())
const puedeRenombrar = computed(() =>
  nombreLimpio.value !== '' && nombreLimpio.value !== tile.value?.ciudad?.nombre)
const vidaCiudad = computed(() => {
  const c = tile.value?.ciudad
  return c && typeof c.salud === 'number' && c.saludMax ? `${c.salud}/${c.saludMax}` : null
})
const renombrar = () => {
  if (puedeRenombrar.value) emit('renombrar', nombreLimpio.value)
}

const esCapital = computed(() => Boolean(tile.value?.ciudad?.capital))
const instalandoseHasta = computed(() => {
  const hasta = tile.value?.ciudad?.mudanzaHasta ?? 0
  return hasta > props.vista.turno ? hasta : null
})
const capital = computed(() => props.constantes.capital || null)
const costoCapital = computed(() => escalar(capital.value?.costoMover || {}))
const motivoCapital = computed(() => falta(costoCapital.value))
</script>

<template>
  <div class="ciudad-menu">
    <div class="pestanas" role="tablist" :aria-label="tr('Secciones de la ciudad')">
      <button
        v-for="p in PESTANAS"
        :key="p.valor"
        role="tab"
        :aria-selected="pestana === p.valor"
        :class="['pestana', { elegida: pestana === p.valor }]"
        @click="pestana = p.valor"
      >{{ p.etiqueta }}</button>
    </div>

    <template v-if="pestana === 'ciudad'">
    <section>
      <h4>{{ tr('Nombre') }}</h4>
      <div class="fila-nombre">
        <input
          v-model="nombreNuevo"
          class="entrada-nombre"
          :maxlength="LARGO_MAXIMO_NOMBRE"
          :placeholder="tr('Nombre de la ciudad')"
          @keyup.enter="renombrar"
        >
        <button class="btn-secundario" :disabled="!puedeRenombrar" @click="renombrar">
          <strong>{{ tr('Renombrar') }}</strong>
        </button>
      </div>
    </section>

    <section v-if="vidaCiudad">
      <h4>{{ tr('Vida de la ciudad') }}</h4>
      <p class="vida-ciudad">❤️ {{ vidaCiudad }}</p>
    </section>

    <section v-if="capital && reglas.capital !== false">
      <h4>{{ tr('Capital') }}</h4>
      <p v-if="esCapital" class="capital">
        {{ tr('👑 Es tu capital: +{0}% de producción y +{1} de defensa.', [Math.round(capital.bonoProduccion * 100), capital.bonoDefensa]) }}
      </p>
      <button
        v-else
        class="btn-secundario"
        :disabled="motivoCapital !== null"
        @click="pedir(tr('Hacer capital esta ciudad'), costoCapital, () => emit('hacerCapital'))"
      >
        <strong>{{ tr('Hacer capital ({0})', [textoCosto(costoCapital)]) }}</strong>
        <small>{{ tr('Rinde +{0}% y defiende mejor, pero no produce nada la primera ronda.', [Math.round(capital.bonoProduccion * 100)]) }}</small>
        <em v-if="motivoCapital">{{ motivoCapital }}</em>
      </button>
      <em v-if="instalandoseHasta">{{ tr('La capital se está instalando: vuelve a producir en la ronda {0}.', [instalandoseHasta]) }}</em>
    </section>

    <section v-if="reglas.mejorasCiudad">
      <h4>{{ tr('Nivel de la ciudad') }}</h4>
      <button
        class="btn-secundario"
        :disabled="motivoMejora !== null"
        @click="pedir(tr('Mejorar la ciudad a nivel {0}', [nivelActual + 1]), costoMejora, () => emit('mejorar'))"
      >
        <strong>{{ tr('Mejorar (nivel {0} → {1})', [nivelActual, nivelActual + 1]) }}</strong>
        <small>{{ textoCosto(costoMejora) }}</small>
        <small>{{ tr('Más defensa contra ataques.') }}</small>
        <em v-if="motivoMejora">{{ motivoMejora }}</em>
      </button>
    </section>
    </template>

    <section v-if="pestana === 'construir'">
      <button
        v-for="ed in EDIFICIOS"
        :key="ed.tipo"
        class="btn-secundario"
        :disabled="motivoEdificio(ed) !== null"
        @click="pedir(tr('Construir: {0}', [ed.nombre]), escalar(ed.costo), () => emit('construir', ed.tipo))"
      >
        <strong>{{ ed.nombre }}<span v-if="ed.maravilla"> {{ ' ' + tr('★ maravilla única') }}</span></strong>
        <small>{{ textoCosto(escalar(ed.costo)) }}</small>
        <em v-if="motivoEdificio(ed)">{{ motivoEdificio(ed) }}</em>
      </button>
    </section>

    <section v-if="pestana === 'reclutar'">
      <button
        v-for="u in UNIDADES"
        :key="u.tipo"
        class="btn-secundario"
        :disabled="motivoUnidad(u) !== null"
        @click="pedir(tr('Reclutar: {0}', [u.nombre]), costoReal(u.costo, u), () => emit('reclutar', u.tipo))"
      >
        <strong>{{ u.nombre }}</strong>
        <small>{{ tr('ATQ {0} · DEF {1} · MOV {2}', [u.ataque, u.defensa, movimientoReal(u)]) }}</small>
        <small>{{ textoCosto(costoReal(u.costo, u)) }}</small>
        <em v-if="conBonoCuartel(u)" class="bono-cuartel">{{ tr('🏛️ cuartel: -{0}%, +{1} mov', [Math.round(cuartel.descuentoReclutar * 100), cuartel.bonoMovimiento]) }}</em>
        <em v-if="motivoUnidad(u)">{{ motivoUnidad(u) }}</em>
      </button>
    </section>

    <!-- Pegada abajo del dialogo: se ve sin importar hasta donde se haya bajado. -->
    <div v-if="pendiente" class="confirmar" role="alertdialog" :aria-label="tr('Confirmar compra')">
      <strong>{{ pendiente.titulo }}</strong>
      <span>{{ tr('Cuesta {0}', [textoCosto(pendiente.costo)]) }}</span>
      <small>{{ tr('Te quedaría: {0}', [quedaTras(pendiente.costo)]) }}</small>
      <div class="confirmar-botones">
        <button class="btn-confirmar" @click="confirmar">{{ tr('Sí, gastar') }}</button>
        <button class="btn-cancelar" @click="pendiente = null">{{ tr('No') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ciudad-menu { display: flex; flex-direction: column; gap: 1rem; }
.pestanas { display: flex; gap: 0.3rem; }
.pestana {
  flex: 1; min-height: 44px; border-radius: calc(var(--t-radio) * 6px); cursor: pointer; font-size: 0.85rem;
  background: rgb(var(--t-tinta) / 0.06); color: rgb(var(--t-texto)); border: 1px solid rgb(var(--t-tinta) / 0.15);
}
.pestana.elegida { border-color: rgb(var(--t-exito)); background: rgb(var(--t-exito) / 0.18); }
h4 { margin: 0 0 0.4rem; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.7; }
section { display: flex; flex-direction: column; gap: 0.35rem; }
.btn-secundario {
  background: rgb(var(--t-tinta) / 0.1); color: rgb(var(--t-texto));
  border: 1px solid rgb(var(--t-tinta) / 0.15); border-radius: calc(var(--t-radio) * 6px);
  padding: 0.5rem 0.8rem; min-height: 44px; cursor: pointer; text-align: left;
  display: flex; flex-direction: column; gap: 0.1rem; font-size: 0.85rem;
}
.btn-secundario:hover:not(:disabled) { background: rgb(var(--t-tinta) / 0.2); }
/* Lo apagado es el boton, no el motivo: es justo lo que hay que poder leer. */
.btn-secundario:disabled { background: rgb(var(--t-sombra) / 0.15); cursor: not-allowed; }
.btn-secundario:disabled strong, .btn-secundario:disabled small { opacity: 0.6; }
small { opacity: 0.7; font-size: 0.75rem; }
em { color: rgb(var(--t-alerta)); font-size: 0.75rem; font-style: normal; }
.fila-nombre { display: flex; gap: 0.4rem; }
.entrada-nombre {
  flex: 1; min-width: 0; min-height: 44px; padding: 0.4rem 0.6rem; border-radius: calc(var(--t-radio) * 6px);
  border: 1px solid rgb(var(--t-tinta) / 0.2); background: rgb(var(--t-sombra) / 0.25); color: rgb(var(--t-texto));
}
.bono-cuartel { color: rgb(var(--t-exito)); }
.capital { margin: 0; font-size: 0.85rem; }
.confirmar {
  position: sticky; bottom: -1.5rem; z-index: 1;
  margin: 0 -0.5rem; padding: 0.75rem;
  background: rgb(var(--t-panel)); border: 1px solid rgb(var(--t-aviso)); border-radius: calc(var(--t-radio) * 8px);
  display: flex; flex-direction: column; gap: 0.3rem;
  box-shadow: 0 -6px 16px rgb(var(--t-sombra) / 0.45);
}
.confirmar small { opacity: 0.8; font-size: 0.8rem; }
.confirmar-botones { display: flex; gap: 0.5rem; margin-top: 0.3rem; }
.btn-confirmar, .btn-cancelar {
  flex: 1; min-height: 44px; border-radius: calc(var(--t-radio) * 6px); cursor: pointer; font-weight: bold;
  color: rgb(var(--t-texto)); border: 1px solid rgb(var(--t-tinta) / 0.2);
}
.btn-confirmar { background: rgb(var(--t-exito-fuerte)); border-color: rgb(var(--t-exito-fuerte)); color: rgb(var(--t-sobre)); }
.btn-cancelar { background: rgb(var(--t-tinta) / 0.1); }
</style>

<!-- frontend/src/components/mapa/MapProblemas.vue -->
<script setup>
import { computed } from 'vue'
import { tr } from '../../i18n/idioma.js'

// Problemas sociales de las zonas del Estado federal: los activos, con quien los
// resuelve, y las señales de aviso (antes del limite) y de recuperacion (despues).
// Los NUMEROS (costos, rondas) salen de /api/map/constantes; solo las frases estan aca.
const props = defineProps({
  vista: { type: Object, required: true },
  jugadorId: { type: String, required: true },
  constantes: { type: Object, required: true }
})

const FRASE_AVISO = {
  inseguridad: tr('crece la inseguridad en'),
  desempleo: tr('empiezan a faltar empleos en'),
  inflacion: tr('suben los precios en'),
  pobreza: tr('crece la pobreza en'),
  salud: tr('los hospitales no dan abasto en'),
  educacion: tr('bajan los niveles educativos en'),
  infraestructura: tr('falta infraestructura y vivienda en'),
  corrupcion: tr('crecen los rumores de corrupción en'),
  clima: tr('se agrava la escasez de agua en'),
  inmigracion: tr('aumenta la presión en la frontera de'),
}
const FRASE_RECUPERACION = {
  inseguridad: tr('vuelve la calma en'),
  desempleo: tr('se recupera el empleo en'),
  inflacion: tr('se frenan los precios en'),
  pobreza: tr('mejora la situación social en'),
  salud: tr('se recupera la salud pública en'),
  educacion: tr('mejora la educación en'),
  infraestructura: tr('avanzan las obras en'),
  corrupcion: tr('se limpia la administración en'),
  clima: tr('vuelve el agua en'),
  inmigracion: tr('se ordena la frontera de'),
}

const yo = computed(() => props.vista.jugadores.find(j => j.id === props.jugadorId))
const problemas = computed(() => yo.value?.problemas || [])
const senales = computed(() => yo.value?.senales || [])
const avisos = computed(() => senales.value.filter(s => s.estado === 'aviso'))
const recuperaciones = computed(() => senales.value.filter(s => s.estado === 'recuperacion'))

const nombreProblema = (tipo) =>
  (props.constantes.problemasSociales || []).find(p => p.tipo === tipo)?.nombre || tipo
const nombreCiudad = (c) =>
  props.vista.mapa.find(t => t.x === c.x && t.y === c.y)?.ciudad?.nombre || `(${c.x}, ${c.y})`
const lista = (ciudades) => ciudades.map(nombreCiudad).join(', ')

const subdivisiones = computed(() => yo.value?.subdivisiones || [])
// El backend manda el resolutor, el costo y las rondas de HOY (con el arbol actual): lo que se
// muestra es lo que se va a cobrar, aunque el arbol se haya reorganizado desde que surgio.
const resolutor = (p) => {
  const sub = subdivisiones.value.find(s => s.id === p.resolutorActual)
  return sub ? sub.nombre : tr('el País')
}
</script>

<template>
  <div class="problemas">
    <small>
      {{ tr('Cada zona acumula problemas sociales. Antes de explotar dan') }} <strong>{{ tr('señales') }}</strong>{{ tr(': podés prevenirlos (cuartel, granero, biblioteca, mercado). Si explotan, los resuelve solo la subdivisión más chica que cubra la zona, pagando oro.') }}
    </small>

    <template v-if="problemas.length">
      <h5>{{ tr('Problemas activos') }}</h5>
      <div v-for="p in problemas" :key="p.id" class="problema">
        <strong>{{ nombreProblema(p.tipo) }}</strong>
        <small>
          {{ tr('en {0} · gravedad {1} · lo resuelve {2}', [lista(p.ciudades), p.gravedad, resolutor(p)]) }}
          <template v-if="p.rondasRestantes > 0">{{ p.rondasRestantes === 1 ? tr('en 1 ronda') : tr('en {0} rondas', [p.rondasRestantes]) }}</template>
          <template v-else>{{ tr('al cerrar la ronda, si hay oro') }}</template>
          {{ tr('({0} de oro)', [p.costoResolver]) }}
        </small>
      </div>
    </template>

    <template v-if="avisos.length">
      <h5>{{ tr('Señales de aviso') }}</h5>
      <p v-for="s in avisos" :key="'a' + s.tipo" class="aviso">
        ⚠️ {{ FRASE_AVISO[s.tipo] }} {{ lista(s.ciudades) }}
      </p>
    </template>

    <template v-if="recuperaciones.length">
      <h5>{{ tr('Recuperación') }}</h5>
      <p v-for="(s, i) in recuperaciones" :key="'r' + i" class="recuperacion">
        ✅ {{ FRASE_RECUPERACION[s.tipo] }} {{ lista(s.ciudades) }}
      </p>
    </template>

    <em v-if="!problemas.length && !avisos.length && !recuperaciones.length" class="tranquilo">
      {{ tr('Sin problemas a la vista.') }}
    </em>
  </div>
</template>

<style scoped>
.problemas { display: flex; flex-direction: column; gap: 0.3rem; }
h5 { margin: 0.4rem 0 0; font-size: 0.8rem; text-transform: uppercase; opacity: 0.7; }
.problema { display: flex; flex-direction: column; border-left: 3px solid rgb(var(--t-peligro)); padding-left: 0.5rem; }
.aviso { margin: 0; font-size: 0.82rem; color: rgb(var(--t-aviso)); }
.recuperacion { margin: 0; font-size: 0.82rem; color: rgb(var(--t-exito)); }
.tranquilo { font-size: 0.75rem; font-style: normal; color: rgb(var(--t-exito)); }
small { opacity: 0.75; font-size: 0.75rem; }
</style>

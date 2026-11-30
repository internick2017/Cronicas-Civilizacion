<!-- frontend/src/components/mapa/MapVictory.vue -->
<script setup>
import { computed, ref } from 'vue'
import { tr } from '../../i18n/idioma.js'

const props = defineProps({
  vista: { type: Object, required: true },
  jugadorId: { type: String, required: true }
})
defineEmits(['salir'])

// vista.ganador es { jugadorId, tipoVictoria, turno } o null (nadie quedo en pie).
const NOMBRE_VICTORIA = {
  dominacion: tr('dominación'),
  ultimo_en_pie: tr('ser el último en pie'),
  limite_rondas: tr('tener más territorio al llegar al límite de rondas'),
  limite_rondas_economia: tr('tener la mejor economía al llegar al límite de rondas'),
  limite_rondas_fortificaciones: tr('tener las mejores fortificaciones al llegar al límite de rondas'),
  sin_humanos: tr('quedar con más territorio cuando no quedó ningún jugador humano')
}

const ganador = computed(() =>
  props.vista.jugadores.find(j => j.id === props.vista.ganador?.jugadorId) || null
)
// Los aliados ganan juntos: `jugadorId` es el que mas territorio tenia y el resto viaja en `aliados`.
const ganadores = computed(() => {
  const g = props.vista.ganador
  return g ? [g.jugadorId, ...(g.aliados ?? [])] : []
})
const nombresGanadores = computed(() =>
  ganadores.value.map(id => props.vista.jugadores.find(j => j.id === id)?.nombre ?? id).join(', ')
)
const gane = computed(() => ganadores.value.includes(props.jugadorId))
const motivoVictoria = computed(() => {
  const tipo = props.vista.ganador?.tipoVictoria
  return NOMBRE_VICTORIA[tipo] || tipo || tr('una victoria decisiva')
})

// Relato de toda la partida (lo arma el dominio al terminar); se puede copiar para guardarlo.
const cronica = computed(() => props.vista.cronicaFinal ?? [])
const copiado = ref(false)
async function copiarCronica() {
  const texto = cronica.value.map(c => `${c.titulo}\n${c.texto}`).join('\n\n')
  try {
    await navigator.clipboard.writeText(texto)
    copiado.value = true
    setTimeout(() => { copiado.value = false }, 2000)
  } catch { /* sin permiso del portapapeles: el texto sigue a la vista para copiarlo a mano */ }
}
</script>

<template>
  <div class="victoria-overlay">
    <div class="victoria">
      <h2 v-if="gane">{{ tr('Victoria') }}</h2>
      <h2 v-else-if="ganador">{{ tr('Derrota') }}</h2>
      <h2 v-else>{{ tr('Partida terminada') }}</h2>

      <p v-if="ganador" class="detalle">
        <template v-if="ganadores.length > 1">{{ tr('La alianza de') }} <strong>{{ nombresGanadores }}</strong> {{ tr('se impuso') }}</template>
        <template v-else><strong>{{ ganador.nombre }}</strong> {{ tr('se impuso') }}</template>
        {{ tr('por {0}.', [motivoVictoria]) }}
      </p>
      <p v-else class="detalle">{{ tr('Nadie quedó en pie.') }}</p>

      <ul class="jugadores">
        <li v-for="j in vista.jugadores" :key="j.id">
          {{ j.nombre }}
          <span v-if="!j.activo" class="eliminado">{{ tr('eliminado') }}</span>
          <span v-if="ganadores.includes(j.id)" class="corona">{{ tr('ganador') }}</span>
        </li>
      </ul>

      <section v-if="cronica.length" class="cronica">
        <h3>{{ tr('Crónica de la partida') }}</h3>
        <div v-for="c in cronica" :key="c.titulo" class="capitulo">
          <h4>{{ c.titulo }}</h4>
          <p>{{ c.texto }}</p>
        </div>
        <button class="btn-copiar" @click="copiarCronica">{{ copiado ? tr('Copiada') : tr('Copiar crónica') }}</button>
      </section>

      <button class="btn-primary" @click="$emit('salir')">{{ tr('Volver al inicio') }}</button>
    </div>
  </div>
</template>

<style scoped>
.victoria-overlay {
  position: fixed; inset: 0; z-index: 2000;
  background: rgb(var(--t-sombra) / 0.8);
  display: flex; align-items: center; justify-content: center;
}
.victoria {
  background: rgb(var(--t-panel)); border-radius: calc(var(--t-radio) * 12px); padding: 2rem;
  min-width: 320px; max-width: min(560px, 92vw); max-height: 90vh; overflow-y: auto; text-align: center; color: rgb(var(--t-texto));
}
.victoria h2 { margin: 0 0 0.5rem; font-size: 2rem; }
.detalle { opacity: 0.85; }
.jugadores { list-style: none; padding: 0; margin: 1rem 0; text-align: left; }
.jugadores li { padding: 0.3rem 0; border-bottom: 1px solid rgb(var(--t-tinta) / 0.08); }
.eliminado { opacity: 0.5; font-size: 0.8rem; margin-left: 0.4rem; }
.corona { color: rgb(var(--t-aviso)); font-size: 0.8rem; margin-left: 0.4rem; }
.cronica { text-align: left; margin: 1rem 0; }
.cronica h3 { margin: 0 0 0.4rem; font-size: 1.1rem; }
.capitulo h4 { margin: 0.6rem 0 0.1rem; font-size: 0.95rem; opacity: 0.8; }
.capitulo p { margin: 0; font-size: 0.9rem; line-height: 1.4; }
.btn-copiar { margin-top: 0.6rem; background: transparent; color: rgb(var(--t-texto)); border: 1px solid rgb(var(--t-tinta) / 0.3); border-radius: calc(var(--t-radio) * 6px); padding: 0.3rem 0.8rem; cursor: pointer; }
.btn-primary {
  background: rgb(var(--t-cta)); color: rgb(var(--t-sobre-cta)); border: 0; border-radius: calc(var(--t-radio) * 6px);
  padding: 0.6rem 1.2rem; cursor: pointer; font-size: 1rem;
}
</style>

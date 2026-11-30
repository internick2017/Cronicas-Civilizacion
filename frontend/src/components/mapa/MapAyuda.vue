<!-- frontend/src/components/mapa/MapAyuda.vue -->
<script setup>
import { computed } from 'vue'
import { LOCALE, tr } from '../../i18n/idioma.js'

// TODO el contenido sale de `constantes` (GET /api/map/constantes). Ningun
// numero se escribe a mano aca: si se toca el balance, esta pantalla cambia
// sola. Una ayuda con numeros copiados es peor que no tener ayuda, porque
// miente con cara de verdad.
const props = defineProps({
  constantes: { type: Object, default: null },
  // Config de la partida en curso (objetivo de territorio, limite de rondas).
  config: { type: Object, default: null },
  // Lo que la partida dejo prendido (vista.reglas). Sin la clave (backend viejo) cuenta como prendido.
  reglas: { type: Object, default: null }
})

const prendida = (clave) => props.reglas?.[clave] !== false

const NOMBRE_RECURSO = {
  food: tr('comida'), gold: tr('oro'), wood: tr('madera'),
  stone: tr('piedra'), science: tr('ciencia'), culture: tr('cultura')
}

// Un recurso apagado (ciencia, cultura) no se nombra en el manual. Sin `recursosActivos`
// (backend viejo) todo cuenta como activo.
const recursoActivo = (recurso) => !props.reglas?.recursosActivos || props.reglas.recursosActivos.includes(recurso)
const soloActivos = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([r]) => recursoActivo(r)))

const listaRecursos = (obj) =>
  Object.entries(soloActivos(obj))
    .map(([recurso, cantidad]) => `${cantidad} ${NOMBRE_RECURSO[recurso] || recurso}`)
    .join(', ')

const costo = (obj) => listaRecursos(obj) || tr('gratis')
const produccion = (obj) =>
  Object.keys(soloActivos(obj)).length ? `+${listaRecursos(obj).replace(/, /g, ', +')}` : tr('nada')

const efectoRasgo = (rasgo) => {
  const partes = Object.entries(soloActivos(rasgo.produccionCiudad))
    .map(([recurso, cantidad]) => tr('+{0} {1} por ciudad', [cantidad, NOMBRE_RECURSO[recurso] || recurso]))
  if (rasgo.visionExtra) partes.push(tr('+{0} de alcance al explorar', [rasgo.visionExtra]))
  if (rasgo.bonoDefensaCiudad) partes.push(tr('+{0}% de defensa en tus ciudades', [Math.round(rasgo.bonoDefensaCiudad * 100)]))
  return partes.join(' · ')
}

// Una raza muestra lo que gana y lo que paga, ventajas primero. Las penalizaciones
// son los mismos campos con signo negativo: no hay una tabla aparte.
const efectoRaza = (raza) => {
  const partes = []
  for (const [recurso, fraccion] of Object.entries(soloActivos(raza.produccionPorcentual))) {
    const p = Math.round(fraccion * 100)
    partes.push({ texto: tr('{0}{1}% de {2}', [p > 0 ? '+' : '', p, NOMBRE_RECURSO[recurso] || recurso]), bueno: p > 0 })
  }
  const a = raza.bonoAtaqueUnidades
  if (a) partes.push({ texto: tr('{0}{1} de ataque a tus unidades', [a > 0 ? '+' : '', a]), bueno: a > 0 })
  const d = raza.bonoDefensaUnidades
  if (d) partes.push({ texto: tr('{0}{1} de defensa a tus unidades', [d > 0 ? '+' : '', d]), bueno: d > 0 })
  const c = Math.round((raza.bonoDefensaCiudad || 0) * 100)
  if (c) partes.push({ texto: tr('{0}{1}% de defensa en tus ciudades', [c > 0 ? '+' : '', c]), bueno: c > 0 })
  if (raza.visionExtra) partes.push({ texto: tr('+{0} de alcance al explorar', [raza.visionExtra]), bueno: true })
  return partes.sort((x, y) => Number(y.bueno) - Number(x.bueno)).map(p => p.texto).join(' · ')
}

const efectoTecnologia = (tec) => {
  const partes = []
  if (tec.bonoAtaqueUnidades) partes.push(tr('+{0} de ataque a tus unidades', [tec.bonoAtaqueUnidades]))
  if (tec.bonoDefensaUnidades) partes.push(tr('+{0} de defensa a tus unidades', [tec.bonoDefensaUnidades]))
  for (const [recurso, fraccion] of Object.entries(tec.produccionPorcentual || {})) {
    partes.push(tr('+{0}% de {1}', [Math.round(fraccion * 100), NOMBRE_RECURSO[recurso] || recurso]))
  }
  if (tec.desbloqueaUnidad) partes.push(tr('desbloquea una unidad'))
  if (tec.desbloqueaEdificio) partes.push(tr('desbloquea un edificio'))
  return partes.join(' · ')
}

const unidades = computed(() =>
  (props.constantes?.unidades || []).filter(u => prendida('armada') || u.tipo !== 'warship')
)

// Un edificio que produce un recurso apagado (biblioteca sin ciencia) no existe en la partida.
const edificios = computed(() => {
  return (props.constantes?.edificios || []).filter(e => Object.keys(e.produccion || {}).every(recursoActivo))
})

// "ciencia" es una prioridad de subdivision solo si la ciencia existe en la partida.
const prioridades = computed(() =>
  (props.constantes?.prioridadesSubdivision || []).filter(p => p !== 'ciencia' || prendida('tecnologias')))

// Un problema social que castiga un recurso apagado no se genera (reglas/modo.js#problemaApagado).
const problemas = computed(() =>
  (props.constantes?.problemasSociales || []).filter(p => !p.recurso || recursoActivo(p.recurso)))

const terrenosProductivos = computed(() =>
  (props.constantes?.terrenos || []).filter(t => Object.keys(soloActivos(t.produccion)).length > 0)
)

// El objetivo y la duracion son de ESTA partida (se eligen al crearla), no del
// juego en general: el panel de reglas tiene que contar las reglas que se estan
// jugando ahora. Las constantes quedan de respaldo para partidas viejas.
const porcentajeDominacion = computed(() =>
  props.config?.porcentajeVictoria ??
  Math.round((props.constantes?.porcentajeVictoriaDominacion ?? 0) * 100)
)

const limiteRondas = computed(() => props.config?.limiteRondas ?? null)

// --- Gobierno -----------------------------------------------------------
// Los NUMEROS salen de las constantes; solo la explicacion esta escrita aca.
const rondas = (n) => (n === 1 ? tr('1 ronda') : tr('{0} rondas', [n]))
const pct = (fraccion) => `${Math.round(fraccion * 100)}%`
const rondasElecciones = computed(() => props.config?.rondasEntreElecciones ?? 8)
const bonosGobierno = computed(() => props.constantes?.bonosProduccionGobierno || {})
const listaBono = (obj) =>
  Object.entries(obj || {}).map(([r, f]) => tr('+{0} de {1}', [pct(f), NOMBRE_RECURSO[r] || r])).join(tr(' y '))
const probSucesion = computed(() => {
  const esperanza = props.constantes?.esperanzaDeVidaTurnos
  return esperanza ? `${(100 / esperanza).toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : ''
})

// Las piezas sumadas desde las paginas de "forma de gobierno". Solo el texto esta escrito
// aca; bonos y nombres salen del servidor.
const piezasNuevas = [
  ['gerontocracia', tr('Forma'), tr('Los líderes'), tr('Los ancianos arbitran (Moderador) y la gente los respeta.')],
  ['junta_personalista', tr('Forma'), tr('Vos'), tr('Un solo militar manda. Te sostiene el ejército y te echa si te abandona.')],
  ['junta_colegial', tr('Forma'), tr('Los militares'), tr('Un directorio de militares con un Legislativo propio. Mucho respeto del ejército.')],
  ['junta_civico_militar', tr('Forma'), tr('Los líderes'), tr('Civiles y militares comparten el poder. Se sostiene por el ejército.')],
  ['monarquia_semiconstitucional', tr('Forma'), tr('Vos'), tr('Rey con parlamento y constitución otorgada: conserva casi todo el poder. Hay sucesión.')],
  ['monarquia_parlamentaria', tr('Forma'), tr('Los líderes'), tr('El rey reina pero no gobierna: Legislativo y Moderador independientes. Hay sucesión.')],
  ['semipresidencialismo', tr('Sistema'), tr('Pueblo y líderes'), tr('Presidente y primer ministro: la doble confianza reparte la votación entre pueblo y líderes.')],
  ['plutocracia', tr('Régimen'), tr('Los líderes'), tr('Manda quien tiene la plata. Los tratados (Federativo) se pagan solos, pero el pueblo lo ve mal.')],
  ['meritocracia', tr('Régimen'), tr('Los líderes'), tr('Los cargos van por concurso (poder de Mérito) y el pueblo lo valora.')],
  ['cleptocracia', tr('Régimen'), tr('Vos'), tr('Saqueás el Estado: el mejor bono de oro, pero el pueblo te odia.')],
  ['partido_estado', tr('Régimen'), tr('Vos'), tr('Un partido es el Estado. Se sostiene por la fuerza y el pueblo te quiere menos.')],
  ['partido_masas', tr('Régimen'), tr('Los líderes'), tr('Un partido que controla a las masas, con un poder de Control interno.')],
  ['partido_fachada', tr('Régimen'), tr('Vos'), tr('Un partido de adorno: las decisiones son tuyas.')],
  ['democracia_vigilada', tr('Régimen'), tr('Los líderes'), tr('Instituciones democráticas (Electoral y Revisor) con el ejército como reserva: si lo perdés, te echan.')],
  ['republica_sorteo', tr('Régimen'), tr('La mitad del pueblo'), tr('Los cargos se sortean entre ciudadanos aptos. Es una república: mismo +10% en todo y hay elecciones.')],
  ['gobierno_mixto', tr('Régimen'), tr('Pueblo y líderes'), tr('Monarquía, aristocracia y pueblo en equilibrio: Legislativo, Tribunicio y Moderador.')],
  ['etnocracia', tr('Régimen'), tr('Vos'), tr('Un grupo se impone a los demás por la fuerza. Se sostiene por el ejército; el pueblo lo sufre.')],
]
const filasNuevas = computed(() => piezasNuevas
  .filter(([tipo]) => props.constantes?.gobiernos?.some(g => g.tipo === tipo))
  .map(([tipo, eje, aprueba, texto]) => ({
    tipo, eje, aprueba, texto,
    nombre: props.constantes.gobiernos.find(g => g.tipo === tipo).nombre,
    bono: listaBono(bonosGobierno.value[tipo]),
  })))

// Los poderes de esta partida. Sin la lista (backend viejo) estan todos.
const poderesDeLaPartida = computed(() => (props.constantes?.poderes || []).filter(p =>
  p.clave === 'ejecutivo' || !props.reglas?.poderes || props.reglas.poderes.includes(p.clave)))

// Los gobiernos de una tabla del servidor que tienen un poder.
const gobiernosCon = (tabla, poder) => Object.entries(tabla || {})
  .filter(([, poderes]) => poderes.includes(poder))
  .map(([tipo]) => props.constantes.gobiernos.find(g => g.tipo === tipo)?.nombre || tipo)
  .join(', ')

const tiposPorNivel = computed(() => {
  const nombres = []
  for (const t of props.constantes?.tiposSubdivision || []) {
    const mismos = (props.constantes?.tiposSubdivision || []).filter(x => x.nivel === t.nivel).map(x => x.nombre)
    const texto = mismos.join(tr(' o '))
    if (!nombres.includes(texto)) nombres.push(texto)
  }
  return [tr('País'), ...nombres].join(', ')
})

const topes = computed(() => {
  const cap = props.constantes?.capacidadCiudadesPorNivel || {}
  return Object.entries(cap)
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([nivel, max]) => {
      const nombres = (props.constantes?.tiposSubdivision || []).filter(t => String(t.nivel) === nivel).map(t => t.nombre)
      return `${nombres.join(tr(' o '))} ${max}`
    }).join(', ') + tr('; el resto no tiene tope')
})

const umbralAviso = computed(() =>
  Math.round((props.constantes?.umbralAvisoDominacion ?? 0) * 100)
)
</script>

<template>
  <div v-if="constantes" class="ayuda">
    <details class="categoria">
      <summary>{{ tr('Cómo se juega') }}</summary>
      <div class="contenido">
        <section>
          <h5>{{ tr('Cómo se gana') }}</h5>
          <p>
            {{ tr('Ganás si controlás el {0}% de las casillas de tierra, o si quedás como el único jugador en pie.', [porcentajeDominacion]) }}
          </p>
          <p v-if="limiteRondas">
            {{ tr('Esta partida tiene un límite de') }} <strong>{{ tr('{0} rondas', [limiteRondas]) }}</strong>{{ tr(': si nadie llega al {0}% antes, gana quien controle más territorio.', [porcentajeDominacion]) }}
          </p>
          <p>
            <!-- "El mar", no "el agua": el rio TAMBIEN es agua a la vista, pero es
                 tierra vadeable y si cuenta para el porcentaje. Con la palabra
                 vieja el jugador leia que ninguna casilla azul contaba. -->
            {{ tr('El') }} <strong>{{ tr('mar') }}</strong> {{ tr('no cuenta para ese porcentaje, pero los ríos sí: se cruzan a pie y se poseen como cualquier tierra. Se reclama territorio') }}
            <strong>{{ tr('fundando ciudades') }}</strong>{{ tr(', que se quedan con las casillas de alrededor, y') }} <strong>{{ tr('capturando') }}</strong> {{ tr('las ciudades de los demás. Tu progreso lo ves en la barra 🏆 del panel superior; cuando alguien pasa el {0}% del mundo, aparece un aviso para todos, aunque sin revelar dónde está su territorio.', [umbralAviso]) }}
          </p>
        </section>
        <section v-if="config?.modoTurno === 'simultaneo'">
          <h5>{{ tr('Turnos: todos a la vez') }}</h5>
          <p>
            {{ tr('En esta partida') }} <strong>{{ tr('todos juegan la misma ronda al mismo tiempo') }}</strong>{{ tr(': mové, construí y atacá cuando quieras, sin esperar a nadie. Lo que hacés pasa en el momento, así que si dos quieren la misma casilla se la queda el que llega primero. Cuando termines tocá') }}
            <strong>{{ tr('Terminar turno') }}</strong>{{ tr(': ya no podés hacer nada más en esa ronda, y la ronda cierra (se cobra la producción y las tropas recuperan su movimiento) recién cuando terminaron todos. La máquina juega cuando terminó el último jugador.') }}
          </p>
        </section>
      </div>
    </details>
    <details class="categoria">
      <summary>{{ tr('Economía') }}</summary>
      <div class="contenido">
        <section>
          <h5>{{ tr('De dónde salen los recursos') }}</h5>
          <p>
            {{ tr('Solo producen las casillas') }} <strong>{{ tr('con ciudad') }}</strong>{{ tr(': el territorio que controlás alrededor no rinde nada por sí solo. Cada ciudad da') }}
            <strong>{{ produccion(constantes.produccionBaseCiudad) }}</strong> {{ tr('por turno, más lo que aporte el terreno donde la fundaste.') }}
          </p>
          <table>
            <thead>
              <tr><th>{{ tr('Terreno') }}</th><th>{{ tr('Produce por turno') }}</th><th>{{ tr('Defensa') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="t in terrenosProductivos" :key="t.tipo">
                <td>{{ t.nombre }}</td>
                <td>{{ produccion(t.produccion) }}</td>
                <!-- Se compara contra 1, no "mayor que 1": el rio es el primer
                     terreno que PERJUDICA la defensa (×0.8), y con la condicion
                     vieja su penalidad se mostraba como "—", o sea que la ayuda
                     escondia justamente lo que hay que saber antes de cruzarlo. -->
                <td>{{ t.bonoDefensa === 1 ? '-' : `×${t.bonoDefensa}` }}</td>
              </tr>
            </tbody>
          </table>
          <p class="aviso">
            {{ tr('Ojo: madera y piedra solo entran si fundaste sobre bosque, montaña o colinas. Ningún edificio las produce.') }}
          </p>
        </section>
        <section>
          <h5>{{ tr('Ciudades y edificios') }}</h5>
          <p>{{ tr('Fundar una ciudad cuesta {0}.', [costo(constantes.costoCiudad)]) }}</p>
          <table>
            <thead>
              <tr><th>{{ tr('Edificio') }}</th><th>{{ tr('Cuesta') }}</th><th>{{ tr('Produce por turno') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="e in edificios" :key="e.tipo">
                <td>{{ e.nombre }}<small v-if="e.requiereTecnologia && prendida('tecnologias')"> {{ ' ' + tr('(necesita tecnología)') }}</small></td>
                <td>{{ costo(e.costo) }}</td>
                <td>{{ produccion(e.produccion) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="prendida('tecnologias')" class="aviso">
            {{ tr('Además de construir, una ciudad se puede') }} <strong>{{ tr('mejorar de nivel') }}</strong>
            {{ tr('(con ciencia y oro, cada vez más caro): sube su defensa. Es por ciudad, no una tecnología de toda la civilización.') }}
          </p>
          <p v-if="constantes.cuartel">
            {{ tr('El') }} <strong>{{ tr('cuartel') }}</strong> {{ tr('no solo desbloquea caballería y catapulta: la ciudad donde está sube +{0} de defensa, cura +{1} de vida por turno a la tropa parada ahí, y lo que reclutes ahí sale {2}% más barato y con +{3} de movimiento.', [constantes.cuartel.bonoDefensaCiudad, constantes.cuartel.curacionPorRonda, Math.round(constantes.cuartel.descuentoReclutar * 100), constantes.cuartel.bonoMovimiento]) }}
          </p>
        </section>
        <section v-if="constantes.capital && prendida('capital')">
          <h5>{{ tr('Capital') }}</h5>
          <p>
            {{ tr('Tu primera ciudad es la') }} <strong>{{ tr('capital') }}</strong> {{ tr('(👑 en el mapa). Rinde +{0}% de todo y se defiende con +{1} de defensa.', [Math.round(constantes.capital.bonoProduccion * 100), constantes.capital.bonoDefensa]) }}
          </p>
          <p>
            {{ tr('Desde el menú de cualquier otra ciudad tuya podés mudarla por {0} (la inflación lo encarece). La nueva capital no produce nada durante {1} mientras se instala. Si te capturan la capital, pasa sola a tu ciudad de mayor nivel.', [costo(constantes.capital.costoMover), rondas(constantes.capital.rondasSinProducir)]) }}
          </p>
        </section>
        <section v-if="constantes.acunacion && prendida('moneda')">
          <h5>{{ tr('Moneda') }}</h5>
          <p>
            {{ tr('Tu oro puede llevar el nombre y el símbolo que quieras (gratis, en cualquier momento, desde el botón') }} <template v-if="prendida('gobierno')"><strong>{{ tr('🏛️ Gobierno') }}</strong></template><template v-else><strong>{{ tr('💰 Moneda') }}</strong></template>{{ tr('). En tu turno también podés') }} <strong>{{ tr('acuñar') }}</strong>{{ tr(': hasta {0} de oro por ronda, al instante, a cambio de inflación. Cada {1} de oro acuñados suben 1% lo que cuesta construir, reclutar', [constantes.acunacion.maximoPorRonda, Math.round(1 / constantes.acunacion.puntosPorOro)]) }}<template v-if="prendida('capital')">{{ tr(', mejorar y mudar la capital') }}</template><template v-else> {{ ' ' + tr('y mejorar') }}</template><template v-if="prendida('gobierno')"> {{ ' ' + tr('(con cualquier forma de Estado)') }}</template>{{ tr(', hasta un techo de {0}%. La inflación acuñada baja {1} puntos al cerrar cada ronda.', [constantes.acunacion.techo, constantes.acunacion.bajadaPorRonda]) }}
          </p>
        </section>
      </div>
    </details>
    <details class="categoria">
      <summary>{{ tr('Tu civilización') }}</summary>
      <div class="contenido">
        <section v-if="constantes.razas?.length && prendida('razas')">
          <h5>{{ tr('Razas') }}</h5>
          <p>
            {{ tr('Cada jugador elige una raza al entrar y la conserva toda la partida. Cada una gana algo y paga algo, y se suma a lo que ya te dan {0}.', [[prendida('rasgos') && tr('los rasgos'), prendida('tecnologias') && tr('las tecnologías')].filter(Boolean).join(tr(' y ')) || tr('el resto de las reglas')]) }}
          </p>
          <table>
            <thead>
              <tr><th>{{ tr('Raza') }}</th><th>{{ tr('Efecto') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in constantes.razas" :key="r.tipo">
                <td>{{ r.icono }} {{ r.nombre }}</td>
                <td>{{ efectoRaza(r) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section v-if="constantes.rasgosCulturales?.length && prendida('rasgos')">
          <h5>{{ tr('Cultura') }}</h5>
          <p>
            {{ tr('La cultura se gasta en') }} <strong>{{ tr('rasgos') }}</strong> {{ tr('que tu civilización adopta una sola vez y conserva para siempre. Son acumulativos: podés tenerlos todos si juntás la cultura.') }}
          </p>
          <table>
            <thead>
              <tr><th>{{ tr('Rasgo') }}</th><th>{{ tr('Cuesta') }}</th><th>{{ tr('Efecto') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in constantes.rasgosCulturales" :key="r.tipo">
                <td>{{ r.nombre }}</td>
                <td>{{ tr('{0} cultura', [r.costo.culture]) }}</td>
                <td>{{ efectoRasgo(r) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section v-if="constantes.tecnologias?.length && prendida('tecnologias')">
          <h5>{{ tr('Ciencia') }}</h5>
          <p>
            {{ tr('La ciencia se gasta en') }} <strong>{{ tr('tecnologías') }}</strong>{{ tr(': se investigan una sola vez, valen para siempre, y son independientes entre sí (no hace falta una para desbloquear otra).') }}
          </p>
          <table>
            <thead>
              <tr><th>{{ tr('Tecnología') }}</th><th>{{ tr('Cuesta') }}</th><th>{{ tr('Efecto') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="t in constantes.tecnologias" :key="t.tipo">
                <td>{{ t.nombre }}</td>
                <td>{{ tr('{0} ciencia', [t.costo.science]) }}</td>
                <td>{{ efectoTecnologia(t) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </details>
    <details class="categoria">
      <summary>{{ tr('Guerra') }}</summary>
      <div class="contenido">
        <section>
          <h5>{{ tr('Unidades') }}</h5>
          <table>
            <thead>
              <tr><th>{{ tr('Unidad') }}</th><th>{{ tr('Atq') }}</th><th>{{ tr('Def') }}</th><th>{{ tr('Vida') }}</th><th>{{ tr('Mov') }}</th><th>{{ tr('Cuesta') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="u in unidades" :key="u.tipo">
                <td>
                  {{ u.nombre }}
                  <small v-if="u.requiereBarracks"> {{ ' ' + tr('(necesita cuartel)') }}</small>
                  <small v-if="u.requierePuerto"> {{ ' ' + tr('(necesita puerto)') }}</small>
                  <small v-if="u.requiereTecnologia && prendida('tecnologias')"> {{ ' ' + tr('(necesita tecnología)') }}</small>
                  <!-- Que solo navegue no es un detalle de reclutamiento sino la
                       regla central de la unidad: sin decirlo, el jugador la
                       compra esperando que camine. -->
                  <small v-if="u.naval"> {{ ' ' + tr('· solo navega, nunca pisa tierra') }}</small>
                  <small v-if="u.capacidad"> {{ ' ' + tr('· lleva {0} unidades; si lo hunden, se hunden con él', [u.capacidad]) }}</small>
                  <small v-if="u.ataque === 0"> {{ ' ' + tr('· no ataca') }}</small>
                </td>
                <td>{{ u.ataque }}</td>
                <td>{{ u.defensa }}</td>
                <td>{{ u.salud }}</td>
                <td>{{ u.movimiento }}</td>
                <td>{{ costo(u.costo) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section>
          <h5>{{ tr('Cómo se resuelve un combate') }}</h5>
          <p>
            {{ tr('Se enfrentan el') }} <strong>{{ tr('ataque') }}</strong> {{ tr('del atacante contra la') }}
            <strong>{{ tr('defensa') }}</strong> {{ tr('del defensor. A cada lado se le aplica un dado de suerte, y el defensor además multiplica por el bono de su terreno y por ×{0} si está dentro de una ciudad.', [constantes.bonoDefensaCiudad]) }}
          </p>
          <p>
            {{ tr('Gana el número más alto, pero') }} <strong>{{ tr('los dos lados reciben daño') }}</strong>{{ tr(': cada uno pega según su peso en el combate y el golpe del perdedor vale la mitad. Cuanto más parejo el combate, más se desgasta también el que gana, así que encadenar peleas sin recuperarse se paga caro.') }}
          </p>
          <p class="aviso">
            {{ tr('Atacar de frente a una unidad defensiva parada en altura o dentro de una ciudad suele salir mal. Un atacante muy debilitado puede caer por la réplica aunque gane, y en ese caso la ciudad no se captura.') }}
          </p>
        </section>
      </div>
    </details>
    <details v-if="prendida('alianzas')" class="categoria">
      <summary>{{ tr('Alianzas') }}</summary>
      <div class="contenido">
        <section>
          <p>
            {{ tr('Desde el botón') }} <strong>{{ tr('🤝 Alianzas') }}</strong> {{ tr('le podés proponer una alianza a otro jugador, y él la acepta o la rechaza. Los aliados') }} <strong>{{ tr('ganan juntos') }}</strong>{{ tr(': su territorio se suma para llegar al objetivo, y si solo quedan aliados en pie también ganan. Por eso no puede haber una alianza de todos: siempre tiene que quedar al menos un rival afuera.') }}
          </p>
          <p>
            {{ tr('Entre aliados no se pueden atacar, ven el mismo mapa, pueden caminar por la tierra del otro sin quitársela (pero no entrar a sus ciudades) y se pueden regalar recursos.') }}
          </p>
          <p>
            {{ tr('Se puede') }} <strong>{{ tr('salir de la alianza') }}</strong> {{ tr('cuando quieras, pero con aviso: queda una tregua hasta que termine la ronda y recién en la siguiente se pueden atacar.') }}
          </p>
          <p>
            {{ tr('La') }} <strong>{{ tr('máquina') }}</strong> {{ tr('nunca propone una alianza. Si se la proponés contesta en el momento, y solo acepta cuando va perdiendo (alguien tiene más territorio que ella). Dos máquinas nunca se alían.') }}
          </p>
        </section>
      </div>
    </details>
    <details v-if="constantes.gobiernos?.length && prendida('gobierno')" class="categoria">
      <summary>{{ tr('Tipos de gobierno') }}</summary>
      <div class="contenido">
        <section>
          <p>
            {{ tr('Con el botón') }} <strong>{{ tr('🏛️ Gobierno') }}</strong> {{ tr('elegís') }} <strong>{{ tr('quién decide') }}</strong> {{ tr('en tu civilización. Empezás en despotismo (mandás vos). Cambiar de gobierno no cuesta nada, pero hay que') }}
            <strong>{{ tr('ganar la votación') }}</strong> {{ tr('del gobierno en el que estás.') }}
          </p>
          <p>
            {{ tr('Un gobierno') }} <strong>{{ tr('combina') }}</strong> {{ tr('hasta tres piezas, una por eje: la') }} <strong>{{ tr('forma de jefatura') }}</strong>
            {{ tr('(despotismo, monarquía, estratocracia, teocracia, regencia, tiranía, gerontocracia, juntas, monarquías limitadas), el') }} <strong>{{ tr('sistema') }}</strong>
            {{ tr('(parlamentarismo, presidencialismo, semipresidencialismo, absolutismo, tecnocracia) y el') }} <strong>{{ tr('régimen') }}</strong> {{ tr('(las tres democracias, oligarquía, aristocracia, autoritarismo, dictadura, totalitarismo, plutocracia, meritocracia, partidos únicos y más). Por ejemplo,') }} <em>{{ tr('Monarquía + Parlamentarismo + Democracia representativa') }}</em> {{ tr('es una monarquía constitucional. Los bonos, el respeto y los poderes de las piezas se') }}
            <strong>{{ tr('suman') }}</strong>{{ tr('; solo las que se contradicen (como una democracia con un despotismo, o el presidencialismo con una monarquía) no se pueden juntar. La tabla describe cada pieza.') }}
          </p>
          <table>
            <thead>
              <tr><th>{{ tr('Gobierno') }}</th><th>{{ tr('Quién aprueba un cambio') }}</th><th>{{ tr('Qué te da') }}</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>{{ tr('Despotismo') }}</td>
                <td>{{ tr('Vos') }}</td>
                <td>{{ tr('Nada extra, pero tampoco perdés nunca el poder.') }}</td>
              </tr>
              <tr>
                <td>{{ tr('Monarquía') }}</td>
                <td>{{ tr('Vos, si sos el líder') }}</td>
                <td>
                  {{ tr('{0} y más respeto de pueblo y líderes. Cada turno hay {1} de probabilidad de que un bot asuma el poder (y la misma de que vuelvas).', [listaBono(bonosGobierno.monarquia), probSucesion]) }}
                </td>
              </tr>
              <tr>
                <td>{{ tr('Estratocracia') }}</td>
                <td>{{ tr('Los militares') }}</td>
                <td>{{ tr('{0} y más respeto del ejército. Para volver al poder necesitás apoyo militar de {1}.', [listaBono(bonosGobierno.estratocracia), constantes.umbralesGobierno?.regresoMilitar]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Teocracia') }}</td>
                <td>{{ tr('La mitad de los líderes (el clero)') }}</td>
                <td>{{ tr('{0} y más respeto de pueblo y líderes. Para volver al poder necesitás el apoyo de los líderes.', [listaBono(bonosGobierno.teocracia)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Oligarquía') }}</td>
                <td>{{ tr('La mitad de los líderes') }}</td>
                <td>{{ tr('{0} y más respeto de los líderes. Para volver al poder necesitás su apoyo.', [listaBono(bonosGobierno.oligarquia)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Tecnocracia') }}</td>
                <td>{{ tr('La mitad de los líderes (los sabios)') }}</td>
                <td>{{ tr('{0}. Para volver al poder necesitás el apoyo de los líderes.', [listaBono(bonosGobierno.tecnocracia)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Aristocracia') }}</td>
                <td>{{ tr('La mitad de los líderes (los nobles)') }}</td>
                <td>{{ tr('{0} y mucho más respeto de los líderes. Para volver al poder necesitás su apoyo.', [listaBono(bonosGobierno.aristocracia)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Tiranía') }}</td>
                <td>{{ tr('Vos') }}</td>
                <td>{{ tr('{0} y más respeto del ejército, pero el pueblo te odia (menos respeto). Si los militares te abandonan te echan, y para volver necesitás su apoyo de {1}.', [listaBono(bonosGobierno.tirania), constantes.umbralesGobierno?.regresoMilitar]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Parlamentarismo') }}</td>
                <td>{{ tr('La mitad de los líderes (el parlamento)') }}</td>
                <td>{{ tr('{0} y más respeto de los líderes.', [listaBono(bonosGobierno.parlamentarismo)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Presidencialismo') }}</td>
                <td>{{ tr('La mitad del pueblo') }}</td>
                <td>{{ tr('{0} y más respeto del pueblo.', [listaBono(bonosGobierno.presidencialismo)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Dictadura') }}</td>
                <td>{{ tr('Vos') }}</td>
                <td>{{ tr('{0} y más respeto del ejército, pero el pueblo te quiere menos. Se sostiene por la fuerza: te echan los militares.', [listaBono(bonosGobierno.dictadura)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Absolutismo') }}</td>
                <td>{{ tr('Vos') }}</td>
                <td>{{ tr('{0} y más respeto de pueblo y líderes.', [listaBono(bonosGobierno.absolutismo)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Autoritarismo') }}</td>
                <td>{{ tr('Vos') }}</td>
                <td>{{ tr('{0} con algo menos de respeto del pueblo.', [listaBono(bonosGobierno.autoritarismo)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Regencia') }}</td>
                <td>{{ tr('La mitad de los líderes') }}</td>
                <td>{{ tr('{0} y algo más de respeto de los líderes: un gobierno de transición.', [listaBono(bonosGobierno.regencia)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Totalitarismo') }}</td>
                <td>{{ tr('Vos') }}</td>
                <td>{{ tr('{0} y mucho respeto del ejército, pero el pueblo y los líderes te temen y te quieren mucho menos. Se sostiene por la fuerza.', [listaBono(bonosGobierno.totalitarismo)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Democracia representativa') }}</td>
                <td>{{ tr('La mitad de los líderes') }}</td>
                <td>{{ tr('+{0} de producción en todo: los líderes elegidos mejoran el país.', [pct(constantes.bonoProduccionRepublica)]) }}</td>
              </tr>
              <tr>
                <td>{{ tr('Democracia semidirecta') }}</td>
                <td>{{ tr('Pueblo (50%) y líderes (50%)') }}</td>
                <td>{{ tr('El mismo bono; las decisiones pesan por mitades.') }}</td>
              </tr>
              <tr>
                <td>{{ tr('Democracia directa') }}</td>
                <td>{{ tr('La mitad del pueblo') }}</td>
                <td>{{ tr('El mismo bono; decide la población.') }}</td>
              </tr>
            </tbody>
          </table>
          <h5>{{ tr('Piezas sumadas') }}</h5>
          <table>
            <thead>
              <tr><th>{{ tr('Pieza') }}</th><th>{{ tr('Eje') }}</th><th>{{ tr('Quién aprueba un cambio') }}</th><th>{{ tr('Qué te da') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="f in filasNuevas" :key="f.tipo">
                <td>{{ f.nombre }}</td>
                <td>{{ f.eje }}</td>
                <td>{{ f.aprueba }}</td>
                <td><template v-if="f.bono">{{ f.bono }}. </template>{{ f.texto }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </details>
    <details v-if="constantes.gobiernos?.length && prendida('gobierno')" class="categoria">
      <summary>{{ tr('Separación de poderes') }}</summary>
      <div class="contenido">
        <section>
          <p>
            {{ tr('Cada gobierno decide qué pasa con cada poder. El') }} <strong>{{ tr('Ejecutivo') }}</strong> {{ tr('siempre es tuyo. Los otros pueden ser') }} <strong>{{ tr('independientes') }}</strong> {{ tr('(una institución aparte te da algo y te ata las manos),') }}
            <strong>{{ tr('concentrados') }}</strong> {{ tr('(los ejercés vos, sin bono ni costo, salvo la Emergencia) o') }}
            <strong>{{ tr('no existir') }}</strong>{{ tr('. Una combinación de piezas suma los poderes de todas, y en el panel de Gobierno ves el estado de cada uno. Los poderes que esta partida apagó al crearla no aparecen.') }}
          </p>
          <div v-for="p in poderesDeLaPartida" :key="p.clave" class="poder">
            <strong>{{ p.nombre }}</strong>
            <small>{{ p.otrosNombres }}</small>
            <span>{{ p.funcion }}</span>
            <span class="gana">{{ p.gana }}</span>
            <span class="paga">{{ p.paga }}</span>
            <span v-if="p.concentrado" class="paga">{{ tr('Concentrado: {0}', [p.concentrado]) }}</span>
            <small v-if="gobiernosCon(constantes.poderesGobierno, p.clave)">{{ tr('Independiente en: {0}.', [gobiernosCon(constantes.poderesGobierno, p.clave)]) }}</small>
            <small v-if="gobiernosCon(constantes.poderesConcentrados, p.clave)">{{ tr('Concentrado en: {0}.', [gobiernosCon(constantes.poderesConcentrados, p.clave)]) }}</small>
          </div>
        </section>
      </div>
    </details>
    <details v-if="constantes.gobiernos?.length && prendida('gobierno')" class="categoria">
      <summary>{{ tr('Apoyo y caída del poder') }}</summary>
      <div class="contenido">
        <section>
          <h5>{{ tr('Apoyo y votaciones') }}</h5>
          <p>
            <strong>{{ tr('El apoyo') }}</strong> {{ tr('de pueblo, líderes y militares (barras del panel) es tu moneda política. Sube {0} por ronda si controlás más territorio que los demás y baja {1} si controlás menos (nunca por debajo de {2} por eso solo). Quien no manda recupera {3} por ronda hacia 50.', [constantes.variacionApoyo?.sube, constantes.variacionApoyo?.baja, constantes.variacionApoyo?.piso, constantes.variacionApoyo?.recuperacion]) }}
          </p>
          <p>
            {{ tr('Para ganar una votación hay') }} <strong>{{ tr('dos caminos') }}</strong>: <strong>{{ tr('comprar votos con oro') }}</strong>
            {{ tr('(el oro se pierde aunque la votación falle, y tras un rechazo esperás {0} turnos para volver a proponer) o', [constantes.enfriamientoVoto]) }}
            <strong>{{ tr('conquistarlos') }}</strong> {{ tr('dando ventajas: cada {0} de oro suben 1 punto el apoyo de un grupo, y se queda. A la hora de votar pesa más si prefieren el gobierno nuevo al actual que cuánto te apoyan. Con un poder de', [constantes.oroPorPuntoApoyo]) }} <strong>{{ tr('Control') }}</strong> {{ tr('independiente no se compran votos, y con un') }}
          <strong>{{ tr('Revisor') }}</strong> {{ tr('independiente cada votación arranca con menos puntos.') }}
          </p>
        </section>
        <section>
          <h5>{{ tr('Perder el poder') }}</h5>
          <p class="aviso">
            <strong>{{ tr('Podés perder el poder') }}</strong> {{ tr('(nunca la partida): por una crisis, por una expulsión si el apoyo de los líderes (o de los militares, en estratocracia y los gobiernos de fuerza: tiranía, dictadura y totalitarismo) cae por debajo de {0}, por sucesión en la monarquía, o en las elecciones de las repúblicas, que son cada {1} rondas salvo que fijes otro mandato. Sin poder,', [constantes.umbralesGobierno?.expulsion, rondasElecciones]) }} <strong>{{ tr('la máquina juega tus turnos') }}</strong> {{ tr('y el botón pasa a "Esperar". Mientras tanto solo podés dar ventajas para volver a ganar apoyo.') }}
          </p>
          <p v-if="prendida('levantamientos')" class="aviso">
            <strong>{{ tr('Golpes de Estado y revoluciones.') }}</strong> {{ tr('Si el apoyo de un grupo cae por debajo de {0}, se puede alzar, y ningún gobierno está a salvo, ni el despotismo. Cuanto más bajo el apoyo, más probable. El pueblo hace una', [constantes.umbralesGobierno?.levantamiento]) }} <strong>{{ tr('revolución') }}</strong> {{ tr('e impone la democracia directa; los líderes dan un') }} <strong>{{ tr('golpe') }}</strong> {{ tr('e imponen la oligarquía; los militares, un golpe que impone la dictadura. Perdés el poder y queda el gobierno nuevo. Un poder') }} <strong>{{ tr('Tribunicio') }}</strong> {{ tr('independiente frena las revoluciones y un') }} <strong>{{ tr('Revisor') }}</strong> {{ tr('anula los golpes. Las máquinas no sufren levantamientos.') }}
          </p>
          <p>
            <strong>{{ tr('Ciudadano.') }}</strong> {{ tr('Si entrás sin ningún cargo, la máquina gobierna tu país y vos sos un ciudadano: una vez por ronda podés salir a apoyar o a protestar, y eso mueve {0} puntos el apoyo del pueblo. Protestando se puede llegar a tumbar a tu propio gobierno.', [constantes.puntosManifestacion]) }}
          </p>
        </section>
      </div>
    </details>
    <details v-if="constantes.gobiernos?.length && prendida('gobierno')" class="categoria">
      <summary>{{ tr('Forma de Estado y ajustes') }}</summary>
      <div class="contenido">
        <section>
          <h5>{{ tr('Forma de Estado') }}</h5>
          <p>
            <strong>{{ tr('Forma de Estado.') }}</strong> {{ tr('En el Estado') }} <strong>{{ tr('unitario') }}</strong> {{ tr('mandás vos en cada ciudad. En el') }}
            <strong>{{ tr('federal') }}</strong>{{ tr(', todas tus ciudades se administran solas al terminar tu turno: construyen según su prioridad (economía por defecto) y después se mejoran, hasta el nivel {0}. Creando', [constantes.nivelMaximoAdministrado]) }} <strong>{{ tr('subdivisiones') }}</strong> {{ tr('agrupás ciudades y les elegís otra prioridad ({0}). Pasar de uno a otro es gratis.', [prioridades.map(p => tr(p)).join(', ')]) }}
          </p>
          <p>
            {{ tr('Además, en el menú de cada ciudad propia podés') }} <strong>{{ tr('renombrarla') }}</strong> {{ tr('cuando quieras.') }}
          </p>
        </section>
        <section>
          <h5>{{ tr('Impuestos, mandato y nombre') }}</h5>
          <p v-if="constantes.impuestos">
            <strong>{{ tr('Ajustes del gobierno.') }}</strong> {{ tr('Mientras tengas el poder fijás los') }} <strong>{{ tr('impuestos') }}</strong>{{ tr(': los altos dan {0} más de oro pero cuestan {1} de apoyo del pueblo por ronda; los bajos rinden {2} menos de oro y suman {3} por ronda. Una república elige además la duración del', [pct(constantes.impuestos.altos.oro), -constantes.impuestos.altos.apoyoPueblo, pct(-constantes.impuestos.bajos.oro), constantes.impuestos.bajos.apoyoPueblo]) }} <strong>{{ tr('mandato') }}</strong> {{ tr('(de {0} a {1} rondas entre elecciones, o {2} con un poder Electoral independiente). Y cualquier gobierno puede llevar un', [constantes.limitesMandato?.min, constantes.limitesMandato?.max, constantes.efectosPoderes?.electoral?.mandatoMaximo]) }} <strong>{{ tr('nombre propio') }}</strong> {{ tr('(gratis, aunque hayas perdido el poder).') }}
          </p>
        </section>
        <section v-if="constantes.tiposSubdivision?.length && prendida('gobierno')">
          <h5>{{ tr('Subdivisiones y problemas sociales') }}</h5>
          <p>
            {{ tr('En el Estado federal armás un') }} <strong>{{ tr('árbol de subdivisiones') }}</strong> {{ tr('dentro del País, de mayor a menor:') }}
            <strong>{{ tiposPorNivel }}</strong>{{ tr('. Cada una se puede renombrar, tener una prioridad propia (si no, hereda la de la de arriba) y contener ciudades y otras subdivisiones más chicas. Una subdivisión solo puede estar dentro de otra de nivel mayor. Si quitás una, sus hijas y sus ciudades pasan a la de arriba. Cada nivel abarca hasta un máximo de ciudades (contando las de sus hijas): {0}.', [topes]) }}
          </p>
          <template v-if="prendida('problemas')">
          <p>
            {{ tr('Cada ciudad acumula') }} <strong>{{ tr('{0} problemas sociales', [problemas.length]) }}</strong>{{ tr(': {0}. Los medidores suben o bajan según lo que tengas construido (un cuartel contiene la inseguridad,', [problemas.map(p => p.nombre.toLowerCase()).join(', ')]) }}
            <template v-if="prendida('tecnologias')">{{ tr('una biblioteca la mala educación,') + ' ' }} </template>{{ tr('un granero la pobreza y la mala salud, un aserradero o una cantera la falta de infraestructura, un mercado la corrupción).') }}
          </p>
          <p>
            {{ tr('Primero aparecen') }} <strong>{{ tr('señales de aviso') }}</strong> {{ tr('(desde {0} de 100): da tiempo de prevenir. Al llegar a {1} aparece el', [constantes.limitesProblemas?.senal, constantes.limitesProblemas?.problema]) }}
            <strong>{{ tr('problema') }}</strong>{{ tr(', que abarca a la ciudad y a las vecinas que ya estaban en aviso. Lo resuelve') }} <strong>{{ tr('la subdivisión de menor nivel que cubra todas las ciudades afectadas') }}</strong> {{ tr('(o el País si ninguna las cubre), sola, pagando oro. Cuanto más chica la subdivisión, más rápido y barato:') }}
          </p>
          <table>
            <thead>
              <tr><th>{{ tr('Resuelve') }}</th><th>{{ tr('Tarda') }}</th><th>{{ tr('Cuesta') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="(datos, nivel) in constantes.resolucionPorNivel" :key="nivel">
                <td>{{ nivel === '1' ? tr('País') : (constantes.tiposSubdivision.filter(t => String(t.nivel) === nivel).map(t => t.nombre).join(' / ')) }}</td>
                <td>{{ rondas(datos.rondas) }}</td>
                <td>{{ tr('{0} de oro', [datos.oro]) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="aviso">
            {{ tr('Si no hay oro, el problema') }} <strong>{{ tr('empeora') }}</strong> {{ tr('(hasta gravedad {0}) y su castigo crece. Un árbol bien repartido resuelve barato: muchas Freguesias chicas cuestan menos que mandar todo al País. Mientras dura, cada problema castiga: desempleo baja la producción de la ciudad,', [constantes.limitesProblemas?.gravedadMaxima]) }}
            <template v-if="prendida('tecnologias')">{{ tr('mala educación la ciencia,') + ' ' }} </template>{{ tr('la crisis climática la comida, la corrupción se lleva oro, la inmigración consume comida, la inseguridad y la falta de infraestructura bajan su defensa, la inflación encarece construir y reclutar, la mala salud baja la población y la pobreza baja el apoyo del pueblo. El botón') }}
            <strong>{{ tr('🏛️ Gobierno') }}</strong> {{ tr('muestra un número naranja cuando hay avisos o problemas.') }}
          </p>
          </template>
          <p v-if="constantes.cabecera">
            {{ tr('Cada subdivisión puede tener una') }} <strong>{{ tr('cabecera') }}</strong>{{ tr(': una de sus ciudades (propia o de una hija), que se elige gratis en el árbol. Las demás ciudades que cubre rinden +{0}% (una sola vez, aunque varias subdivisiones que las contienen tengan cabecera), y los problemas que resuelve esa subdivisión cuestan {1}% menos. Si la cabecera cae en manos enemigas o sale de la subdivisión, se pierde y hay que elegir otra.', [Math.round(constantes.cabecera.bonoProduccion * 100), Math.round(constantes.cabecera.descuentoResolucion * 100)]) }}
          </p>
        </section>
      </div>
    </details>
  </div>
  <p v-else class="ayuda-vacia">{{ tr('No se pudieron cargar las reglas del juego.') }}</p>
</template>

<style scoped>
.ayuda { display: flex; flex-direction: column; gap: 0.5rem; font-size: 0.9rem; }
.categoria { border: 1px solid rgb(var(--t-tinta) / 0.15); border-radius: calc(var(--t-radio) * 6px); }
.categoria summary {
  min-height: 44px; padding: 0 0.75rem; box-sizing: border-box; display: flex; align-items: center; gap: 0.5rem;
  cursor: pointer; user-select: none; list-style: none;
  color: rgb(var(--t-aviso)); font-family: var(--t-letra-titulo); font-size: 0.95rem; font-weight: 600;
}
.categoria summary::-webkit-details-marker { display: none; }
.categoria summary::before { content: '▸'; transition: transform 0.15s; }
.categoria[open] summary::before { transform: rotate(90deg); }
.categoria summary:hover { background: rgb(var(--t-tinta) / 0.08); }
.categoria summary:focus-visible { outline: 2px solid rgb(var(--t-info)); outline-offset: -2px; }
.contenido { display: flex; flex-direction: column; gap: 1rem; padding: 0.25rem 0.75rem 0.75rem; }
.ayuda section { display: flex; flex-direction: column; gap: 0.4rem; }
.ayuda h5 { margin: 0; color: rgb(var(--t-texto)); font-size: 0.85rem; font-weight: 700; }
.poder { display: flex; flex-direction: column; gap: 0.1rem; padding: 0.5rem 0; border-top: 1px solid rgb(var(--t-tinta) / 0.1); }
.poder small { opacity: 0.7; font-size: 0.75rem; }
.gana { color: rgb(var(--t-exito)); }
.paga { color: rgb(var(--t-alerta)); }
.ayuda p { margin: 0; line-height: 1.45; }
.aviso { color: rgb(var(--t-alerta)); }
.ayuda-vacia { opacity: 0.7; font-style: italic; }

table { border-collapse: collapse; width: 100%; font-size: 0.82rem; }
th, td { text-align: left; padding: 0.25rem 0.4rem; border-bottom: 1px solid rgb(var(--t-tinta) / 0.1); }
th { color: rgb(var(--t-texto-suave)); font-weight: 600; }
td small { opacity: 0.6; }
/* En celular una tabla ancha se desliza de costado en vez de salirse del cuadro. */
@media (max-width: 600px) { table { display: block; overflow-x: auto; } }
</style>

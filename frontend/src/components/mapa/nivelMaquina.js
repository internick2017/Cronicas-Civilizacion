// "Se adapta a vos": al empezar una partida en solitario se elige la dificultad segun
// como te fue en las anteriores. Si ganas sube un escalon, si perdes baja uno.
// Entre partidas y no durante la partida: medido, una maquina que afloja cuando va
// ganando termina perdiendo casi siempre contra quien juega bien.
const CLAVE = 'cronicas-nivel-maquina'
const ESCALONES = ['facil', 'normal', 'dificil']

const leer = (caja) => {
  try {
    const { escalon, partida } = JSON.parse(caja.getItem(CLAVE))
    if (ESCALONES[escalon]) return { escalon, partida }
  } catch { /* sin datos o rotos: se empieza de cero */ }
  return { escalon: 1, partida: null }
}
const guardar = (caja, datos) => {
  try { caja.setItem(CLAVE, JSON.stringify(datos)) } catch { /* sin lugar: se juega igual */ }
}

export const dificultadParaVos = (caja = localStorage) => ESCALONES[leer(caja).escalon]

// Se anota la partida para que solo cuenten las que se jugaron con esta opcion.
export const anotarPartida = (id, caja = localStorage) => guardar(caja, { ...leer(caja), partida: id })

// Cada partida cuenta una sola vez: al recargar la pantalla final ya no esta anotada.
export function aprenderDe(id, gane, caja = localStorage) {
  const { escalon, partida } = leer(caja)
  if (!partida || partida !== id) return
  const nuevo = Math.min(ESCALONES.length - 1, Math.max(0, escalon + (gane ? 1 : -1)))
  guardar(caja, { escalon: nuevo, partida: null })
}

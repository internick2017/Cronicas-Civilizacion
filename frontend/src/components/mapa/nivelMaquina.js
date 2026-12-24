// La maquina se adapta sola: el nivel sube uno cuando ganas y baja uno cuando perdes, sin minimo ni maximo.
// 0, 1 y 2 son facil, normal y dificil; el backend sabe seguir para los dos lados (ver nivelDeIA en constantes.js).
// Entre partidas y no durante la partida: medido, una maquina que afloja cuando va
// ganando termina perdiendo casi siempre contra quien juega bien.
const CLAVE = 'cronicas-nivel-maquina'

const leer = (caja) => {
  try {
    const { escalon, partida } = JSON.parse(caja.getItem(CLAVE))
    if (Number.isInteger(escalon)) return { escalon, partida }
  } catch { /* sin datos o rotos: se empieza de cero */ }
  return { escalon: 1, partida: null }
}
const guardar = (caja, datos) => {
  try { caja.setItem(CLAVE, JSON.stringify(datos)) } catch { /* sin lugar: se juega igual */ }
}

export const dificultadParaVos = (caja = localStorage) => leer(caja).escalon

// Se anota la partida para que solo cuenten las que se jugaron contra la maquina a solas.
export const anotarPartida = (id, caja = localStorage) => guardar(caja, { ...leer(caja), partida: id })

// Cada partida cuenta una sola vez: al recargar la pantalla final ya no esta anotada.
export function aprenderDe(id, gane, caja = localStorage) {
  const { escalon, partida } = leer(caja)
  if (!partida || partida !== id) return
  guardar(caja, { escalon: escalon + (gane ? 1 : -1), partida: null })
}

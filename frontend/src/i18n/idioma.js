import pt from './textos.pt.js'
import en from './textos.en.js'
import servidorPt from './servidor.pt.js'
import servidorEn from './servidor.en.js'

// Idioma de ESTE aparato (es, pt, en), con las mismas reglas que los otros juegos del portal: ?lang= de la direccion,
// despues lo guardado, despues el navegador. El texto en espanol es la clave: tr('Elegí cómo querés jugar') lo devuelve
// tal cual en espanol y busca su traduccion en los otros dos. Cambiar de idioma recarga la pagina, asi que las listas
// armadas al cargar un modulo tambien quedan bien.
// Lo que el juego NARRA no sale de aca: va en el idioma de la partida (config.idioma o settings.language).
export const IDIOMAS = ['es', 'pt', 'en']
export const NOMBRES = { es: 'Español', pt: 'Português', en: 'English' }
const CLAVE = 'idioma'

const normalizar = (v) => {
  const codigo = String(v ?? '').slice(0, 2).toLowerCase()
  return IDIOMAS.includes(codigo) ? codigo : null
}
export const elegir = ({ pedido, guardado, navegador = [] }) =>
  normalizar(pedido) ?? normalizar(guardado) ?? navegador.map(normalizar).find(Boolean) ?? 'es'

const leer = () => { try { return localStorage.getItem(CLAVE) } catch { return null } }
const guardar = (v) => { try { localStorage.setItem(CLAVE, v) } catch { /* sin almacenamiento: vale para esta visita */ } }

export const idioma = typeof window === 'undefined' ? 'es' : (() => {
  const pedido = new URLSearchParams(location.search).get('lang')
  const elegido = elegir({ pedido, guardado: leer(), navegador: navigator.languages })
  if (normalizar(pedido)) guardar(elegido)
  return elegido
})()
export const LOCALE = { es: 'es-ES', pt: 'pt-BR', en: 'en-US' }[idioma]

const rellenar = (texto, datos) => texto.replace(/\{(\d+)\}/g, (hueco, i) => (i in datos ? datos[i] ?? '' : hueco))

export const CAMPOS_VISIBLES = new Set(['nombre', 'descripcion', 'otrosNombres', 'funcion', 'gana', 'paga', 'concentrado'])

// Ningun mensaje del servidor es tan largo: sin tope, un texto enorme de otro jugador (la descripcion de una
// historia) trabaria el navegador probando patrones.
const LARGO_MAXIMO = 300
const de = (tabla, es) => (tabla && Object.hasOwn(tabla, es) ? tabla[es] : undefined)
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const patronesDe = (servidor) => Object.entries(servidor).filter(([es]) => /\{\d+\}/.test(es)).map(([es, otro]) => ({
  regla: new RegExp(`^${es.split(/\{\d+\}/).map(escapar).join('(.+?)')}$`, 's'),
  otro,
}))

// El servidor (y el anfitrion del modo online) hablan siempre en espanol, porque una partida puede tener jugadores con
// idiomas distintos. Aca se traduce lo que mandan: frases fijas, o con datos adentro ("Se acuñan de 1 a 40 de oro").
export function traductor(textos, servidor) {
  const patrones = servidor ? patronesDe(servidor) : []
  const exacto = (es) => de(servidor, es) ?? de(textos, es)
  // '{0} de {1}##cuenta': lo que sigue a ## solo distingue dos usos del mismo texto, no se muestra.
  const tr = (es, datos = []) => rellenar(de(textos, es) ?? es.split('##')[0], datos)
  const trServidor = (es) => {
    if (!servidor || typeof es !== 'string') return es
    if (exacto(es) !== undefined) return exacto(es)
    if (es.length > LARGO_MAXIMO) return es
    for (const { regla, otro } of patrones) {
      const m = regla.exec(es)
      if (m) return rellenar(otro, m.slice(1).map(dato => exacto(dato) ?? dato))
    }
    return es
  }
  // Reglas publicas del juego. Solo los campos que se muestran: un `tipo: 'normal'` es un id, no un texto.
  const traducirTodo = (v, campo) => {
    if (!servidor) return v
    if (typeof v === 'string') return CAMPOS_VISIBLES.has(campo) ? trServidor(v) : v
    if (Array.isArray(v)) return v.map(x => traducirTodo(x))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, traducirTodo(x, k)]))
    return v
  }
  return { tr, trServidor, traducirTodo }
}

export const TEXTOS = { pt: { textos: pt, servidor: servidorPt }, en: { textos: en, servidor: servidorEn } }
export const { tr, trServidor, traducirTodo } = traductor(TEXTOS[idioma]?.textos, TEXTOS[idioma]?.servidor)

// Cada juego esta en otro dominio y no comparte lo guardado: el idioma viaja en el link.
export const enlace = (url, i = idioma) => {
  const u = new URL(url)
  u.searchParams.set('lang', i)
  return u.href
}

export function cambiarIdioma(nuevo) {
  guardar(nuevo)
  location.replace(enlace(location.href, nuevo))
}

export function aplicarIdioma() {
  document.documentElement.lang = idioma === 'pt' ? 'pt-BR' : idioma
  document.title = tr('Crónicas de Civilización')
}

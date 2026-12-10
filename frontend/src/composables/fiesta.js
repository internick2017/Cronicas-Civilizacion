// Festejos: sonidos sintetizados (sin archivos), vibracion, confeti y sacudida. Es la misma pieza que usan los
// juegos chicos del portal (herramientas/compartido/comun.js), pasada a modulo. Todo es decorado: si el navegador
// no puede, no pasa nada y nunca tira error. Un solo interruptor (`sonido`) apaga sonido y vibracion de todo el juego.
import { ref, watch } from 'vue'

const CLAVE = 'juegos.sinSonido'
// Antes el aviso de turno tenia su propio interruptor: quien lo habia apagado sigue sin sonido.
const VIEJA = 'mapa.sonidoTurno'

const leer = (clave) => { try { return localStorage.getItem(clave) } catch { return null } }
const guardar = (clave, valor) => { try { localStorage.setItem(clave, valor) } catch { /* sin almacenamiento: vale para esta visita */ } }

const guardado = leer(CLAVE)
export const sonido = ref(guardado === null ? leer(VIEJA) !== 'no' : guardado !== 'true')
watch(sonido, (si) => guardar(CLAVE, String(!si)))

let audio = null
// El navegador (sobre todo en iPhone) solo deja sonar si el audio se abrio dentro de un toque: se abre en el primero.
const abrirAudio = () => {
  try {
    const Contexto = window.AudioContext || window.webkitAudioContext
    if (!Contexto) return null
    audio ??= new Contexto()
    if (audio.state === 'suspended') audio.resume()
    return audio
  } catch { return null }
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', abrirAudio, { passive: true })

const quieto = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

// notas: [frecuencia Hz, inicio s, duracion s]
const tocar = (notas, onda = 'triangle', volumen = 0.18) => {
  if (!sonido.value) return
  const ctx = abrirAudio()
  if (!ctx) return
  try {
    for (const [f, ini, dur] of notas) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = onda
      o.frequency.value = f
      const t = ctx.currentTime + ini
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(volumen, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + dur + 0.05)
    }
  } catch { /* sin audio: se juega igual */ }
}

const vibrar = (patron) => {
  if (!sonido.value) return
  try { navigator.vibrate?.(patron) } catch { /* sin vibracion */ }
}

export const Fiesta = {
  conSonido: () => sonido.value,
  alternarSonido() { sonido.value = !sonido.value; return sonido.value },
  bien() { tocar([[660, 0, 0.12], [880, 0.1, 0.12], [1320, 0.2, 0.25]]); vibrar(30) },
  mal() { tocar([[220, 0, 0.18], [165, 0.15, 0.3]], 'sawtooth', 0.08); vibrar([60, 40, 60]) },
  toque() { tocar([[520, 0, 0.06]], 'sine', 0.08) },
  tic() { tocar([[1000, 0, 0.04]], 'square', 0.04) },
  // El "te toca" de siempre: dos notas que suben.
  turno() { tocar([[660, 0, 0.16], [880, 0.18, 0.16]], 'sine', 0.15); vibrar([120, 80, 120]) },
  triunfo() {
    tocar([[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.5], [784, 0.45, 0.5]])
    vibrar([40, 60, 40, 60, 120])
  },
  sacudir(el) {
    if (!el || quieto()) return
    el.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' },
      { transform: 'translateX(-5px)' }, { transform: 'translateX(0)' }], { duration: 350 })
  },
  latir(el) {
    if (!el || quieto()) return
    el.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 400 })
  },
  // Confeti en un canvas encima de todo; `cantidad` chica para un acierto, grande para el final.
  confeti(cantidad = 120, desde = null) {
    if (quieto() || typeof document === 'undefined') return
    try {
      const { innerWidth: ancho, innerHeight: alto, devicePixelRatio: ppp = 1 } = window
      const c = document.createElement('canvas')
      c.setAttribute('aria-hidden', 'true')
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999'
      c.width = ancho * ppp
      c.height = alto * ppp
      document.body.append(c)
      const ctx = c.getContext('2d')
      ctx.scale(ppp, ppp)
      const colores = ['#ff7eb6', '#ffcf6b', '#5cdb8a', '#5cc8ff', '#c49bff', '#ff8a5c']
      const x0 = desde?.x ?? ancho / 2
      const y0 = desde?.y ?? alto / 3
      const piezas = Array.from({ length: cantidad }, () => {
        const ang = Math.random() * Math.PI * 2
        const vel = 4 + Math.random() * 8
        return { x: x0, y: y0, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel - 6, g: 0.25 + Math.random() * 0.15,
          r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
          color: colores[Math.floor(Math.random() * colores.length)] }
      })
      let cuadros = 0
      const paso = () => {
        ctx.clearRect(0, 0, ancho, alto)
        for (const p of piezas) {
          p.vy += p.g; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.color
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore()
        }
        if (++cuadros < 180) requestAnimationFrame(paso); else c.remove()
      }
      paso()
    } catch { /* sin canvas: sin confeti */ }
  },
}

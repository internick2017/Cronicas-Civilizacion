<!-- frontend/src/components/mapa/MapCanvas.vue -->
<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { Application, Container, Sprite, Graphics, Text, Assets } from 'pixi.js'
// PixiJS genera codigo con eval por dentro; este modulo lo reemplaza para que el mapa
// funcione con la politica de seguridad (CSP) del servidor en produccion.
import 'pixi.js/unsafe-eval'
import { SPRITE_TERRENO, ROTACION_TERRENO, SPRITE_CIUDAD, SPRITE_CIUDADANO, SPRITE_UNIDAD, colorDeJugador, cargarSprites } from '../../mapa/sprites.js'
import { paletaDeMapa } from '../../mapa/temas.js'
import { aliadosDe } from './alianzas.js'
import { tr } from '../../i18n/idioma.js'

const props = defineProps({
  vista: { type: Object, required: true },
  jugadorId: { type: String, required: true },
  seleccion: { type: Object, default: null },
  alcanzables: { type: Array, default: () => [] },
  constantes: { type: Object, default: null }
})
const emit = defineEmits(['click-tile'])

const TILE = 48 // pixeles por casilla en zoom 1
// Se lee una vez: MapSession remonta este componente al cambiar de tema.
const paleta = paletaDeMapa()
// Piso absoluto, por si el lienzo todavia no tiene tamano real. El piso que
// manda en la practica es zoomMinimo(), que se calcula contra la pantalla.
const ZOOM_MIN = 0.35
// Tope alto a proposito: al empezar solo hay 3x3 casillas descubiertas y con
// un tope bajo el encuadre no puede acercarse lo suficiente como para que
// llenen la pantalla.
const ZOOM_MAX = 4.5

const contenedor = ref(null)
let app = null
let mundo = null       // container que se mueve y escala (la camara)
let capaTerreno = null
let capaCosta = null   // linea de costa (mar/tierra) y ribera (rio/tierra)
let capaTerritorio = null
let capaPiezas = null  // ciudades y ejercitos
let capaGente = null   // ciudadanos que caminan dentro de las ciudades
let capaCarteles = null // barras e insignias: encima de la gente, para que nadie tape un numero
let capaOverlay = null // seleccion, alcanzables
let capaNiebla = null

// Claves usadas para diffear la vista anterior contra la nueva y redibujar
// solo las capas cuyos datos relevantes realmente cambiaron. Ver comentario
// en actualizarDesdeVista() para la justificacion de esta estrategia.
let tamanoAnterior = null
let claveTerritorioAnterior = null
let clavePiezasAnterior = null
let claveNieblaAnterior = null

// Snapshot liviano (no la vista entera, solo lo que animarCambios necesita)
// del estado de ciudades/ejercitos en la ultima vez que se redibujo la capa
// de piezas. Se usa exclusivamente para decidir que animar; el diffeo real
// de "hace falta redibujar" lo sigue haciendo clavePiezasAnterior de arriba.
let piezasAnterior = null

// Sprites de ciudad actualmente en el mapa, indexados por "x:y". Se
// reconstruye en cada dibujarPiezas() y le permite a animarCambios() ubicar
// el sprite recien creado sin comparar por posicion (fragil: dos ciudades
// nunca comparten x/y, pero comparar floats de x/y invita a bugs sutiles).
let spritesCiudad = new Map()

// Estado de arrastre del mapa (paneo) vs. click en una casilla. Ver
// onPointerDown/Move/Up: un click real no debe mover el mouse mas de unos
// pocos pixeles, si no fue paneo y no debe emitir click-tile.
let arrastrando = false
let arrastreInicio = null
let huboArrastre = false

// Ids de requestAnimationFrame en vuelo (animarEscala/destellar), para poder
// cancelarlos en onUnmounted. Sin esto, una animacion en curso cuando el
// jugador sale de la partida sigue corriendo y termina tocando sprites ya
// destruidos por app.destroy().
const animacionesActivas = new Set()

// Vigila el tamano del contenedor para redimensionar el lienzo (ver onMounted).
let observadorTamano = null

// Pellizco (zoom tactil). El zoom vivia solo en el evento 'wheel', que en una
// tablet o un telefono no existe: no habia NINGUNA forma de acercar el mapa.
// Se lleva a mano el registro de dedos apoyados porque hace falta la distancia
// entre dos de ellos, dato que un solo evento de puntero no da.
const dedos = new Map() // pointerId -> {x, y} en coordenadas del lienzo
let distanciaAnterior = null
let pellizcando = false

// Set de claves "x:y" de las casillas que ya tienen sprite de terreno creado.
// El terreno es aditivo (ver comentario en actualizarTerreno): una vez que una
// casilla se descubre nunca vuelve a ocultarse, asi que no hace falta volver a
// dibujarla. Este set es lo que permite distinguir "ya tiene sprite" de
// "todavia no", sin comparar contra la vista anterior completa.
let terrenoDibujado = null

// Se pone en true la primera vez que la camara se centra sobre una capital
// propia real (no el centro de fallback del mapa). Ver comentario en
// centrarEnCapitalSiCorresponde: sin esta bandera, cada actualizacion de
// vista volveria a recentrar y pelearia contra el jugador moviendo el mapa
// a proposito.
let yaSeCentroEnCapital = false

// tamanoMapa es el ANCHO; altoMapa es null (o no existe, en una partida vieja) si el mapa es cuadrado.
const ancho = () => props.vista.config.tamanoMapa
const alto = () => props.vista.config.altoMapa ?? props.vista.config.tamanoMapa

// Salud maxima de un tipo de unidad, segun las constantes del backend. Si
// todavia no cargaron, no hay forma de saber el maximo real: no se inventa.
function saludMaximaDe(tipo) {
  const unidad = props.constantes?.unidades?.find((u) => u.tipo === tipo)
  return unidad ? unidad.salud : null
}

// --- Dibujado ---------------------------------------------------------

function limpiar(capa) {
  // destroy() SIN opciones, a proposito: las texturas vienen de Assets.get()
  // y son compartidas entre sprites (ej. todos los tiles "plains" usan la
  // misma textura cacheada por PixiJS). Si se pasara destroy({texture: true})
  // se destruiria esa textura compartida y romperia cualquier otro sprite del
  // mapa que todavia la este usando. No "mejorar" esto sin cambiar tambien a
  // texturas no compartidas por sprite.
  capa.removeChildren().forEach(hijo => hijo.destroy())
}

// Reconstruccion completa de la capa de terreno: destruye todos los sprites
// existentes y arranca de cero. Solo corresponde usar esto cuando el mapa en
// si cambio (tamano distinto / otra partida), nunca en el ciclo normal de
// actualizacion por accion (ver actualizarTerreno mas abajo).
function dibujarTerrenoCompleto() {
  limpiar(capaTerreno)
  terrenoDibujado = new Set()
  actualizarTerreno()
  dibujarCosta()
}

// El terreno es ADITIVO: una casilla descubierta nunca vuelve a ocultarse
// (a diferencia de territorio/piezas/niebla, que si pueden cambiar de un lado
// a otro). Por eso no hace falta diffear con clave ni reconstruir la capa en
// cada actualizacion: alcanza con recorrer la vista y agregar sprite SOLO
// para las casillas descubiertas que todavia no tienen uno (rastreado en
// terrenoDibujado). Esto es lo que corrige el bug de "agujeros negros" al
// explorar sin reintroducir el costo de redibujar todo el mapa por accion.
function actualizarTerreno() {
  for (const tile of props.vista.mapa) {
    if (!tile.descubierto) continue
    const clave = `${tile.x}:${tile.y}`
    if (terrenoDibujado.has(clave)) continue
    const url = SPRITE_TERRENO[tile.terreno]
    if (!url) continue
    const sprite = new Sprite(Assets.get(url))
    sprite.width = TILE
    sprite.height = TILE
    // Anclado al CENTRO (y posicionado en el centro de la casilla) porque hay
    // terrenos que se giran: con el ancla por defecto en la esquina, el giro
    // saca el sprite de su casilla en vez de rotarlo en el lugar.
    sprite.anchor.set(0.5)
    sprite.x = (tile.x + 0.5) * TILE
    sprite.y = (tile.y + 0.5) * TILE
    // El rio se gira un cuarto de vuelta para que su corriente no corra igual
    // que la del mar (ver ROTACION_TERRENO). Es la mitad no cromatica de
    // separarlos: el color solo no alcanzaba.
    sprite.rotation = ROTACION_TERRENO[tile.terreno] ?? 0
    // El tinte es lo que separa el mar de la montana y el rio del mar: los
    // sprites crudos son campos palidos casi indistinguibles (ver el comentario
    // de TINTE_TERRENO). Sin entrada en la tabla se dibuja tal cual viene.
    sprite.tint = paleta.tintes[tile.terreno] ?? 0xffffff
    capaTerreno.addChild(sprite)
    terrenoDibujado.add(clave)
  }
}

// Cuanto tine el color del dueno la casilla que le pertenece. Bajo de 0.22 a
// 0.15 junto con el repaletizado del terreno: el relleno de territorio se
// aplica ENCIMA del terreno, asi que cuanto mas fuerte es, mas empareja los
// terrenos que acabamos de separar a proposito.
const TERRITORIO_ALPHA = 0.15

// La frontera es lo que de verdad dice de quien es cada tierra: el relleno es
// suave a proposito (ver arriba) y con cinco bandos no alcanzaba para
// distinguirlos. Va corrida hacia ADENTRO de la casilla para que, donde se
// tocan dos civilizaciones, se vean las dos lineas y no una tapando a la otra.
const FRONTERA_GROSOR = 3
const FRONTERA_ALPHA = 0.95

function dibujarTerritorio() {
  limpiar(capaTerritorio)
  const g = new Graphics()
  const duenos = new Map()
  for (const tile of props.vista.mapa) {
    if (!tile.descubierto || !tile.dueno) continue
    duenos.set(`${tile.x}:${tile.y}`, tile.dueno)
    g.rect(tile.x * TILE, tile.y * TILE, TILE, TILE)
      .fill({ color: colorDeJugador(props.vista.jugadores, tile.dueno), alpha: TERRITORIO_ALPHA })
  }
  capaTerritorio.addChild(g)

  // Un Graphics por bando: cada trazo lleva un solo color.
  const m = FRONTERA_GROSOR / 2
  const lineas = new Map()
  for (const [clave, dueno] of duenos) {
    const [x, y] = clave.split(':').map(Number)
    const ajeno = (dx, dy) => duenos.get(`${x + dx}:${y + dy}`) !== dueno
    const izq = x * TILE + m, der = (x + 1) * TILE - m
    const arr = y * TILE + m, aba = (y + 1) * TILE - m
    if (!lineas.has(dueno)) lineas.set(dueno, new Graphics())
    const l = lineas.get(dueno)
    if (ajeno(0, -1)) l.moveTo(izq - m, arr).lineTo(der + m, arr)
    if (ajeno(0, 1)) l.moveTo(izq - m, aba).lineTo(der + m, aba)
    if (ajeno(-1, 0)) l.moveTo(izq, arr - m).lineTo(izq, aba + m)
    if (ajeno(1, 0)) l.moveTo(der, arr - m).lineTo(der, aba + m)
  }
  for (const [dueno, l] of lineas) {
    l.stroke({ width: FRONTERA_GROSOR, color: colorDeJugador(props.vista.jugadores, dueno), alpha: FRONTERA_ALPHA })
    capaTerritorio.addChild(l)
  }
}

// --- Costa y ribera ------------------------------------------------------
// Un mapa de casillas de colores se vuelve un MAPA cuando tiene contorno: la
// linea de costa es lo que hace que el ojo lea "esto es una isla" en vez de
// "estas casillas son azules".
//
// Dos trazos distintos a proposito, y la diferencia de grosor comunica una
// regla del juego: la costa (mar contra tierra) es gruesa y oscura porque el
// mar detiene a los ejercitos; la ribera (rio contra tierra) es fina y clara
// porque el rio se vadea. Si se dibujaran iguales, la imagen le estaria
// diciendo al jugador lo contrario de lo que dice la regla, y evitaria cruzar
// rios por reflejo.
const COSTA_COLOR = paleta.costa
const COSTA_GROSOR = 3
const RIBERA_COLOR = paleta.ribera
const RIBERA_GROSOR = 1.5

const esMar = (tile) => tile.terreno === 'water'
const esRio = (tile) => tile.terreno === 'river'

function dibujarCosta() {
  // Misma guarda que dibujarPiezas: un watcher puede llegar antes de que
  // onMounted termine de crear las capas.
  if (!capaCosta) return
  limpiar(capaCosta)
  const g = new Graphics()

  // Solo casillas descubiertas, y solo aristas donde AMBOS lados lo estan. Una
  // costa dibujada contra la niebla delataria donde hay mar sin haberlo
  // explorado, que es exactamente lo que la niebla existe para evitar. El
  // precio aceptado es que el borde de lo explorado queda con la costa
  // cortada: es lo que el jugador sabe, no lo que hay.
  const descubiertas = new Map()
  for (const tile of props.vista.mapa) {
    if (tile.descubierto) descubiertas.set(`${tile.x}:${tile.y}`, tile)
  }

  // Solo se miran los vecinos derecha y abajo: asi cada arista compartida se
  // considera una unica vez, sin necesidad de llevar un set de aristas ya
  // dibujadas.
  const aristas = (predicado) => {
    for (const tile of descubiertas.values()) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const vecino = descubiertas.get(`${tile.x + dx}:${tile.y + dy}`)
        if (!vecino) continue
        if (predicado(tile) === predicado(vecino)) continue
        if (dx === 1) {
          const x = (tile.x + 1) * TILE
          g.moveTo(x, tile.y * TILE).lineTo(x, (tile.y + 1) * TILE)
        } else {
          const y = (tile.y + 1) * TILE
          g.moveTo(tile.x * TILE, y).lineTo((tile.x + 1) * TILE, y)
        }
      }
    }
  }

  aristas(esMar)
  g.stroke({ width: COSTA_GROSOR, color: COSTA_COLOR, alpha: 0.9 })
  // La ribera se traza contra "es rio" y no contra "es agua": el borde entre
  // un rio y el mar donde desemboca ya lo dibujo la costa.
  aristas(esRio)
  g.stroke({ width: RIBERA_GROSOR, color: RIBERA_COLOR, alpha: 0.85 })

  capaCosta.addChild(g)
}

// Cartel con el nombre del aliado sobre sus tropas y ciudades. Se ve solo desde
// la vista de quien esta aliado con el: para el resto es un rival mas.
const ESTILO_ALIADO = {
  fontFamily: 'Arial', fontSize: 10, fontWeight: 'bold', fill: 0xffffff,
  stroke: { color: 0x14532d, width: 3 }
}
// Una casilla mide 48 px: un nombre largo se montaria sobre las de al lado.
const LARGO_CARTEL = 10
function cartelAliado(tile, duenoId) {
  const nombre = props.vista.jugadores.find(j => j.id === duenoId)?.nombre ?? tr('Aliado')
  const corto = nombre.length > LARGO_CARTEL ? `${nombre.slice(0, LARGO_CARTEL - 1)}…` : nombre
  const texto = new Text({ text: `🤝 ${corto}`, style: ESTILO_ALIADO })
  texto.anchor.set(0.5, 0)
  texto.x = (tile.x + 0.5) * TILE
  texto.y = tile.y * TILE - 2
  return texto
}

// Barra de vida de una ciudad con el numero adentro ("70/100"). Va arriba de la
// casilla porque la de la tropa va abajo: una ciudad con guarnicion muestra las dos.
const ESTILO_VIDA = {
  fontFamily: 'Arial', fontSize: 9, fontWeight: 'bold', fill: 0xffffff,
  stroke: { color: 0x000000, width: 3 }
}
function colorVida(fraccion) {
  if (fraccion > 0.5) return 0x2ecc71
  if (fraccion > 0.25) return 0xf1c40f
  return 0xe74c3c
}
// Debajo de la barra de vida, en la esquina: no tapa el sprite de la ciudad.
function coronaCapital(tile) {
  const corona = new Text({ text: '👑', style: { fontSize: 13 } })
  corona.x = tile.x * TILE + 2
  corona.y = tile.y * TILE + 14
  return corona
}
// Insignia de la raza del dueno: el color ya dice DE QUIEN es la pieza, asi que
// la raza va por la forma. Disco oscuro porque el icono de los humanos (👑) es
// el mismo que el de la capital y sin el disco se confundirian. Entra justo entre
// la barra de la ciudad y la de la tropa: en esa franja no tapa ningun numero.
const DIAMETRO_INSIGNIA = 15
function insignia(tile, duenoId) {
  const tipo = props.vista.jugadores.find(j => j.id === duenoId)?.raza
  const icono = props.constantes?.razas?.find(r => r.tipo === tipo)?.icono
  if (!icono) return null
  const r = DIAMETRO_INSIGNIA / 2
  const grupo = new Container()
  grupo.x = (tile.x + 1) * TILE - DIAMETRO_INSIGNIA - 2
  grupo.y = tile.y * TILE + 14
  grupo.addChild(new Graphics().circle(r, r, r).fill({ color: 0x000000, alpha: 0.65 }))
  const texto = new Text({ text: icono, style: { fontSize: 9 } })
  texto.anchor.set(0.5)
  texto.x = r
  texto.y = r
  grupo.addChild(texto)
  return grupo
}
function barraVidaCiudad(tile) {
  return barraVida(tile, tile.ciudad.salud, tile.ciudad.saludMax, 2)
}
// `arriba`: distancia al borde superior de la casilla. La ciudad va arriba y la
// tropa abajo, asi una ciudad con guarnicion muestra las dos sin taparse.
function barraVida(tile, salud, saludMax, arriba) {
  if (typeof salud !== 'number' || !saludMax) return null
  const ancho = TILE - 6
  const x = tile.x * TILE + 3
  const y = tile.y * TILE + arriba
  const grupo = new Container()
  const barra = new Graphics()
  barra.rect(x, y, ancho, 11).fill({ color: 0x000000, alpha: 0.65 })
  barra.rect(x, y, ancho * Math.max(0, Math.min(1, salud / saludMax)), 11)
    .fill({ color: colorVida(salud / saludMax) })
  grupo.addChild(barra)
  const texto = new Text({ text: `${salud}/${saludMax}`, style: ESTILO_VIDA })
  texto.anchor.set(0.5, 0.5)
  texto.x = x + ancho / 2
  texto.y = y + 5.5
  grupo.addChild(texto)
  return grupo
}

function dibujarPiezas() {
  // Guarda: el watcher de props.constantes puede disparar esta funcion antes
  // de que onMounted haya terminado de crear las capas de Pixi (ej. si las
  // constantes llegan mientras cargarSprites()/app.init() todavia estan en
  // vuelo). Sin esto, limpiar(capaPiezas) revienta contra null.
  if (!capaPiezas) return
  limpiar(capaPiezas)
  limpiar(capaCarteles)
  spritesCiudad.clear()
  const aliados = new Set(aliadosDe(props.vista, props.jugadorId))
  // Van al final, encima de todas las piezas: si no, la tropa de la casilla de
  // arriba taparia el cartel.
  const carteles = []
  for (const tile of props.vista.mapa) {
    if (!tile.descubierto) continue
    // La tropa manda sobre la ciudad: es la que puede estar de paso en tierra ajena.
    const aliado = [tile.ejercito?.dueno, tile.ciudad ? tile.dueno : null].find(id => aliados.has(id))
    if (aliado) carteles.push(cartelAliado(tile, aliado))

    if (tile.ciudad) {
      const sprite = new Sprite(Assets.get(SPRITE_CIUDAD))
      sprite.width = TILE
      sprite.height = TILE
      sprite.x = tile.x * TILE
      sprite.y = tile.y * TILE
      if (tile.dueno) sprite.tint = colorDeJugador(props.vista.jugadores, tile.dueno)
      capaPiezas.addChild(sprite)
      spritesCiudad.set(`${tile.x}:${tile.y}`, sprite)
      const vida = barraVidaCiudad(tile)
      if (vida) carteles.push(vida)
      if (tile.ciudad.capital) carteles.push(coronaCapital(tile))
    }

    if (tile.ejercito) {
      const url = SPRITE_UNIDAD[tile.ejercito.tipo] || SPRITE_UNIDAD.warrior
      const sprite = new Sprite(Assets.get(url))
      sprite.width = TILE * 0.7
      sprite.height = TILE * 0.7
      sprite.x = tile.x * TILE + TILE * 0.15
      sprite.y = tile.y * TILE + TILE * 0.15
      if (tile.ejercito.dueno) {
        sprite.tint = colorDeJugador(props.vista.jugadores, tile.ejercito.dueno)
      }
      capaPiezas.addChild(sprite)

      // Barra de salud con el numero adentro, siempre (no solo si esta danado).
      const barra = barraVida(tile, tile.ejercito.salud, saludMaximaDe(tile.ejercito.tipo), TILE - 18)
      if (barra) carteles.push(barra)
    }

    // Una sola por casilla: la guarnicion es del dueno de la ciudad, y si alguna
    // vez no lo fuera, la tropa manda igual que en el cartel de aliado.
    const duenoPieza = tile.ejercito?.dueno ?? (tile.ciudad ? tile.dueno : null)
    const marca = duenoPieza ? insignia(tile, duenoPieza) : null
    if (marca) carteles.push(marca)
  }
  for (const cartel of carteles) capaCarteles.addChild(cartel)
}

// --- Gente de las ciudades -----------------------------------------------
// Capa propia y NO parte de dibujarPiezas: esa se destruye y se rehace en cada
// cambio, y los ciudadanos se quedarian reiniciando su camino. Aca viven entre
// actualizaciones y solo se agregan o quitan cuando cambia cuanta gente toca.
const ZOOM_GENTE = 0.9   // mas lejos son puntitos: ni se dibujan ni se mueven
const MAX_GENTE = 200
// El muneco ocupa solo una parte del cuadro de 64 px: con 0.7 (lo que usa un
// soldado) llenaria la casilla, con 0.5 se lee como un soldado un poco menor.
const TAM_CIUDADANO = TILE * 0.5
const VELOCIDAD_CIUDADANO = 9 // pixeles de mundo por segundo
// "x:y" de la ciudad -> { ox, oy (esquina de la casilla), lista: [ciudadano] }
const gente = new Map()

// Entre las dos barras de vida (la de la ciudad arriba, la de la tropa abajo).
const puntoEnCiudad = () => ({ x: 6 + Math.random() * (TILE - 12), y: 15 + Math.random() * 20 })

function nuevoCiudadano(ox, oy) {
  const sprite = new Sprite(Assets.get(SPRITE_CIUDADANO))
  sprite.anchor.set(0.5)
  sprite.width = TAM_CIUDADANO
  sprite.height = TAM_CIUDADANO
  const p = puntoEnCiudad()
  sprite.position.set(ox + p.x, oy + p.y)
  capaGente.addChild(sprite)
  return { sprite, escala: sprite.scale.x, fase: Math.random() * 6, x: p.x, y: p.y, dx: p.x, dy: p.y, espera: Math.random() * 2 }
}

function sincronizarGente() {
  if (!capaGente) return
  let total = 0
  const vivas = new Set()
  for (const tile of props.vista.mapa) {
    if (!tile.descubierto || !tile.ciudad) continue
    const clave = `${tile.x}:${tile.y}`
    vivas.add(clave)
    const ox = tile.x * TILE, oy = tile.y * TILE
    if (!gente.has(clave)) gente.set(clave, { ox, oy, lista: [] })
    const { lista } = gente.get(clave)
    const quiere = Math.min(1 + (tile.ciudad.nivel ?? 1), 4, MAX_GENTE - total)
    total += quiere
    while (lista.length < quiere) lista.push(nuevoCiudadano(ox, oy))
    // Sin tinte a proposito: la ciudad ya va teñida del color del dueno, y un
    // ciudadano del mismo color se pierde contra ella.
    while (lista.length > quiere) lista.pop().sprite.destroy()
  }
  // Ciudad que ya no esta (destruida o fuera de la vista): su gente se va con ella.
  for (const [clave, { lista }] of gente) {
    if (vivas.has(clave)) continue
    lista.forEach(c => c.sprite.destroy())
    gente.delete(clave)
  }
}

// Un solo callback para todos (no un AnimatedSprite por muneco). Solo mueve la
// gente de ciudades que estan en pantalla, y nada si el zoom esta lejos.
function moverGente(ticker) {
  if (!mundo || !capaGente) return
  const zoom = mundo.scale.x
  capaGente.visible = zoom >= ZOOM_GENTE
  if (!capaGente.visible) return
  const dt = ticker.deltaMS / 1000
  const x0 = -mundo.x / zoom, y0 = -mundo.y / zoom
  const x1 = x0 + app.screen.width / zoom, y1 = y0 + app.screen.height / zoom
  const ahora = performance.now()
  for (const { ox, oy, lista } of gente.values()) {
    if (ox + TILE < x0 || ox > x1 || oy + TILE < y0 || oy > y1) continue
    for (const c of lista) {
      if (c.espera > 0) { c.espera -= dt; continue }
      const faltaX = c.dx - c.x, faltaY = c.dy - c.y
      const dist = Math.hypot(faltaX, faltaY)
      const paso = VELOCIDAD_CIUDADANO * dt
      if (dist <= paso) {
        c.x = c.dx; c.y = c.dy
        const p = puntoEnCiudad()
        c.dx = p.x; c.dy = p.y
        c.espera = 0.5 + Math.random() * 2
      } else {
        c.x += (faltaX / dist) * paso
        c.y += (faltaY / dist) * paso
        c.sprite.scale.x = (faltaX < 0 ? -1 : 1) * c.escala // mira hacia donde camina
      }
      // El saltito solo mientras camina: parado no rebota.
      const salto = c.espera > 0 ? 0 : Math.sin(ahora / 90 + c.fase) * 0.8
      c.sprite.position.set(ox + c.x, oy + c.y + salto)
    }
  }
}

function dibujarOverlay() {
  // Guarda: igual que en dibujarPiezas, el watcher de seleccion/alcanzables
  // puede disparar esta funcion antes de que onMounted termine de crear las
  // capas de Pixi (cargarSprites()/app.init() todavia en vuelo). Sin esto,
  // limpiar(capaOverlay) revienta contra null.
  if (!capaOverlay) return
  limpiar(capaOverlay)
  const g = new Graphics()
  for (const pos of props.alcanzables) {
    g.rect(pos.x * TILE, pos.y * TILE, TILE, TILE).fill({ color: 0xf1c40f, alpha: 0.25 })
    g.rect(pos.x * TILE + 1, pos.y * TILE + 1, TILE - 2, TILE - 2).stroke({ width: 2, color: 0xf1c40f })
  }
  if (props.seleccion) {
    g.rect(props.seleccion.x * TILE + 1, props.seleccion.y * TILE + 1, TILE - 2, TILE - 2)
      .stroke({ width: 3, color: 0xffffff })
  }
  capaOverlay.addChild(g)
}

// Hash barato y determinista: mismo (x, y) siempre da el mismo numero en
// [0, 1). Nada de Math.random() aca, porque la niebla se reconstruye cada
// vez que cambia el set de casillas descubiertas (ver claveNiebla) y con
// aleatoriedad real titilaria en cada redibujado.
function hashCasilla(x, y, semilla) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + semilla * 37.719) * 43758.5453
  return n - Math.floor(n)
}

// Paleta de niebla: tonos pizarra/humo (no negro) para que se lea como
// "territorio todavia no visto" en vez de "vacio". doble variante de color
// mas variacion de alpha, ambas derivadas del hash, dan el efecto de nube
// sin generar mas que un rect+fill por casilla (mismo costo que antes).
const NIEBLA_COLOR_A = paleta.niebla[0]
const NIEBLA_COLOR_B = paleta.niebla[1]
const NIEBLA_ALPHA_MIN = 0.82
const NIEBLA_ALPHA_MAX = 0.95
// Casillas de niebla pegadas a zona descubierta: mas transparentes, para que
// el corte entre lo visto y lo oculto sea un degrade y no una pared recta.
const NIEBLA_ALPHA_BORDE = 0.4

function mezclarColor(colorA, colorB, t) {
  const ra = (colorA >> 16) & 0xff, ga = (colorA >> 8) & 0xff, ba = colorA & 0xff
  const rb = (colorB >> 16) & 0xff, gb = (colorB >> 8) & 0xff, bb = colorB & 0xff
  const r = Math.round(ra + (rb - ra) * t)
  const g = Math.round(ga + (gb - ga) * t)
  const b = Math.round(ba + (bb - ba) * t)
  return (r << 16) | (g << 8) | b
}

function dibujarNiebla() {
  limpiar(capaNiebla)
  const g = new Graphics()

  // Set de casillas descubiertas, para detectar el borde niebla/descubierto
  // sin recorrer toda la vista de nuevo por cada casilla oculta.
  const descubiertas = new Set()
  for (const tile of props.vista.mapa) {
    if (tile.descubierto) descubiertas.add(`${tile.x}:${tile.y}`)
  }

  for (const tile of props.vista.mapa) {
    if (tile.descubierto) continue

    let tocaDescubierto = false
    for (let dx = -1; dx <= 1 && !tocaDescubierto; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue
        if (descubiertas.has(`${tile.x + dx}:${tile.y + dy}`)) {
          tocaDescubierto = true
          break
        }
      }
    }

    const color = mezclarColor(NIEBLA_COLOR_A, NIEBLA_COLOR_B, hashCasilla(tile.x, tile.y, 1))
    const alphaTextura = NIEBLA_ALPHA_MIN + (NIEBLA_ALPHA_MAX - NIEBLA_ALPHA_MIN) * hashCasilla(tile.x, tile.y, 2)
    const alpha = tocaDescubierto ? Math.min(alphaTextura, NIEBLA_ALPHA_BORDE) : alphaTextura

    g.rect(tile.x * TILE, tile.y * TILE, TILE, TILE).fill({ color, alpha })
  }
  capaNiebla.addChild(g)
}

// --- Animaciones --------------------------------------------------------

// Snapshot liviano de ciudades/ejercitos: solo lo que animarCambios necesita
// para detectar "aparecio" / "perdio salud", no la vista completa (evita un
// structuredClone caro de un mapa de hasta 60x60 en cada accion).
function snapshotPiezas(vista) {
  const mapa = new Map()
  for (const tile of vista.mapa) {
    if (!tile.descubierto) continue
    if (tile.ciudad || tile.ejercito) {
      mapa.set(`${tile.x}:${tile.y}`, {
        ciudad: !!tile.ciudad,
        salud: tile.ejercito ? tile.ejercito.salud : null
      })
    }
  }
  return mapa
}

// Compara el estado nuevo contra el snapshot anterior para saber que animar.
// El backend no manda "que paso", manda "como quedo todo": hay que inferir
// el evento comparando. Se llama DESPUES de dibujarPiezas(), asi
// spritesCiudad ya tiene el sprite recien creado para animar.
function animarCambios(vista, previa) {
  if (!previa) return // primer dibujado: nada que comparar todavia
  for (const tile of vista.mapa) {
    if (!tile.descubierto) continue
    const clave = `${tile.x}:${tile.y}`
    const antes = previa.get(clave)

    // Ciudad nueva: aparece creciendo.
    if (tile.ciudad && !(antes && antes.ciudad)) {
      const sprite = spritesCiudad.get(clave)
      if (sprite) animarEscala(sprite, 0.2, 1, 250)
    }

    // Ejercito danado: destello rojo.
    if (tile.ejercito && antes && antes.salud != null && tile.ejercito.salud < antes.salud) {
      destellar(tile.x, tile.y, 0xe74c3c)
    }
  }
}

function animarEscala(sprite, desde, hasta, ms) {
  const anchoFinal = sprite.width
  const altoFinal = sprite.height
  const inicio = performance.now()
  // idPropio guarda el id del frame que esta por ejecutarse (no el
  // siguiente): se borra de animacionesActivas apenas ese frame corre, sea
  // que la animacion siga o termine aca. Si no se borrara, el Set crece para
  // siempre con ids de frames que ya se ejecutaron y nunca van a cancelarse.
  let idPropio = null
  const paso = () => {
    if (idPropio !== null) animacionesActivas.delete(idPropio)
    if (sprite.destroyed) return // componente/capa destruidos a mitad de animacion
    const t = Math.min(1, (performance.now() - inicio) / ms)
    const escala = desde + (hasta - desde) * t
    sprite.width = anchoFinal * escala
    sprite.height = altoFinal * escala
    if (t < 1) {
      idPropio = requestAnimationFrame(paso)
      animacionesActivas.add(idPropio)
    }
  }
  paso()
}

function destellar(x, y, color) {
  if (!capaOverlay) return
  const g = new Graphics()
  g.rect(x * TILE, y * TILE, TILE, TILE).fill({ color, alpha: 0.6 })
  capaOverlay.addChild(g)
  const inicio = performance.now()
  let idPropio = null
  const paso = () => {
    if (idPropio !== null) animacionesActivas.delete(idPropio)
    if (g.destroyed) return
    const t = Math.min(1, (performance.now() - inicio) / 350)
    g.alpha = 0.6 * (1 - t)
    if (t < 1) {
      idPropio = requestAnimationFrame(paso)
      animacionesActivas.add(idPropio)
    } else {
      g.destroy()
    }
  }
  paso()
}

// --- Camara: zoom y paneo ------------------------------------------------

// Zoom por debajo del cual el mundo dejaria de cubrir el lienzo y apareceria
// el vacio de afuera del mapa (negro, indistinguible de la niebla). Se calcula
// contra el lado MAS EXIGENTE de la pantalla, asi ningun eje queda corto.
function zoomMinimo() {
  if (!app) return ZOOM_MIN
  const anchoPx = ancho() * TILE
  const altoPx = alto() * TILE
  if (!anchoPx || !altoPx) return ZOOM_MIN
  return Math.max(app.screen.width / anchoPx, app.screen.height / altoPx)
}

// Empuja la camara de vuelta adentro si quedo mostrando fuera del mapa. Se
// llama despues de CADA movimiento (zoom, paneo, centrado): es mas simple y
// mas confiable que tratar de prevenirlo en cada gesto por separado.
function limitarCamara() {
  if (!app || !mundo) return
  const ajustar = (pos, pantalla, mundoPx) =>
    // Si el mundo entra entero en la pantalla no hay nada que recortar: se
    // centra. Si no, se lo mantiene tapando el lienzo de borde a borde.
    mundoPx <= pantalla
      ? (pantalla - mundoPx) / 2
      : Math.min(0, Math.max(pantalla - mundoPx, pos))
  mundo.x = ajustar(mundo.x, app.screen.width, ancho() * TILE * mundo.scale.x)
  mundo.y = ajustar(mundo.y, app.screen.height, alto() * TILE * mundo.scale.x)
}

// Multiplica el zoom por un factor, anclado a un punto del lienzo. Es la base
// tanto de la rueda (factor fijo) como del pellizco (factor continuo, segun
// cuanto se separaron los dedos).
function aplicarZoomFactor(factor, centro) {
  const anterior = mundo.scale.x
  const piso = Math.max(ZOOM_MIN, zoomMinimo())
  const nuevo = Math.min(ZOOM_MAX, Math.max(piso, anterior * factor))
  if (nuevo === anterior) return
  // Se hace zoom hacia el puntero, no hacia el origen: si no, el mapa se
  // escapa de la pantalla apenas te acercas.
  const real = nuevo / anterior
  mundo.x = centro.x - (centro.x - mundo.x) * real
  mundo.y = centro.y - (centro.y - mundo.y) * real
  mundo.scale.set(nuevo)
  limitarCamara()
}

function aplicarZoom(delta, centro) {
  aplicarZoomFactor(delta > 0 ? 0.9 : 1.1, centro)
}

function posicionEnLienzo(evento) {
  const caja = app.canvas.getBoundingClientRect()
  return { x: evento.clientX - caja.left, y: evento.clientY - caja.top }
}

function dosDedos() {
  const [a, b] = [...dedos.values()]
  return {
    distancia: Math.hypot(a.x - b.x, a.y - b.y),
    medio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
}

function onDedoBaja(evento) {
  if (evento.pointerType === 'mouse') return
  dedos.set(evento.pointerId, posicionEnLienzo(evento))
  if (dedos.size === 2) {
    pellizcando = true
    // Cancela el paneo en curso: con dos dedos apoyados, el movimiento es un
    // pellizco y no un arrastre, y si no el mapa se va corriendo mientras
    // hacemos zoom.
    arrastrando = false
    distanciaAnterior = dosDedos().distancia
  }
}

function onDedoMueve(evento) {
  if (!dedos.has(evento.pointerId)) return
  dedos.set(evento.pointerId, posicionEnLienzo(evento))
  if (dedos.size !== 2) return
  const { distancia, medio } = dosDedos()
  if (distanciaAnterior && distancia > 0) {
    aplicarZoomFactor(distancia / distanciaAnterior, medio)
  }
  distanciaAnterior = distancia
}

function onDedoSube(evento) {
  dedos.delete(evento.pointerId)
  if (dedos.size < 2) distanciaAnterior = null
  // Se mantiene en true hasta soltar TODOS los dedos: si no, al levantar uno
  // el otro queda apoyado y se interpreta como un click en la casilla.
  if (dedos.size === 0) pellizcando = false
}

function centrarEn(x, y, zoom) {
  if (zoom != null) mundo.scale.set(Math.max(zoom, zoomMinimo()))
  mundo.x = app.screen.width / 2 - x * TILE * mundo.scale.x
  mundo.y = app.screen.height / 2 - y * TILE * mundo.scale.y
  // Centrar en algo pegado al borde del mapa dejaria medio lienzo afuera.
  limitarCamara()
}

// Calcula el rectangulo (en casillas) que contiene todas las casillas
// descubiertas, con un margen para que no quede pegado al borde de la
// pantalla, y el zoom que hace entrar ese rectangulo en el lienzo actual
// (respetando ZOOM_MIN/ZOOM_MAX). Devuelve null si todavia no hay NADA
// descubierto (partida en 'esperando' antes de que exista la capital): en
// ese caso no hay rectangulo posible y quien llama debe usar un fallback.
// Media casilla de aire por lado. Con margenes mas grandes, una zona
// descubierta chica (al empezar son 3x3) se convierte en un rectangulo del
// doble de tamano y el zoom resultante deja el terreno diminuto.
const MARGEN_ENCUADRE = 0.5

function calcularEncuadre() {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const tile of props.vista.mapa) {
    if (!tile.descubierto) continue
    if (tile.x < minX) minX = tile.x
    if (tile.x > maxX) maxX = tile.x
    if (tile.y < minY) minY = tile.y
    if (tile.y > maxY) maxY = tile.y
  }
  if (minX === Infinity) return null

  const anchoCasillas = (maxX - minX + 1) + MARGEN_ENCUADRE * 2
  const altoCasillas = (maxY - minY + 1) + MARGEN_ENCUADRE * 2
  const centroX = (minX + maxX + 1) / 2
  const centroY = (minY + maxY + 1) / 2

  const zoomAncho = app.screen.width / (anchoCasillas * TILE)
  const zoomAlto = app.screen.height / (altoCasillas * TILE)
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomMinimo(), Math.min(zoomAncho, zoomAlto)))

  return { x: centroX, y: centroY, zoom }
}

// Reencuadra la camara para que la zona descubierta ocupe el lienzo (en vez
// de arrancar siempre en zoom 1, que deja un parche minusculo de terreno
// perdido en un mar de niebla). Si todavia no hay nada descubierto, cae al
// centro del mapa completo sin tocar el zoom.
function reencuadrarZonaDescubierta() {
  const encuadre = calcularEncuadre()
  if (!encuadre) {
    centrarEn(ancho() / 2, alto() / 2)
    return
  }
  centrarEn(encuadre.x, encuadre.y, encuadre.zoom)
}

// Devuelve null si la capital propia todavia no existe (partida en
// 'esperando', o el jugador headed con codigo antes de que el anfitrion
// inicie). A diferencia de antes, NO cae a un fallback del centro del mapa:
// ese fallback es responsabilidad de quien llama (ver centrarEnCapitalSiCorresponde
// y recentrar), porque "no hay capital todavia" y "la capital esta en el
// centro" son cosas distintas y conviene no confundirlas.
function capitalPropia() {
  return props.vista.jugadores.find(j => j.id === props.jugadorId)?.capital ?? null
}

// Centra la camara en la capital propia la PRIMERA VEZ que aparece (por
// ejemplo, quien se unio con codigo entra con la partida en 'esperando', sin
// ciudad todavia; cuando el anfitrion inicia y su capital aparece en el
// proximo actualizarDesdeVista, recien ahi hay algo real para centrar). No
// vuelve a centrar despues de la primera vez: si lo hiciera, pelearia contra
// el jugador cada vez que el mueve el mapa a proposito (paneo/zoom). El
// recentrado manual posterior lo cubre el boton (ver recentrar()).
function centrarEnCapitalSiCorresponde() {
  if (yaSeCentroEnCapital || !app) return
  const capital = capitalPropia()
  if (!capital) return
  reencuadrarZonaDescubierta()
  yaSeCentroEnCapital = true
}

// Recentrado manual (boton "Mi capital"): centra en la capital sin tocar el
// zoom. Sin capital todavia (partida 'esperando') reencuadra lo descubierto, que
// cae al centro del mapa, para que el boton nunca quede sin efecto visible.
function recentrar() {
  if (!app) return
  const capital = capitalPropia()
  if (capital) centrarEn(capital.x + 0.5, capital.y + 0.5)
  else reencuadrarZonaDescubierta()
  yaSeCentroEnCapital = true
}

// Claves de comparacion: strings compactos con solo los datos que le importan
// a cada capa. Si la clave no cambio respecto de la vista anterior, esa capa
// ni se toca. Evita reconstruir sprites de casillas que no cambiaron.
function claveTerritorio(vista) {
  return vista.mapa.map(t => (t.descubierto && t.dueno) ? `${t.x}:${t.y}:${t.dueno}` : '').join('|')
}
function clavePiezas(vista) {
  return vista.mapa.map(t => {
    if (!t.descubierto || (!t.ciudad && !t.ejercito)) return ''
    const c = t.ciudad ? `c${t.dueno || ''}:${t.ciudad.salud}n${t.ciudad.nivel}${t.ciudad.capital ? 'K' : ''}` : ''
    const e = t.ejercito ? `e${t.ejercito.tipo}${t.ejercito.dueno || ''}:${t.ejercito.salud}` : ''
    return `${t.x}:${t.y}:${c}${e}`
  }).join('|') + `#${aliadosDe(vista, props.jugadorId).join(',')}`
}
function claveNiebla(vista) {
  return vista.mapa.map(t => (t.descubierto ? '1' : '0')).join('')
}

// Estrategia de redibujado incremental (CRITICO, ver review de task-8):
// el watch profundo sobre props.vista se dispara con cada accion de
// cualquier jugador (llega por socket), y en un mapa de 60x60 eso puede ser
// muchas veces por minuto. Redibujar TODO el arbol de sprites (destruir +
// recrear terreno + territorio + piezas + niebla) en cada una de esas
// actualizaciones es carisimo y ademas innecesario: el terreno jamas cambia
// despues de generado, y territorio/piezas/niebla normalmente solo cambian
// en unas pocas casillas por accion (ej. una unidad se mueve, se revela
// niebla alrededor de un explorador).
//
// Se eligio diffear por clave (string derivado de los campos relevantes de
// cada capa) contra la vista anterior, en vez de reusar/mutar sprites
// existentes casilla por casilla. Es mas simple de razonar y mantener que un
// reconciliador tipo virtual-DOM, y ya reduce el costo real de ~O(casillas)
// objetos Pixi por accion a ~O(casillas) SOLO cuando esa capa especifica
// cambio, y a practicamente cero cuando no cambio nada en esa capa. La capa
// de terreno usa una estrategia distinta (aditiva, ver actualizarTerreno):
// se reconstruye entera solo si cambia el tamano del mapa, y en el resto de
// los casos solo se agregan sprites para las casillas recien descubiertas.
function actualizarDesdeVista() {
  if (!app) return
  const vista = props.vista
  const tam = `${ancho()}x${alto()}`

  if (tam !== tamanoAnterior) {
    tamanoAnterior = tam
    dibujarTerrenoCompleto()
  } else {
    actualizarTerreno()
  }

  const ct = claveTerritorio(vista)
  if (ct !== claveTerritorioAnterior) {
    claveTerritorioAnterior = ct
    dibujarTerritorio()
  }

  const cp = clavePiezas(vista)
  if (cp !== clavePiezasAnterior) {
    clavePiezasAnterior = cp
    const previa = piezasAnterior
    dibujarPiezas()
    animarCambios(vista, previa)
    piezasAnterior = snapshotPiezas(vista)
    sincronizarGente()
  }

  const cn = claveNiebla(vista)
  if (cn !== claveNieblaAnterior) {
    claveNieblaAnterior = cn
    dibujarNiebla()
    // La costa depende SOLO de que casillas estan descubiertas, porque el
    // terreno no cambia nunca despues de generado. Asi que la misma clave que
    // dispara la niebla es exactamente la que tiene que redibujarla, y no hace
    // falta una clave propia.
    dibujarCosta()
  }

  centrarEnCapitalSiCorresponde()
}

// --- Interaccion ------------------------------------------------------

// El paneo y el click en una casilla comparten el mismo gesto (pointer
// down -> up). Se distinguen por umbral de movimiento: si el puntero se
// movio mas de unos pixeles entre down y up, fue arrastre y NO se emite
// click-tile. Sin esto, cada vez que el jugador mueve el mapa se le abriria
// el dialogo de accion de la casilla donde solto el mouse.
//
// OJO (bug real detectado en review): el umbral tiene que medirse contra el
// punto FIJO donde empezo el gesto (puntoDown), no contra la posicion de
// mundo actualizada en el evento anterior. Si se compara contra mundo.x/y ya
// movido, cada pointermove individual vuelve a arrancar de "cero" y un
// arrastre lento hecho de muchos pasos chicos (cualquier mouse/trackpad de
// alta frecuencia de reporte) nunca acumula lo suficiente para superar el
// umbral: huboArrastre queda en false y se emite click-tile igual. Por eso
// puntoDown guarda la posicion GLOBAL del puntero en el pointerdown y se
// mantiene fija durante todo el gesto; arrastreInicio, aparte, guarda el
// offset necesario para mover mundo.
let puntoDown = null

function onPointerDown(evento) {
  arrastrando = true
  huboArrastre = false
  puntoDown = { x: evento.global.x, y: evento.global.y }
  arrastreInicio = { x: evento.global.x - mundo.x, y: evento.global.y - mundo.y }
}

function onPointerMove(evento) {
  if (pellizcando || !arrastrando) return
  if (Math.abs(evento.global.x - puntoDown.x) > 3 || Math.abs(evento.global.y - puntoDown.y) > 3) {
    huboArrastre = true
  }
  mundo.x = evento.global.x - arrastreInicio.x
  mundo.y = evento.global.y - arrastreInicio.y
  limitarCamara()
}

function onPointerUp(evento) {
  arrastrando = false
  if (pellizcando) return // se estaba haciendo zoom, no eligiendo una casilla
  if (huboArrastre) return // fue un paneo, no un click en la casilla
  const local = mundo.toLocal(evento.global)
  const x = Math.floor(local.x / TILE)
  const y = Math.floor(local.y / TILE)
  if (x < 0 || y < 0 || x >= ancho() || y >= alto()) return
  emit('click-tile', { x, y })
}

// --- Ciclo de vida ----------------------------------------------------

// Bandera de desmontaje: onMounted tiene dos await (cargarSprites, app.init)
// antes de los cuales el jugador puede salir de la partida y desmontar este
// componente. Si eso pasa, onUnmounted corre con app todavia null y no limpia
// nada; sin esta bandera, el onMounted que sigue en vuelo terminaria creando
// la Application, haciendo appendChild sobre un ref ya desmontado (o null,
// crash), y dejando un contexto WebGL vivo que nunca se destruye (fuga de
// GPU). Se chequea despues de CADA await.
let desmontado = false

onMounted(async () => {
  await cargarSprites()
  if (desmontado) return

  const nuevaApp = new Application()
  await nuevaApp.init({
    background: paleta.fondo,
    resizeTo: contenedor.value,
    antialias: false
  })
  if (desmontado) {
    // Ya se desmonto mientras esperabamos app.init(): el contexto WebGL ya
    // fue creado, hay que destruirlo para no dejarlo vivo sin dueno.
    nuevaApp.destroy(true, { children: true })
    return
  }
  app = nuevaApp
  contenedor.value.appendChild(app.canvas)
  app.canvas.setAttribute('role', 'img')
  app.canvas.setAttribute('aria-label', tr('Mapa de la partida'))

  mundo = new Container()
  capaTerreno = new Container()
  capaCosta = new Container()
  capaTerritorio = new Container()
  capaPiezas = new Container()
  capaGente = new Container()
  capaCarteles = new Container()
  capaOverlay = new Container()
  capaNiebla = new Container()
  // La costa va ENCIMA del territorio: si fuera debajo, el relleno del color
  // del dueno le pasaria por arriba y la desdibujaria justo en las casillas
  // donde mas importa, que son las que alguien reclamo sobre la orilla.
  mundo.addChild(capaTerreno, capaTerritorio, capaCosta, capaPiezas, capaGente, capaCarteles, capaOverlay, capaNiebla)
  app.stage.addChild(mundo)
  app.ticker.add(moverGente)

  app.stage.eventMode = 'static'
  app.stage.hitArea = app.screen
  app.stage.on('pointerdown', onPointerDown)
  app.stage.on('pointermove', onPointerMove)
  app.stage.on('pointerup', onPointerUp)
  app.stage.on('pointerupoutside', () => { arrastrando = false })
  // resizeTo solo reacciona al resize de la VENTANA. Ahora que el alto del
  // mapa lo reparte el layout, el contenedor puede cambiar de tamano sin que
  // la ventana cambie, y el lienzo quedaria con el tamano viejo (recortado).
  // El observador cubre los dos casos. Al cambiar el tamano tambien cambia el
  // zoom minimo, de ahi el limitarCamara().
  observadorTamano = new ResizeObserver(() => {
    if (!app || !contenedor.value) return
    app.renderer.resize(contenedor.value.clientWidth, contenedor.value.clientHeight)
    limitarCamara()
  })
  observadorTamano.observe(contenedor.value)

  app.canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    aplicarZoom(e.deltaY, { x: e.offsetX, y: e.offsetY })
  }, { passive: false })

  // Pellizco para hacer zoom en tactil. Va con listeners nativos y no por los
  // eventos de Pixi porque hacen falta VARIOS punteros a la vez, y Pixi los
  // entrega de a uno sin conservar el conjunto de dedos apoyados.
  app.canvas.addEventListener('pointerdown', onDedoBaja)
  app.canvas.addEventListener('pointermove', onDedoMueve)
  app.canvas.addEventListener('pointerup', onDedoSube)
  app.canvas.addEventListener('pointercancel', onDedoSube)
  app.canvas.addEventListener('pointerleave', onDedoSube)

  // Primer dibujado: fuerza las 4 capas (las claves "anterior" arrancan en
  // null, asi que actualizarDesdeVista() las redibuja todas la primera vez).
  // piezasAnterior sigue siendo null en ese primer paso, asi que
  // animarCambios() no tiene nada contra que comparar: no tiene sentido
  // animar la aparicion de todo el mapa al entrar a la partida.
  actualizarDesdeVista()
  dibujarOverlay()

  // Si ya hay capital propia (ej. quien crea la partida y la inicia de una),
  // se reencuadra de entrada sobre la zona descubierta. Si no (quien se unio
  // con codigo y todavia esta en 'esperando'), actualizarDesdeVista() se
  // encarga de reencuadrar apenas aparezca en una vista posterior; hasta
  // entonces se arranca en el centro del mapa completo, mejor que quedar en
  // (0,0).
  const capital = capitalPropia()
  if (capital) {
    reencuadrarZonaDescubierta()
    yaSeCentroEnCapital = true
  } else {
    centrarEn(ancho() / 2, alto() / 2)
  }
})

onUnmounted(() => {
  desmontado = true
  observadorTamano?.disconnect()
  observadorTamano = null
  animacionesActivas.forEach(id => cancelAnimationFrame(id))
  animacionesActivas.clear()
  if (app) {
    app.destroy(true, { children: true })
    app = null
  }
})

watch(() => props.vista, actualizarDesdeVista)
watch(() => [props.seleccion, props.alcanzables], dibujarOverlay, { deep: true })
watch(() => props.constantes, dibujarPiezas, { deep: true })

// Lleva la camara a una casilla concreta SIN tocar el zoom: lo usa la lista de
// ciudades para saltar de una a otra manteniendo el nivel de acercamiento que
// el jugador venia usando.
function irA(x, y) {
  if (!app) return
  centrarEn(x + 0.5, y + 0.5)
}

defineExpose({ TILE, mundoRef: () => mundo, appRef: () => app, recentrar, irA })
</script>

<template>
  <div class="map-canvas-wrap">
    <div ref="contenedor" class="map-canvas" />
    <button type="button" class="btn-recentrar" :title="tr('Ir a mi capital')" @click="recentrar">
      {{ tr('🏠 Mi capital') }}
    </button>
  </div>
</template>

<style scoped>
.map-canvas-wrap {
  position: relative;
  /* El alto ya no lo decide el mapa: lo reparte el layout de la partida
     (MapSession), que le da todo el espacio que sobra despues del encabezado
     y la barra de acciones. Antes eran 80vh fijos, que sumados al resto
     siempre pasaban de una pantalla y obligaban a scrollear. */
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
}

.map-canvas {
  width: 100%;
  height: 100%;
  border: 1px solid rgb(var(--t-tinta) / 0.15);
  border-radius: calc(var(--t-radio) * 8px);
  overflow: hidden;
  touch-action: none;
}

/* touch-action NO se hereda: sin esto, el navegador se queda con el gesto
   sobre el propio lienzo (desplazar la pagina, zoom del navegador) y el
   pellizco del mapa nunca llega a nuestros manejadores. */
.map-canvas canvas {
  touch-action: none;
}

.btn-recentrar {
  position: absolute;
  bottom: 0.75rem;
  right: 0.75rem;
  background: rgb(var(--t-flotante) / 0.85);
  color: rgb(var(--t-texto));
  border: 1px solid rgb(var(--t-tinta) / 0.2);
  border-radius: calc(var(--t-radio) * 6px);
  padding: 0.5rem 0.8rem;
  min-height: 44px;
  cursor: pointer;
  font-size: 0.85rem;
}

.btn-recentrar:hover {
  background: rgb(var(--t-info) / 0.35);
}
</style>

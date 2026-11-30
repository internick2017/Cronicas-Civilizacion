import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { constantesPublicas } from '../../src/domain/mapa/constantesPublicas.js';

// Que textos hay que traducir, leidos del codigo mismo. Lo usa idiomas.test.js, que dice cuales faltan.
const raiz = fileURLToPath(new URL('../../../', import.meta.url));
const archivos = (dir, ext) => readdirSync(raiz + dir, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && ext.test(f.name))
  .map(f => `${f.parentPath ?? f.path}/${f.name}`);
const leer = (ruta) => readFileSync(ruta, 'utf8');

const LITERAL = String.raw`'((?:\\.|[^'\\])*)'`;
const sinEscapes = (s) => s.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1').replace(/&quot;/g, '"');
const huecos = (plantilla) => {
  let i = 0;
  return plantilla.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, () => `{${i++}}`);
};

// Textos que llegan a tr() en una variable y no escritos adentro.
const EN_VARIABLES = ['tuyo', 'independiente', 'concentrado', 'no existe', 'defensa', 'economia'];

// Los que pasan por tr('...') en la interfaz.
export function textosDeLaInterfaz() {
  const usados = archivos('frontend/src', /\.(vue|js)$/).filter(f => !f.includes('i18n'))
    .flatMap(f => [...leer(f).matchAll(new RegExp(String.raw`\btr\(${LITERAL}`, 'g'))].map(m => sinEscapes(m[1])));
  return [...new Set([...usados, ...EN_VARIABLES])];
}

const CAMPOS_VISIBLES = new Set(['nombre', 'descripcion', 'otrosNombres', 'funcion', 'gana', 'paga', 'concentrado']);
function visibles(v, campo, salida = new Set()) {
  if (typeof v === 'string') { if (CAMPOS_VISIBLES.has(campo)) salida.add(v); }
  else if (Array.isArray(v)) v.forEach(x => visibles(x, undefined, salida));
  else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => visibles(x, k, salida));
  return salida;
}
// Nombres y descripciones del juego, tal como los manda el servidor (con los numeros ya puestos).
export const textosDeLasReglas = () => [...visibles(constantesPublicas())];

// Mensajes que el servidor (o el anfitrion del modo online) le muestra al jugador, con {0} donde van los datos.
export function mensajesDelServidor() {
  const de = (dir, patron) => archivos(dir, /\.js$/)
    .flatMap(f => [...leer(f).matchAll(patron)].map(m => (m[1] !== undefined ? sinEscapes(m[1]) : huecos(m[2]))));
  const VALOR = `(?:${LITERAL}|\`([^\`]*)\`)`;
  const espanol = (s) => /[áéíóúñ¡¿]|\b(la|el|no|ya|tu|una?|de|que|hay|se|falta)\b/i.test(s);
  const delJuego = [
    ...de('backend/src', new RegExp(String.raw`new ReglaError\(\s*'\w+',\s*${VALOR}`, 'g')),
    ...de('backend/src', new RegExp(String.raw`mensaje: ${VALOR}`, 'g')),
    ...de('frontend/src/online', new RegExp(String.raw`mensaje: ${VALOR}`, 'g')),
    ...de('frontend/src/online', new RegExp(String.raw`fallo\((?:e\.type === '[\w-]+' \? )?${VALOR}`, 'g')),
  ];
  const delModoHistoria = [
    ...de('backend/src/services', new RegExp(String.raw`new Error\(${VALOR}`, 'g')),
    ...de('backend/src/models', new RegExp(String.raw`new Error\(${VALOR}`, 'g')),
    ...de('backend/src/routes', new RegExp(String.raw`message: ${VALOR}`, 'g')),
  ];
  // Nombres de mecanicas apagadas ("En esta partida no hay {0}").
  const mecanicas = de('backend/src/domain/mapa/reglas', new RegExp(String.raw`exigir\w*\([^;]*?, ${LITERAL}\);`, 'g'));
  const OTROS = ['Estado', 'Gobierno', 'Una aventura épica colaborativa', 'Aventurero', 'Alborotador', 'otro jugador', 'No se pudo conectar con el anfitrión.'];
  return [...new Set([...delJuego, ...delModoHistoria.filter(espanol), ...mecanicas, ...OTROS])];
}

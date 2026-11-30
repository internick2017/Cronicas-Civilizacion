import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { textosDeLaInterfaz, textosDeLasReglas, mensajesDelServidor } from './catalogo.js';
import { TEXTOS, traductor, elegir, IDIOMAS, CAMPOS_VISIBLES } from '../../../frontend/src/i18n/idioma.js';
import { TEXTOS_MAPA, textosMapa, IDIOMAS as IDIOMAS_PARTIDA } from '../../src/domain/mapa/textosMapa.js';
import { TEXTOS_ES } from '../../src/domain/historia/textos.es.js';
import { TEXTOS_PT } from '../../src/domain/historia/textos.pt.js';
import { TEXTOS_EN } from '../../src/domain/historia/textos.en.js';
import { narrarRonda } from '../../src/domain/mapa/narradorLocal.js';
import { narrarRondaMapa } from '../../src/domain/mapa/narracionRonda.js';
import { cronicaFinal } from '../../src/domain/mapa/cronicaFinal.js';
import { crearEstado } from '../../src/domain/mapa/MapGame.js';
import { constantesPublicas } from '../../src/domain/mapa/constantesPublicas.js';
import { EDIFICIOS, UNIDADES, TECNOLOGIAS, RASGOS_CULTURALES } from '../../src/domain/mapa/constantes.js';
import { EVENTOS_RONDA } from '../../src/domain/mapa/reglas/eventosRonda.js';
import { narrarRonda as narrarHistoria } from '../../src/domain/historia/narradorHistoria.js';
import { clasificarAccion } from '../../src/domain/historia/clasificarAccion.js';
import { getNarratorSystemPrompt, getRoundLabels, normalizeLanguage } from '../../src/services/narrativePrompts.js';

const huecos = (s) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
const GUION_LARGO = /[—–]/;

describe.each(Object.keys(TEXTOS))('interfaz en %s', (idioma) => {
  const { textos, servidor } = TEXTOS[idioma];
  const { trServidor } = traductor(textos, servidor);

  it('traduce todos los textos que usa la interfaz', () => {
    expect(textosDeLaInterfaz().filter(es => !(es in textos))).toEqual([]);
  });
  it('traduce todos los nombres y descripciones del juego', () => {
    const conoce = (es) => es in servidor || es in textos || trServidor(es) !== es;
    expect(textosDeLasReglas().filter(es => !conoce(es))).toEqual([]);
  });
  it('traduce todos los mensajes del servidor y del anfitrion', () => {
    expect(mensajesDelServidor().filter(es => !(es in servidor) && !(es in textos))).toEqual([]);
  });
  it('no deja traducciones vacias, huecos distintos ni guiones largos', () => {
    for (const [es, otro] of [...Object.entries(textos), ...Object.entries(servidor)]) {
      expect(otro.trim(), es).not.toBe('');
      expect(huecos(otro), es).toBe(huecos(es));
      expect(GUION_LARGO.test(otro), `${es} => ${otro}`).toBe(false);
    }
  });
  it('no guarda traducciones que ya nadie usa', () => {
    const usados = new Set(textosDeLaInterfaz());
    expect(Object.keys(textos).filter(es => !usados.has(es))).toEqual([]);
  });
});

describe('traductor', () => {
  const t = traductor({ 'Hola {0}': 'Hello {0}', comida: 'food' }, { 'Se acuñan de 1 a {0} de oro': 'You can mint 1 to {0} gold', 'No hay {0}': 'There is no {0}', tropas: 'troops' });
  it('en espanol devuelve el texto tal cual', () => {
    const es = traductor(undefined, undefined);
    expect(es.tr('Hola {0}', ['Ana'])).toBe('Hola Ana');
    expect(es.trServidor('No hay tropas')).toBe('No hay tropas');
    const reglas = constantesPublicas();
    expect(es.traducirTodo(reglas)).toBe(reglas);
  });
  it('traduce frases del servidor con datos adentro, y los datos si los conoce', () => {
    expect(t.trServidor('Se acuñan de 1 a 40 de oro')).toBe('You can mint 1 to 40 gold');
    expect(t.trServidor('No hay tropas')).toBe('There is no troops');
    expect(t.trServidor('Algo nuevo del servidor')).toBe('Algo nuevo del servidor');
    expect(t.trServidor(undefined)).toBe(undefined);
    expect(t.trServidor('constructor')).toBe('constructor');
    const enorme = `Se acuñan de 1 a ${' y '.repeat(20000)}`; // lo escribe otro jugador: no puede trabar la pagina
    const antes = Date.now();
    expect(t.trServidor(enorme)).toBe(enorme);
    expect(Date.now() - antes).toBeLessThan(200);
    expect(t.tr('Hola {0}', [undefined])).toBe('Hello '); // un dato vacio no deja el hueco a la vista
  });
  it('de las reglas del juego solo toca los campos visibles', () => {
    expect(t.traducirTodo([{ tipo: 'comida', nombre: 'comida', lista: ['comida'] }])).toEqual([{ tipo: 'comida', nombre: 'food', lista: ['comida'] }]);
    expect(CAMPOS_VISIBLES.has('tipo')).toBe(false);
  });
  it('el idioma sale del link, despues lo guardado, despues el navegador', () => {
    expect(elegir({ pedido: 'pt', guardado: 'en', navegador: ['es'] })).toBe('pt');
    expect(elegir({ pedido: 'xx', guardado: 'en', navegador: ['es'] })).toBe('en');
    expect(elegir({ pedido: null, guardado: null, navegador: ['fr-FR', 'pt-BR'] })).toBe('pt');
    expect(elegir({ pedido: null, guardado: null, navegador: ['fr'] })).toBe('es');
    expect(IDIOMAS).toEqual(IDIOMAS_PARTIDA);
  });
});

describe('plantillas', () => {
  it('no queda texto suelto fuera de tr() en los componentes', () => {
    const raiz = fileURLToPath(new URL('../../../frontend/src/', import.meta.url));
    const vues = ['App.vue', ...readdirSync(`${raiz}components`, { recursive: true }).filter(f => f.endsWith('.vue')).map(f => `components/${f}`)];
    expect(vues.length).toBeGreaterThan(20);
    for (const f of vues) {
      const codigo = readFileSync(raiz + f, 'utf8');
      const plantilla = codigo.slice(codigo.search(/^<template>/m), codigo.lastIndexOf('</template>'));
      const suelto = plantilla.replace(/<!--.*?-->/gs, '').replace(/\{\{.*?\}\}/gs, '').replace(/<(?:"[^"]*"|[^">])*>/gs, ' ');
      // Los nombres de los idiomas se muestran siempre en su propio idioma.
      const palabras = (suelto.match(/\p{L}{2,}/gu) ?? []).filter(p => !['Español', 'Português', 'English', 'px'].includes(p));
      expect(palabras, f).toEqual([]);
      expect([...plantilla.matchAll(/\s(?:placeholder|title|aria-label|alt|titulo)="[^"]*\p{L}/gu)].map(m => m[0]), f).toEqual([]);
    }
  });
});

describe('narracion', () => {
  const formas = (v) => {
    if (typeof v === 'function') return `funcion/${v.length}`;
    if (Array.isArray(v)) return v.map(formas);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, formas(v[k])]));
    return typeof v;
  };
  it.each(['pt', 'en'])('el narrador del mapa tiene las mismas claves en %s', (idioma) => {
    expect(formas(TEXTOS_MAPA[idioma])).toEqual(formas(TEXTOS_MAPA.es));
  });
  it.each([['pt', TEXTOS_PT], ['en', TEXTOS_EN]])('el narrador de historias tiene las mismas claves y huecos en %s', (_, otro) => {
    const conHuecos = (v) => {
      if (typeof v === 'string') return huecos(v);
      if (Array.isArray(v)) return v.map(conHuecos);
      return Object.fromEntries(Object.keys(v).sort().map(k => [k, conHuecos(v[k])]));
    };
    // Los nombres propios del companero no tienen huecos y pueden variar.
    const sinNombres = ({ companero: { personajes: _p, ...resto }, ...t }) => conHuecos({ ...t, companero: resto });
    expect(sinNombres(otro)).toEqual(sinNombres(TEXTOS_ES));
  });
  it.each(IDIOMAS)('el narrador del mapa conoce todo lo que existe en el juego (%s)', (idioma) => {
    const t = textosMapa(idioma);
    expect(Object.keys(t.edificios).sort()).toEqual(Object.keys(EDIFICIOS).sort());
    expect(Object.keys(t.unidades).sort()).toEqual(Object.keys(UNIDADES).sort());
    expect(Object.keys(t.tecnologias).sort()).toEqual(Object.keys(TECNOLOGIAS).sort());
    expect(Object.keys(t.rasgos).sort()).toEqual(Object.keys(RASGOS_CULTURALES).sort());
    expect(Object.keys(t.eventosRonda).sort()).toEqual(Object.keys(EVENTOS_RONDA).sort());
  });

  const jugadores = [{ id: 'a', nombre: 'Ana' }, { id: 'b', nombre: 'Beto' }];
  const eventos = [
    { tipo: 'CiudadFundada', jugadorId: 'a', datos: { nombre: 'Cusco', x: 1, y: 2 } },
    { tipo: 'TerritorioReclamado', jugadorId: 'a', datos: { duenoAnterior: 'b' } },
  ];
  it('narra cada ronda en el idioma de la partida', () => {
    expect(narrarRonda(eventos, jugadores, 'en')).toBe('Settlers from Ana built Cusco at (1, 2). Ana seized 1 tile from Beto.');
    expect(narrarRonda(eventos, jugadores, 'pt')).toBe('Os colonos de Ana ergueram Cusco em (1, 2). Ana tomou 1 casa de Beto.');
    expect(narrarRonda(eventos, jugadores)).toBe(narrarRonda(eventos, jugadores, 'es'));
    expect(narrarRonda([], jugadores, 'en')).toBe(TEXTOS_MAPA.en.tranquila);
  });
  it('a la IA le pide narrar en el idioma de la partida', async () => {
    const pedidos = [];
    const ia = { generateStoryNarrative: async (prompt, opciones) => { pedidos.push({ prompt, opciones }); return null; } };
    const texto = await narrarRondaMapa(eventos, jugadores, ia, 'en');
    expect(pedidos[0].prompt).toContain('in English');
    expect(pedidos[0].opciones.language).toBe('en');
    expect(texto).toBe(narrarRonda(eventos, jugadores, 'en')); // sin IA: el narrador local, en el mismo idioma
  });
  it('la cronica final va en el idioma de la partida; una partida vieja, en espanol', () => {
    const estado = { estado: 'terminado', turno: 1, jugadores, ganador: { jugadorId: 'a', tipoVictoria: 'dominacion' }, bitacora: [], config: { idioma: 'en' } };
    expect(cronicaFinal(estado).at(-1)).toEqual({ titulo: 'The outcome', texto: 'After 1 round: Ana won by domination.' });
    expect(cronicaFinal({ ...estado, config: {} }).at(-1).titulo).toBe('El desenlace');
  });
  it('la partida guarda su idioma y rechaza uno que no existe', () => {
    expect(crearEstado({ nombre: 'x', semilla: 's', config: { idioma: 'pt' } }).config.idioma).toBe('pt');
    expect(crearEstado({ nombre: 'x', semilla: 's' }).config.idioma).toBe('es');
    expect(() => crearEstado({ nombre: 'x', semilla: 's', config: { idioma: 'fr' } })).toThrow('config.idioma');
  });
  it('la historia se narra en ingles, y las acciones en ingles se entienden', () => {
    const texto = narrarHistoria({ idioma: 'en', genero: 'fantasy', modo: 'narrador-activo', acciones: [{ personaje: 'Ana', texto: 'I attack the dragon' }], semilla: 's' });
    expect(texto).toContain('I attack the dragon');
    expect(texto).not.toMatch(/[¿¡ñ]|\{/);
    expect(['I attack the dragon', 'I run away', 'We help Ana', 'I ask the king', 'I open the door', 'I look around', 'I sleep'].map(clasificarAccion))
      .toEqual(['atacar', 'huir', 'ayudar', 'hablar', 'usar', 'explorar', 'otro']);
  });
  it('los pedidos a la IA estan en el idioma de la historia', () => {
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('fr')).toBe('es');
    expect(getNarratorSystemPrompt('en', 'mystery', 'narrador-activo')).toMatch(/Narrate in English.*YOU lead/s);
    for (const l of ['pt', 'en']) expect(Object.keys(getRoundLabels(l))).toEqual(Object.keys(getRoundLabels('es')));
  });
});

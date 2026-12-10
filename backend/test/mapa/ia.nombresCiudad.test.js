import { describe, it, expect } from 'vitest';
import { nombreDeCiudadBot } from '../../src/domain/mapa/ia.js';
import { TEXTOS_MAPA, IDIOMAS } from '../../src/domain/mapa/textosMapa.js';
import { LARGO_MAXIMO_NOMBRE_CIUDAD } from '../../src/domain/mapa/reglas/ciudades.js';

const estadoCon = (idioma, nombres) => ({
  config: { idioma },
  mapa: [...nombres.map((nombre) => ({ ciudad: { nombre }, dueno: 'b' })), { ciudad: null, dueno: null }],
});

describe('nombres de ciudad de los bots', () => {
  it('cada faccion tiene su lista en los tres idiomas, sin repetidos y dentro del largo permitido', () => {
    for (const idioma of IDIOMAS) {
      const { civilizacionesBot, ciudadesBot } = TEXTOS_MAPA[idioma];
      expect(ciudadesBot).toHaveLength(civilizacionesBot.length);
      const todos = ciudadesBot.flat();
      expect(new Set(todos).size).toBe(todos.length);
      for (const n of todos) expect(n.length).toBeLessThanOrEqual(LARGO_MAXIMO_NOMBRE_CIUDAD);
    }
  });

  it('usa el primer nombre libre de su faccion', () => {
    const jugador = { id: 'b', civilizacion: 'La Forja' };
    expect(nombreDeCiudadBot(estadoCon('es', ['La Forja Capital']), jugador)).toBe('Yunque Rojo');
    expect(nombreDeCiudadBot(estadoCon('es', ['La Forja Capital', 'Yunque Rojo']), jugador)).toBe('Fragua Alta');
    expect(nombreDeCiudadBot(estadoCon('en', []), { id: 'b', civilizacion: 'The Forge' })).toBe('Red Anvil');
  });

  it('si la lista se agota o la faccion no existe, vuelve al nombre numerado', () => {
    const lista = TEXTOS_MAPA.es.ciudadesBot[5];
    expect(nombreDeCiudadBot(estadoCon('es', lista), { id: 'b', civilizacion: 'La Forja' })).toBe(`La Forja ${lista.length + 1}`);
    expect(nombreDeCiudadBot(estadoCon('es', []), { id: 'b', civilizacion: 'Roma' })).toBe('Roma 1');
  });
});

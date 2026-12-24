import { describe, it, expect } from 'vitest';
import { dificultadParaVos, anotarPartida, aprenderDe } from '../../../frontend/src/components/mapa/nivelMaquina.js';

const caja = (inicial = {}) => {
  const datos = { ...inicial };
  return { getItem: k => datos[k] ?? null, setItem: (k, v) => { datos[k] = String(v); } };
};
const jugar = (c, id, gane) => { anotarPartida(id, c); aprenderDe(id, gane, c); };

describe('la maquina que se adapta entre partidas', () => {
  it('empieza en normal, sube al ganar, baja al perder y no se sale de la escala', () => {
    const c = caja();
    expect(dificultadParaVos(c)).toBe('normal');
    jugar(c, 'a', true); jugar(c, 'b', true);
    expect(dificultadParaVos(c)).toBe('dificil');
    jugar(c, 'c', false); jugar(c, 'd', false); jugar(c, 'e', false);
    expect(dificultadParaVos(c)).toBe('facil');
  });

  it('cada partida cuenta una vez, y las jugadas con dificultad fija no cuentan', () => {
    const c = caja();
    jugar(c, 'a', false);
    aprenderDe('a', false, c);
    aprenderDe('otra', true, c);
    expect(dificultadParaVos(c)).toBe('facil');
    aprenderDe(undefined, true, c);
    expect(dificultadParaVos(c)).toBe('facil');
  });

  it('con datos rotos o sin poder guardar se juega igual', () => {
    expect(dificultadParaVos(caja({ 'cronicas-nivel-maquina': '{roto' }))).toBe('normal');
    expect(dificultadParaVos(caja({ 'cronicas-nivel-maquina': '{"escalon":9}' }))).toBe('normal');
    const llena = { getItem: () => null, setItem: () => { throw new Error('lleno'); } };
    expect(() => anotarPartida('a', llena)).not.toThrow();
  });
});

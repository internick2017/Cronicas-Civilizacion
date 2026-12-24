import { describe, it, expect } from 'vitest';
import { dificultadParaVos, anotarPartida, aprenderDe } from '../../../frontend/src/components/mapa/nivelMaquina.js';

const caja = (inicial = {}) => {
  const datos = { ...inicial };
  return { getItem: k => datos[k] ?? null, setItem: (k, v) => { datos[k] = String(v); } };
};
const jugar = (c, id, gane) => { anotarPartida(id, c); aprenderDe(id, gane, c); };

describe('la maquina que se adapta entre partidas', () => {
  it('empieza en normal, sube al ganar, baja al perder y no tiene minimo ni maximo', () => {
    const c = caja();
    expect(dificultadParaVos(c)).toBe(1);
    for (let i = 0; i < 5; i++) jugar(c, `g${i}`, true);
    expect(dificultadParaVos(c)).toBe(6);
    for (let i = 0; i < 9; i++) jugar(c, `p${i}`, false);
    expect(dificultadParaVos(c)).toBe(-3);
  });

  it('cada partida cuenta una vez, y las que no se anotaron no cuentan', () => {
    const c = caja();
    jugar(c, 'a', false);
    aprenderDe('a', false, c);
    aprenderDe('otra', true, c);
    expect(dificultadParaVos(c)).toBe(0);
    aprenderDe(undefined, true, c);
    expect(dificultadParaVos(c)).toBe(0);
  });

  it('con datos rotos o sin poder guardar se juega igual', () => {
    expect(dificultadParaVos(caja({ 'cronicas-nivel-maquina': '{roto' }))).toBe(1);
    expect(dificultadParaVos(caja({ 'cronicas-nivel-maquina': '{"escalon":"9"}' }))).toBe(1);
    const llena = { getItem: () => null, setItem: () => { throw new Error('lleno'); } };
    expect(() => anotarPartida('a', llena)).not.toThrow();
  });
});

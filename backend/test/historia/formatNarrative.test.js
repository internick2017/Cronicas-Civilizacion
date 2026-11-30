import { describe, it, expect } from 'vitest';
import { formatNarrative } from '../../../frontend/src/components/formatNarrative.js';
import { narrarRonda } from '../../src/domain/historia/narradorHistoria.js';

describe('formatNarrative', () => {
  it('el HTML que escribe un jugador se ve como texto, no se ejecuta', () => {
    const ataque = `<img src=x onerror=alert(1)> & 'hola'`;
    const narracion = narrarRonda({ idioma: 'es', genero: 'fantasy', modo: 'colaborativo', semilla: 's', acciones: [{ personaje: 'Ana <b>', texto: ataque }] });
    expect(narracion).toContain('<img'); // el narrador la cita tal cual
    const html = formatNarrative(narracion);
    expect(html).not.toMatch(/<(?!\/?(?:strong|em)>|br>)/);
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &#39;hola&#39;');
  });
  it('conserva negrita, cursiva y saltos de linea', () => {
    expect(formatNarrative('**a** *b*\nc')).toBe('<strong>a</strong> <em>b</em><br>c');
    expect(formatNarrative('"x"')).toBe('&quot;x&quot;');
    expect(formatNarrative(null)).toBe('');
  });
});

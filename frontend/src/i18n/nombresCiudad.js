import { idioma } from './idioma.js'

// Nombres que se proponen al fundar una ciudad, en el idioma de este aparato. Son solo sugerencias: se pueden borrar.
const NOMBRES = {
  es: ['Valle Verde', 'Puerto Claro', 'Monte Alto', 'Río Sereno', 'Piedra Blanca', 'Llano Dorado', 'Bahía Azul',
    'Cerro Viejo', 'Aguas Claras', 'Vista Hermosa', 'Nueva Aurora', 'Los Pinos', 'Campo Lindo', 'Roca Firme',
    'Laguna Quieta', 'Fuente Fría', 'Prado Mayor', 'Altamira', 'Buena Vista', 'Costa Brava', 'Los Olivos',
    'Sierra Nevada', 'Arroyo Seco', 'Puente Largo', 'Isla Bonita', 'Villa Esperanza', 'Colina Real', 'Bosque Alto',
    'Mar del Sur', 'Campo Sol'],
  pt: ['Vale Verde', 'Porto Claro', 'Monte Alto', 'Rio Sereno', 'Pedra Branca', 'Planície Dourada', 'Baía Azul',
    'Morro Velho', 'Águas Claras', 'Vista Formosa', 'Nova Aurora', 'Os Pinheiros', 'Campo Lindo', 'Rocha Firme',
    'Lagoa Quieta', 'Fonte Fria', 'Prado Maior', 'Altamira', 'Boa Vista', 'Costa Brava', 'Os Olivais',
    'Serra Nevada', 'Arroio Seco', 'Ponte Longa', 'Ilha Bonita', 'Vila Esperança', 'Colina Real', 'Bosque Alto',
    'Mar do Sul', 'Campo Sol'],
  en: ['Green Valley', 'Clearport', 'High Mount', 'Still River', 'White Stone', 'Golden Plain', 'Blue Bay',
    'Old Hill', 'Clearwater', 'Fairview', 'New Dawn', 'The Pines', 'Fairfield', 'Firm Rock', 'Quiet Lake',
    'Coldspring', 'Great Meadow', 'Highmoor', 'Goodview', 'Wild Coast', 'The Olives', 'Snowy Ridge', 'Dry Creek',
    'Long Bridge', 'Pretty Isle', 'Hopeville', 'Royal Hill', 'High Wood', 'South Sea', 'Sunfield'],
}

// Un nombre al azar que no este en el mapa ni sea el que ya se mostro; si no queda ninguno, vacio (se escribe a mano).
export function sugerirNombreCiudad(usados, actual = '', lista = NOMBRES[idioma] ?? NOMBRES.es) {
  const libres = lista.filter(n => !usados.has(n) && n !== actual)
  return libres.length ? libres[Math.floor(Math.random() * libres.length)] : ''
}

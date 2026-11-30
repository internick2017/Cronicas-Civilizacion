// Crónica final: el relato de toda la partida, armado al terminar.
//
// El estado guarda una BITACORA compacta de los hechos que marcan una partida
// (fundaciones, capturas, caidas, alianzas, golpes). No se relee el log de
// eventos porque el modo en linea (MemoriaRepo) conserva solo las ultimas
// rondas para no engordar la copia de respaldo; la bitacora viaja en el estado
// y por eso existe igual en el servidor, en el anfitrion y en una copia.

import { TEXTOS_MAPA, textosMapa } from './textosMapa.js';

const MARAVILLAS = TEXTOS_MAPA.es.cronica.maravillas;
const HECHOS = new Set([
  'CiudadFundada', 'CiudadCapturada', 'CiudadSaqueada', 'JugadorEliminado',
  'AlianzaFormada', 'AlianzaRota', 'Levantamiento',
]);
const MAX_BITACORA = 400;

// Anota un evento en la bitacora si es de los que cuentan. Llamada por aplicar().
export function anotar(estado, evento) {
  const esMaravilla = evento.tipo === 'EdificioConstruido' && evento.datos?.edificio in MARAVILLAS;
  if (!HECHOS.has(evento.tipo) && !esMaravilla) return;
  const d = evento.datos || {};
  const hecho = { t: evento.turno ?? estado.turno, tipo: evento.tipo, j: evento.jugadorId ?? null };
  if (esMaravilla) hecho.edificio = evento.datos.edificio;
  if (evento.tipo === 'CiudadFundada') hecho.nombre = d.nombre ?? null;
  if (evento.tipo === 'CiudadSaqueada') hecho.victima = d.victima ?? null;
  if (evento.tipo === 'JugadorEliminado') hecho.j = d.jugadorId ?? null;
  if (evento.tipo === 'AlianzaFormada') hecho.con = d.con ?? null;
  if (evento.tipo === 'Levantamiento') hecho.clase = d.tipo ?? null;
  (estado.bitacora ??= []).push(hecho);
  // Tope: en una partida larguisima se descartan las mas viejas, que ya son historia.
  if (estado.bitacora.length > MAX_BITACORA) estado.bitacora.splice(0, estado.bitacora.length - MAX_BITACORA);
}

/**
 * Devuelve la crónica como lista de capítulos { titulo, texto }, o null si la
 * partida no terminó. Solo cuenta hechos públicos: se muestra al final, cuando
 * ya no hay nada que ocultar.
 */
export function cronicaFinal(estado) {
  if (estado.estado !== 'terminado') return null;
  const general = textosMapa(estado.config?.idioma);
  const t = general.cronica;
  const nombre = (id) => estado.jugadores.find(j => j.id === id)?.nombre ?? general.sinNombre;
  const bit = estado.bitacora ?? [];
  const capitulos = [];

  const fundadas = bit.filter(h => h.tipo === 'CiudadFundada');
  if (fundadas.length) {
    const porJugador = new Map();
    for (const h of fundadas) porJugador.set(h.j, (porJugador.get(h.j) ?? 0) + 1);
    const partes = [...porJugador].map(([id, n]) => t.levanto(nombre(id), n));
    capitulos.push({ titulo: t.comienzos, texto: `${partes.join('; ')}.` });
  }

  const maravillas = bit.filter(h => h.tipo === 'EdificioConstruido')
    .map(h => t.maravilla(h.t, nombre(h.j), t.maravillas[h.edificio]));
  if (maravillas.length) capitulos.push({ titulo: t.tituloMaravillas, texto: maravillas.join(' ') });

  const guerras = bit.filter(h => h.tipo === 'CiudadCapturada' || h.tipo === 'CiudadSaqueada')
    .map(h => h.tipo === 'CiudadCapturada'
      ? t.tomo(h.t, nombre(h.j))
      : t.saqueo(h.t, nombre(h.j), nombre(h.victima)));
  if (guerras.length) capitulos.push({ titulo: t.guerras, texto: guerras.join(' ') });

  const politica = bit.filter(h => ['AlianzaFormada', 'AlianzaRota', 'Levantamiento'].includes(h.tipo))
    .map(h => {
      if (h.tipo === 'AlianzaFormada') return t.alianza(h.t, nombre(h.j), nombre(h.con));
      if (h.tipo === 'AlianzaRota') return t.rompio(h.t, nombre(h.j));
      return (h.clase === 'revolucion' ? t.revolucion : t.golpe)(h.t, nombre(h.j));
    });
  if (politica.length) capitulos.push({ titulo: t.pactos, texto: politica.join(' ') });

  const caidas = bit.filter(h => h.tipo === 'JugadorEliminado').map(h => t.caido(h.t, nombre(h.j)));
  if (caidas.length) capitulos.push({ titulo: t.caidos, texto: caidas.join(' ') });

  const g = estado.ganador;
  let final = t.sinVencedores;
  if (g && typeof g === 'object') {
    const ids = [g.jugadorId, ...(g.aliados ?? [])].map(nombre);
    const motivo = t.motivos[g.tipoVictoria] ?? g.tipoVictoria ?? general.victoriaDecisiva;
    final = ids.length > 1 ? t.finAlianza(ids.join(', '), motivo) : t.fin(ids[0], motivo);
  }
  capitulos.push({ titulo: t.desenlace, texto: t.despues(estado.turno, final) });
  return capitulos;
}

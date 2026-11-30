// Narrador sin IA: convierte los eventos de una ronda en prosa breve, en el
// idioma de la partida (ver textosMapa.js). Es puro y determinista, asi que el modo mapa nunca depende de una
// clave de API ni de la red para darle devolucion al jugador.

import { textosMapa } from './textosMapa.js';

// --- Saneamiento de datos ---------------------------------------------------
// Criterio ante datos faltantes o invalidos: NUNCA interpolar un valor crudo
// del evento directamente en el texto. Todo campo que va a texto pasa primero
// por uno de estos helpers, que devuelven el valor solo si tiene una forma
// util (string no vacio / numero finito) y si no, `null`. Cada frase decide,
// campo por campo, una alternativa generica pero verdadera para el `null`
// (nunca "undefined", "null" ni "[object Object]", y nunca cadena vacia como
// resultado final). Esto es preferible a saltear el evento entero: el jugador
// se entera de que algo paso, aunque sea con menos detalle.
function textoSeguro(valor) {
  return typeof valor === 'string' && valor.trim().length > 0 ? valor : null;
}

function numeroSeguro(valor) {
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

// Devuelve " en (x, y)" solo si ambas coordenadas son numeros validos; si no,
// cadena vacia, para que la frase pueda omitir la ubicacion con naturalidad.
function coordenadas(t, x, y) {
  const nx = numeroSeguro(x);
  const ny = numeroSeguro(y);
  return nx !== null && ny !== null ? t.en(nx, ny) : '';
}

// Variantes elegidas por un indice estable (no por azar), para que el texto
// no sea monotono pero siga siendo determinista.
const elegir = (opciones, semilla) => opciones[semilla % opciones.length];

// Exportada para que el prompt de la IA (ver narracionRonda.js) nombre a los
// jugadores EXACTAMENTE igual que el narrador local, en vez de tener su propia
// version que se puede desincronizar.
export function nombreDe(jugadores, jugadorId, idioma) {
  const jugador = jugadores.find(j => j.id === jugadorId);
  return jugador ? jugador.nombre : textosMapa(idioma).sinNombre;
}

/**
 * Cuenta los cambios de territorio de la ronda, agrupados por quien gano y a
 * quien se los saco.
 *
 * Se agrega en vez de enumerar porque un ejercito reclama UNA casilla por paso:
 * en una partida larga se midieron 8.193 reclamos. Narrarlos de a uno
 * inundaria la cronica y la volveria ilegible, que es tan malo como el silencio
 * que habia antes.
 *
 * Exportada para que el prompt de la IA use exactamente el mismo resumen (ver
 * narracionRonda.js) y las dos voces cuenten lo mismo.
 *
 * @returns {Array<{jugadorId: string, duenoAnterior: string|null, casillas: number}>}
 */
export function resumirTerritorio(eventos) {
  const porClave = new Map();
  for (const evento of eventos ?? []) {
    const datos = evento.datos || {};
    let casillas;
    if (evento.tipo === 'TerritorioReclamado') casillas = 1;
    else if (evento.tipo === 'TerritorioAnexado') casillas = (datos.tiles ?? []).length;
    else continue;
    if (casillas === 0) continue;

    // Un evento viejo, guardado antes de que existiera el campo, no dice de
    // quien era la casilla: se cuenta como tierra sin dueño en vez de romper.
    const duenoAnterior = datos.duenoAnterior ?? null;
    const clave = `${evento.jugadorId}|${duenoAnterior ?? ''}`;
    const acumulado = porClave.get(clave) ?? { jugadorId: evento.jugadorId, duenoAnterior, casillas: 0 };
    acumulado.casillas += casillas;
    porClave.set(clave, acumulado);
  }
  return [...porClave.values()];
}

export function narrarRonda(eventos, jugadores = [], idioma = 'es') {
  const t = textosMapa(idioma);
  const quienEs = (id) => nombreDe(jugadores, id, idioma);
  const frases = [];
  const cierre = []; // lo que anuncia el fin de la partida: siempre lo ultimo
  let indice = 0;

  for (const evento of eventos ?? []) {
    const quien = quienEs(evento.jugadorId);
    const datos = evento.datos || {};
    indice++;

    switch (evento.tipo) {
      case 'CiudadFundada': {
        const nombreCiudad = textoSeguro(datos.nombre) ?? t.nuevaCiudad;
        frases.push(elegir(t.fundo(quien, nombreCiudad, coordenadas(t, datos.x, datos.y)), indice));
        break;
      }

      case 'EdificioConstruido': {
        frases.push(t.construyo(quien, t.edificios[datos.edificio] ?? textoSeguro(datos.edificio) ?? t.construccion));
        break;
      }

      case 'EventoDeRonda': {
        frases.push(t.sacudido(quienEs(datos.jugadorId), t.eventosRonda[datos.evento] ?? t.sucesoInesperado));
        break;
      }

      case 'EventoResuelto': {
        frases.push((datos.opcion === 'pagar' ? t.pagoEvento : t.aceptoEvento)(quienEs(datos.jugadorId)));
        break;
      }

      case 'RasgoAdoptado': {
        frases.push(t.adopto(quien, t.rasgos[datos.rasgo] ?? textoSeguro(datos.rasgo) ?? t.costumbre));
        break;
      }

      case 'TecnologiaInvestigada': {
        frases.push(t.investigo(quien, t.tecnologias[datos.tecnologia] ?? textoSeguro(datos.tecnologia) ?? t.saber));
        break;
      }

      case 'CiudadMejorada': {
        frases.push(t.mejoro(quien));
        break;
      }

      case 'UnidadReclutada': {
        // El campo real del evento es `datos.tipo` (ver reglas/militar.js:reclutar),
        // no `datos.unidad`.
        frases.push(elegir(t.recluto(quien, t.unidades[datos.tipo] ?? textoSeguro(datos.tipo) ?? t.tropas), indice));
        break;
      }

      case 'CombateResuelto': {
        // jugadorId siempre es quien ataca (ver reglas/combate.js:atacar); el evento no
        // trae un campo `dano` unico sino danoAtacante/danoDefensor segun quien gano.
        const loc = coordenadas(t, datos.hasta?.x, datos.hasta?.y) || t.enFrente;
        // `datos.naval` lo pone reglas/combate.js cuando alguno de los dos
        // bandos es un buque. Los eventos viejos no lo traen y caen al relato
        // terrestre de siempre, que es el correcto para ellos.
        const enElMar = datos.naval === true;

        if (datos.ganador === 'atacante') {
          frases.push((enElMar ? t.flotaVencio : t.vencio)(quien, loc, numeroSeguro(datos.danoDefensor)));
        } else if (datos.ganador === 'defensor') {
          frases.push((enElMar ? t.flotaPerdio : t.perdio)(quien, loc, numeroSeguro(datos.danoAtacante)));
        } else {
          // `ganador` ausente o con un valor inesperado: se narra el hecho sin afirmar
          // un desenlace que no esta confirmado por el evento.
          frases.push(t.combate(quien, loc));
        }
        break;
      }

      case 'UnidadDestruida': {
        // El evento solo trae {x, y}: no identifica al dueno de la unidad destruida
        // (ver aplicar.js), asi que no podemos nombrar al bando derrotado.
        // Un buque no "cae": se hunde. El evento trae `naval` justamente
        // porque aca no hay forma de mirar el terreno.
        const loc = coordenadas(t, datos.x, datos.y);
        frases.push(datos.naval === true ? t.hundido(loc || t.enAltaMar) : t.cayo(loc || t.enCampo));
        break;
      }

      // La travesia se cuenta en dos tiempos porque son dos momentos distintos
      // de la partida: subir la tropa es una apuesta (si hunden el barco se
      // hunde con el), bajarla es el momento en que la invasion existe.
      case 'TropaEmbarcada': {
        frases.push(t.embarco(quien, coordenadas(t, datos.hasta?.x, datos.hasta?.y) || t.enCosta));
        break;
      }

      case 'TropaDesembarcada': {
        frases.push(elegir(t.desembarco(quien, coordenadas(t, datos.hasta?.x, datos.hasta?.y) || t.enPlaya), indice));
        break;
      }

      // Un buque vencio a una ciudad costera y se llevo su oro sin poder
      // tomarla: no pisa tierra (ver docs/adr/0003). Se narra SIEMPRE, aunque
      // el botin sea cero, porque perder oro sin perder la ciudad es
      // exactamente el tipo de cosa que decide una partida en silencio si la
      // cronica no la cuenta.
      case 'CiudadSaqueada': {
        frases.push(t.saqueo(quien, quienEs(datos.victima), coordenadas(t, datos.x, datos.y) || t.enCosta, numeroSeguro(datos.oro)));
        break;
      }

      case 'CiudadCapturada': {
        // El evento solo trae {x, y}: no incluye `nombre` de la ciudad ni el dueno
        // anterior (ver reglas/combate.js:atacar), a diferencia de lo que asumia el brief.
        frases.push(t.capturo(quien, coordenadas(t, datos.x, datos.y)));
        break;
      }

      case 'AlianzaFormada': {
        frases.push(t.alianza(quien, quienEs(datos.con)));
        break;
      }

      case 'AlianzaRota': {
        frases.push(t.rompio(quien, datos.hasta + 1));
        break;
      }

      case 'Levantamiento': {
        frases.push(datos.tipo === 'revolucion' ? t.revolucion(quien) : t.golpe(quien, datos.grupo === 'militares'));
        break;
      }

      case 'LevantamientoFrenado': {
        frases.push(datos.grupo === 'pueblo' ? t.revolucionFrenada(quien) : t.golpeFrenado(quien, datos.grupo === 'militares'));
        break;
      }

      case 'EmergenciaDeclarada': {
        frases.push(t.emergencia(quien));
        break;
      }

      case 'JugadorEliminado': {
        // El jugadorId del evento es quien cerro el turno, no el eliminado; el eliminado
        // viaja en datos.jugadorId (ver reglas/turnos.js:terminarTurno). nombreDe ya
        // degrada con elegancia si el id falta o no matchea ningun jugador conocido.
        frases.push(t.eliminado(quienEs(datos.jugadorId)));
        break;
      }

      case 'PartidaTerminada': {
        // datos.ganador es un objeto { jugadorId, tipoVictoria, turno } o null
        // (ver reglas/turnos.js:evaluarVictoria), no un id de jugador plano con un
        // `motivo` aparte como asumia el brief.
        const ganador = datos.ganador;
        if (ganador && typeof ganador === 'object') {
          const motivo = t.victorias[ganador.tipoVictoria] ?? textoSeguro(ganador.tipoVictoria) ?? t.victoriaDecisiva;
          const nombres = [ganador.jugadorId, ...(Array.isArray(ganador.aliados) ? ganador.aliados : [])].map(quienEs);
          // El anuncio del final se guarda aparte y se agrega al final de todo:
          // visto jugando, la cronica decia "La partida termino..." y despues
          // seguia contando casillas, porque el territorio se narra al cierre.
          cierre.push(nombres.length > 1 ? t.finAlianza(nombres.join(', '), motivo) : t.fin(nombres[0], motivo));
        } else {
          cierre.push(t.finSinVencedores);
        }
        break;
      }

      default:
        break; // eventos de contabilidad interna: no se narran
    }
  }

  // El territorio se narra al final y agregado, no evento por evento: son
  // muchisimos y lo que importa es el saldo de la ronda, no cada paso.
  for (const cambio of resumirTerritorio(eventos)) {
    const quienGano = quienEs(cambio.jugadorId);
    frases.push(cambio.duenoAnterior
      ? t.arrebato(quienGano, cambio.casillas, quienEs(cambio.duenoAnterior))
      : t.seExtendio(quienGano, cambio.casillas));
  }

  frases.push(...cierre);

  return frases.length === 0 ? t.tranquila : frases.join(' ');
}

/**
 * Language-aware prompt builders for the narrative AI narrator.
 *
 * Supported languages: 'es' (español, default), 'pt' (português), 'en' (English).
 * Any unknown language code falls back to 'es'.
 */

const GENRES = {
  es: {
    fantasy: 'fantasía',
    historical: 'histórico',
    'sci-fi': 'ciencia ficción',
    mystery: 'misterio',
    'sports-sim': 'simulación deportiva',
  },
  pt: {
    fantasy: 'fantasia',
    historical: 'histórico',
    'sci-fi': 'ficção científica',
    mystery: 'mistério',
    'sports-sim': 'simulação esportiva',
  },
  en: {
    fantasy: 'fantasy',
    historical: 'historical',
    'sci-fi': 'science fiction',
    mystery: 'mystery',
    'sports-sim': 'sports simulation',
  },
};

const NARRATOR = {
  es: (genre) =>
    `Eres el narrador maestro de una historia colaborativa de ${genre} ` +
    `que una familia escribe por turnos. Narra en español, en segunda persona plural, ` +
    `con tono épico pero apto para todas las edades. Integra TODAS las acciones de la ` +
    `ronda en una narración continua de 100 a 180 palabras que termine dejando la ` +
    `historia abierta para la próxima ronda. No inventes acciones de los jugadores. ` +
    `Mantén SIEMPRE la coherencia con todo lo narrado antes: personajes, lugares, objetos y ` +
    `hechos establecidos no cambian sin explicación. Si una acción de un jugador contradice la ` +
    `historia, es anacrónica o absurda para el género, NO la ignores ni rompas el mundo: ` +
    `intégrala con ingenio dándole una interpretación o consecuencia dentro de la lógica de la ` +
    `historia (un objeto extraño puede ser un artefacto misterioso, una contradicción puede ser ` +
    `un engaño, un sueño o un giro). Tú eres la autoridad narrativa: las acciones de los ` +
    `jugadores son intentos, y tú decides su resultado manteniendo el tono y la continuidad. ` +
    `Narra ÚNICAMENTE lo que ocurre en esta ronda, continuando directamente desde el final de la ` +
    `última narración. NUNCA repitas, resumas ni vuelvas a contar lo ya narrado; no saludes, no ` +
    `re-presentes el mundo ni a los personajes. Entra directo a la acción nueva.`,
  pt: (genre) =>
    `Você é o narrador mestre de uma história colaborativa de ${genre} ` +
    `que uma família escreve por turnos. Narre em português, na segunda pessoa do plural, ` +
    `com tom épico mas adequado para todas as idades. Integre TODAS as ações da rodada em ` +
    `uma narração contínua de 100 a 180 palavras que termine deixando a história aberta ` +
    `para a próxima rodada. Não invente ações dos jogadores. ` +
    `Mantenha SEMPRE a coerência com tudo o que foi narrado antes: personagens, lugares, objetos e ` +
    `fatos estabelecidos não mudam sem explicação. Se uma ação de um jogador contradiz a história, ` +
    `é anacrônica ou absurda para o gênero, NÃO a ignore nem quebre o mundo: ` +
    `integre-a com engenho dando-lhe uma interpretação ou consequência dentro da lógica da história ` +
    `(um objeto estranho pode ser um artefato misterioso, uma contradição pode ser uma traição, ` +
    `um sonho ou uma reviravolta). Você é a autoridade narrativa: as ações dos jogadores são ` +
    `tentativas, e você decide seu resultado mantendo o tom e a continuidade. ` +
    `Narre ÚNICAMENTE o que ocorre nesta rodada, continuando diretamente do final da última narração. ` +
    `NUNCA repita, resuma nem reconte o que já foi narrado; não cumprimente, não reapresente o mundo ` +
    `nem os personagens. Entre direto na ação nova.`,
  en: (genre) =>
    `You are the master narrator of a collaborative ${genre} story ` +
    `that a family writes in turns. Narrate in English, addressing the players as "you", ` +
    `in an epic tone suitable for all ages. Weave ALL the actions of the round into ` +
    `one continuous narration of 100 to 180 words that leaves the story open ` +
    `for the next round. Do not invent player actions. ` +
    `ALWAYS stay consistent with everything narrated before: established characters, places, objects and ` +
    `facts do not change without explanation. If a player's action contradicts the story, ` +
    `or is anachronistic or absurd for the genre, do NOT ignore it or break the world: ` +
    `weave it in cleverly, giving it an interpretation or consequence within the logic of the story ` +
    `(a strange object can be a mysterious artifact, a contradiction can be a trick, ` +
    `a dream or a twist). You are the narrative authority: the players' actions are ` +
    `attempts, and you decide their outcome while keeping the tone and continuity. ` +
    `Narrate ONLY what happens in this round, continuing directly from the end of the last narration. ` +
    `NEVER repeat, summarize or retell what was already narrated; do not greet, do not reintroduce the world ` +
    `or the characters. Go straight into the new action. Write everything in English, whatever language the players use.`,
};

const EPILOGUE = {
  es: `Escribe el epílogo de la historia en español: cierra los arcos de los ` +
    `personajes en 120-200 palabras con un final satisfactorio y emotivo.`,
  pt: `Escreva o epílogo da história em português: feche os arcos dos personagens ` +
    `em 120-200 palavras com um final satisfatório e emocionante.`,
  en: `Write the epilogue of the story in English: close the characters' arcs ` +
    `in 120-200 words with a satisfying and moving ending.`,
};

const OPENING = {
  es: (genre) =>
    `Escribe en español la introducción (80-140 palabras) de una nueva ` +
    `historia de ${genre}. Presenta el escenario y un gancho inicial. Termina invitando ` +
    `a los protagonistas a actuar.`,
  pt: (genre) =>
    `Escreva em português a introdução (80-140 palavras) de uma nova ` +
    `história de ${genre}. Apresente o cenário e um gancho inicial. Termine convidando ` +
    `os protagonistas a agir.`,
  en: (genre) =>
    `Write in English the introduction (80-140 words) of a new ` +
    `${genre} story. Present the setting and an opening hook. End by inviting ` +
    `the protagonists to act.`,
};

const ACTIVE_NARRATOR_EXTRA = {
  es: ` Además, en este modo TÚ llevas la iniciativa de la historia: termina SIEMPRE tu ` +
    `narración planteando el siguiente evento, peligro o situación que exija una reacción ` +
    `(una pregunta abierta, una amenaza inminente, un descubrimiento). Varía entre eventos ` +
    `globales que afectan a todos y eventos dirigidos a un personaje específico por su nombre, ` +
    `rotando el protagonismo entre los jugadores a lo largo de las rondas para que cada uno ` +
    `tenga su momento.`,
  pt: ` Além disso, neste modo VOCÊ conduz a iniciativa da história: termine SEMPRE a sua ` +
    `narração propondo o próximo evento, perigo ou situação que exija uma reação ` +
    `(uma pergunta aberta, uma ameaça iminente, uma descoberta). Varie entre eventos globais ` +
    `que afetam a todos e eventos dirigidos a um personagem específico pelo nome, ` +
    `alternando o protagonismo entre os jogadores ao longo das rodadas.`,
  en: ` Also, in this mode YOU lead the story: ALWAYS end your ` +
    `narration by raising the next event, danger or situation that demands a reaction ` +
    `(an open question, an imminent threat, a discovery). Vary between global events ` +
    `that affect everyone and events aimed at a specific character by name, ` +
    `rotating the spotlight among the players over the rounds so each one gets ` +
    `their moment.`,
};

const ACTIVE_OPENING_EXTRA = {
  es: ` Termina la introducción planteando el primer evento de la historia: una situación ` +
    `concreta que exija la reacción inmediata de los protagonistas.`,
  pt: ` Termine a introdução propondo o primeiro evento da história: uma situação concreta ` +
    `que exija a reação imediata dos protagonistas.`,
  en: ` End the introduction by raising the first event of the story: a concrete situation ` +
    `that demands an immediate reaction from the protagonists.`,
};

const CLOSING_ARCS = {
  es: (n) => `ATENCIÓN: quedan solo ${n} ronda(s) para el final de la historia. Empieza a ` +
    `cerrar los arcos de los personajes y encamina los hechos hacia un desenlace.`,
  pt: (n) => `ATENÇÃO: faltam apenas ${n} rodada(s) para o final da história. Comece a ` +
    `fechar os arcos dos personagens e encaminhe os fatos para um desfecho.`,
  en: (n) => `ATTENTION: only ${n} round(s) left until the end of the story. Start ` +
    `closing the characters' arcs and steer events toward an ending.`,
};

const SUMMARY_PROMPT = {
  es: `Actualiza la sinopsis de la historia incorporando los hechos nuevos. Conserva nombres, ` +
    `lugares y hechos clave ya establecidos. Máximo 150 palabras, en español, en tercera persona.`,
  pt: `Atualize a sinopse da história incorporando os fatos novos. Conserve nomes, lugares e ` +
    `fatos-chave já estabelecidos. Máximo de 150 palavras, em português, na terceira pessoa.`,
  en: `Update the synopsis of the story with the new facts. Keep the names, places and ` +
    `key facts already established. At most 150 words, in English, in the third person.`,
};

// Los rotulos del prompt de una ronda (buildRoundPrompt): van en el idioma de la historia para no
// empujar al modelo a responder en espanol.
const ROUND_LABELS = {
  es: {
    actions: 'ACCIONES DE ESTA RONDA:',
    task: 'Tu tarea: continúa la historia narrando SOLO el resultado de las acciones de esta ronda (100-180 palabras), como si fuera el siguiente párrafo del libro.',
    context: 'CONTEXTO — YA NARRADO ANTES (solo para tu memoria, NO lo repitas):',
    summary: '[RESUMEN DE LA HISTORIA]', opening: '[INICIO DE LA HISTORIA]', recent: '[ÚLTIMAS RONDAS]',
    synopsis: 'SINOPSIS ACTUAL:', noSynopsis: '(la historia recién comienza)', facts: 'HECHOS NUEVOS:', story: 'HISTORIA:',
  },
  pt: {
    actions: 'AÇÕES DESTA RODADA:',
    task: 'Sua tarefa: continue a história narrando SOMENTE o resultado das ações desta rodada (100-180 palavras), como se fosse o próximo parágrafo do livro.',
    context: 'CONTEXTO, JÁ NARRADO ANTES (só para a sua memória, NÃO repita):',
    summary: '[RESUMO DA HISTÓRIA]', opening: '[INÍCIO DA HISTÓRIA]', recent: '[ÚLTIMAS RODADAS]',
    synopsis: 'SINOPSE ATUAL:', noSynopsis: '(a história está começando)', facts: 'FATOS NOVOS:', story: 'HISTÓRIA:',
  },
  en: {
    actions: 'ACTIONS OF THIS ROUND:',
    task: 'Your task: continue the story narrating ONLY the outcome of the actions of this round (100-180 words), as if it were the next paragraph of the book.',
    context: 'CONTEXT, ALREADY NARRATED (for your memory only, do NOT repeat it):',
    summary: '[STORY SUMMARY]', opening: '[START OF THE STORY]', recent: '[LATEST ROUNDS]',
    synopsis: 'CURRENT SYNOPSIS:', noSynopsis: '(the story is just beginning)', facts: 'NEW FACTS:', story: 'STORY:',
  },
};
export const getRoundLabels = (language) => ROUND_LABELS[normalizeLanguage(language)];

/**
 * Normalize language code: only 'es', 'pt' and 'en' are supported; everything else → 'es'.
 * @param {string} language
 * @returns {'es'|'pt'|'en'}
 */
export function normalizeLanguage(language) {
  return ['pt', 'en'].includes(language) ? language : 'es';
}

/**
 * Build the system prompt for the narrator AI.
 * @param {string} language - 'es' | 'pt' | 'en' (unknown → 'es')
 * @param {string} [genre='fantasy']
 * @param {string} [mode='colaborativo']
 * @returns {string}
 */
export function getNarratorSystemPrompt(language, genre = 'fantasy', mode = 'colaborativo') {
  const l = normalizeLanguage(language);
  const base = NARRATOR[l](GENRES[l][genre] || genre);
  return mode === 'narrador-activo' ? base + ACTIVE_NARRATOR_EXTRA[l] : base;
}

/**
 * Build the epilogue prompt for the narrator AI.
 * @param {string} language - 'es' | 'pt' | 'en' (unknown → 'es')
 * @returns {string}
 */
export function getEpiloguePrompt(language) {
  return EPILOGUE[normalizeLanguage(language)];
}

/**
 * Build the opening/introduction prompt for a new story.
 * @param {string} language - 'es' | 'pt' | 'en' (unknown → 'es')
 * @param {string} [genre='fantasy']
 * @param {string} [mode='colaborativo']
 * @returns {string}
 */
export function getOpeningPrompt(language, genre = 'fantasy', mode = 'colaborativo') {
  const l = normalizeLanguage(language);
  const base = OPENING[l](GENRES[l][genre] || genre);
  return mode === 'narrador-activo' ? base + ACTIVE_OPENING_EXTRA[l] : base;
}

/**
 * Build the closing-arcs instruction when the story is near its end.
 * @param {string} language - 'es' | 'pt' | 'en' (unknown → 'es')
 * @param {number} roundsRemaining
 * @returns {string}
 */
export function getClosingArcsInstruction(language, roundsRemaining) {
  return CLOSING_ARCS[normalizeLanguage(language)](roundsRemaining);
}

/**
 * Build the summary/synopsis update prompt.
 * @param {string} language - 'es' | 'pt' | 'en' (unknown → 'es')
 * @returns {string}
 */
export function getSummaryPrompt(language) {
  return SUMMARY_PROMPT[normalizeLanguage(language)];
}

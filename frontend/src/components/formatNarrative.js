const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

// La narracion cita lo que escribieron los jugadores y se muestra con v-html: primero se
// escapa todo, y recien despues se agregan las unicas etiquetas permitidas.
export const formatNarrative = (text) => {
  if (!text) return ''
  return text
    .replace(/[&<>"']/g, c => ENTIDADES[c])
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>')
}

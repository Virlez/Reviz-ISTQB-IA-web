const characters = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const escape = value => String(value).replace(/[&<>"']/g, character => characters[character]);

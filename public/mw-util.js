const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function cleanText(value) {
  return String(value ?? '')
    .replace(/V├â╦£J/g, 'VØJ')
    .replace(/Duh├â┬®/g, 'Duhé')
    .replace(/Se├â┬▒orita/g, 'Señorita')
    .replace(/├óÔé¼Ôäó/g, '’')
    .replace(/├óÔé¼┬ó/g, '•')
    .replace(/├â┬®/g, 'é')
    .replace(/├â┬▒/g, 'ñ')
    .replace(/├â┬│/g, 'ó')
    .replace(/├â┬í/g, 'á')
    .replace(/├â┬║/g, 'ú')
    .replace(/-[A-Za-z0-9_ ]{8,14}--\d{10,}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const cleanTitle = (value) => cleanText(value) || 'Untitled Track';
const cleanArtist = (value) => cleanText(value) || 'MoodWave Library';

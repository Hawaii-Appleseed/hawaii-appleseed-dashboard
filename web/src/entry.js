// Picks which look to load. The Millionaire Report embeds this page as
// ?var=millionaires (with ?controls=0 to hide the pickers) and keeps the look
// it was laid out for; everyone else gets the new one.
import { isLegacy } from './embed.js';

const font = document.createElement('link');
font.rel = 'stylesheet';
const root = document.getElementById('root');

if (isLegacy()) {
  document.title = 'Hawaii Appleseed Data Dashboard';
  font.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
  document.head.append(font);
  import('./legacy/index.js');
} else {
  font.href = 'https://fonts.googleapis.com/css2?family=Manrope:wght@700;800&family=Poppins:wght@400;500;600&display=swap';
  document.head.append(font);
  import('./atlas/app.js').then(({ start }) => start(root));
}

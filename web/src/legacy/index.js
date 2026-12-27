// The old look, as it was: its markup goes in first, since main.js reads the
// page as it loads.
import '../styles/app.css';
import '../styles/analysis.css';
import markup from './markup.html?raw';

const root = document.getElementById('root');
const page = document.createElement('template');
page.innerHTML = markup;
root.replaceWith(page.content);
import('../main.js');

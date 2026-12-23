import { render } from 'preact';
import { App } from './app/App';
import { savedTheme } from './app/theme';
import './look/cad2.css';
import './app/styles.css';

// Before the first draw, so a student who picked light never sees dark.
document.documentElement.dataset.theme = savedTheme(() => localStorage);

const root = document.getElementById('app');
if (!root) throw new Error('missing #app');
render(<App />, root);

import { mount } from 'svelte';
import '@fontsource-variable/bitcount-single/full.css';
import App from './ui/App.svelte';
import './ui/styles.css';

const target = document.getElementById('terrain-lab');
if (!target) throw new Error('Terrain lab mount point is missing');

mount(App, { target });

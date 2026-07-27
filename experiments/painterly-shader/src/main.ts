import { mount } from 'svelte';
import '@fontsource-variable/bitcount-single/full.css';
import App from './ui/App.svelte';
import './ui/styles.css';

const target = document.getElementById('painterly-shader');
if (!target) throw new Error('Painterly Shader mount point is missing');

mount(App, { target });

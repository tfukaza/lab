import { mount } from 'svelte';
import App from './App.svelte';
import './styles.css';

const target = document.getElementById('exist-lab');
if (!target) throw new Error('Exist Lab mount point is missing');

mount(App, { target });

import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import { aplicarIdioma } from './i18n/idioma.js'

aplicarIdioma()
createApp(App).mount('#app')

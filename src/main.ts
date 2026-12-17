import { createApp } from 'vue'
import { applyThemeToDom } from './utils/theme'
import App from './App.vue'
import router from './router'
import './assets/design.css'
import './styles/globalCursor.css'

applyThemeToDom()
createApp(App).use(router).mount('#app')

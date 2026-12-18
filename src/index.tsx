import { render } from 'solid-js/web';
// Bundled with the app (not fetched from a font service) so it works offline.
// The `wdth` files carry both the weight and width axes.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/archivo/wdth-italic.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './App';
import { requestPersistentStorage } from './state/storage';
import { reconnectRememberedHeartRate } from './state/heartRateDevice';
import { simulateHeartRate } from './lib/heartRate';
import { previewFloatingTimer } from './state/floatingTimer';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

render(() => <App />, root);
requestPersistentStorage();
reconnectRememberedHeartRate();

if (process.env.NODE_ENV !== 'production') {
  // Console helpers for checking UI the browser pane can't do for real:
  // `pzt.simulateHeartRate()` fakes a strap; `pzt.previewFloatingTimer()` draws
  // the picture-in-picture timer in the page (call the result to remove it).
  Object.assign(window, { pzt: { simulateHeartRate, previewFloatingTimer } });
}

if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.warn('Service worker registration failed', error);
    });
  });
}

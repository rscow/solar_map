import { mountLocationInputs } from './app.js';
import { createLocationProvider } from './location.js';
import { createMap } from './map.js';

try {
  const response = await fetch('./config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Configuration unavailable');
  const config = await response.json();
  mountLocationInputs({ config, provider: createLocationProvider(config), mapFactory: createMap });
} catch {
  document.getElementById('location-error').textContent = 'The app configuration could not load. Serve this folder over local HTTP and reload the page.';
  document.getElementById('map-message').textContent = 'The map is unavailable until the app configuration loads.';
  for (const id of ['search-button', 'coordinate-button', 'estimate-button']) document.getElementById(id).disabled = true;
}

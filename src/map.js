function loadAsset(tag, url, attribute) {
  return new Promise((resolve, reject) => {
    const element = document.createElement(tag);
    element[attribute] = url;
    if (tag === 'link') element.rel = 'stylesheet';
    const timer = setTimeout(() => fail(), 8000);
    function fail() { clearTimeout(timer); element.remove(); reject(new Error('Map library could not load')); }
    element.onload = () => { clearTimeout(timer); resolve(); };
    element.onerror = fail;
    document.head.append(element);
  });
}

const stylesheets = new Map();
function loadStylesheet(url) {
  if (!stylesheets.has(url)) {
    stylesheets.set(url, loadAsset('link', url, 'href').catch(error => {
      stylesheets.delete(url);
      throw error;
    }));
  }
  return stylesheets.get(url);
}

export async function createMap(config, { onPoint, onError, onReady }) {
  // A failed stylesheet must be retried even when the script already loaded.
  await Promise.all([
    loadStylesheet(config.leafletCssUrl),
    window.L ? Promise.resolve() : loadAsset('script', config.leafletJsUrl, 'src'),
  ]);
  const L = window.L;
  const map = L.map('map', { zoomControl: true, attributionControl: true }).setView([39, -98], 4);
  let marker;
  const tiles = L.tileLayer(config.tileUrl, { maxZoom: 19, attribution: config.tileAttribution, noWrap: true }).addTo(map);
  let hadError = false;
  let timer = setTimeout(() => { hadError = true; onError(); }, 8000);
  tiles.on('tileerror', () => { hadError = true; onError(); });
  tiles.on('load', () => { clearTimeout(timer); if (!hadError) onReady(); });
  map.on('click', event => onPoint(event.latlng.lat, event.latlng.wrap().lng));
  return {
    setSelection(location) {
      if (marker) marker.remove();
      marker = null;
      if (!location) return;
      marker = L.marker([location.latitudeDeg, location.longitudeDeg], { alt: 'Selected roof location' }).addTo(map);
      const label = document.createElement('span');
      label.textContent = location.label;
      marker.bindPopup(label);
      map.setView([location.latitudeDeg, location.longitudeDeg], 16);
    },
    destroy() { clearTimeout(timer); map.remove(); },
  };
}

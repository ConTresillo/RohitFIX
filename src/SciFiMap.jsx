import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import 'maplibre-gl/dist/maplibre-gl.css';
import './SciFiMap.css';

const SciFiMap = () => {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const coordinates = useRef([]);
  const markers = useRef([]);
  const cityMarkers = useRef([]);
  const lineId = 'drawn-line';

  useEffect(() => {
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
      center: [78.9629, 20.5937],
      zoom: 4.2,
      pitch: 60,
      bearing: 0
    });

    mapRef.current = map;

    map.on('load', () => {
      addIndiaBorders();
      const startCoords = [77.5946, 12.9716]; // Bangalore
      addSVGMarker(startCoords);
      coordinates.current.push(startCoords);
      initInteractiveDraw();
      listenForEscape();
      
      // Add a small delay to ensure map is fully ready
      setTimeout(() => {
        loadNewsMarkers();
      }, 1000);
    });

    map.on('zoom', handleZoomLevel);

    return () => map.remove();
  }, []);

  const initInteractiveDraw = () => {
    mapRef.current.on('contextmenu', (e) => {
      const coords = [e.lngLat.lng, e.lngLat.lat];
      addSVGMarker(coords);
      coordinates.current.push(coords);
      drawLine();
    });
  };

  const addIndiaBorders = () => {
    mapRef.current.addSource('india-border', {
      type: 'geojson',
      data: 'https://raw.githubusercontent.com/Ranjith-K-21/india-state-taluk-geojson_data/main/gadm41_IND_0.json'
    });

    mapRef.current.addLayer({
      id: 'india-border',
      type: 'line',
      source: 'india-border',
      paint: {
        'line-color': '#00f0ff',
        'line-width': 2,
        'line-blur': 4,
        'line-opacity': 0.15
      },
      layout: {
        'line-cap': 'round',
        'line-join': 'round'
      }
    });
  };

  const addSVGMarker = (coords) => {
    const el = document.createElement('div');
    el.style.width = '40px';
    el.style.height = '40px';
    el.style.backgroundImage = "url('marker.svg')";
    el.style.backgroundSize = 'contain';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.filter = 'drop-shadow(0 0 6px #00f0ff)';

    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat(coords)
      .addTo(mapRef.current);

    markers.current.push(marker);
  };

  const drawLine = () => {
    const lineData = {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: coordinates.current
      }
    };

    const distance = turf.length(lineData, { units: 'kilometers' }).toFixed(2);
    displayDistance(distance);

    if (!mapRef.current.getSource(lineId)) {
      mapRef.current.addSource(lineId, { type: 'geojson', data: lineData });
      mapRef.current.addLayer({
        id: lineId,
        type: 'line',
        source: lineId,
        paint: {
          'line-color': '#00f0ff',
          'line-width': 3,
          'line-blur': 1,
          'line-opacity': 0.8
        }
      });
    } else {
      mapRef.current.getSource(lineId).setData(lineData);
    }
  };

  const displayDistance = (km) => {
    let existing = document.getElementById('distance-display');
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'distance-display';
      existing.className = 'distance-display';
      document.body.appendChild(existing);
    }
    existing.textContent = `Distance: ${km} km`;
  };

  const listenForEscape = () => {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        coordinates.current = [];

        if (mapRef.current.getSource(lineId)) {
          mapRef.current.getSource(lineId).setData({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: [] }
          });
        }

        markers.current.forEach(m => m.remove());
        markers.current = [];

        const dist = document.getElementById('distance-display');
        if (dist) dist.textContent = '';
      }
    });
  };

class PopupObject {
  constructor({ htmlContent, offset = 25, maxWidth = '300px', closeButton = true }) {
    this.htmlContent = htmlContent;
    this.offset = offset;
    this.maxWidth = maxWidth;
    this.closeButton = closeButton;

    this.popup = this.createPopup();
  }

  createPopup() {
    return new maplibregl.Popup({
      offset: this.offset,
      closeButton: this.closeButton,
      maxWidth: this.maxWidth
    }).setHTML(this.htmlContent);
  }

  getPopup() {
    return this.popup;
  }
}

class MapMarker {
  constructor({ map, coords, svgUrl, popupObj, size = 64, glowColor = '#00f0ff', glowAlpha = 0.3, fillColor = '#00f0ff', fillAlpha = 1 }) {
    this.map = map;
    this.coords = coords;
    this.svgUrl = svgUrl;
    this.popupObj = popupObj;  // instance of PopupObject
    this.size = size;
    this.fillColor = fillColor;
    this.fillAlpha = fillAlpha;
    this.glowColor = glowColor;
    this.glowAlpha = glowAlpha;
    this.marker = null;

    this.init();
  }

  // Helper: convert hex to rgba
  hexToRgba(hex, alpha = 1) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(h => h + h).join('');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  async init() {
    try {
      const svgText = await fetch(this.svgUrl).then(res => res.text());
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
      const svgEl = svgDoc.querySelector('svg');

      // Apply fill with transparency
      svgEl.querySelectorAll('path').forEach(p =>
        p.setAttribute('fill', this.hexToRgba(this.fillColor, this.fillAlpha))
      );

      // Apply subtle neon glow
      const glowRgba = this.hexToRgba(this.glowColor, this.glowAlpha);
      svgEl.setAttribute('style', `
        width: ${this.size}px;
        height: ${this.size}px;
        filter:
          drop-shadow(0 0 5px ${glowRgba})
          drop-shadow(0 0 10px ${glowRgba})
          drop-shadow(0 0 15px ${glowRgba});
      `);

      const el = document.createElement('div');
      el.style.pointerEvents = 'auto';
      el.appendChild(svgEl);

      this.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(this.coords)
        .setPopup(this.popupObj?.getPopup?.())  // safely use popup object if provided
        .addTo(this.map);

    } catch (err) {
      console.error('Failed to load SVG for marker:', err);
    }
  }

  remove() {
    if (this.marker) this.marker.remove();
  }
}

const loadNewsMarkers = () => {
  fetch('/geo_news.json')
    .then(res => res.json())
    .then(data => {
      data.forEach(item => {
        if (!item.geolocation) return;

        const popupHTML = `
          <div style="color:#00f0ff; padding:15px; background:rgba(0,0,0,0.9); border:2px solid #00f0ff; border-radius:8px;">
            <h3 style="margin:0 0 10px 0; color:#00f0ff; font-size:16px;">📰 ${item.title}</h3>
            <p style="margin:0 0 10px 0; color:#b0f0ff; font-size:14px;">${item.summary || 'No summary available'}</p>
            <div style="margin:0; color:#80e0ff; font-size:12px;">
              <p style="margin:2px 0;"><strong>📍 Location:</strong> ${item.geolocation.name || 'Unknown'}</p>
              <p style="margin:2px 0;"><strong>📡 Source:</strong> ${item.source || 'News'}</p>
              <p style="margin:2px 0;"><strong>🌐 Coordinates:</strong> ${item.geolocation.lat.toFixed(4)}, ${item.geolocation.lon.toFixed(4)}</p>
            </div>
          </div>
        `;

        const popupObj = new PopupObject({ htmlContent: popupHTML });

        new MapMarker({
          map: mapRef.current,
          coords: [item.geolocation.lon, item.geolocation.lat],
          svgUrl: 'Disasters.svg',
          popupObj: popupObj,
          size: 64,
          glowColor: '#00f0f1',
          glowAlpha: 0.3,        // transparency for the glow
          fillColor: '#00f0ff',  // fill color of the SVG 00f0ff
          fillAlpha: 0.8          // transparency for the fill
        });

      });
    })
    .catch(err => console.error(err));
};






  const handleZoomLevel = () => {
    const zoom = mapRef.current.getZoom();

    cityMarkers.current.forEach((marker) => {
      const isOnMap = marker._map != null;

      if (zoom > 8 && !isOnMap) {
        marker.addTo(mapRef.current);
      } else if (zoom <= 6.5 && isOnMap) {
        marker.remove();
      }
    });
  };

  return (
    <>
      <div ref={mapContainerRef} id="map" />
      <div className="blue-tint"></div>
      <div className="hud-text">INDIA LIVE ZONES</div>
    </>
  );
};

export default SciFiMap;

import { useEffect, useRef } from 'react';
import L from 'leaflet';

// Fix Leaflet default icon paths
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

export default function MapView({ clientLat, clientLng, providerLoc }) {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markers = useRef([]);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    mapInstance.current = L.map(mapRef.current, {
      zoomControl: true,
      attributionControl: false,
    }).setView([clientLat || -23.5505, clientLng || -46.6333], 14);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(mapInstance.current);
  }, []);

  useEffect(() => {
    if (!mapInstance.current) return;

    // Clear old markers
    markers.current.forEach((m) => mapInstance.current.removeLayer(m));
    markers.current = [];

    // Client marker
    const clientIcon = L.divIcon({
      html: '<div style="background:#667eea;color:white;padding:4px 8px;border-radius:20px;font-size:12px;font-weight:bold;white-space:nowrap">📌 Você</div>',
      className: '',
      iconSize: [60, 24],
      iconAnchor: [30, 12],
    });

    const clientMarker = L.marker([clientLat, clientLng], { icon: clientIcon })
      .addTo(mapInstance.current)
      .bindPopup('Sua localização');
    markers.current.push(clientMarker);

    // Provider marker
    if (providerLoc) {
      const providerIcon = L.divIcon({
        html: '<div style="background:#28a745;color:white;padding:4px 8px;border-radius:20px;font-size:12px;font-weight:bold;white-space:nowrap">🚗 Prestador</div>',
        className: '',
        iconSize: [70, 24],
        iconAnchor: [35, 12],
      });

      const providerMarker = L.marker([providerLoc.lat, providerLoc.lng], { icon: providerIcon })
        .addTo(mapInstance.current)
        .bindPopup('Prestador');
      markers.current.push(providerMarker);

      // Fit bounds to show both markers
      const bounds = L.latLngBounds([
        [clientLat, clientLng],
        [providerLoc.lat, providerLoc.lng],
      ]);
      mapInstance.current.fitBounds(bounds, { padding: [50, 50] });
    } else {
      mapInstance.current.setView([clientLat, clientLng], 14);
    }

    // Fix map rendering after resize
    setTimeout(() => {
      mapInstance.current?.invalidateSize();
    }, 200);
  }, [clientLat, clientLng, providerLoc?.lat, providerLoc?.lng]);

  return (
    <div
      ref={mapRef}
      style={{ width: '100%', height: '100%', borderRadius: '8px' }}
    />
  );
}

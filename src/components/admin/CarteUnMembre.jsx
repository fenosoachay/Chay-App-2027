// 1.4.24 — Carte d'UN membre dans sa fiche (Admin › Gérer les membres). Position approximative : arrondie à
// ~5 km par l'app (PositionMembre), sinon la ville de l'inscription. La carte générale reste au tableau de bord.
import React from "react";
import { MapContainer, TileLayer, Marker } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const icone = L.divIcon({
  className: "",
  html: '<div style="width:22px;height:22px;border-radius:9999px;background:#6d5dfc;box-shadow:0 0 0 4px rgba(109,93,252,.35),0 2px 8px rgba(0,0,0,.35);border:3px solid #fff"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export default function CarteUnMembre({ lat, lon }) {
  return (
    <MapContainer center={[lat, lon]} zoom={10} scrollWheelZoom={false} className="h-56 w-full rounded-2xl" attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Marker position={[lat, lon]} icon={icone} />
    </MapContainer>
  );
}

export const cameroonLocations = Object.freeze({
  Adamaoua: ['Banyo', 'Meiganga', 'Ngaoundere', 'Tibati'],
  Centre: ['Akonolinga', 'Bafia', 'Mbalmayo', 'Mfou', 'Monatele', 'Nanga-Eboko', 'Obala', 'Yaoundé'],
  East: ['Abong-Mbang', 'Batouri', 'Bertoua', 'Garoua-Boulai', 'Lomie', 'Yokadouma'],
  'Far North': ['Bogo', 'Kaele', 'Kousseri', 'Maroua', 'Mokolo', 'Mora', 'Yagoua'],
  Littoral: ['Douala', 'Edea', 'Loum', 'Manjo', 'Melong', 'Nkongsamba', 'Yabassi'],
  North: ['Figuil', 'Garoua', 'Guider', 'Pitoa', 'Poli', 'Tchollire'],
  'North-West': ['Bali', 'Bamenda', 'Fundong', 'Mbengwi', 'Nkambe', 'Ndop', 'Wum'],
  South: ['Ambam', 'Djoum', 'Ebolowa', 'Kribi', 'Sangmelima'],
  'South-West': ['Buea', 'Fontem', 'Kumba', 'Limbe', 'Mamfe', 'Mundemba', 'Tiko', 'Muyuka'],
  West: ['Bafang', 'Bafoussam', 'Bangangte', 'Dschang', 'Foumban', 'Kekem', 'Mbouda']
});

const normalize = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

export const cameroonRegions = Object.freeze(Object.keys(cameroonLocations));

export function canonicalCameroonLocation(region, city) {
  const regionKey = cameroonRegions.find((entry) => normalize(entry) === normalize(region));
  if (!regionKey) return null;
  const cityKey = cameroonLocations[regionKey].find((entry) => normalize(entry) === normalize(city));
  return cityKey ? { region: regionKey, city: cityKey } : null;
}

export function isYaoundeLocation(region, city) {
  const location = canonicalCameroonLocation(region, city);
  return location?.region === 'Centre' && normalize(location.city) === 'yaounde';
}

export const yaoundeServiceArea = Object.freeze({
  center: { latitude: 3.848, longitude: 11.502 },
  radiusKm: 20
});

export function isWithinYaoundeServiceArea({ region, city, latitude, longitude }) {
  if (!isYaoundeLocation(region, city)) return false;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;

  const radians = (degrees) => (degrees * Math.PI) / 180;
  const deltaLatitude = radians(lat - yaoundeServiceArea.center.latitude);
  const deltaLongitude = radians(lon - yaoundeServiceArea.center.longitude);
  const haversine = Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(radians(yaoundeServiceArea.center.latitude))
    * Math.cos(radians(lat))
    * Math.sin(deltaLongitude / 2) ** 2;
  const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  return distanceKm <= yaoundeServiceArea.radiusKm;
}

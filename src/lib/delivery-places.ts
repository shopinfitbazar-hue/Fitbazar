// Public ward reference points, not customer or building coordinates.
// https://enjoykathmandu.com/municipalities/kathmandu
const areas = [
  ["thamel", "Thamel / Lainchaur", 27.723, 85.3142],
  ["baneshwor", "Baneshwor", 27.6923, 85.3323],
  ["boudha", "Boudha / Boudhanath", 27.7225, 85.3608],
  ["koteshwor", "Koteshwor", 27.6879, 85.3561],
  ["kalanki", "Kalanki / Kuleshwor", 27.6907, 85.2884],
  ["baluwatar", "Baluwatar", 27.7274, 85.3362],
  ["chabahil", "Chabahil / Mitrapark", 27.7171, 85.3464],
  ["swayambhu", "Swayambhu / Dallu", 27.7135, 85.2935],
  ["balaju", "Balaju", 27.729, 85.3016],
  ["kalimati", "Kalimati", 27.7016, 85.2934],
  ["naxal", "Naxal", 27.7131, 85.3248],
  ["lazimpat", "Lazimpat", 27.7209, 85.3251],
  ["maharajgunj", "Maharajgunj", 27.7369, 85.3334],
  ["bhatbhateni", "Bhatbhateni / Hadigaun", 27.7162, 85.3345],
  ["gaushala", "Gaushala / Battisputali", 27.6987, 85.3535],
  ["thapathali", "Thapathali", 27.6932, 85.319],
  ["teku", "Teku", 27.6965, 85.3045],
  ["asan", "Asan / Mahaboudha", 27.7093, 85.3136],
  ["bagbazar", "Bagbazar / Kamaladi", 27.7043, 85.3185],
  ["anamnagar", "Anamnagar", 27.6986, 85.3281],
  ["maitidevi", "Maitidevi / Gyaneshwor", 27.7086, 85.3305],
  ["shantinagar", "Shantinagar", 27.6884, 85.3407],
  ["jayabageshwori", "Jayabageshwori", 27.7095, 85.3544],
  ["chhetrapati", "Chhetrapati", 27.7124, 85.3072],
  ["naradevi", "Naradevi", 27.7096, 85.3054],
  ["damaitol", "Damaitol / Kankeshwori", 27.7066, 85.3043],
  ["bhimsensthan", "Bhimsensthan", 27.7034, 85.3036],
  ["jaisideval", "Jaisideval", 27.6986, 85.3072],
  ["tebahal", "Tebahal", 27.7019, 85.3114],
  ["ombahal", "Om Bahal", 27.7018, 85.3073],
  ["makhantole", "Makhan Tole", 27.7057, 85.3082],
  ["masangalli", "Masangalli", 27.7077, 85.3106],
] as const;

const aliases: Record<string, string> = {
  baneshwor: "New Baneshwor Baneshwar Naya Baneshwor नयाँ बानेश्वर बानेश्वर",
  thamel: "Thamel Lainchaur ठमेल",
  boudha: "Bouddha Bauddha Boudhanath Bouddhanath बौद्ध",
  koteshwor: "Koteshwar कोटेश्वर",
  kalanki: "Kalanki कलंकी",
  baluwatar: "Baluwatar बालुवाटार",
  chabahil: "Chabahil Chabhel चाबहिल",
  swayambhu: "Swayambhunath Swayambhu Swoyambhu स्वयम्भू",
  balaju: "Balaju बालाजु",
};

const normalize = (value: string) => value.toLowerCase().normalize("NFC").replace(/\b(?:kathmandu|nepal)\b|काठमाडौं|काठमाडौँ|नेपाल/g, "").replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
export function deliveryAreaSuggestions(query: string) {
  const normalized = normalize(query);
  if (query.trim() && !normalized && !/\bkathmandu\b|काठमाडौं|काठमाडौँ/i.test(query)) return [];
  return areas.filter(([key, name]) => !normalized || normalize(`${key} ${name} ${aliases[key] || ""}`).includes(normalized))
    .slice(0, normalized ? 8 : 6).map(([id, name]) => ({
      placeId: `area:${id}`, description: `${name}, Kathmandu`, mainText: name, secondaryText: "Kathmandu delivery area",
    }));
}

export function deliveryAreaDetails(id: string) {
  const area = areas.find(([key]) => id === `area:${key}`);
  if (!area) return null;
  return { formattedAddress: `${area[1]}, Kathmandu`, district: "Kathmandu", zone: "Kathmandu", pincode: "44600" };
}

export function approximateDeliveryArea(latitude: number, longitude: number) {
  const nearest = areas.map(([id, , lat, lng]) => ({ id, km: Math.hypot((lat - latitude) * 111, (lng - longitude) * 98) }))
    .sort((a, b) => a.km - b.km)[0];
  return nearest.km <= 0.85 ? { ...deliveryAreaDetails(`area:${nearest.id}`), latitude, longitude, approximate: true } : null;
}

export function normalizeDeliveryComponents(district: string, locality: string, zone: string, pincode: string) {
  const inKathmandu = district ? /^(?:kathmandu|kat(h)?mandu district)$/i.test(district.trim()) : /^kathmandu$/i.test(locality.trim());
  return inKathmandu
    ? { district: "Kathmandu", zone: "Kathmandu", pincode: /^446\d{2}$/.test(pincode) ? pincode : "44600" }
    : { district: district || locality, zone, pincode };
}

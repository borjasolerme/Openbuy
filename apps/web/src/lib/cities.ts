/** Store locations offered in Settings: a short list, so no geocoding is needed. */
export interface City {
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  lat: number;
  lon: number;
}

export const CITIES: City[] = [
  { city: 'Dublin', country: 'IE', lat: 53.35, lon: -6.26 },
  { city: 'London', country: 'GB', lat: 51.51, lon: -0.13 },
  { city: 'Paris', country: 'FR', lat: 48.86, lon: 2.35 },
  { city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.4 },
  { city: 'Madrid', country: 'ES', lat: 40.42, lon: -3.7 },
  { city: 'Milan', country: 'IT', lat: 45.46, lon: 9.19 },
  { city: 'Amsterdam', country: 'NL', lat: 52.37, lon: 4.9 },
  { city: 'Stockholm', country: 'SE', lat: 59.33, lon: 18.07 },
  { city: 'New York', country: 'US', lat: 40.71, lon: -74.01 },
  { city: 'San Francisco', country: 'US', lat: 37.77, lon: -122.42 },
  { city: 'Toronto', country: 'CA', lat: 43.65, lon: -79.38 },
  { city: 'São Paulo', country: 'BR', lat: -23.55, lon: -46.63 },
  { city: 'Dubai', country: 'AE', lat: 25.2, lon: 55.27 },
  { city: 'Singapore', country: 'SG', lat: 1.35, lon: 103.82 },
  { city: 'Tokyo', country: 'JP', lat: 35.68, lon: 139.69 },
  { city: 'Sydney', country: 'AU', lat: -33.87, lon: 151.21 },
];

export const cityByName = (name: string | undefined) => CITIES.find((c) => c.city === name);

/** Where a store sits until its owner picks a city in Settings. */
export const DEFAULT_CITY = CITIES[0];

/** The store's city from Settings, or the default. */
export const storeCity = (name: string | undefined): City => cityByName(name) ?? DEFAULT_CITY;

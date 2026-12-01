import * as Location from 'expo-location';
import { useCallback, useState } from 'react';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** A position plus the city it is in (for a city-level fallback when halls have no coordinates). */
export interface DevicePosition extends Coordinates {
  city: string | null;
}

/** A recent fix is accurate enough for a 10 km search and avoids a slow GPS wait indoors. */
const LAST_KNOWN_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * Display name (e.g. "Ameerpet, Hyderabad") and city of a position. Nulls when the device can't name the place.
 */
async function describePlace(coordinates: Coordinates): Promise<{ placeName: string | null; city: string | null }> {
  try {
    const [address] = await Location.reverseGeocodeAsync(coordinates);
    if (!address) return { placeName: null, city: null };
    const parts = [address.district ?? address.street ?? address.subregion, address.city ?? address.region];
    return {
      placeName: [...new Set(parts.filter(Boolean))].join(', ') || null,
      city: address.city ?? address.subregion ?? null,
    };
  } catch {
    return { placeName: null, city: null };
  }
}

/**
 * The device's current position for nearby study centers. Asks for permission when first used; a
 * denial or failure returns null with a message, and the caller falls back to all study centers.
 */
export function useLocation() {
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);

  const getCurrentPosition = useCallback(async (): Promise<DevicePosition | null> => {
    setIsLocating(true);
    setLocationError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationError('Location permission denied. Showing study centers in all locations.');
        return null;
      }
      const position =
        (await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS })) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const place = await describePlace(coordinates);
      setPlaceName(place.placeName);
      setCity(place.city);
      return { ...coordinates, city: place.city };
    } catch {
      setLocationError('Could not get your location. Showing study centers in all locations.');
      return null;
    } finally {
      setIsLocating(false);
    }
  }, []);

  return { getCurrentPosition, isLocating, locationError, placeName, city };
}

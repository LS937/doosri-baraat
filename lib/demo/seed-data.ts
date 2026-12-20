import { addMinutes } from "@/lib/domain/clock";
import type { Point, Shelter, Vehicle, Volunteer } from "@/lib/domain/types";

// Shelter places: The Tribune, 28 Oct 2025 (last season's plan, not live data).
// https://www.tribuneindia.com/news/chandigarh/night-shelters-with-heating-system-to-come-up-in-chandigarh
// The article says only "at the ISBT"; we use Sector 17.
// Pins: © OpenStreetMap contributors (ODbL), looked up with Nominatim. Each pin
// is the landmark near the shelter, or the sector centre where marked approximate.
//
// DEMO DATA, made up: meals needed, closing times, veg-only rules, every
// volunteer and every venue.

type SeedShelter = Omit<Shelter, "token" | "acceptsUntil" | "isDemoData"> & {
  /** Minutes after the demo starts at 10:45 PM. */
  closesAfter: number;
};

const shelterSeeds: SeedShelter[] = [
  {
    shelterId: "sector-17-isbt",
    name: "Night shelter, ISBT",
    area: "Sector 17",
    address: "At the ISBT, Sector 17, Chandigarh",
    lat: 30.7354368,
    lng: 76.7792464,
    mealsNeeded: 90,
    mealsReserved: 0,
    closesAfter: 105,
    vegOnly: false,
    isPinApproximate: false,
  },
  {
    shelterId: "sector-19",
    name: "Night shelter, Sector 19",
    area: "Sector 19",
    address: "Opposite Shani Temple, Sector 19, Chandigarh",
    lat: 30.7282981,
    lng: 76.7930603,
    mealsNeeded: 120,
    mealsReserved: 0,
    closesAfter: 105,
    vegOnly: true,
    isPinApproximate: true,
  },
  {
    // Already full tonight.
    shelterId: "sector-16",
    name: "Night shelter, Sector 16",
    area: "Sector 16",
    address: "Near the government hospital, Sector 16, Chandigarh",
    lat: 30.7508839,
    lng: 76.7809054,
    mealsNeeded: 60,
    mealsReserved: 60,
    closesAfter: 105,
    vegOnly: false,
    isPinApproximate: false,
  },
  {
    // Closes before food that is ready at 11 PM can arrive.
    shelterId: "sector-20",
    name: "Night shelter, Sector 20",
    area: "Sector 20",
    address: "Near Laxmi Narayan Temple, Sector 20, Chandigarh",
    lat: 30.7209948,
    lng: 76.7807146,
    mealsNeeded: 70,
    mealsReserved: 0,
    closesAfter: 20,
    vegOnly: true,
    isPinApproximate: false,
  },
  {
    shelterId: "sector-29",
    name: "Night shelter, Sector 29",
    area: "Sector 29",
    address: "Opposite Sai Temple, Sector 29, Chandigarh",
    lat: 30.7118132,
    lng: 76.791435,
    mealsNeeded: 50,
    mealsReserved: 0,
    closesAfter: 90,
    vegOnly: true,
    isPinApproximate: false,
  },
  {
    shelterId: "sector-32-gmch",
    name: "Night shelter, GMCH-32",
    area: "Sector 32",
    address: "Opposite GMCH, Sector 32, Chandigarh",
    lat: 30.7091585,
    lng: 76.7813136,
    mealsNeeded: 45,
    mealsReserved: 0,
    closesAfter: 90,
    vegOnly: false,
    isPinApproximate: false,
  },
  {
    shelterId: "pgi",
    name: "Night shelter, PGI",
    area: "Sector 12",
    address: "Near PGI, Chandigarh",
    lat: 30.7635373,
    lng: 76.7747522,
    mealsNeeded: 40,
    mealsReserved: 0,
    closesAfter: 90,
    vegOnly: false,
    isPinApproximate: false,
  },
  {
    shelterId: "sector-34",
    name: "Night shelter, Sector 34",
    area: "Sector 34",
    address: "Sector 34, Chandigarh",
    lat: 30.7199236,
    lng: 76.7652082,
    mealsNeeded: 35,
    mealsReserved: 0,
    closesAfter: 90,
    vegOnly: false,
    isPinApproximate: true,
  },
];

type Place = Point & { area: string };
const volunteer = (
  name: string,
  vehicle: Vehicle,
  maxServings: number,
  place: Place,
): Volunteer => ({
  volunteerId: name.toLowerCase(),
  name,
  vehicle,
  maxServings,
  ...place,
  available: true,
  isDemoData: true,
});

export const demoVolunteers: Volunteer[] = [
  volunteer("Aman", "car", 120, { area: "Sector 16", lat: 30.7467, lng: 76.7775 }),
  volunteer("Simran", "van", 200, { area: "Sector 19", lat: 30.729, lng: 76.791 }),
  volunteer("Harpreet", "car", 120, { area: "Sector 20", lat: 30.722, lng: 76.782 }),
  volunteer("Neha", "van", 200, { area: "Sector 34", lat: 30.721, lng: 76.767 }),
  volunteer("Rohit", "scooter", 30, { area: "Sector 17", lat: 30.737, lng: 76.781 }),
  volunteer("Jaspreet", "scooter", 30, { area: "Sector 16", lat: 30.749, lng: 76.779 }),
  volunteer("Kiran", "scooter", 30, { area: "Sector 29", lat: 30.713, lng: 76.79 }),
  volunteer("Dev", "scooter", 30, { area: "Sector 32", lat: 30.71, lng: 76.78 }),
];

export type Venue = Point & {
  venueId: string;
  name: string;
  address: string;
  isDemoData: boolean;
};

const venue = (sector: number, lat: number, lng: number): Venue => ({
  venueId: `venue-sector-${sector}`,
  name: `Banquet hall, Sector ${sector}`,
  address: `Sector ${sector}, Chandigarh`,
  lat,
  lng,
  isDemoData: true,
});

/** The main demo starts at the first one. */
export const demoVenues: Venue[] = [
  venue(17, 30.739, 76.781),
  venue(20, 30.7235, 76.7795),
  venue(34, 30.7215, 76.7675),
  venue(43, 30.7175, 76.744),
];

/** Picks a demo venue when the message names its sector. Never invents a place. */
export function suggestVenue(text: string | null): Venue | null {
  // English "sector 17", "sec-17" or Hindi "सेक्टर 17" (also with Hindi digits).
  const digits = text?.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
  const sector = digits?.match(/(?:sec(?:tor)?|सेक्टर)[\s-]*(\d{1,2})(?!\d)/i)?.[1];
  return demoVenues.find((v) => v.venueId === `venue-sector-${sector}`) ?? null;
}

/** `tokens` keeps private shelter links working after a reset. */
export const demoShelters = (
  start: Date,
  tokenFor: (shelterId: string) => string,
): Shelter[] =>
  shelterSeeds.map(({ closesAfter, ...shelter }) => ({
    ...shelter,
    acceptsUntil: addMinutes(start, closesAfter).toISOString(),
    token: tokenFor(shelter.shelterId),
    isDemoData: true,
  }));

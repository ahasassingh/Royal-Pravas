import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../server/queries/connection.js";
import * as schema from "./schema.js";

interface SeedItineraryItem {
  title: string;
  description: string;
  location: string;
  activityType:
    | "sightseeing"
    | "travel"
    | "meal"
    | "check_in"
    | "check_out"
    | "leisure"
    | "other";
}

interface SeedItineraryDay {
  dayNumber: number;
  title: string;
  description: string;
  items: SeedItineraryItem[];
}

export interface SeedLocalTourPackageDef {
  title: string;
  slug: string;
  departureCity: string;
  destination: string;
  durationDays: number;
  durationNights: number;
  totalDistanceKm: number;
  heroImagePath: string;
  shortDescription: string;
  description: string;
  inclusions: string[];
  exclusions: string[];
  importantInformation: string;
  cancellationPolicy: string;
  itineraryDays: SeedItineraryDay[];
}

export interface SeedVehicleDef {
  name: string;
  category: string;
  description: string;
  passengerCapacity: number;
  luggageCapacity: number;
  vehicleFeatures: string[];
}

export const SEED_LOCAL_TOUR_VEHICLES: SeedVehicleDef[] = [
  {
    name: "Maruti WagonR",
    category: "Hatchback",
    description:
      "Compact, comfortable AC hatchback ideal for small families and city or short-distance highway excursions.",
    passengerCapacity: 4,
    luggageCapacity: 2,
    vehicleFeatures: ["AC", "Music System", "Comfortable City Ride"],
  },
  {
    name: "Maruti Swift Dzire",
    category: "Sedan",
    description:
      "Smooth highway sedan with dedicated boot space for comfortable intercity and full-day local tours.",
    passengerCapacity: 4,
    luggageCapacity: 3,
    vehicleFeatures: ["AC", "Music System", "Dedicated Boot Space"],
  },
  {
    name: "Maruti Ertiga",
    category: "MPV",
    description:
      "Spacious family MPV suited for up to 6 passengers across hill-station, temple, and heritage circuits.",
    passengerCapacity: 6,
    luggageCapacity: 4,
    vehicleFeatures: ["AC", "Rear AC Vents", "Foldable Rear Luggage Space"],
  },
  {
    name: "Kia Carens",
    category: "MPV",
    description:
      "Modern 6-seater MPV with spacious cabin comfort and USB charging for longer Maharashtra road journeys.",
    passengerCapacity: 6,
    luggageCapacity: 4,
    vehicleFeatures: ["AC", "Rear AC Vents", "USB Charging", "Pushback Seats"],
  },
  {
    name: "Toyota Innova Crysta",
    category: "Premium SUV/MPV",
    description:
      "Premium executive MPV offering superior highway ride quality for families and small groups.",
    passengerCapacity: 7,
    luggageCapacity: 5,
    vehicleFeatures: ["AC", "Captain Seats", "Rear AC Vents", "Highway Comfort"],
  },
];

export const SEED_PUNE_LOCAL_TOUR_PACKAGES: SeedLocalTourPackageDef[] = [
  {
    title: "Pune to Mumbai Darshan",
    slug: "pune-to-mumbai-darshan",
    departureCity: "Pune",
    destination: "Mumbai",
    durationDays: 1,
    durationNights: 0,
    totalDistanceKm: 350,
    heroImagePath: "/images/local-tours/mumbai-darshan.jpg",
    shortDescription:
      "A full-day guided road trip from Pune to Mumbai, covering iconic landmarks, coastal drives, and heritage sites.",
    description:
      "Experience the vibrant energy of India's financial capital on a seamless single-day excursion from Pune to Mumbai via the Expressway. This curated sightseeing tour covers South Mumbai's colonial architecture, the Gateway of India, Marine Drive, Siddhivinayak Temple, Mahalaxmi Temple, Haji Ali Dargah, and a drive across the Bandra-Worli Sea Link before returning comfortably to Pune by night.",
    inclusions: [
      "Private AC vehicle for the entire trip",
      "Fuel charges and driver allowance",
      "Toll taxes and state border permit charges",
      "Standard parking fees at sightseeing spots",
    ],
    exclusions: [
      "Monument, museum, or ferry entry tickets",
      "Meals, snacks, and bottled water",
      "Personal expenses and tips",
      "Extra hours/kilometers beyond the agreed itinerary",
    ],
    importantInformation:
      "Early morning pickup at 6:00 AM from your doorstep in Pune is recommended to beat city traffic. Carry a valid government photo ID (Aadhaar/PAN/Driving License). Temple darshan timings and traffic restrictions in South Mumbai may alter the sightseeing sequence.",
    cancellationPolicy:
      "Free cancellation up to 48 hours before departure. 50% refund for cancellations made between 24 to 48 hours prior to pickup. No refund for cancellations within 24 hours of scheduled departure or in case of no-show.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Pune to Mumbai Darshan & Return",
        description:
          "Expressway drive from Pune to Mumbai covering sacred temples, coastal landmarks, and South Mumbai heritage.",
        items: [
          {
            title: "Departure from Pune",
            description:
              "Pickup from your preferred location in Pune and drive towards Mumbai via the Mumbai-Pune Expressway.",
            location: "Pune",
            activityType: "travel",
          },
          {
            title: "Siddhivinayak & Mahalaxmi Temples",
            description:
              "Visit Shree Siddhivinayak Ganapati Temple in Prabhadevi and Mahalaxmi Temple subject to darshan schedules.",
            location: "Prabhadevi & Mahalaxmi, Mumbai",
            activityType: "sightseeing",
          },
          {
            title: "Haji Ali Dargah & Bandra-Worli Sea Link Drive",
            description:
              "Explore Haji Ali Dargah promenade and enjoy a scenic coastal drive across the iconic Bandra-Worli Sea Link.",
            location: "Worli & Bandra Coastline, Mumbai",
            activityType: "sightseeing",
          },
          {
            title: "Marine Drive & South Mumbai Colonial Heritage",
            description:
              "Sightseeing along Marine Drive coastline and South Mumbai's historic colonial precinct.",
            location: "Marine Drive, South Mumbai",
            activityType: "sightseeing",
          },
          {
            title: "Gateway of India",
            description:
              "Visit the iconic Gateway of India waterfront monument before wrapping up evening sightseeing.",
            location: "Apollo Bandar, Colaba, Mumbai",
            activityType: "sightseeing",
          },
          {
            title: "Return Journey to Pune",
            description:
              "Evening return drive via the Expressway back to your drop-off point in Pune.",
            location: "Mumbai-Pune Expressway to Pune",
            activityType: "travel",
          },
        ],
      },
    ],
  },
  {
    title: "Pune to Mahabaleshwar",
    slug: "pune-to-mahabaleshwar",
    departureCity: "Pune",
    destination: "Mahabaleshwar & Panchgani",
    durationDays: 1,
    durationNights: 0,
    totalDistanceKm: 260,
    heroImagePath: "/images/local-tours/mahabaleshwar.jpg",
    shortDescription:
      "Escape to the lush Western Ghats on a scenic day trip to Mahabaleshwar and Panchgani viewpoints.",
    description:
      "Enjoy a refreshing hill-station getaway from Pune to Mahabaleshwar and Panchgani. Journey through winding ghat roads to visit Table Land, Parsi Point, Mapro Garden, Arthur's Seat, Elephant's Head Point, Venna Lake, and Old Mahabaleshwar Temple. Ideal for families and nature lovers looking for panoramic valley views and fresh strawberry treats in a single day.",
    inclusions: [
      "Private AC cab for round-trip travel and local sightseeing",
      "Fuel charges and driver allowance",
      "Highway toll taxes",
      "Parking charges at viewpoints",
    ],
    exclusions: [
      "Boating charges at Venna Lake and horse riding",
      "Entry fees at parks or viewpoints",
      "All meals and refreshments",
      "Personal expenses",
    ],
    importantInformation:
      "Pickup starts at 6:30 AM from Pune. Note that AC will be turned off while driving uphill on steep ghat sections to maintain vehicle performance. Carry light woolens or rainwear depending on the season, along with a valid government ID.",
    cancellationPolicy:
      "Free cancellation up to 48 hours prior to trip start time. 50% cancellation fee applies between 24 to 48 hours before departure. No refund within 24 hours of pickup.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Panchgani & Mahabaleshwar Hill Station Excursion",
        description:
          "Scenic Sahyadri ghat drive covering Panchgani plateaus, Mapro Garden, Mahabaleshwar viewpoints, and Venna Lake.",
        items: [
          {
            title: "Departure from Pune",
            description:
              "Morning pickup from Pune and scenic highway drive ascending the Western Ghats towards Panchgani.",
            location: "Pune",
            activityType: "travel",
          },
          {
            title: "Parsi Point & Table Land",
            description:
              "Take in sweeping Krishna Valley views from Parsi Point and explore the volcanic plateau of Table Land in Panchgani.",
            location: "Panchgani",
            activityType: "sightseeing",
          },
          {
            title: "Mapro Garden",
            description:
              "Stop at Mapro Garden for fresh strawberry treats, farm-made preserves, and refreshments.",
            location: "Gureghar, Panchgani-Mahabaleshwar Road",
            activityType: "leisure",
          },
          {
            title: "Old Mahabaleshwar Temple, Arthur's Seat & Elephant's Head Point",
            description:
              "Seek blessings at Old Mahabaleshwar Temple and visit renowned cliff viewpoints including Arthur's Seat and Elephant's Head Point.",
            location: "Mahabaleshwar",
            activityType: "sightseeing",
          },
          {
            title: "Venna Lake",
            description:
              "Relax by Venna Lake in the afternoon (optional boating/horse riding at guest expense).",
            location: "Mahabaleshwar",
            activityType: "leisure",
          },
          {
            title: "Return Journey to Pune",
            description:
              "Evening return journey descending the ghats back to Pune.",
            location: "Mahabaleshwar to Pune",
            activityType: "travel",
          },
        ],
      },
    ],
  },
  {
    title: "Pune to Shirdi and Shani Shingnapur",
    slug: "pune-to-shirdi-and-shani-shingnapur",
    departureCity: "Pune",
    destination: "Shirdi & Shani Shingnapur",
    durationDays: 1,
    durationNights: 0,
    totalDistanceKm: 440,
    heroImagePath: "/images/local-tours/shirdi.jpg",
    shortDescription:
      "A peaceful spiritual pilgrimage from Pune to Shirdi Sai Baba Temple and Shani Shingnapur.",
    description:
      "Embark on a blessed one-day devotional journey from Pune to two of Maharashtra's most revered shrines. Seek blessings at the Shri Saibaba Sansthan Temple, Dwarkamai, and Chavadi in Shirdi, followed by a visit to the famous open-air temple of Lord Shani at Shani Shingnapur, before a comfortable evening drive back to Pune.",
    inclusions: [
      "Private AC vehicle for Pune–Shirdi–Shani Shingnapur–Pune",
      "Fuel charges and driver allowance",
      "Toll taxes and parking fees",
    ],
    exclusions: [
      "VIP Darshan passes or pooja samagri",
      "Meals, prasad, and beverages",
      "Personal expenses and cloakroom/shoe-stand charges",
    ],
    importantInformation:
      "Early departure at 5:30 AM from Pune is strongly advised to complete darshan smoothly. Mobile phones, cameras, and leather items are subject to temple restrictions; check current rules before travel. Carry original ID proof for darshan pass verification.",
    cancellationPolicy:
      "Free cancellation up to 48 hours before departure. 50% refund if cancelled 24 to 48 hours prior to pickup. No refund for cancellations made less than 24 hours before the trip.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Shirdi & Shani Shingnapur Pilgrimage Circuit",
        description:
          "Full-day devotional journey from Pune to Shirdi Sai Baba Temple and Shani Shingnapur Shrine.",
        items: [
          {
            title: "Early Departure from Pune",
            description:
              "Early morning pickup from Pune and highway drive towards Shirdi.",
            location: "Pune",
            activityType: "travel",
          },
          {
            title: "Shri Saibaba Sansthan Temple Darshan",
            description:
              "Seek blessings at the main Shri Saibaba Samadhi Mandir in Shirdi.",
            location: "Shirdi",
            activityType: "sightseeing",
          },
          {
            title: "Dwarkamai & Chavadi",
            description:
              "Visit the historic Dwarkamai mosque and Chavadi within the Shirdi temple complex.",
            location: "Shirdi Temple Complex",
            activityType: "sightseeing",
          },
          {
            title: "Shani Shingnapur Temple",
            description:
              "Continue to the open-air Swayambhu temple of Lord Shaneshwara at Shani Shingnapur.",
            location: "Shani Shingnapur, Ahilyanagar",
            activityType: "sightseeing",
          },
          {
            title: "Return Journey to Pune",
            description:
              "Evening return drive back to your drop-off location in Pune.",
            location: "Shani Shingnapur to Pune",
            activityType: "travel",
          },
        ],
      },
    ],
  },
  {
    title: "Pune to Ajanta Ellora and Grishneshwar",
    slug: "pune-to-ajanta-ellora-and-grishneshwar",
    departureCity: "Pune",
    destination: "Aurangabad (Ajanta, Ellora & Grishneshwar)",
    durationDays: 2,
    durationNights: 1,
    totalDistanceKm: 700,
    heroImagePath: "/images/local-tours/ajanta-ellora.jpg",
    shortDescription:
      "A 2-day heritage and spiritual tour exploring UNESCO World Heritage Caves at Ajanta and Ellora, plus Shri Grishneshwar Jyotirlinga Temple.",
    description:
      "Discover ancient Indian rock-cut architecture and sacred heritage on this 2-day excursion from Pune. Day 1 covers the drive to Chhatrapati Sambhajinagar (Aurangabad) to explore the magnificent Ellora Caves (including Kailasa Temple), seek blessings at Grishneshwar Jyotirlinga Temple, and visit Bibi Ka Maqbara. Day 2 is dedicated to the world-famous Buddhist mural caves of Ajanta before returning to Pune. Hotel accommodation is excluded by default and requires manual confirmation by Royal Pravas upon enquiry if requested.",
    inclusions: [
      "Private AC vehicle for 2 days (Pune to Pune)",
      "Fuel charges, toll taxes and parking fees",
      "Driver allowance and driver night halt charges",
    ],
    exclusions: [
      "Hotel accommodation and meals (unless arranged and confirmed separately upon enquiry)",
      "ASI monument entry tickets and internal shuttle bus tickets at Ajanta/Ellora",
      "Guide charges and camera fees",
      "Personal expenses",
    ],
    importantInformation:
      "Pickup at 5:30 AM on Day 1. Ajanta Caves are closed on Mondays and Ellora Caves are closed on Tuesdays; please plan travel dates accordingly. Men are required to remove upper-body garments before entering the sanctum at Grishneshwar Jyotirlinga Temple. Carry valid photo IDs. Hotel accommodation is not pre-assigned and is confirmed manually by the agency only when requested.",
    cancellationPolicy:
      "Free cancellation up to 72 hours before departure. 50% refund for cancellations between 24 to 72 hours prior to pickup. No refund within 24 hours of departure.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Pune to Ellora Caves, Grishneshwar & Chhatrapati Sambhajinagar",
        description:
          "Travel from Pune to Chhatrapati Sambhajinagar covering Ellora rock-cut caves, Kailasa Temple, Grishneshwar Jyotirlinga, and Bibi Ka Maqbara.",
        items: [
          {
            title: "Pune Departure",
            description:
              "Early morning departure from Pune via the Chhatrapati Sambhajinagar highway.",
            location: "Pune",
            activityType: "travel",
          },
          {
            title: "Ellora Caves",
            description:
              "Explore the UNESCO World Heritage Buddhist, Hindu, and Jain rock-cut cave complexes at Ellora (closed Tuesdays).",
            location: "Ellora (Verul), Chhatrapati Sambhajinagar",
            activityType: "sightseeing",
          },
          {
            title: "Kailasa Temple",
            description:
              "Marvel at Cave 16, the monolithic rock-cut Kailasa Temple carved top-down from a single basalt cliff.",
            location: "Cave 16, Ellora Complex",
            activityType: "sightseeing",
          },
          {
            title: "Grishneshwar Jyotirlinga Temple",
            description:
              "Visit Shri Grishneshwar Jyotirlinga Temple nearby in Verul (note temple sanctum dress customs).",
            location: "Verul, Chhatrapati Sambhajinagar",
            activityType: "sightseeing",
          },
          {
            title: "Bibi Ka Maqbara",
            description:
              "Visit the historic 17th-century Mughal mausoleum in Chhatrapati Sambhajinagar.",
            location: "Chhatrapati Sambhajinagar",
            activityType: "sightseeing",
          },
          {
            title: "Overnight stay in Chhatrapati Sambhajinagar",
            description:
              "Evening rest in Chhatrapati Sambhajinagar. Hotel accommodation is excluded from base vehicle tariff and requires manual confirmation by Royal Pravas if booked through us.",
            location: "Chhatrapati Sambhajinagar",
            activityType: "check_in",
          },
        ],
      },
      {
        dayNumber: 2,
        title: "Ajanta Caves Excursion & Return to Pune",
        description:
          "Morning visit to the UNESCO World Heritage Ajanta Caves followed by return highway travel to Pune.",
        items: [
          {
            title: "Hotel checkout",
            description:
              "Morning checkout from your accommodation in Chhatrapati Sambhajinagar and proceed north toward Ajanta.",
            location: "Chhatrapati Sambhajinagar",
            activityType: "check_out",
          },
          {
            title: "Ajanta Caves",
            description:
              "Explore the horseshoe-shaped Waghora river gorge featuring ancient Buddhist rock-cut caves and murals (closed Mondays; shuttle tickets excluded).",
            location: "Ajanta, Chhatrapati Sambhajinagar District",
            activityType: "sightseeing",
          },
          {
            title: "Return journey to Pune",
            description:
              "Afternoon drive back to Pune with drop-off at your destination.",
            location: "Ajanta to Pune",
            activityType: "travel",
          },
        ],
      },
    ],
  },
  {
    title: "Pune to Trimbakeshwar and Nashik",
    slug: "pune-to-trimbakeshwar-and-nashik",
    departureCity: "Pune",
    destination: "Trimbakeshwar & Nashik",
    durationDays: 1,
    durationNights: 0,
    totalDistanceKm: 480,
    heroImagePath: "/images/local-tours/trimbakeshwar-nashik.jpg",
    shortDescription:
      "A sacred day trip from Pune to Trimbak Jyotirlinga and the holy ghats of Nashik.",
    description:
      "Travel from Pune to the spiritual heartland of Nashik on a full-day pilgrimage and sightseeing tour. Begin with sacred darshan at the Trimbakeshwar Shiva Temple—one of the twelve Jyotirlingas—followed by visits to Panchavati, Sita Gufa, Kalaram Temple, and Ramkund in Nashik before heading back to Pune in the evening.",
    inclusions: [
      "Private AC cab for the entire round trip",
      "Fuel charges and driver allowance",
      "Highway toll taxes and standard parking charges",
    ],
    exclusions: [
      "VIP Darshan tickets or special pooja charges",
      "Food, beverages, and prasad",
      "Local auto/e-rickshaw charges inside narrow Panchavati lanes (if required)",
      "Personal expenses",
    ],
    importantInformation:
      "Early departure at 5:00 AM from Pune is essential due to travel distance and temple queues. Traditional attire (dhoti/soale) is mandatory for men entering the inner sanctum (Garbhagriha) at Trimbakeshwar Temple. Carry valid government photo ID.",
    cancellationPolicy:
      "Free cancellation up to 48 hours before departure. 50% cancellation fee applies between 24 to 48 hours before departure. No refund within 24 hours of departure.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Trimbakeshwar Jyotirlinga & Panchavati Nashik Tour",
        description:
          "Full-day pilgrimage from Pune to Trimbakeshwar Temple and sacred Ramayana heritage sites in Nashik.",
        items: [
          {
            title: "Early Departure from Pune",
            description:
              "Early morning pickup in Pune for the highway drive north toward Nashik and Trimbakeshwar.",
            location: "Pune",
            activityType: "travel",
          },
          {
            title: "Trimbakeshwar Shiva Temple Darshan",
            description:
              "Visit Trimbakeshwar Jyotirlinga at the foothills of Brahmagiri (follow temple Garbhagriha attire norms if entering sanctum).",
            location: "Trimbakeshwar, Nashik District",
            activityType: "sightseeing",
          },
          {
            title: "Panchavati & Sita Gufa",
            description:
              "Explore the sacred Panchavati precinct and historic Sita Gufa (narrow inner lanes may require short local walks/auto).",
            location: "Panchavati, Nashik",
            activityType: "sightseeing",
          },
          {
            title: "Kalaram Temple & Ramkund",
            description:
              "Visit the black-stone Kalaram Temple and the holy bathing ghats of Ramkund along the Godavari river.",
            location: "Godavari Ghat, Nashik",
            activityType: "sightseeing",
          },
          {
            title: "Return Journey to Pune",
            description: "Evening drive back to Pune.",
            location: "Nashik to Pune",
            activityType: "travel",
          },
        ],
      },
    ],
  },
  {
    title: "Pune to Bhimashankar",
    slug: "pune-to-bhimashankar",
    departureCity: "Pune",
    destination: "Bhimashankar",
    durationDays: 1,
    durationNights: 0,
    totalDistanceKm: 230,
    heroImagePath: "/images/local-tours/bhimashankar.jpg",
    shortDescription:
      "A scenic spiritual and nature day trip from Pune to the revered Bhimashankar Jyotirlinga Temple.",
    description:
      "Journey through the misty Sahyadri hills from Pune to Bhimashankar, home to one of India's twelve sacred Jyotirlingas and the Bhimashankar Wildlife Sanctuary. Seek blessings at the ancient Nagara-style Shiva temple, visit Hanuman Lake and Gupt Bhimashankar, and enjoy the serene forest surroundings before returning to Pune by evening.",
    inclusions: [
      "Private AC vehicle for Pune–Bhimashankar–Pune",
      "Fuel charges and driver allowance",
      "Toll taxes and forest/temple parking fees",
    ],
    exclusions: [
      "VIP Darshan passes or pooja offerings",
      "Meals, snacks, and drinking water",
      "Personal expenses",
    ],
    importantInformation:
      "Pickup at 6:00 AM from Pune. Expect heavy weekend and Shravan crowd rushes; wear comfortable footwear as there are steps leading down to the temple complex. AC will be switched off on steep ghat climbs. Carry valid photo ID and rain/winter gear as needed.",
    cancellationPolicy:
      "Free cancellation up to 48 hours before departure. 50% refund if cancelled 24 to 48 hours prior to pickup. No refund for cancellations within 24 hours of scheduled departure.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Bhimashankar Jyotirlinga & Sanctuary Excursion",
        description:
          "Day pilgrimage and scenic hill drive from Pune into the Bhimashankar forest range.",
        items: [
          {
            title: "Departure from Pune",
            description:
              "Morning pickup from Pune and drive along the Sahyadri ghat route via Manchar.",
            location: "Pune",
            activityType: "travel",
          },
          {
            title: "Bhimashankar Jyotirlinga Temple",
            description:
              "Walk down to the ancient Nagara-style Jyotirlinga shrine for darshan and temple complex visit.",
            location: "Bhimashankar Temple, Khed",
            activityType: "sightseeing",
          },
          {
            title: "Hanuman Lake & Gupt Bhimashankar",
            description:
              "Explore serene forest spots nearby including Hanuman Lake and Gupt Bhimashankar within the sanctuary perimeter.",
            location: "Bhimashankar Wildlife Sanctuary",
            activityType: "sightseeing",
          },
          {
            title: "Return Journey to Pune",
            description:
              "Afternoon return drive from the Sahyadri hills back to Pune.",
            location: "Bhimashankar to Pune",
            activityType: "travel",
          },
        ],
      },
    ],
  },
  {
    title: "Pune Darshan",
    slug: "pune-darshan",
    departureCity: "Pune",
    destination: "Pune Local Sightseeing",
    durationDays: 1,
    durationNights: 0,
    totalDistanceKm: 80,
    heroImagePath: "/images/local-tours/pune-darshan.jpg",
    shortDescription:
      "Explore the cultural heritage, historic forts, and iconic landmarks of Pune in a full-day city tour.",
    description:
      "Discover the rich Maratha history and modern charm of the Cultural Capital of Maharashtra with a private Pune Darshan cab. Cover top attractions including Shaniwar Wada, Dagdusheth Halwai Ganpati Temple, Aga Khan Palace, Lal Mahal, Raja Dinkar Kelkar Museum, Pataleshwar Cave Temple, Sarasbaug, and Parvati Hill in complete comfort.",
    inclusions: [
      "Private AC vehicle for up to 8 hours / 80 km within Pune city limits",
      "Fuel charges and driver allowance",
      "Parking fees at sightseeing locations",
    ],
    exclusions: [
      "Monument and museum entry tickets (Shaniwar Wada, Aga Khan Palace, Kelkar Museum, etc.)",
      "Meals, snacks, and beverages",
      "Extra hours or kilometers beyond the 8 hrs / 80 km package limit",
      "Personal expenses",
    ],
    importantInformation:
      "Flexible morning pickup between 8:30 AM and 9:30 AM from any hotel, residence, airport, or railway station in Pune. Several monuments and museums remain closed on Mondays or national holidays; the itinerary will be adjusted accordingly. Carry a valid government ID.",
    cancellationPolicy:
      "Free cancellation up to 24 hours before pickup time. 50% refund for cancellations made between 12 to 24 hours prior to pickup. No refund for cancellations within 12 hours of departure.",
    itineraryDays: [
      {
        dayNumber: 1,
        title: "Pune Heritage, Temples & Cultural Landmarks",
        description:
          "Full-day private city cab tour across Pune's Maratha monuments, shrines, museum, and hill viewpoints.",
        items: [
          {
            title: "Flexible Morning Pickup in Pune",
            description:
              "Pickup between 8:30 AM and 9:30 AM from your hotel, residence, airport, or railway station in Pune.",
            location: "Pune City",
            activityType: "travel",
          },
          {
            title: "Shaniwar Wada, Lal Mahal & Dagdusheth Halwai Ganpati Temple",
            description:
              "Explore the historic Peshwa citadel of Shaniwar Wada, Lal Mahal, and seek blessings at Shreemant Dagdusheth Halwai Ganpati Mandir.",
            location: "Shaniwar Peth & Budhwar Peth, Pune",
            activityType: "sightseeing",
          },
          {
            title: "Pataleshwar Cave Temple & Raja Dinkar Kelkar Museum",
            description:
              "Visit the ancient 8th-century rock-cut Pataleshwar shrine and the Raja Dinkar Kelkar cultural artifacts museum.",
            location: "JM Road & Shukrawar Peth, Pune",
            activityType: "sightseeing",
          },
          {
            title: "Aga Khan Palace",
            description:
              "Visit the landmark Aga Khan Palace monument and gardens associated with India's freedom movement.",
            location: "Kalyani Nagar, Pune",
            activityType: "sightseeing",
          },
          {
            title: "Sarasbaug & Parvati Hill",
            description:
              "Conclude the sightseeing circuit at Sarasbaug garden temple and Parvati Hill viewpoint before drop-off in Pune.",
            location: "Swargate & Parvati, Pune",
            activityType: "sightseeing",
          },
        ],
      },
    ],
  },
];

function resolveExistingPublicImagePath(heroImagePath: string): string | null {
  const relPath = heroImagePath.replace(/^\/+/, "");
  const fullPath = path.resolve(process.cwd(), "public", relPath);
  if (fs.existsSync(fullPath)) {
    return heroImagePath;
  }
  return null;
}

export interface LocalTourSeedReport {
  vehiclesCreated: number;
  vehiclesReused: number;
  packagesCreated: number;
  packagesUpdated: number;
  itineraryDaysCreated: number;
  itineraryItemsCreated: number;
  missingPricingPackageSlugs: string[];
  missingImageSlugs: string[];
  packages: Array<{
    id: number;
    slug: string;
    title: string;
    isActive: boolean;
    heroImage: string | null;
    itineraryDayCount: number;
    activePricedVehicles: number;
  }>;
}

export async function seedLocalTours(): Promise<LocalTourSeedReport> {
  const db = getDb();

  return db.transaction(async (tx) => {
    let vehiclesCreated = 0;
    let vehiclesReused = 0;

    // 1. Reuse existing vehicles by lowercase name or create missing ones cleanly
    const existingVehicles = await tx
      .select()
      .from(schema.localTourVehicles);
    const vehicleByNameLower = new Map<string, schema.LocalTourVehicle>();
    for (const v of existingVehicles) {
      vehicleByNameLower.set(v.name.trim().toLowerCase(), v);
    }

    for (const vehDef of SEED_LOCAL_TOUR_VEHICLES) {
      const key = vehDef.name.trim().toLowerCase();
      if (vehicleByNameLower.has(key)) {
        vehiclesReused += 1;
      } else {
        const [insertedVeh] = await tx
          .insert(schema.localTourVehicles)
          .values({
            name: vehDef.name,
            category: vehDef.category,
            description: vehDef.description,
            image: null,
            passengerCapacity: vehDef.passengerCapacity,
            luggageCapacity: vehDef.luggageCapacity,
            vehicleFeatures: vehDef.vehicleFeatures,
            isActive: true,
          })
          .returning();
        vehicleByNameLower.set(key, insertedVeh);
        vehiclesCreated += 1;
      }
    }

    let packagesCreated = 0;
    let packagesUpdated = 0;
    let itineraryDaysCreated = 0;
    let itineraryItemsCreated = 0;

    // 2. Upsert the 7 Pune packages idempotently by unique slug
    for (const pkgDef of SEED_PUNE_LOCAL_TOUR_PACKAGES) {
      const candidateHeroImage = resolveExistingPublicImagePath(
        pkgDef.heroImagePath,
      );

      const existingRows = await tx
        .select()
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.slug, pkgDef.slug))
        .limit(1);
      const existing = existingRows[0];

      let packageId: number;
      if (!existing) {
        // Never publish a package without active valid package-specific vehicle pricing
        const [insertedPkg] = await tx
          .insert(schema.localTourPackages)
          .values({
            title: pkgDef.title,
            slug: pkgDef.slug,
            departureCity: pkgDef.departureCity,
            destination: pkgDef.destination,
            shortDescription: pkgDef.shortDescription,
            description: pkgDef.description,
            durationDays: pkgDef.durationDays,
            durationNights: pkgDef.durationNights,
            totalDistanceKm: pkgDef.totalDistanceKm,
            heroImage: candidateHeroImage,
            galleryImages: [],
            inclusions: pkgDef.inclusions,
            exclusions: pkgDef.exclusions,
            importantInformation: pkgDef.importantInformation,
            cancellationPolicy: pkgDef.cancellationPolicy,
            isActive: false,
          })
          .returning();
        packageId = insertedPkg.id;
        packagesCreated += 1;
      } else {
        // Preserve admin-managed isActive status, custom heroImage (if already set), pricing, and customer records
        const [updatedPkg] = await tx
          .update(schema.localTourPackages)
          .set({
            title: pkgDef.title,
            departureCity: pkgDef.departureCity,
            destination: pkgDef.destination,
            shortDescription: pkgDef.shortDescription,
            description: pkgDef.description,
            durationDays: pkgDef.durationDays,
            durationNights: pkgDef.durationNights,
            totalDistanceKm: pkgDef.totalDistanceKm,
            heroImage: existing.heroImage || candidateHeroImage,
            inclusions: pkgDef.inclusions,
            exclusions: pkgDef.exclusions,
            importantInformation: pkgDef.importantInformation,
            cancellationPolicy: pkgDef.cancellationPolicy,
          })
          .where(eq(schema.localTourPackages.id, existing.id))
          .returning();
        packageId = updatedPkg.id;
        packagesUpdated += 1;
      }

      // 3. Seed day-wise itinerary ONLY if no itinerary days exist yet for this package
      const existingDays = await tx
        .select({ id: schema.localTourItineraryDays.id })
        .from(schema.localTourItineraryDays)
        .where(eq(schema.localTourItineraryDays.packageId, packageId));

      if (existingDays.length === 0) {
        for (const dayDef of pkgDef.itineraryDays) {
          const [insertedDay] = await tx
            .insert(schema.localTourItineraryDays)
            .values({
              packageId,
              dayNumber: dayDef.dayNumber,
              title: dayDef.title,
              description: dayDef.description,
            })
            .returning();
          itineraryDaysCreated += 1;

          for (let i = 0; i < dayDef.items.length; i += 1) {
            const itemDef = dayDef.items[i];
            await tx.insert(schema.localTourItineraryItems).values({
              itineraryDayId: insertedDay.id,
              title: itemDef.title,
              description: itemDef.description,
              location: itemDef.location,
              arrivalTime: null,
              departureTime: null,
              activityType: itemDef.activityType,
              displayOrder: i + 1,
            });
            itineraryItemsCreated += 1;
          }
        }
      }
    }

    // 4. Inspect final summary state inside transaction
    const slugs = SEED_PUNE_LOCAL_TOUR_PACKAGES.map((p) => p.slug);
    const seededRows = await tx
      .select()
      .from(schema.localTourPackages)
      .where(
        sql`${schema.localTourPackages.slug} IN (${sql.join(
          slugs.map((s) => sql`${s}`),
          sql`, `,
        )})`,
      );
    const rowBySlug = new Map(seededRows.map((r) => [r.slug, r]));

    const missingPricingPackageSlugs: string[] = [];
    const missingImageSlugs: string[] = [];
    const summaryPackages: LocalTourSeedReport["packages"] = [];

    for (const def of SEED_PUNE_LOCAL_TOUR_PACKAGES) {
      const row = rowBySlug.get(def.slug);
      if (!row) continue;

      const [daysCountRows, pricedRows] = await Promise.all([
        tx
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.localTourItineraryDays)
          .where(eq(schema.localTourItineraryDays.packageId, row.id)),
        tx
          .select({
            id: schema.localTourVehiclePricing.id,
            basePricePaise: schema.localTourVehiclePricing.basePricePaise,
            isActive: schema.localTourVehiclePricing.isActive,
          })
          .from(schema.localTourVehiclePricing)
          .where(eq(schema.localTourVehiclePricing.packageId, row.id)),
      ]);

      const activeValidPricingCount = pricedRows.filter(
        (p) => p.isActive && p.basePricePaise > 0,
      ).length;

      if (activeValidPricingCount === 0) {
        missingPricingPackageSlugs.push(row.slug);
      }
      if (!row.heroImage) {
        missingImageSlugs.push(row.slug);
      }

      summaryPackages.push({
        id: row.id,
        slug: row.slug,
        title: row.title,
        isActive: row.isActive,
        heroImage: row.heroImage,
        itineraryDayCount: daysCountRows[0]?.count ?? 0,
        activePricedVehicles: activeValidPricingCount,
      });
    }

    return {
      vehiclesCreated,
      vehiclesReused,
      packagesCreated,
      packagesUpdated,
      itineraryDaysCreated,
      itineraryItemsCreated,
      missingPricingPackageSlugs,
      missingImageSlugs,
      packages: summaryPackages,
    };
  });
}

const isDirectCliExecution =
  typeof process.argv[1] === "string" &&
  path.basename(process.argv[1]).startsWith("seed-local-tours");

if (isDirectCliExecution) {
  seedLocalTours()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Failed to seed local tours:", err);
      process.exit(1);
    });
}

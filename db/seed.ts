import { getDb } from "../server/queries/connection.js";
import { packages } from "./schema.js";

const seedPackages = [
  {
    title: "Swiss Alps Adventure",
    destination: "Switzerland",
    duration: "7 Days / 6 Nights",
    departureDate: new Date("2025-08-15"),
    returnDate: new Date("2025-08-21"),
    price: "185000",
    confirmationFee: "15000",
    availableSeats: 16,
    totalSeats: 20,
    heroImage: "/images/switzerland.jpg",
    description:
      "Experience the majestic Swiss Alps with this premium package. From snow-capped peaks to serene lakes, every moment is a postcard-worthy memory. Includes scenic train rides, luxury mountain resorts, and gourmet dining.",
    itinerary: [
      { day: 1, title: "Arrival in Zurich", description: "Airport pickup, transfer to luxury hotel, welcome dinner" },
      { day: 2, title: "Zurich to Lucerne", description: "Scenic train journey, Lake Lucerne cruise, Chapel Bridge visit" },
      { day: 3, title: "Mount Pilatus", description: "Cogwheel railway ascent, panoramic views, alpine hiking" },
      { day: 4, title: "Interlaken Adventure", description: "Paragliding, Jungfrau region exploration, chocolate factory" },
      { day: 5, title: "Zermatt & Matterhorn", description: "Scenic drive to Zermatt, Gornergrat railway, Matterhorn views" },
      { day: 6, title: "Glacier Express", description: "World's most scenic train journey, St. Moritz visit" },
      { day: 7, title: "Departure", description: "Farewell breakfast, Zurich airport transfer" },
    ],
    hotelDetails: [
      { name: "Baur au Lac", category: "5-Star Luxury", location: "Zurich" },
      { name: "Mandarin Oriental Palace", category: "5-Star Luxury", location: "Lucerne" },
      { name: "Victoria-Jungfrau", category: "5-Star Luxury", location: "Interlaken" },
    ],
    inclusions: [
      "All airport transfers",
      "6 nights luxury accommodation",
      "Daily breakfast and dinner",
      "Scenic train passes",
      "Guided tours with expert guides",
      "Travel insurance",
      "24/7 concierge support",
    ],
    exclusions: [
      "International flights",
      "Lunch expenses",
      "Personal expenses",
      "Optional activities not mentioned",
      "Visa fees",
    ],
  },
  {
    title: "Maldives Island Escape",
    destination: "Maldives",
    duration: "5 Days / 4 Nights",
    departureDate: new Date("2025-09-10"),
    returnDate: new Date("2025-09-14"),
    price: "145000",
    confirmationFee: "12000",
    availableSeats: 12,
    totalSeats: 15,
    heroImage: "/images/maldives.jpg",
    description:
      "Escape to paradise in the Maldives. Stay in an overwater villa, snorkel in crystal-clear lagoons, and experience world-class spa treatments. The perfect romantic getaway or family beach holiday.",
    itinerary: [
      { day: 1, title: "Arrival in Male", description: "Seaplane transfer to resort, overwater villa check-in, sunset cocktail" },
      { day: 2, title: "Ocean Explorer", description: "Snorkeling excursion, dolphin watching, beach BBQ dinner" },
      { day: 3, title: "Island Paradise", description: "Private sandbank picnic, spa treatments, underwater restaurant dining" },
      { day: 4, title: "Adventure Day", description: "Scuba diving, jet skiing, sunset fishing, Male city tour" },
      { day: 5, title: "Departure", description: "Leisurely breakfast, seaplane transfer to airport" },
    ],
    hotelDetails: [
      { name: "Soneva Fushi", category: "Ultra Luxury", location: "Baa Atoll" },
    ],
    inclusions: [
      "Seaplane transfers",
      "4 nights overwater villa",
      "All meals (breakfast, lunch, dinner)",
      "Snorkeling equipment",
      "Sunset dolphin cruise",
      "Spa credit",
      "Travel insurance",
    ],
    exclusions: [
      "International flights",
      "Alcoholic beverages",
      "Scuba diving (additional cost)",
      "Personal expenses",
      "Visa on arrival",
    ],
  },
  {
    title: "Kyoto Cherry Blossom Tour",
    destination: "Japan",
    duration: "8 Days / 7 Nights",
    departureDate: new Date("2025-04-05"),
    returnDate: new Date("2025-04-12"),
    price: "220000",
    confirmationFee: "18000",
    availableSeats: 18,
    totalSeats: 20,
    heroImage: "/images/kyoto.jpg",
    description:
      "Witness the magical cherry blossom season in Japan. From ancient temples in Kyoto to the bustling streets of Tokyo, this cultural journey offers an unforgettable experience of Japanese traditions, cuisine, and natural beauty.",
    itinerary: [
      { day: 1, title: "Arrival in Tokyo", description: "Airport pickup, Shibuya crossing visit, welcome dinner" },
      { day: 2, title: "Tokyo Exploration", description: "Senso-ji Temple, Meiji Shrine, traditional tea ceremony" },
      { day: 3, title: "Tokyo to Kyoto", description: "Bullet train journey, Kinkaku-ji (Golden Pavilion), Gion district" },
      { day: 4, title: "Cherry Blossom Day", description: "Philosopher's Path, Maruyama Park, hanami picnic" },
      { day: 5, title: "Nara Day Trip", description: "Todai-ji Temple, Nara Park deer, Kasuga Taisha Shrine" },
      { day: 6, title: "Kyoto Temples", description: "Fushimi Inari Shrine, Arashiyama Bamboo Grove, Kiyomizu-dera" },
      { day: 7, title: "Osaka Experience", description: "Osaka Castle, Dotonbori food tour, farewell dinner" },
      { day: 8, title: "Departure", description: "Airport transfer from Osaka" },
    ],
    hotelDetails: [
      { name: "The Peninsula Tokyo", category: "5-Star Luxury", location: "Tokyo" },
      { name: "Four Seasons Kyoto", category: "5-Star Luxury", location: "Kyoto" },
      { name: "Conrad Osaka", category: "5-Star Luxury", location: "Osaka" },
    ],
    inclusions: [
      "7 nights luxury hotel stays",
      "Daily breakfast",
      "Bullet train pass (JR Pass)",
      "Expert English-speaking guide",
      "Temple entrance fees",
      "Tea ceremony experience",
      "Airport transfers",
    ],
    exclusions: [
      "International flights",
      "Lunch and dinner (except specified)",
      "Personal expenses",
      "Travel insurance",
      "Visa fees",
    ],
  },
  {
    title: "Dubai Luxury Getaway",
    destination: "Dubai, UAE",
    duration: "5 Days / 4 Nights",
    departureDate: new Date("2025-10-20"),
    returnDate: new Date("2025-10-24"),
    price: "125000",
    confirmationFee: "10000",
    availableSeats: 14,
    totalSeats: 18,
    heroImage: "/images/dubai.jpg",
    description:
      "Experience the epitome of luxury in Dubai. From the world's tallest building to desert safaris, gold souks to Michelin-starred dining, this package showcases the best of this futuristic oasis in the desert.",
    itinerary: [
      { day: 1, title: "Arrival in Dubai", description: "VIP airport transfer, Burj Khalifa visit, fountain show" },
      { day: 2, title: "Desert Safari", description: "4x4 dune bashing, camel ride, Bedouin camp dinner" },
      { day: 3, title: "City of Gold", description: "Gold Souk, Dubai Frame, Marina yacht cruise" },
      { day: 4, title: "Culture & Leisure", description: "Abu Dhabi day trip, Sheikh Zayed Mosque, Louvre Abu Dhabi" },
      { day: 5, title: "Departure", description: "Leisurely morning, airport transfer" },
    ],
    hotelDetails: [
      { name: "Atlantis The Royal", category: "Ultra Luxury", location: "Palm Jumeirah" },
    ],
    inclusions: [
      "4 nights luxury accommodation",
      "Daily breakfast",
      "Desert safari with dinner",
      "Burj Khalifa tickets",
      "Marina yacht cruise",
      "Airport transfers",
      "Expert guide",
    ],
    exclusions: [
      "International flights",
      "Lunch and dinner (except specified)",
      "Personal expenses",
      "Travel insurance",
      "Visa fees",
    ],
  },
  {
    title: "Bali Tropical Paradise",
    destination: "Bali, Indonesia",
    duration: "6 Days / 5 Nights",
    departureDate: new Date("2025-11-15"),
    returnDate: new Date("2025-11-20"),
    price: "95000",
    confirmationFee: "8000",
    availableSeats: 20,
    totalSeats: 24,
    heroImage: "/images/bali.jpg",
    description:
      "Discover the Island of the Gods. From terraced rice paddies to ancient temples, pristine beaches to vibrant arts scenes, Bali offers a perfect blend of relaxation, adventure, and cultural immersion.",
    itinerary: [
      { day: 1, title: "Arrival in Bali", description: "Airport pickup, Ubud resort check-in, traditional Balinese dinner" },
      { day: 2, title: "Ubud Exploration", description: "Tegallalang rice terraces, Tirta Empul Temple, Monkey Forest" },
      { day: 3, title: "Temple & Culture", description: "Tanah Lot Temple, Uluwatu Temple, Kecak fire dance" },
      { day: 4, title: "Island Adventure", description: "Nusa Penida day trip, Kelingking Beach, snorkeling" },
      { day: 5, title: "Beach & Relax", description: "Seminyak beach clubs, spa day, sunset at Potato Head" },
      { day: 6, title: "Departure", description: "Farewell breakfast, airport transfer" },
    ],
    hotelDetails: [
      { name: "Four Seasons Resort Bali", category: "5-Star Luxury", location: "Ubud" },
      { name: "W Bali", category: "5-Star Luxury", location: "Seminyak" },
    ],
    inclusions: [
      "5 nights luxury accommodation",
      "Daily breakfast",
      "Nusa Penida day trip",
      "Temple entrance fees",
      "Airport transfers",
      "Welcome spa treatment",
      "English-speaking guide",
    ],
    exclusions: [
      "International flights",
      "Lunch and dinner (except specified)",
      "Personal expenses",
      "Travel insurance",
      "Visa on arrival",
    ],
  },
  {
    title: "Paris Romantic Tour",
    destination: "Paris, France",
    duration: "7 Days / 6 Nights",
    departureDate: new Date("2025-06-01"),
    returnDate: new Date("2025-06-07"),
    price: "195000",
    confirmationFee: "16000",
    availableSeats: 10,
    totalSeats: 12,
    heroImage: "/images/paris.jpg",
    description:
      "Fall in love with the City of Light. From the iconic Eiffel Tower to charming Montmartre, world-class museums to Seine river cruises, this romantic journey captures the timeless elegance of Paris.",
    itinerary: [
      { day: 1, title: "Arrival in Paris", description: "Airport pickup, hotel check-in, evening Seine river cruise" },
      { day: 2, title: "Iconic Paris", description: "Eiffel Tower, Louvre Museum, Champs-Élysées stroll" },
      { day: 3, title: "Montmartre & Art", description: "Sacre-Cœur Basilica, Place du Tertre, Moulin Rouge" },
      { day: 4, title: "Palace of Versailles", description: "Full day at Versailles, Hall of Mirrors, gardens" },
      { day: 5, title: "Culinary Paris", description: "Cooking class, Le Marais food tour, wine tasting" },
      { day: 6, title: "Hidden Gems", description: "Notre-Dame area, Latin Quarter, Saint-Germain shopping" },
      { day: 7, title: "Departure", description: "Farewell breakfast, airport transfer" },
    ],
    hotelDetails: [
      { name: "Le Meurice", category: "Palace Rated", location: "Rue de Rivoli" },
      { name: "Hotel Plaza Athénée", category: "Palace Rated", location: "Avenue Montaigne" },
    ],
    inclusions: [
      "6 nights luxury accommodation",
      "Daily breakfast",
      "Seine river cruise",
      "Versailles Palace tickets",
      "Cooking class experience",
      "Wine tasting session",
      "Metro pass",
      "Airport transfers",
    ],
    exclusions: [
      "International flights",
      "Lunch and dinner (except specified)",
      "Personal expenses",
      "Travel insurance",
      "Schengen visa",
    ],
  },
];

async function seed() {
  const db = getDb();
  console.log("Seeding packages...");

  for (const pkg of seedPackages) {
    const rawPkg = pkg as any;
    const formattedPkg = {
      ...rawPkg,
      departureDate: rawPkg.departureDate instanceof Date
        ? rawPkg.departureDate.toISOString().split("T")[0]
        : rawPkg.departureDate,
      returnDate: rawPkg.returnDate instanceof Date
        ? rawPkg.returnDate.toISOString().split("T")[0]
        : rawPkg.returnDate,
    };
    await db.insert(packages).values(formattedPkg);
  }

  console.log(`Seeded ${seedPackages.length} packages.`);
  console.log("Seed complete!");
}

seed().catch(console.error);

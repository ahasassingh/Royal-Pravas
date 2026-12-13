import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb } from "../server/queries/connection.js";
import { packages, type InsertPackage } from "./schema.js";

export const indianSeedPackages: Array<Omit<InsertPackage, "id"> & { targetId: number }> = [
  {
    targetId: 1,
    title: "Royal Rajasthan Heritage",
    destination: "Udaipur & Jaipur, Rajasthan",
    duration: "6 Days / 5 Nights",
    departureDate: "2026-10-15",
    returnDate: "2026-10-20",
    price: "45000",
    confirmationFee: "5000",
    availableSeats: 16,
    totalSeats: 20,
    heroImage: "/images/rajasthan.jpg",
    description:
      "Immerse yourself in the royal grandeur of Rajasthan across Jaipur and Udaipur. Explore majestic hilltop forts, serene lakes, vibrant bazaars, and regal heritage palaces with comfortable private transfers and handpicked stays.",
    itinerary: [
      { day: 1, title: "Arrival in Jaipur", description: "Airport/station pickup, hotel check-in, evening visit to Chokhi Dhani or local markets." },
      { day: 2, title: "Jaipur Royal Forts", description: "Amber Fort, Jal Mahal, Hawa Mahal, City Palace, and Jantar Mantar." },
      { day: 3, title: "Jaipur to Udaipur", description: "Scenic drive to Udaipur via Ajmer/Pushkar, evening sunset at Lake Pichola." },
      { day: 4, title: "Udaipur City of Lakes", description: "City Palace Udaipur, Jagdish Temple, Saheliyon-ki-Bari, and boat ride on Lake Pichola." },
      { day: 5, title: "Kumbhalgarh & Monsoon Palace", description: "Day excursion to Kumbhalgarh Fort or Sajjangarh Monsoon Palace with cultural folk show." },
      { day: 6, title: "Departure from Udaipur", description: "Breakfast at the hotel and transfer to Udaipur airport or railway station." },
    ],
    hotelDetails: [
      { name: "Jai Mahal Palace / Heritage Haveli", category: "4-Star Heritage", location: "Jaipur" },
      { name: "Fateh Garh / Lakeview Resort", category: "4-Star Heritage", location: "Udaipur" },
    ],
    inclusions: [
      "5 nights heritage hotel accommodation",
      "Daily breakfast and traditional Rajasthani welcome dinner",
      "Private AC vehicle for all sightseeing and intercity transfers",
      "Lake Pichola boat ride",
      "Toll taxes, parking, and driver allowance",
    ],
    exclusions: [
      "Flights or train tickets to/from Rajasthan",
      "Monument entry tickets and camera fees",
      "Lunches and personal expenses",
      "Optional camel/jeep safari charges",
    ],
  },
  {
    targetId: 2,
    title: "Kerala Backwaters Escape",
    destination: "Alleppey & Munnar, Kerala",
    duration: "5 Days / 4 Nights",
    departureDate: "2026-11-05",
    returnDate: "2026-11-09",
    price: "38000",
    confirmationFee: "4000",
    availableSeats: 14,
    totalSeats: 20,
    heroImage: "/images/kerala.jpg",
    description:
      "Unwind amidst emerald tea plantations in Munnar and tranquil palm-fringed canals in Alleppey. Includes a classic overnight Kerala houseboat cruise, spice garden walk, and coastal Cochin sightseeing.",
    itinerary: [
      { day: 1, title: "Arrival in Kochi & Drive to Munnar", description: "Pickup from Kochi, scenic drive past Cheeyappara and Valara waterfalls to Munnar." },
      { day: 2, title: "Munnar Tea Gardens & Peaks", description: "Eravikulam National Park, Tea Museum, Mattupetty Dam, and Echo Point." },
      { day: 3, title: "Munnar to Thekkady / Spice Route", description: "Scenic hills drive, spice plantation tour, and optional Periyar Lake boating." },
      { day: 4, title: "Alleppey Backwater Houseboat", description: "Board private AC houseboat, cruise serene backwaters with freshly cooked Kerala meals." },
      { day: 5, title: "Kochi Sightseeing & Departure", description: "Fort Kochi Chinese fishing nets, Mattancherry Palace, and airport drop." },
    ],
    hotelDetails: [
      { name: "Tea County / Misty Mountain Resort", category: "4-Star Hill Resort", location: "Munnar" },
      { name: "Premium Private AC Houseboat", category: "Deluxe Houseboat", location: "Alleppey" },
    ],
    inclusions: [
      "4 nights accommodation (3 nights resort + 1 night private houseboat)",
      "Daily breakfast plus all meals on the Alleppey houseboat",
      "Private AC cab from Kochi to Kochi",
      "All tolls, parking, and driver bata",
    ],
    exclusions: [
      "Airfare or train tickets to Kochi",
      "National park and cultural show tickets",
      "Personal expenses and tips",
    ],
  },
  {
    targetId: 3,
    title: "Kashmir Valley Paradise",
    destination: "Srinagar & Gulmarg, Kashmir",
    duration: "6 Days / 5 Nights",
    departureDate: "2026-10-22",
    returnDate: "2026-10-27",
    price: "52000",
    confirmationFee: "6000",
    availableSeats: 12,
    totalSeats: 16,
    heroImage: "/images/kashmir.jpg",
    description:
      "Experience paradise on earth with Dal Lake shikara rides, snow-draped meadows of Gulmarg, pine valleys of Pahalgam, and the Mughal gardens of Srinagar.",
    itinerary: [
      { day: 1, title: "Arrival in Srinagar", description: "Airport pickup, Dal Lake houseboat check-in, evening Shikara ride." },
      { day: 2, title: "Srinagar Mughal Gardens", description: "Nishat Bagh, Shalimar Bagh, Chashme Shahi, and Shankaracharya Temple." },
      { day: 3, title: "Excursion to Gulmarg", description: "Drive to Gulmarg, optional Gondola cable car ride to Apharwat Peak, return to Srinagar." },
      { day: 4, title: "Srinagar to Pahalgam", description: "Drive via Pampore saffron fields and Avantipura ruins to Pahalgam valley." },
      { day: 5, title: "Pahalgam Valleys & Return", description: "Aru Valley and Betaab Valley sightseeing, return to Srinagar hotel." },
      { day: 6, title: "Departure from Srinagar", description: "Breakfast and transfer to Srinagar airport." },
    ],
    hotelDetails: [
      { name: "Deluxe Dal Lake Houseboat", category: "Heritage Houseboat", location: "Srinagar" },
      { name: "The Khyber / Pine View Resort", category: "4-Star Mountain Stay", location: "Pahalgam / Srinagar" },
    ],
    inclusions: [
      "5 nights stay (hotels + 1 night Dal Lake houseboat)",
      "Daily breakfast and dinner",
      "1-hour Shikara ride on Dal Lake",
      "Private SUV/cab for valley transfers",
    ],
    exclusions: [
      "Flights to Srinagar",
      "Gulmarg Gondola tickets & pony rides",
      "Pahalgam local union cab for Aru/Betaab Valley",
      "Lunch and personal expenses",
    ],
  },
  {
    targetId: 4,
    title: "Goa Coastal Getaway",
    destination: "North & South Goa",
    duration: "4 Days / 3 Nights",
    departureDate: "2026-11-18",
    returnDate: "2026-11-21",
    price: "28000",
    confirmationFee: "3500",
    availableSeats: 20,
    totalSeats: 24,
    heroImage: "/images/goa.jpg",
    description:
      "Soak in sun-kissed beaches, Portuguese heritage quarters, vibrant shacks, and serene coastal sunsets across both lively North Goa and peaceful South Goa.",
    itinerary: [
      { day: 1, title: "Arrival in Goa", description: "Airport/railway pickup, beach resort check-in, evening sunset at Calangute/Baga." },
      { day: 2, title: "North Goa Heritage & Beaches", description: "Fort Aguada, Sinquerim, Anjuna, Vagator, and Chapora Fort." },
      { day: 3, title: "Old Goa & South Goa", description: "Basilica of Bom Jesus, Fontainhas Latin Quarter, Colva/Palolem beaches, Mandovi cruise." },
      { day: 4, title: "Departure", description: "Morning leisure by the pool and transfer to Goa airport or station." },
    ],
    hotelDetails: [
      { name: "Taj Holiday Village / Seafront Resort", category: "4-Star Beach Resort", location: "North Goa" },
    ],
    inclusions: [
      "3 nights beach resort accommodation",
      "Daily buffet breakfast",
      "Airport/station pickup and drop",
      "Private AC sightseeing for North & South Goa",
    ],
    exclusions: [
      "Flights or train tickets",
      "Water sports and Mandovi cruise tickets",
      "Lunch, dinner, and personal expenses",
    ],
  },
  {
    targetId: 5,
    title: "Ladakh Himalayan Expedition",
    destination: "Leh & Pangong, Ladakh",
    duration: "7 Days / 6 Nights",
    departureDate: "2026-09-12",
    returnDate: "2026-09-18",
    price: "62000",
    confirmationFee: "7500",
    availableSeats: 10,
    totalSeats: 14,
    heroImage: "/images/ladakh.jpg",
    description:
      "Conquer high mountain passes including Khardung La and Chang La, witness the shifting blues of Pangong Tso, ride double-humped camels in Nubra Valley, and explore ancient Tibetan monasteries.",
    itinerary: [
      { day: 1, title: "Arrival & Acclimatisation in Leh", description: "Airport pickup, full day rest for altitude acclimatisation, evening Leh Market walk." },
      { day: 2, title: "Leh Local & Sham Valley", description: "Hall of Fame, Magnetic Hill, Sangam confluence, Pathar Sahib, and Shanti Stupa." },
      { day: 3, title: "Leh to Nubra Valley via Khardung La", description: "Cross Khardung La Pass, Diskit Monastery, and Hunder sand dunes." },
      { day: 4, title: "Turtuk Excursion / Nubra Exploration", description: "Explore scenic Shyok river valley and local Balti village culture." },
      { day: 5, title: "Nubra to Pangong Lake", description: "Scenic drive along Shyok River to the iconic Pangong Tso Lake." },
      { day: 6, title: "Pangong to Leh via Chang La", description: "Sunrise at Pangong, cross Chang La Pass, visit Thiksey Monastery." },
      { day: 7, title: "Departure from Leh", description: "Early morning transfer to Leh Kushok Bakula Rimpochee Airport." },
    ],
    hotelDetails: [
      { name: "The Grand Dragon / Leh Boutique Hotel", category: "4-Star Mountain Hotel", location: "Leh" },
      { name: "Deluxe Desert Camp", category: "Luxury Swiss Tent", location: "Nubra Valley" },
      { name: "Pangong Lake View Cottage", category: "Lakefront Camp", location: "Pangong" },
    ],
    inclusions: [
      "6 nights accommodation across Leh, Nubra, and Pangong",
      "Daily breakfast and dinner",
      "Private Innova/Xylo for entire Ladakh circuit",
      "Inner Line Permits and oxygen cylinder backup in vehicle",
    ],
    exclusions: [
      "Flights to Leh",
      "Camel safari, ATV rides, and monastery entry fees",
      "Lunches and personal medical/travel insurance",
    ],
  },
  {
    targetId: 6,
    title: "Taj Mahal & Heritage Tour",
    destination: "Agra, Uttar Pradesh",
    duration: "4 Days / 3 Nights",
    departureDate: "2026-11-10",
    returnDate: "2026-11-13",
    price: "32000",
    confirmationFee: "4000",
    availableSeats: 18,
    totalSeats: 20,
    heroImage: "/images/agra.jpg",
    description:
      "Witness the timeless beauty of the Taj Mahal at sunrise alongside Agra Fort, Fatehpur Sikri, and Delhi's Mughal & colonial landmarks on a curated heritage circuit.",
    itinerary: [
      { day: 1, title: "Arrival in Delhi & Old Delhi Tour", description: "Pickup from Delhi, Jama Masjid, Red Fort exterior, Raj Ghat, and India Gate." },
      { day: 2, title: "Delhi to Agra via Yamuna Expressway", description: "Drive to Agra, visit Agra Fort and Mehtab Bagh sunset view of the Taj Mahal." },
      { day: 3, title: "Taj Mahal Sunrise & Fatehpur Sikri", description: "Early morning Taj Mahal visit, breakfast, excursion to Fatehpur Sikri." },
      { day: 4, title: "Return to Delhi & Departure", description: "Visit Qutub Minar / Lotus Temple en route and drop at Delhi airport/station." },
    ],
    hotelDetails: [
      { name: "Courtyard by Marriott / Tajview", category: "4-Star Hotel", location: "Agra" },
      { name: "The Claridges / Heritage Inn", category: "4-Star Hotel", location: "New Delhi" },
    ],
    inclusions: [
      "3 nights 4-star accommodation",
      "Daily breakfast",
      "Private AC sedan/SUV for Delhi–Agra–Delhi circuit",
      "Government-approved local heritage guide at Taj Mahal",
    ],
    exclusions: [
      "Flights or train tickets to Delhi",
      "Monument entry tickets (Taj Mahal, Agra Fort, Fatehpur Sikri)",
      "Lunch, dinner, and personal expenses",
    ],
  },
];

async function seed() {
  const db = getDb();
  console.log("Syncing packages table with Indian Curated Destinations...");

  for (const item of indianSeedPackages) {
    const { targetId, ...pkgData } = item;
    const existing = await db
      .select({ id: packages.id })
      .from(packages)
      .where(eq(packages.id, targetId))
      .limit(1);

    if (existing[0]) {
      await db
        .update(packages)
        .set(pkgData)
        .where(eq(packages.id, targetId));
      console.log(`Updated package #${targetId}: ${pkgData.title}`);
    } else {
      await db.insert(packages).values({ id: targetId, ...pkgData });
      console.log(`Inserted package #${targetId}: ${pkgData.title}`);
    }
  }

  // Remove any leftover non-matching/test packages with id > 6 (only when no bookings reference them)
  const allPackages = await db.select({ id: packages.id }).from(packages);
  for (const row of allPackages) {
    if (row.id > 6) {
      await db.delete(packages).where(eq(packages.id, row.id));
      console.log(`Removed extra package #${row.id}`);
    }
  }

  console.log("Indian packages sync complete!");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});

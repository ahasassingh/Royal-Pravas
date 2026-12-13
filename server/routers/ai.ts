import { z } from "zod";
import { createRouter, publicQuery } from "../middleware.js";
import { getGeminiApiKey, getGeminiModel } from "../lib/env.js";

export const aiRouter = createRouter({
  generateTrip: publicQuery
    .input(
      z.object({
        destination: z.string().min(1),
        departureCity: z.string().optional(),
        travelDates: z.string().min(1),
        adults: z.number().min(1),
        children: z.number().default(0),
        budget: z.string().optional(),
        travelStyle: z.string().optional(),
        tripPurpose: z.string().optional(),
        specialRequirements: z.string().optional(),
      })
    )
    .mutation(async ({ input }: { input: Record<string, unknown> }) => {
      const destination = input.destination as string;
      const departureCity = (input.departureCity as string) || "Not specified";
      const travelDates = input.travelDates as string;
      const adults = input.adults as number;
      const children = (input.children as number) || 0;
      const budget = (input.budget as string) || "Flexible";
      const travelStyle = (input.travelStyle as string) || "Mid-range";
      const tripPurpose = (input.tripPurpose as string) || "Leisure";
      const specialRequirements = (input.specialRequirements as string) || "None";

      const prompt = `You are an expert luxury travel planner at Royal Tours & Travels. Create a detailed, personalized trip itinerary based on the following request. Respond ONLY with valid JSON.

Request Details:
- Destination: ${destination}
- Departure City: ${departureCity}
- Travel Dates: ${travelDates}
- Travelers: ${adults} Adults, ${children} Children
- Budget: ${budget}
- Travel Style: ${travelStyle}
- Trip Purpose: ${tripPurpose}
- Special Requirements: ${specialRequirements}

Generate a JSON response with this exact structure:
{
  "summary": "A compelling 2-3 sentence trip summary",
  "estimatedBudget": "Estimated total cost in INR with range",
  "dayByDayPlan": [
    {
      "day": 1,
      "title": "Day title",
      "description": "Detailed activities for the day",
      "highlights": ["highlight 1", "highlight 2"]
    }
  ],
  "suggestedHotels": [
    {
      "name": "Hotel Name",
      "category": "Luxury/Premium/Budget",
      "description": "Why this hotel fits",
      "estimatedPrice": "Price per night in INR"
    }
  ],
  "suggestedActivities": [
    {
      "name": "Activity Name",
      "description": "What to expect",
      "duration": "Approximate duration",
      "price": "Estimated cost in INR"
    }
  ],
  "travelTips": ["tip 1", "tip 2", "tip 3", "tip 4", "tip 5"]
}

IMPORTANT: 
- All prices are ESTIMATES only - clearly indicate this
- Ensure the itinerary matches the trip purpose and travel style
- Include child-friendly activities if children are traveling
- Provide 5-7 days of itinerary based on the travel dates
- Keep descriptions engaging and luxurious in tone`;

      try {
        const apiKey = getGeminiApiKey();
        if (!apiKey) {
          return getMockTripData(input);
        }

        const model = getGeminiModel();
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.7, maxOutputTokens: 8192 },
            }),
          }
        );

        if (!response.ok) {
          return getMockTripData(input);
        }

        const data = (await response.json()) as Record<string, unknown>;
        const candidates = data.candidates as Array<Record<string, unknown>> | undefined;
        const content = candidates?.[0]?.content as Record<string, unknown> | undefined;
        const parts = content?.parts as Array<{ text?: string }> | undefined;
        const text = parts?.[0]?.text || "";

        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
          return parsed;
        }

        return getMockTripData(input);
      } catch {
        return getMockTripData(input);
      }
    }),
});

function getMockTripData(input: Record<string, unknown>) {
  const destination = (input.destination as string) || "your destination";
  const tripPurpose = (input.tripPurpose as string) || "luxury";
  const adults = (input.adults as number) || 1;
  const budget = (input.budget as string) || "₹75,000 - ₹1,50,000 per person";

  const days = [
    {
      day: 1,
      title: `Arrival in ${destination}`,
      description: `Welcome to ${destination}! Upon arrival at the airport, our representative will greet you and transfer you to your luxury hotel. Spend the evening relaxing and exploring the local surroundings. Enjoy a welcome dinner at a premium restaurant.`,
      highlights: ["Airport transfer", "Welcome dinner", "Hotel check-in"],
    },
    {
      day: 2,
      title: "Cultural Immersion",
      description: `Explore the rich cultural heritage of ${destination} with a guided tour of iconic landmarks, museums, and local markets. Experience authentic cuisine at traditional restaurants.`,
      highlights: ["Guided city tour", "Local market visit", "Cultural show"],
    },
    {
      day: 3,
      title: "Adventure & Exploration",
      description: "Embark on an exciting adventure - whether it's hiking scenic trails, water sports, or exploring hidden gems. A day packed with unforgettable experiences.",
      highlights: ["Adventure activities", "Scenic views", "Photography spots"],
    },
    {
      day: 4,
      title: "Relaxation & Wellness",
      description: "Indulge in a day of relaxation. Enjoy spa treatments, beach time, or resort amenities. A perfect day to unwind and rejuvenate.",
      highlights: ["Spa session", "Beach relaxation", "Sunset viewing"],
    },
    {
      day: 5,
      title: `Farewell ${destination}`,
      description: "Enjoy a leisurely breakfast and some last-minute shopping or sightseeing. Our representative will transfer you to the airport for your journey home.",
      highlights: ["Souvenir shopping", "Airport transfer", "Bon voyage!"],
    },
  ];

  return {
    summary: `Experience the magic of ${destination} with this carefully curated ${tripPurpose} itinerary. From cultural landmarks to adventure activities, every moment is designed to create lasting memories for your group of ${adults} travelers.`,
    estimatedBudget: budget,
    dayByDayPlan: days,
    suggestedHotels: [
      {
        name: `${destination} Grand Resort`,
        category: "Luxury",
        description: "5-star property with stunning views and world-class amenities",
        estimatedPrice: "₹15,000 - ₹25,000 per night",
      },
      {
        name: `${destination} Boutique Hotel`,
        category: "Premium",
        description: "Charming boutique property in the heart of the city",
        estimatedPrice: "₹8,000 - ₹15,000 per night",
      },
    ],
    suggestedActivities: [
      {
        name: "Heritage Walking Tour",
        description: "Explore historic sites with an expert local guide",
        duration: "4 hours",
        price: "₹3,000 per person",
      },
      {
        name: "Sunset Cruise",
        description: "Relaxing evening boat ride with dinner",
        duration: "3 hours",
        price: "₹5,000 per person",
      },
      {
        name: "Cooking Class",
        description: "Learn to prepare local delicacies",
        duration: "3 hours",
        price: "₹2,500 per person",
      },
    ],
    travelTips: [
      "Carry a copy of your passport and travel insurance at all times",
      "Book popular restaurants and activities in advance",
      "Keep local currency handy for small purchases",
      "Respect local customs and dress codes at religious sites",
      "Stay hydrated and carry sunscreen for outdoor activities",
    ],
  };
}

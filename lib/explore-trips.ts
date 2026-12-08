import type { TravelMode } from "@/types";

export type ExploreCategory = "all" | "mountains" | "coast" | "desert" | "tropics";

export interface ExploreStopTemplate {
  name: string;
  lat: number;
  lng: number;
  duration_hours: number;
  travel_mode_from_prev: TravelMode | null;
  highlight: string;
  imageUrl: string;
}

export interface ExploreTripTemplate {
  slug: string;
  name: string;
  tagline: string;
  origin: string;
  destination: string;
  days: number;
  currency: string;
  estimatedBudget: number;
  bestSeason: string;
  category: Exclude<ExploreCategory, "all">;
  heroImage: string;
  studentHighlights: string[];
  stops: ExploreStopTemplate[];
}

export const EXPLORE_STUDENT_TRIPS: ExploreTripTemplate[] = [
  {
    slug: "manali-leh-ladakh",
    name: "Manali to Leh Ladakh Roadtrip",
    tagline: "High-altitude passes, glacier lakes & star-filled desert camps every college crew dreams of.",
    origin: "Manali",
    destination: "Leh",
    days: 8,
    currency: "INR",
    estimatedBudget: 18000,
    bestSeason: "Jun – Sep",
    category: "mountains",
    heroImage:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Leh_City_seen_from_Shanti_Stupa.JPG/330px-Leh_City_seen_from_Shanti_Stupa.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    studentHighlights: [
      "Bike or tempo-traveller convoy across Rohtang & Sarchu",
      "Stargazing & bonfire hostels in Nubra Valley",
      "Sunrise beside crystal-blue Pangong Tso",
    ],
    stops: [
      {
        name: "Manali",
        lat: 32.2432,
        lng: 77.1892,
        duration_hours: 18,
        travel_mode_from_prev: null,
        highlight: "Old Manali cafes, bike rentals & acclimatization night",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Manali_City.jpg/330px-Manali_City.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Rohtang Pass",
        lat: 32.3714,
        lng: 77.2464,
        duration_hours: 4,
        travel_mode_from_prev: "bike",
        highlight: "Snow walls at 13,050 ft overlooking Kullu Valley",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Kullu_Valley_from_Rohtang_Pass%2C_India.jpg/330px-Kullu_Valley_from_Rohtang_Pass%2C_India.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Keylong",
        lat: 32.5708,
        lng: 77.0317,
        duration_hours: 14,
        travel_mode_from_prev: "bike",
        highlight: "Lahaul Valley riverside camps & Himalayan highway halt",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/East_Keylong_Lahaul_Himachal_Oct22_A7C_04661.jpg/330px-East_Keylong_Lahaul_Himachal_Oct22_A7C_04661.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Nubra Valley",
        lat: 34.6,
        lng: 77.7,
        duration_hours: 24,
        travel_mode_from_prev: "car",
        highlight: "Hunder sand dunes, double-humped camels & Diskit Monastery",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/5_Nubra_valley.jpg/330px-5_Nubra_valley.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Pangong Tso",
        lat: 33.7179,
        lng: 78.8968,
        duration_hours: 18,
        travel_mode_from_prev: "car",
        highlight: "Color-changing alpine lake & lakeside tents at 14,270 ft",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/ISS054-E-7809_-_View_of_Earth_%28cropped%29.jpg/330px-ISS054-E-7809_-_View_of_Earth_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Leh",
        lat: 34.1529,
        lng: 77.5773,
        duration_hours: 36,
        travel_mode_from_prev: "car",
        highlight: "Shanti Stupa sunset, Leh market & Hall of Fame",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Leh_City_seen_from_Shanti_Stupa.JPG/330px-Leh_City_seen_from_Shanti_Stupa.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
    ],
  },
  {
    slug: "spiti-kasol-circuit",
    name: "Shimla to Spiti Valley Loop",
    tagline: "Monasteries on cliff edges, Chandratal glacial moon-lake & budget Himalayan homestays.",
    origin: "Chandigarh",
    destination: "Chandra Taal",
    days: 7,
    currency: "INR",
    estimatedBudget: 13500,
    bestSeason: "May – Oct",
    category: "mountains",
    heroImage:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/1000_Year_loop.jpg/330px-1000_Year_loop.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    studentHighlights: [
      "Chitkul — India's last inhabited village on the Indo-Tibet border",
      "Key Monastery morning prayers & Kaza hostels",
      "Camping under the Milky Way beside Chandratal Lake",
    ],
    stops: [
      {
        name: "Chandigarh",
        lat: 30.7333,
        lng: 76.7797,
        duration_hours: 6,
        travel_mode_from_prev: null,
        highlight: "Meet-up point, gear check & overnight hill bus start",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Open_Hand_monument%2C_Chandigarh.jpg/330px-Open_Hand_monument%2C_Chandigarh.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Shimla",
        lat: 31.1033,
        lng: 77.1722,
        duration_hours: 12,
        travel_mode_from_prev: "bus",
        highlight: "Mall Road breakfast & Kinnaur valley gateway",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Landscape_of_Shimla_%2C_Himachal_Pradesh.jpg/330px-Landscape_of_Shimla_%2C_Himachal_Pradesh.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Chitkul",
        lat: 31.3518,
        lng: 78.4368,
        duration_hours: 20,
        travel_mode_from_prev: "car",
        highlight: "Baspa riverbanks, wooden temples & pine trails",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/Temple_at_Chitkul.JPG/330px-Temple_at_Chitkul.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Kaza & Spiti Valley",
        lat: 32.2469,
        lng: 78.0522,
        duration_hours: 24,
        travel_mode_from_prev: "car",
        highlight: "Hikkim highest post office, Langza Buddha & local thukpa",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Spiti_River_Kaza_Himachal_Jun18_D72_7232.jpg/330px-Spiti_River_Kaza_Himachal_Jun18_D72_7232.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Key Monastery",
        lat: 32.2978,
        lng: 78.0119,
        duration_hours: 10,
        travel_mode_from_prev: "car",
        highlight: "1,000-year-old hilltop gompa with herbal butter tea",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/1000_Year_loop.jpg/330px-1000_Year_loop.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Chandra Taal",
        lat: 32.4752,
        lng: 77.6171,
        duration_hours: 18,
        travel_mode_from_prev: "car",
        highlight: "Crescent alpine lake trek & dome tent night",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Chandratal_1.JPG/330px-Chandratal_1.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
    ],
  },
  {
    slug: "goa-gokarna-hampi",
    name: "Goa, Gokarna & Hampi Trail",
    tagline: "Beach shacks, coastal cliff treks & UNESCO boulder ruins—pure college roadtrip energy.",
    origin: "Pune",
    destination: "Hampi",
    days: 6,
    currency: "INR",
    estimatedBudget: 11000,
    bestSeason: "Oct – Mar",
    category: "coast",
    heroImage:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/330px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    studentHighlights: [
      "Scooter rides across Panaji Latin quarters & South Goa coves",
      "Om Beach to Paradise Beach cliff hike in Gokarna",
      "Sunrise coracle boats & Matanga Hill in Hampi",
    ],
    stops: [
      {
        name: "Pune",
        lat: 18.5211,
        lng: 73.8553,
        duration_hours: 6,
        travel_mode_from_prev: null,
        highlight: "Night sleeper train or highway convoy kick-off",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Pune_West_skyline_-_March_2017.jpg/330px-Pune_West_skyline_-_March_2017.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Panaji, Goa",
        lat: 15.4989,
        lng: 73.8278,
        duration_hours: 20,
        travel_mode_from_prev: "train",
        highlight: "Fontainhas colourful lanes, Chapora sunset & seafood",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Panaji_City.JPG/330px-Panaji_City.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Palolem Beach",
        lat: 15.01,
        lng: 74.02,
        duration_hours: 20,
        travel_mode_from_prev: "bike",
        highlight: "Kayaking crescent bay & silent-headphone beach night",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Palolem_Beach%2C_South_Goa.jpg/330px-Palolem_Beach%2C_South_Goa.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Gokarna",
        lat: 14.55,
        lng: 74.3167,
        duration_hours: 24,
        travel_mode_from_prev: "bus",
        highlight: "Kudle cliff hostels & multi-beach trekking route",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Delight_india.jpg/330px-Delight_india.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Murdeshwar",
        lat: 14.0936,
        lng: 74.4838,
        duration_hours: 6,
        travel_mode_from_prev: "train",
        highlight: "Arabian Sea gopuram views & coastal photo stop",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dc/Shiva_Statue_Murdeshwara_Temple.jpg/330px-Shiva_Statue_Murdeshwara_Temple.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Hampi",
        lat: 15.3344,
        lng: 76.4622,
        duration_hours: 36,
        travel_mode_from_prev: "train",
        highlight: "Vittala Stone Chariot, Virupaksha & Hippie Island boulders",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg/330px-Wide_angle_of_Galigopuram_of_Virupaksha_Temple%2C_Hampi_%2804%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
    ],
  },
  {
    slug: "rajasthan-student-royale",
    name: "Jaipur, Jodhpur, Jaisalmer & Udaipur",
    tagline: "Forts, Thar desert dunes, blue alleys & lakeside sunsets—India's essential heritage loop.",
    origin: "Jaipur",
    destination: "Udaipur",
    days: 6,
    currency: "INR",
    estimatedBudget: 12500,
    bestSeason: "Oct – Feb",
    category: "desert",
    heroImage:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg/330px-East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    studentHighlights: [
      "Hawa Mahal & Nahargarh Fort sunset over the Pink City",
      "Jaisalmer Golden Fort & Sam dunes jeep safari",
      "Lake Pichola evening ghats in Udaipur",
    ],
    stops: [
      {
        name: "Jaipur",
        lat: 26.9239,
        lng: 75.8267,
        duration_hours: 24,
        travel_mode_from_prev: null,
        highlight: "Hawa Mahal, Amer Fort & Masala Chowk street feast",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg/330px-East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Pushkar",
        lat: 26.4877,
        lng: 74.5559,
        duration_hours: 14,
        travel_mode_from_prev: "train",
        highlight: "Sacred ghats, rooftop falafel & Savitri Temple hike",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Pushkar.jpg/330px-Pushkar.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Jodhpur",
        lat: 26.2981,
        lng: 73.0189,
        duration_hours: 20,
        travel_mode_from_prev: "train",
        highlight: "Mehrangarh Fort walls & Blue City stepwell",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Mehrangarh_Fort_sanhita.jpg/330px-Mehrangarh_Fort_sanhita.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Jaisalmer",
        lat: 26.9127,
        lng: 70.9126,
        duration_hours: 28,
        travel_mode_from_prev: "train",
        highlight: "Living Sonar Quila fort & folk camp in Thar Desert",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Jaisalmer_forteresse.jpg/330px-Jaisalmer_forteresse.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Udaipur",
        lat: 24.572,
        lng: 73.679,
        duration_hours: 30,
        travel_mode_from_prev: "bus",
        highlight: "Lake Pichola, Ambrai Ghat & Monsoon Palace",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Udaipur_Lake_India.JPG/330px-Udaipur_Lake_India.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
    ],
  },
  {
    slug: "sikkim-silk-route",
    name: "Gangtok, Zuluk & Yumthang Silk Route",
    tagline: "Frozen glacial lakes, 32 hairpin Zuluk loops & Kanchenjunga dawn in East Sikkim.",
    origin: "Siliguri",
    destination: "Yumthang Valley",
    days: 6,
    currency: "INR",
    estimatedBudget: 14000,
    bestSeason: "Mar – May · Oct – Dec",
    category: "mountains",
    heroImage:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Tsongmo_Lake_or_Changu_Lake_-_East_Sikkim.jpg/330px-Tsongmo_Lake_or_Changu_Lake_-_East_Sikkim.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    studentHighlights: [
      "MG Marg evening strolls & momo hopping in Gangtok",
      "Sunrise over Thambi View Point above Zuluk's zigzag loops",
      "Rhododendron blooms & hot springs in Yumthang Valley",
    ],
    stops: [
      {
        name: "Siliguri (NJP)",
        lat: 26.71,
        lng: 88.43,
        duration_hours: 4,
        travel_mode_from_prev: null,
        highlight: "NJP station / Bagdogra arrival & shared mountain Sumo",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Siliguri_view_3.jpg/330px-Siliguri_view_3.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Gangtok",
        lat: 27.33,
        lng: 88.62,
        duration_hours: 20,
        travel_mode_from_prev: "car",
        highlight: "MG Marg pedestrian plaza & Rumtek valley views",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Kangch-Goechala.jpg/330px-Kangch-Goechala.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Tsomgo Lake",
        lat: 27.3753,
        lng: 88.7639,
        duration_hours: 8,
        travel_mode_from_prev: "car",
        highlight: "Glacial Changu Lake at 12,313 ft & yak rides",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Tsongmo_Lake_or_Changu_Lake_-_East_Sikkim.jpg/330px-Tsongmo_Lake_or_Changu_Lake_-_East_Sikkim.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Zuluk Silk Route",
        lat: 27.251,
        lng: 88.775,
        duration_hours: 18,
        travel_mode_from_prev: "car",
        highlight: "Historic Old Silk Route & Kanchenjunga sunrise",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Zuluk_at_dawn.jpg/330px-Zuluk_at_dawn.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Lachung",
        lat: 27.69,
        lng: 88.746,
        duration_hours: 16,
        travel_mode_from_prev: "car",
        highlight: "Waterfall canyon village beside Teesta tributaries",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Lachung_Town.jpg/330px-Lachung_Town.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Yumthang Valley",
        lat: 27.8268,
        lng: 88.6959,
        duration_hours: 14,
        travel_mode_from_prev: "car",
        highlight: "Valley of Flowers & Zero Point snow pastures",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d7/Yumthang_valley%2C_Lachung_Sikkim_India_2012.jpg/330px-Yumthang_valley%2C_Lachung_Sikkim_India_2012.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
    ],
  },
  {
    slug: "kerala-student-tropics",
    name: "Kochi, Munnar, Alleppey & Varkala",
    tagline: "Misty tea hills, budget shikkara backwaters & red cliff surfing under ₹10k.",
    origin: "Kochi",
    destination: "Varkala",
    days: 5,
    currency: "INR",
    estimatedBudget: 9800,
    bestSeason: "Sep – Mar",
    category: "tropics",
    heroImage:
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/330px-Alappuzha_Boat_Beauty_W.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    studentHighlights: [
      "Fort Kochi Chinese fishing nets & street art cafes",
      "Munnar Kolukkumalai sunrise & spice forests in Thekkady",
      "Alleppey sunrise canoe + Varkala North Cliff cafes",
    ],
    stops: [
      {
        name: "Kochi",
        lat: 9.9312,
        lng: 76.2673,
        duration_hours: 16,
        travel_mode_from_prev: null,
        highlight: "Fort Kochi heritage walk, Kathakali & spice markets",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Kochi_Skyline.jpg/330px-Kochi_Skyline.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Munnar",
        lat: 10.0892,
        lng: 77.0597,
        duration_hours: 24,
        travel_mode_from_prev: "bus",
        highlight: "Endless tea estates, Eravikulam & misty viewpoints",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Munnar_Overview.jpg/330px-Munnar_Overview.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Thekkady",
        lat: 9.533,
        lng: 77.2,
        duration_hours: 14,
        travel_mode_from_prev: "bus",
        highlight: "Periyar lake wildlife sanctuary & Kalaripayattu show",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Thekkady.jpg/330px-Thekkady.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Alappuzha",
        lat: 9.49,
        lng: 76.33,
        duration_hours: 20,
        travel_mode_from_prev: "bus",
        highlight: "Backwater canals, toddy shop fish curry & houseboats",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/330px-Alappuzha_Boat_Beauty_W.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
      {
        name: "Varkala",
        lat: 8.7379,
        lng: 76.7163,
        duration_hours: 26,
        travel_mode_from_prev: "train",
        highlight: "Red laterite ocean cliffs, surf hostels & black sand",
        imageUrl:
          "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Varkala_beach_from_above.jpg/330px-Varkala_beach_from_above.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
      },
    ],
  },
];

export function getExploreTripBySlug(slug: string): ExploreTripTemplate | undefined {
  return EXPLORE_STUDENT_TRIPS.find((t) => t.slug === slug);
}

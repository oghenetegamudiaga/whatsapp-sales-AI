import type { Business, MenuCategory, MenuItem } from "@/lib/db/types";

export const PATTY_LANE_BUSINESS: Business = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Patty Lane",
  order_prefix: "PL",
  delivery_fee_cents: 300,
  currency: "USD",
  settings: {
    welcome_emoji: "🍔",
    default_eta_minutes: 25,
  },
  created_at: "2026-12-21T00:00:00.000Z",
};

export const PATTY_LANE_CATEGORIES: MenuCategory[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    business_id: PATTY_LANE_BUSINESS.id,
    name: "Burgers",
    description: "Beef, chicken, smash, double",
    sort_order: 1,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    business_id: PATTY_LANE_BUSINESS.id,
    name: "Pizza",
    description: "Small, medium, large",
    sort_order: 2,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    business_id: PATTY_LANE_BUSINESS.id,
    name: "Sides",
    description: "Fries, wings, onion rings",
    sort_order: 3,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222204",
    business_id: PATTY_LANE_BUSINESS.id,
    name: "Drinks",
    description: "Soft drinks, shakes, water",
    sort_order: 4,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222205",
    business_id: PATTY_LANE_BUSINESS.id,
    name: "Desserts",
    description: "Brownies, ice cream",
    sort_order: 5,
    is_active: true,
  },
];

export const PATTY_LANE_ITEMS: MenuItem[] = [
  // Burgers
  {
    id: "33333333-3333-4333-8333-333333333301",
    category_id: "22222222-2222-4222-8222-222222222201",
    name: "Beef Patty Burger",
    description:
      "Flame-grilled beef patty, cheddar, lettuce, tomato, onions, and house sauce on a toasted brioche bun.",
    price_cents: 900,
    image_url: null,
    meta_retailer_id: "pl-burger-beef",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    category_id: "22222222-2222-4222-8222-222222222201",
    name: "Crispy Chicken Burger",
    description:
      "Buttermilk fried chicken breast, crunchy slaw, pickles, and garlic mayo.",
    price_cents: 1000,
    image_url: null,
    meta_retailer_id: "pl-burger-chicken",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    category_id: "22222222-2222-4222-8222-222222222201",
    name: "Cheese Smash Burger",
    description:
      "Crispy-edged smashed beef patty with double melted American cheese, pickles, and caramelized onions.",
    price_cents: 1000,
    image_url: null,
    meta_retailer_id: "pl-burger-smash",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333304",
    category_id: "22222222-2222-4222-8222-222222222201",
    name: "Double Beef Burger",
    description:
      "Two juicy beef patties stacked with double cheddar, lettuce, pickles, and smoky burger sauce.",
    price_cents: 1300,
    image_url: null,
    meta_retailer_id: "pl-burger-double",
    is_available: true,
    is_upsell_item: false,
  },

  // Pizza
  {
    id: "33333333-3333-4333-8333-333333333305",
    category_id: "22222222-2222-4222-8222-222222222202",
    name: "Margherita Pizza",
    description:
      "Hand-stretched crust topped with San Marzano tomato sauce, fresh mozzarella, and basil.",
    price_cents: 1200,
    image_url: null,
    meta_retailer_id: "pl-pizza-margherita",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333306",
    category_id: "22222222-2222-4222-8222-222222222202",
    name: "Pepperoni Pizza",
    description:
      "Classic tomato base loaded with mozzarella and crispy cupped pepperoni.",
    price_cents: 1400,
    image_url: null,
    meta_retailer_id: "pl-pizza-pepperoni",
    is_available: true,
    is_upsell_item: false,
  },

  // Sides (includes primary upsell combo)
  {
    id: "33333333-3333-4333-8333-333333333307",
    category_id: "22222222-2222-4222-8222-222222222203",
    name: "Fries & Drink Combo",
    description:
      "Golden seasoned fries paired with your choice of chilled soft drink.",
    price_cents: 600,
    image_url: null,
    meta_retailer_id: "pl-side-fries-drink-combo",
    is_available: true,
    is_upsell_item: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333308",
    category_id: "22222222-2222-4222-8222-222222222203",
    name: "Seasoned Fries",
    description: "Crispy skin-on fries tossed in sea salt and house spice.",
    price_cents: 400,
    image_url: null,
    meta_retailer_id: "pl-side-fries",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333309",
    category_id: "22222222-2222-4222-8222-222222222203",
    name: "Crispy Onion Rings",
    description:
      "Beer-battered onion rings fried golden and served with dipping sauce.",
    price_cents: 500,
    image_url: null,
    meta_retailer_id: "pl-side-onion-rings",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333310",
    category_id: "22222222-2222-4222-8222-222222222203",
    name: "BBQ Chicken Wings (6 pcs)",
    description: "Glazed smoky BBQ chicken wings finished on the grill.",
    price_cents: 800,
    image_url: null,
    meta_retailer_id: "pl-side-wings",
    is_available: true,
    is_upsell_item: false,
  },

  // Drinks
  {
    id: "33333333-3333-4333-8333-333333333311",
    category_id: "22222222-2222-4222-8222-222222222204",
    name: "Soft Drink",
    description: "Chilled 12oz can — Cola, Diet Cola, or Lemon-Lime.",
    price_cents: 300,
    image_url: null,
    meta_retailer_id: "pl-drink-soda",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333312",
    category_id: "22222222-2222-4222-8222-222222222204",
    name: "Vanilla Milkshake",
    description: "Thick hand-spun Madagascar vanilla bean milkshake.",
    price_cents: 500,
    image_url: null,
    meta_retailer_id: "pl-drink-shake",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333313",
    category_id: "22222222-2222-4222-8222-222222222204",
    name: "Bottled Water",
    description: "Cold 500ml spring water.",
    price_cents: 200,
    image_url: null,
    meta_retailer_id: "pl-drink-water",
    is_available: true,
    is_upsell_item: false,
  },

  // Desserts
  {
    id: "33333333-3333-4333-8333-333333333314",
    category_id: "22222222-2222-4222-8222-222222222205",
    name: "Warm Chocolate Brownie",
    description: "Fudgy dark chocolate brownie served warm.",
    price_cents: 500,
    image_url: null,
    meta_retailer_id: "pl-dessert-brownie",
    is_available: true,
    is_upsell_item: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333315",
    category_id: "22222222-2222-4222-8222-222222222205",
    name: "Vanilla Ice Cream Cup",
    description: "Two scoops of creamy vanilla bean ice cream.",
    price_cents: 400,
    image_url: null,
    meta_retailer_id: "pl-dessert-icecream",
    is_available: true,
    is_upsell_item: false,
  },
];

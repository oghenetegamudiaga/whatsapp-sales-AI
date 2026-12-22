-- =============================================================================
-- Migration 002: Seed Data for Patty Lane (Deterministic UUIDs, Idempotent)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Business: Patty Lane
-- -----------------------------------------------------------------------------
INSERT INTO public.businesses (
  id,
  name,
  order_prefix,
  delivery_fee_cents,
  currency,
  settings
)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'Patty Lane',
  'PL',
  300,
  'USD',
  '{"welcome_emoji":"🍔","default_eta_minutes":25}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Menu Categories
-- -----------------------------------------------------------------------------
INSERT INTO public.menu_categories (
  id,
  business_id,
  name,
  description,
  sort_order,
  is_active
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111111',
    'Burgers',
    'Beef, chicken, smash, double',
    1,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111111',
    'Pizza',
    'Small, medium, large',
    2,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111111',
    'Sides',
    'Fries, wings, onion rings',
    3,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111111',
    'Drinks',
    'Soft drinks, shakes, water',
    4,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222205',
    '11111111-1111-4111-8111-111111111111',
    'Desserts',
    'Brownies, ice cream',
    5,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Menu Items
-- -----------------------------------------------------------------------------
INSERT INTO public.menu_items (
  id,
  category_id,
  name,
  description,
  price_cents,
  image_url,
  meta_retailer_id,
  is_available,
  is_upsell_item
)
VALUES
  -- Burgers
  (
    '33333333-3333-4333-8333-333333333301',
    '22222222-2222-4222-8222-222222222201',
    'Beef Patty Burger',
    'Flame-grilled beef patty, cheddar, lettuce, tomato, onions, and house sauce on a toasted brioche bun.',
    900,
    NULL,
    'pl-burger-beef',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    '22222222-2222-4222-8222-222222222201',
    'Crispy Chicken Burger',
    'Buttermilk fried chicken breast, crunchy slaw, pickles, and garlic mayo.',
    1000,
    NULL,
    'pl-burger-chicken',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333303',
    '22222222-2222-4222-8222-222222222201',
    'Cheese Smash Burger',
    'Crispy-edged smashed beef patty with double melted American cheese, pickles, and caramelized onions.',
    1000,
    NULL,
    'pl-burger-smash',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333304',
    '22222222-2222-4222-8222-222222222201',
    'Double Beef Burger',
    'Two juicy beef patties stacked with double cheddar, lettuce, pickles, and smoky burger sauce.',
    1300,
    NULL,
    'pl-burger-double',
    true,
    false
  ),

  -- Pizza
  (
    '33333333-3333-4333-8333-333333333305',
    '22222222-2222-4222-8222-222222222202',
    'Margherita Pizza',
    'Hand-stretched crust topped with San Marzano tomato sauce, fresh mozzarella, and basil.',
    1200,
    NULL,
    'pl-pizza-margherita',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333306',
    '22222222-2222-4222-8222-222222222202',
    'Pepperoni Pizza',
    'Classic tomato base loaded with mozzarella and crispy cupped pepperoni.',
    1400,
    NULL,
    'pl-pizza-pepperoni',
    true,
    false
  ),

  -- Sides (includes primary upsell combo)
  (
    '33333333-3333-4333-8333-333333333307',
    '22222222-2222-4222-8222-222222222203',
    'Fries & Drink Combo',
    'Golden seasoned fries paired with your choice of chilled soft drink.',
    600,
    NULL,
    'pl-side-fries-drink-combo',
    true,
    true
  ),
  (
    '33333333-3333-4333-8333-333333333308',
    '22222222-2222-4222-8222-222222222203',
    'Seasoned Fries',
    'Crispy skin-on fries tossed in sea salt and house spice.',
    400,
    NULL,
    'pl-side-fries',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333309',
    '22222222-2222-4222-8222-222222222203',
    'Crispy Onion Rings',
    'Beer-battered onion rings fried golden and served with dipping sauce.',
    500,
    NULL,
    'pl-side-onion-rings',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333310',
    '22222222-2222-4222-8222-222222222203',
    'BBQ Chicken Wings (6 pcs)',
    'Glazed smoky BBQ chicken wings finished on the grill.',
    800,
    NULL,
    'pl-side-wings',
    true,
    false
  ),

  -- Drinks
  (
    '33333333-3333-4333-8333-333333333311',
    '22222222-2222-4222-8222-222222222204',
    'Soft Drink',
    'Chilled 12oz can — Cola, Diet Cola, or Lemon-Lime.',
    300,
    NULL,
    'pl-drink-soda',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333312',
    '22222222-2222-4222-8222-222222222204',
    'Vanilla Milkshake',
    'Thick hand-spun Madagascar vanilla bean milkshake.',
    500,
    NULL,
    'pl-drink-shake',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333313',
    '22222222-2222-4222-8222-222222222204',
    'Bottled Water',
    'Cold 500ml spring water.',
    200,
    NULL,
    'pl-drink-water',
    true,
    false
  ),

  -- Desserts
  (
    '33333333-3333-4333-8333-333333333314',
    '22222222-2222-4222-8222-222222222205',
    'Warm Chocolate Brownie',
    'Fudgy dark chocolate brownie served warm.',
    500,
    NULL,
    'pl-dessert-brownie',
    true,
    false
  ),
  (
    '33333333-3333-4333-8333-333333333315',
    '22222222-2222-4222-8222-222222222205',
    'Vanilla Ice Cream Cup',
    'Two scoops of creamy vanilla bean ice cream.',
    400,
    NULL,
    'pl-dessert-icecream',
    true,
    false
  )
ON CONFLICT (id) DO NOTHING;

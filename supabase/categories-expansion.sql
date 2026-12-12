-- ===========================================================================
--  Tijaaret — Marketplace category shelves
-- ===========================================================================
--  HOW TO RUN
--    Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--    Safe to re-run: every row is keyed by `slug`, so nothing is duplicated.
--
--  WHAT IT DOES
--    1. Renames three shelves that already existed under a narrower name.
--       Their slugs stay the same, so every existing link, listing and
--       bookmark keeps working.
--    2. Adds the shelves that were missing from the taxonomy.
--
--  WHAT IT DOES NOT DO
--    Existing shelves that are not part of this taxonomy are left untouched:
--    Modest Wear, Halal Foods, Dates & Dry Fruits, Attars & Fragrance,
--    Islamic Books & Learning, Prayer Essentials and Honey & Wellness.
--
--  RELATED
--    `lib/catalog.ts` decides which specification fields each shelf asks for
--    when a seller creates a listing (Product Type, Size, Net Weight, …).
--    Keep the slugs in both files in sync.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Same shelf, marketplace name (slug unchanged)
-- ---------------------------------------------------------------------------
update public.categories set name = 'Grocery & Gourmet'
 where slug = 'grocery-staples' and name <> 'Grocery & Gourmet';

update public.categories set name = 'Baby & Kids'
 where slug = 'toys-baby' and name <> 'Baby & Kids';

update public.categories set name = 'Pet Supplies'
 where slug = 'pets-and-accessories' and name <> 'Pet Supplies';

-- ---------------------------------------------------------------------------
-- 2. The taxonomy. Existing slugs are skipped, never overwritten.
-- ---------------------------------------------------------------------------
insert into public.categories (name, slug, description) values
  ('Fashion',                 'fashion',                 'Everyday clothing for men, women and kids'),
  ('Electronics',             'electronics',             'Laptops, audio, cameras, wearables and home appliances'),
  ('Mobiles & Accessories',   'mobiles-accessories',     'Covers, chargers, power banks, cables and phone add-ons'),
  ('Home & Kitchen',          'home-kitchen',            'Cookware, storage, bedding, decor and cleaning supplies'),
  ('Beauty & Personal Care',  'beauty-personal-care',    'Skin, hair, makeup and everyday grooming'),
  ('Grocery & Gourmet',       'grocery-staples',         'Pantry staples, spices, oils, snacks and packaged food'),
  ('Health & Wellness',       'health-wellness',         'Supplements, protein, ayurveda and personal care devices'),
  ('Baby & Kids',             'toys-baby',               'Diapers, baby food, feeding, strollers and school bags'),
  ('Toys & Games',            'toys-games',              'Toys, games, puzzles and outdoor play'),
  ('Sports & Fitness',        'sports-fitness',          'Gym, yoga, cricket, football, badminton and cycling'),
  ('Books & Stationery',      'books-stationery',        'Books, notebooks, pens, art and office supplies'),
  ('Footwear',                'footwear',                'Shoes, sandals, heels, sneakers and slippers'),
  ('Watches & Accessories',   'watches-accessories',     'Watches, sunglasses, belts, wallets, caps and jewellery'),
  ('Bags & Luggage',          'bags-luggage',            'Backpacks, handbags, laptop bags, suitcases and purses'),
  ('Pet Supplies',            'pets-and-accessories',    'Food, toys and care for dogs, cats, fish and birds'),
  ('Automotive',              'automotive',              'Car and bike accessories, helmets, car care and tools')
on conflict (slug) do nothing;

commit;

-- ---------------------------------------------------------------------------
-- Verify (optional)
-- ---------------------------------------------------------------------------
-- select slug, name from public.categories order by name;
--   -> 23 shelves: the 16 above plus the 7 that were already on the site.

import type { LucideIcon } from 'lucide-react';
import {
  Box,
  Croissant,
  Coffee,
  CakeSlice,
  Sparkles,
  ShoppingBag,
  Megaphone,
  Sticker,
  Building2,
  ScanLine,
  ListChecks,
  Package,
  CupSoda,
  Cookie,
  ShoppingBasket,
  Tag,
  FileText,
  Calendar,
  Store,
  Stamp,
  Newspaper,
  Gift,
} from 'lucide-react';

export type QuantOption = {
  value: string;
  label: string;
  labelTl?: string;
  hint: string;
  hintTl?: string;
};

export type PackagingType = {
  id: string;
  name: string;
  nameTl?: string;
  description: string;
  descriptionTl?: string;
  blurb: string;
  blurbTl?: string;
  /** Category ids (not display text), so there is no Taglish twin. */
  recommendedFor: string[];
};

export type CatalogItem = {
  id: string;
  name: string;
  nameTl?: string;
  description: string;
  descriptionTl?: string;
  icon: LucideIcon;
  image?: string;
  packagingOptions?: string[];
};

export type CatalogCategory = {
  id: string;
  name: string;
  nameTl?: string;
  tagline: string;
  taglineTl?: string;
  description: string;
  descriptionTl?: string;
  icon: LucideIcon;
  image: string;
  recommendations: CatalogItem[];
  isSpecial?: boolean;
  specialFlow?: 'sample' | 'expert';
};

/*
 * Taglish convention (see docs/TAGLISH.md)
 * -----------------------------------------
 * Every user-visible English field may have an optional sibling with a `Tl` suffix placed right
 * after it (`name` + `nameTl`, `tagline` + `taglineTl`, `hint` + `hintTl`, `items` + `itemsTl`).
 * A missing `…Tl` means the English already reads naturally in Taglish (product nouns such as
 * "Product Packaging", "Mailer Boxes", "Stickers", "Kraft" stay English) — always fall back to the
 * English field. Pick at render time:
 *
 *   say(cat.name, cat.nameTl ?? cat.name)          // inside a component with useSay()
 *   catalogText(cat, 'name', voice)                 // anywhere, given a voice
 *
 * The English fields, ids and values are never changed. Some English strings are STORED or
 * COMPARED, so only their display label may be Taglish — never write a `…Tl` value or a map
 * value to the backend, into a project's title/description/notes, or use it as a filter key:
 *   - DESIGN_NEEDS `name` / `short`: written into design-request notes ("Design needs: …"), titles
 *     and designer bios, and parsed back by name (src/delight/designNeeds.ts).
 *   - INSPIRATION_ITEMS `category`: filter key for the story tabs and mapped to a category id
 *     (src/pages/LandingPage.tsx) — display with `categoryTl` / INSPIRATION_CATEGORY_TL.
 *   - DIMENSION_AXES labels: their initials go into the stored size string
 *     (src/lib/dimensions.ts composeDimensions) — display with DIMENSION_AXIS_TL.
 *   - PROVIDER_CAPABILITIES: match partners' stored `services` strings — display with
 *     PROVIDER_CAPABILITY_TL.
 *   - The project builder seeds a new project's title, description, notes, quantity_note and
 *     material_pref from the English item/category/packaging/quantity/timeline fields
 *     (src/components/ProjectBuilder.tsx) — keep those English.
 *
 * Helpers below (catalogText, categoryNameFor, tlLabel) are plain functions with no React, so this
 * file stays usable from tests and src/lib.
 */

/** Same union as `Voice` in src/delight/prefs.ts, declared here so this file has no React imports. */
export type CatalogVoice = 'en' | 'taglish';

/** `obj[field + 'Tl']` in Taglish when present and non-empty, else `obj[field]`, as a string. */
export function catalogText<T extends object>(obj: T, field: keyof T & string, voice: CatalogVoice): string {
  const rec = obj as unknown as Record<string, unknown>;
  if (voice === 'taglish') {
    const tl = rec[`${field}Tl`];
    if (typeof tl === 'string' && tl) return tl;
  }
  const en = rec[field];
  return typeof en === 'string' ? en : en == null ? '' : String(en);
}

/** Category display name by id (or by English name), in the given voice; falls back to the input. */
export function categoryNameFor(idOrName: string, voice: CatalogVoice): string {
  const cat = CATEGORIES.find((c) => c.id === idOrName) ?? CATEGORIES.find((c) => c.name === idOrName);
  if (!cat) return idOrName;
  return catalogText(cat, 'name', voice);
}

/** Display label from a `…_TL` map in Taglish, falling back to the stored English value. */
export function tlLabel(map: Record<string, string>, value: string, voice: CatalogVoice): string {
  if (voice === 'taglish') {
    const tl = map[value];
    if (tl) return tl;
  }
  return value;
}

export const QUANTITY_OPTIONS: QuantOption[] = [
  { value: 'small', label: '100–500', hint: 'Perfect for starting out or a first batch', hintTl: 'Swak sa pagsisimula o sa first batch' },
  { value: 'medium', label: '500–2,000', hint: 'Great for growing brands and regular stock', hintTl: 'Bagay sa lumalaking brand at regular na stock' },
  { value: 'large', label: '2,000–10,000', hint: 'Best value for established businesses', hintTl: 'Pinaka-sulit para sa established na negosyo' },
  { value: 'bulk', label: '10,000+', hint: 'High-volume production pricing', hintTl: 'Presyong pang-high-volume na production' },
];

export const TIMELINE_OPTIONS: QuantOption[] = [
  { value: 'rush', label: 'ASAP / Rush', hint: 'We fast-track production where possible', hintTl: 'Bibilisan namin ang production hangga’t kaya' },
  { value: 'standard', label: '2–3 weeks', labelTl: '2–3 linggo', hint: 'Our most common and cost-effective timeline', hintTl: 'Pinakakaraniwan at pinaka-sulit na timeline' },
  { value: 'flexible', label: 'Flexible', hint: 'Best pricing — we optimize production scheduling', hintTl: 'Pinakamagandang presyo — kami ang mag-aayos ng production schedule' },
  { value: 'planning', label: 'Just exploring', labelTl: 'Nag-e-explore pa lang', hint: 'No pressure — get a plan ready', hintTl: 'Walang pressure — maghanda muna ng plan' },
];

export const PACKAGING_TYPES: PackagingType[] = [
  {
    id: 'kraft',
    name: 'Kraft / Natural Board',
    description: 'Earth-toned unbleached board with a warm, artisanal feel.',
    descriptionTl: 'Unbleached na board na earth-toned, may warm at artisanal na dating.',
    blurb: 'A favorite for bakeries, cafés, and eco-conscious brands. Pairs beautifully with one-color prints.',
    blurbTl: 'Paborito ng mga bakery, café at eco-conscious na brand. Bagay na bagay sa one-color print.',
    recommendedFor: ['food', 'coffee', 'bakery', 'retail'],
  },
  {
    id: 'art-card',
    name: 'Art Card / Coated Board',
    description: 'Smooth, bright surface for crisp, vivid full-color printing.',
    descriptionTl: 'Makinis at maliwanag na surface para sa malinaw at matingkad na full-color print.',
    blurb: 'The go-to for premium product packaging and cosmetics where color accuracy matters.',
    blurbTl: 'Go-to para sa premium na product packaging at cosmetics, kung saan mahalaga ang tamang kulay.',
    recommendedFor: ['product', 'beauty', 'retail', 'labels'],
  },
  {
    id: 'corrugated',
    name: 'Corrugated Carton',
    description: 'Structured, protective board for shipping and bulk packaging.',
    descriptionTl: 'Matibay na board na pamprotekta, para sa shipping at bulk packaging.',
    blurb: 'Best when your product needs to survive transport — shipping boxes, e-commerce, bulk food.',
    blurbTl: 'Best kung kailangang makaligtas ng product mo sa biyahe — shipping boxes, e-commerce, bulk food.',
    recommendedFor: ['product', 'food', 'retail'],
  },
  {
    id: 'sticker-paper',
    name: 'Paper Labels & Stickers',
    description: 'Versatile adhesive labels in any shape or finish.',
    descriptionTl: 'Adhesive labels na pwede sa kahit anong shape o finish.',
    blurb: 'Fast to produce, perfect for labeling products, jars, bags, and packaging seals.',
    blurbTl: 'Mabilis gawin, swak sa pag-label ng products, jars, bags at packaging seals.',
    recommendedFor: ['labels', 'coffee', 'beauty', 'food', 'bakery'],
  },
  {
    id: 'sticker-vinyl',
    name: 'Vinyl Stickers & Decals',
    description: 'Durable, water-resistant stickers for surfaces and signage.',
    descriptionTl: 'Matibay at water-resistant na stickers para sa surfaces at signage.',
    blurb: 'Waterproof and weather-resistant — ideal for storefronts, products, and outdoor use.',
    blurbTl: 'Waterproof at kaya ang init at ulan — swak sa storefront, products at outdoor.',
    recommendedFor: ['labels', 'retail', 'corporate', 'marketing'],
  },
  {
    id: 'textured',
    name: 'Textured / Specialty Paper',
    description: 'Linen, felt, or laid finishes for a tactile premium impression.',
    descriptionTl: 'Linen, felt o laid finish — premium sa hawak.',
    blurb: 'Elevates business cards, invitations, and corporate materials with a handcrafted feel.',
    blurbTl: 'Mas umaangat ang business cards, invitations at corporate materials dahil sa handcrafted na feel.',
    recommendedFor: ['corporate', 'marketing', 'retail'],
  },
];

export const CATEGORIES: CatalogCategory[] = [
  {
    id: 'product',
    name: 'Product Packaging',
    tagline: 'Boxes and cartons that make your product stand out on the shelf.',
    taglineTl: 'Boxes at cartons na magpapaangat sa product mo sa shelf.',
    description: 'Custom-printed boxes, cartons, and inserts that turn a product into a brand.',
    descriptionTl: 'Custom-printed na boxes, cartons at inserts na gagawing brand ang product mo.',
    icon: Box,
    image:
      'https://images.pexels.com/photos/9594420/pexels-photo-9594420.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'product-box', name: 'Product Boxes', description: 'Custom-folded boxes tailored to your product', descriptionTl: 'Custom-folded na boxes na sukat sa product mo', icon: Package, packagingOptions: ['art-card', 'corrugated', 'kraft'] },
      { id: 'product-insert', name: 'Box Inserts', description: 'Protective inserts that hold items in place', descriptionTl: 'Inserts na pumoprotekta at humahawak sa items', icon: Box, packagingOptions: ['corrugated', 'art-card'] },
      { id: 'product-sleeve', name: 'Box Sleeves', description: 'Printed sleeves that slide over plain boxes', descriptionTl: 'Printed sleeves na isinusuot sa plain na boxes', icon: Sticker, packagingOptions: ['art-card', 'kraft'] },
      { id: 'product-mailer', name: 'Mailer Boxes', description: 'E-commerce-ready shipping boxes with style', descriptionTl: 'Stylish na shipping boxes, ready pang-e-commerce', icon: Package, packagingOptions: ['corrugated', 'kraft'] },
    ],
  },
  {
    id: 'food',
    name: 'Food Packaging',
    tagline: 'Safe, food-grade packaging for takeout and ready-to-eat.',
    taglineTl: 'Ligtas at food-grade na packaging para sa takeout at ready-to-eat.',
    description: 'Food-safe containers, trays, and wraps that keep food fresh and look great.',
    descriptionTl: 'Food-safe na containers, trays at wraps — fresh ang pagkain, maganda pa tingnan.',
    icon: CupSoda,
    image:
      'https://images.pexels.com/photos/15807279/pexels-photo-15807279.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'food-box', name: 'Takeout Boxes', description: 'Folding food boxes for meals and snacks', descriptionTl: 'Folding food boxes para sa meals at snacks', icon: Package, packagingOptions: ['kraft', 'art-card'] },
      { id: 'food-tray', name: 'Food Trays', description: 'Trays for pastries, burgers, and finger food', descriptionTl: 'Trays para sa pastries, burgers at finger food', icon: ShoppingBasket, packagingOptions: ['kraft'] },
      { id: 'food-wrap', name: 'Food Wraps & Bags', description: 'Grease-proof wraps and paper bags', descriptionTl: 'Grease-proof na wraps at paper bags', icon: ShoppingBag, packagingOptions: ['kraft'] },
      { id: 'food-cup', name: 'Food Cups & Tubs', description: 'Cups for soups, salads, and desserts', descriptionTl: 'Cups para sa soup, salad at dessert', icon: CupSoda, packagingOptions: ['kraft', 'art-card'] },
    ],
  },
  {
    id: 'coffee',
    name: 'Coffee Shop',
    tagline: 'Cups, sleeves, pastry boxes, menus, labels, bags, and signage.',
    taglineTl: 'Cups, sleeves, pastry boxes, menus, labels, bags at signage.',
    description: 'Everything a coffee shop needs to look cohesive and professional.',
    descriptionTl: 'Lahat ng kailangan ng coffee shop para mukhang buo at professional.',
    icon: Coffee,
    image:
      'https://images.pexels.com/photos/13789905/pexels-photo-13789905.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'coffee-cup', name: 'Cup Sleeves', description: 'Branded cup sleeves that protect hands', descriptionTl: 'Branded cup sleeves na pamprotekta sa kamay', icon: Coffee, packagingOptions: ['kraft', 'art-card'] },
      { id: 'coffee-pastry', name: 'Pastry Boxes', description: 'Windowed boxes for pastries and cakes', descriptionTl: 'May window na boxes para sa pastries at cakes', icon: Croissant, packagingOptions: ['kraft', 'art-card'] },
      { id: 'coffee-bag', name: 'Takeaway Bags', description: 'Paper bags with your logo and message', descriptionTl: 'Paper bags na may logo at message mo', icon: ShoppingBag, packagingOptions: ['kraft'] },
      { id: 'coffee-label', name: 'Product Labels', description: 'Labels for cups, bottles, and packaging', descriptionTl: 'Labels para sa cups, bottles at packaging', icon: Tag, packagingOptions: ['sticker-paper', 'sticker-vinyl'] },
      { id: 'coffee-menu', name: 'Menus & Signage', description: 'Printed menus, table tents, and decals', descriptionTl: 'Printed menus, table tents at decals', icon: FileText, packagingOptions: ['art-card', 'sticker-vinyl'] },
      { id: 'coffee-loyalty', name: 'Loyalty Cards', description: 'Punch cards that keep customers coming back', descriptionTl: 'Punch cards na nagpapabalik sa customers', icon: Stamp, packagingOptions: ['art-card', 'textured'] },
    ],
  },
  {
    id: 'bakery',
    name: 'Bakery or Cake Business',
    nameTl: 'Bakery o Cake Business',
    tagline: 'Cake boxes, pastry trays, labels, bags, and gift packaging.',
    taglineTl: 'Cake boxes, pastry trays, labels, bags at gift packaging.',
    description: 'Beautiful packaging that protects your baked goods and showcases your craft.',
    descriptionTl: 'Magandang packaging na pumoprotekta sa baked goods mo at nagpapakita ng galing mo.',
    icon: CakeSlice,
    image:
      'https://images.pexels.com/photos/15063294/pexels-photo-15063294.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'bakery-cake-box', name: 'Cake Boxes', description: 'Windowed cake boxes in any size', descriptionTl: 'May window na cake boxes, kahit anong size', icon: CakeSlice, packagingOptions: ['kraft', 'art-card'] },
      { id: 'bakery-pastry', name: 'Pastry Trays', description: 'Trays and boxes for individual pastries', descriptionTl: 'Trays at boxes para sa bawat pastry', icon: Cookie, packagingOptions: ['kraft', 'art-card'] },
      { id: 'bakery-label', name: 'Bakery Labels', description: 'Ingredient labels, allergy tags, and seals', descriptionTl: 'Ingredient labels, allergy tags at seals', icon: Tag, packagingOptions: ['sticker-paper'] },
      { id: 'bakery-bag', name: 'Bakery Bags', description: 'Windowed paper bags for bread and treats', descriptionTl: 'May window na paper bags para sa tinapay at treats', icon: ShoppingBag, packagingOptions: ['kraft'] },
      { id: 'bakery-gift', name: 'Gift Packaging', description: 'Ribbon-ready gift boxes for special orders', descriptionTl: 'Gift boxes na ready lagyan ng ribbon, para sa special orders', icon: Gift, packagingOptions: ['art-card', 'textured'] },
    ],
  },
  {
    id: 'beauty',
    name: 'Beauty and Skincare',
    nameTl: 'Beauty at Skincare',
    tagline: 'Premium boxes, labels, and sleeves for cosmetics and skincare.',
    taglineTl: 'Premium na boxes, labels at sleeves para sa cosmetics at skincare.',
    description: 'Luxury-level packaging that makes beauty products feel worth it.',
    descriptionTl: 'Pang-luxury na packaging na nagpaparamdam na sulit ang beauty products mo.',
    icon: Sparkles,
    image:
      'https://images.pexels.com/photos/4841343/pexels-photo-4841343.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'beauty-box', name: 'Product Boxes', description: 'Folding cartons for bottles, jars, and tubes', descriptionTl: 'Folding cartons para sa bottles, jars at tubes', icon: Package, packagingOptions: ['art-card', 'textured'] },
      { id: 'beauty-label', name: 'Product Labels', description: 'Waterproof labels for bottles and tubes', descriptionTl: 'Waterproof na labels para sa bottles at tubes', icon: Tag, packagingOptions: ['sticker-vinyl', 'sticker-paper'] },
      { id: 'beauty-sleeve', name: 'Box Sleeves', description: 'Printed sleeves for a premium unboxing feel', descriptionTl: 'Printed sleeves para premium ang unboxing', icon: Sticker, packagingOptions: ['art-card', 'textured'] },
      { id: 'beauty-insert', name: 'Box Inserts', description: 'Custom inserts that hold products securely', descriptionTl: 'Custom inserts na humahawak nang maayos sa products', icon: Box, packagingOptions: ['art-card'] },
      { id: 'beauty-seal', name: 'Tamper Seals', description: 'Security seals that build trust', descriptionTl: 'Security seals na nagbibigay ng tiwala', icon: Stamp, packagingOptions: ['sticker-paper'] },
    ],
  },
  {
    id: 'retail',
    name: 'Retail',
    tagline: 'Shopping bags, hang tags, signage, and shelf-ready packaging.',
    taglineTl: 'Shopping bags, hang tags, signage at shelf-ready packaging.',
    description: 'Retail packaging and materials that pull customers in and build brand recall.',
    descriptionTl: 'Retail packaging at materials na humahatak ng customers at nagpapatatak ng brand mo.',
    icon: ShoppingBag,
    image:
      'https://images.pexels.com/photos/7319110/pexels-photo-7319110.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'retail-bag', name: 'Shopping Bags', description: 'Custom paper bags with rope or flat handles', descriptionTl: 'Custom paper bags na may rope o flat handles', icon: ShoppingBag, packagingOptions: ['kraft', 'art-card'] },
      { id: 'retail-tag', name: 'Hang Tags', description: 'Product hang tags with string and barcode', descriptionTl: 'Hang tags na may string at barcode', icon: Tag, packagingOptions: ['art-card', 'textured'] },
      { id: 'retail-signage', name: 'Shelf & Window Signage', description: 'Point-of-sale signs and window decals', descriptionTl: 'Point-of-sale signs at window decals', icon: Store, packagingOptions: ['art-card', 'sticker-vinyl'] },
      { id: 'retail-display', name: 'Shelf-Ready Packaging', description: 'Display-ready boxes for retail shelves', descriptionTl: 'Display-ready na boxes para sa retail shelves', icon: Package, packagingOptions: ['corrugated', 'art-card'] },
    ],
  },
  {
    id: 'marketing',
    name: 'Marketing Materials',
    tagline: 'Flyers, brochures, posters, and standees that get attention.',
    taglineTl: 'Flyers, brochures, posters at standees na agaw-pansin.',
    description: 'High-impact printed marketing that moves people to act.',
    descriptionTl: 'Printed marketing na malakas ang dating at nagpapakilos sa tao.',
    icon: Megaphone,
    image:
      'https://images.pexels.com/photos/860227/pexels-photo-860227.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'marketing-flyer', name: 'Flyers & Leaflets', description: 'Single-page promotions in any size', descriptionTl: 'Single-page na promo, kahit anong size', icon: FileText, packagingOptions: ['art-card'] },
      { id: 'marketing-brochure', name: 'Brochures', description: 'Folded multi-panel brochures', descriptionTl: 'Tinuping multi-panel brochures', icon: Newspaper, packagingOptions: ['art-card', 'textured'] },
      { id: 'marketing-poster', name: 'Posters', description: 'Large-format posters for walls and windows', descriptionTl: 'Large-format posters para sa pader at bintana', icon: Megaphone, packagingOptions: ['art-card'] },
      { id: 'marketing-standee', name: 'Standees & Banners', description: 'Floor standees and pull-up banners', descriptionTl: 'Floor standees at pull-up banners', icon: Store, packagingOptions: ['art-card'] },
    ],
  },
  {
    id: 'labels',
    name: 'Labels and Stickers',
    nameTl: 'Labels at Stickers',
    tagline: 'Die-cut stickers, roll labels, and product labels in any shape.',
    taglineTl: 'Die-cut stickers, roll labels at product labels, kahit anong shape.',
    description: 'Custom-cut stickers and labels for products, packaging, and promotions.',
    descriptionTl: 'Custom-cut na stickers at labels para sa products, packaging at promo.',
    icon: Sticker,
    image:
      'https://images.pexels.com/photos/38581652/pexels-photo-38581652.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'labels-roll', name: 'Roll Labels', description: 'High-volume labels on a roll for machine application', descriptionTl: 'Maramihang labels na naka-roll, pang-machine application', icon: Tag, packagingOptions: ['sticker-paper', 'sticker-vinyl'] },
      { id: 'labels-diecut', name: 'Die-Cut Stickers', description: 'Custom-shaped stickers in any design', descriptionTl: 'Custom-shaped na stickers, kahit anong design', icon: Sticker, packagingOptions: ['sticker-paper', 'sticker-vinyl'] },
      { id: 'labels-sheet', name: 'Sheet Stickers', description: 'Multiple stickers on a single sheet', descriptionTl: 'Maraming stickers sa iisang sheet', icon: Sticker, packagingOptions: ['sticker-paper'] },
      { id: 'labels-seal', name: 'Seal Stickers', description: 'Circular seals for packaging and envelopes', descriptionTl: 'Bilog na seals para sa packaging at envelopes', icon: Stamp, packagingOptions: ['sticker-paper'] },
    ],
  },
  {
    id: 'corporate',
    name: 'Corporate and Events',
    nameTl: 'Corporate at Events',
    tagline: 'Business cards, invitations, event kits, and conference materials.',
    taglineTl: 'Business cards, invitations, event kits at conference materials.',
    description: 'Polished printed materials for companies, conferences, and special events.',
    descriptionTl: 'Pulidong printed materials para sa companies, conferences at special events.',
    icon: Building2,
    image:
      'https://images.pexels.com/photos/35138560/pexels-photo-35138560.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    recommendations: [
      { id: 'corporate-cards', name: 'Business Cards', description: 'Premium cards with finishing options', descriptionTl: 'Premium cards na may finishing options', icon: FileText, packagingOptions: ['art-card', 'textured'] },
      { id: 'corporate-invite', name: 'Invitations', description: 'Event and wedding invitations with envelopes', descriptionTl: 'Event at wedding invitations na may envelopes', icon: Gift, packagingOptions: ['textured', 'art-card'] },
      { id: 'corporate-kit', name: 'Event Kits', description: 'Folders, ID cards, and attendee materials', descriptionTl: 'Folders, ID cards at materials para sa attendees', icon: Calendar, packagingOptions: ['art-card'] },
      { id: 'corporate-booth', name: 'Booth & Signage', description: 'Trade show backdrops and booth materials', descriptionTl: 'Trade show backdrops at booth materials', icon: Store, packagingOptions: ['art-card', 'sticker-vinyl'] },
    ],
  },
  {
    id: 'sample',
    name: 'Bring Your Own Sample',
    nameTl: 'Dalhin ang Sample Mo',
    tagline: 'Have a sample or reference? We will reverse-engineer and improve it.',
    taglineTl: 'May sample o reference ka? Aaralin namin at gagawing mas maganda.',
    description: 'Show us something you already have, and we will match or upgrade it.',
    descriptionTl: 'Ipakita mo ang meron ka na, at gagayahin o i-a-upgrade namin.',
    icon: ScanLine,
    image:
      'https://images.pexels.com/photos/9594430/pexels-photo-9594430.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    isSpecial: true,
    specialFlow: 'sample',
    recommendations: [],
  },
  {
    id: 'expert',
    name: 'I Already Know What I Need',
    nameTl: 'Alam Ko Na ang Kailangan Ko',
    tagline: 'Skip the guidance and go straight to a precise request.',
    taglineTl: 'Laktawan ang guide at dumiretso sa eksaktong request.',
    description: 'For experienced buyers who know their specs — tell us the details.',
    descriptionTl: 'Para sa may experience na at alam ang specs — sabihin mo lang ang details.',
    icon: ListChecks,
    image:
      'https://images.pexels.com/photos/9878733/pexels-photo-9878733.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    isSpecial: true,
    specialFlow: 'expert',
    recommendations: [],
  },
];

export const INSPIRATION_ITEMS: {
  title: string;
  titleTl?: string;
  /** Stored/compared: filter key and category lookup in LandingPage — display `categoryTl`. */
  category: string;
  categoryTl?: string;
  location: string;
  locationTl?: string;
  image: string;
  span?: 'tall' | 'wide' | 'normal';
  /** Product nouns that stay English in Taglish; `itemsTl` is set only where wording differs. */
  items: string[];
  itemsTl?: string[];
  result: string;
  resultTl?: string;
}[] = [
  {
    title: 'Café Brand Transformation',
    titleTl: 'Brand Makeover ng Isang Café',
    category: 'Coffee Shop',
    location: 'Independent café, Batangas',
    locationTl: 'Independent café sa Batangas',
    image: 'https://images.pexels.com/photos/34010581/pexels-photo-34010581.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    span: 'tall',
    items: ['Cup sleeves', 'Pastry boxes', 'Window decals'],
    result: 'Customers started recognizing the brand from across the street.',
    resultTl: 'Kilala na ng customers ang brand kahit mula sa kabilang kalye.',
  },
  {
    title: 'Skincare Launch Kit',
    category: 'Beauty and Skincare',
    categoryTl: 'Beauty at Skincare',
    location: 'Online beauty brand, Makati',
    locationTl: 'Online beauty brand sa Makati',
    image: 'https://images.pexels.com/photos/8015461/pexels-photo-8015461.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    span: 'wide',
    items: ['Folding cartons', 'Waterproof labels', 'Box sleeves'],
    result: 'Unboxing photos went viral — first sellout in 3 weeks.',
    resultTl: 'Nag-viral ang unboxing photos — sold out agad sa loob ng 3 linggo.',
  },
  {
    title: 'Bakery Window Boxes',
    category: 'Bakery',
    location: 'Home bakery, Pasig',
    locationTl: 'Home bakery sa Pasig',
    image: 'https://images.pexels.com/photos/32422492/pexels-photo-32422492.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    span: 'normal',
    items: ['Cake boxes', 'Ingredient labels', 'Gift bags'],
    result: 'Wholesale orders tripled after the rebrand.',
    resultTl: 'Naging triple ang wholesale orders pagkatapos ng rebrand.',
  },
  {
    title: 'Retail Bag Redesign',
    category: 'Retail',
    location: 'Boutique, Cebu City',
    locationTl: 'Boutique sa Cebu City',
    image: 'https://images.pexels.com/photos/7987587/pexels-photo-7987587.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    span: 'normal',
    items: ['Shopping bags', 'Hang tags', 'Shelf signage'],
    result: 'Bags became walking ads — foot traffic up 40%.',
    resultTl: 'Naging walking ads ang bags — tumaas nang 40% ang foot traffic.',
  },
  {
    title: 'Premium Product Launch',
    category: 'Product Packaging',
    location: 'Startup, Taguig',
    locationTl: 'Startup sa Taguig',
    image: 'https://images.pexels.com/photos/31651848/pexels-photo-31651848.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    span: 'wide',
    items: ['Rigid boxes', 'Magnetic closures', 'Foil stamps'],
    result: 'Investors said the packaging sold the product before the pitch.',
    resultTl: 'Sabi ng investors, benta na ang product dahil sa packaging, bago pa ang pitch.',
  },
  {
    title: 'Craft Label System',
    category: 'Labels and Stickers',
    categoryTl: 'Labels at Stickers',
    location: 'Hot sauce maker, Davao',
    locationTl: 'Gumagawa ng hot sauce sa Davao',
    image: 'https://images.pexels.com/photos/7563593/pexels-photo-7563593.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    span: 'normal',
    items: ['Roll labels', 'Tamper seals', 'Batch stickers'],
    result: 'Shelf presence doubled — picked up by two supermarket chains.',
    resultTl: 'Doble ang shelf presence — kinuha ng dalawang supermarket chain.',
  },
];

/**
 * Design specialties a designer can be matched on.
 *
 * Mirrors the design_specialties table, the same way CATEGORIES mirrors
 * print_categories — the database stays the source of truth for matching, this
 * is the copy the signup form renders without a round trip. Keep the ids in
 * step with 20260810000200_designer_marketplace_schema.sql.
 *
 * Deliberately narrow: print-adjacent design that feeds a print job, not
 * general freelance design. Adding a category here that does not end in
 * something printed is a change of product, not a change of copy.
 */
export const DESIGN_SPECIALTIES: { id: string; name: string; nameTl?: string; tagline: string; taglineTl?: string }[] = [
  { id: 'logo', name: 'Logo Design', tagline: 'A mark and wordmark your printed materials can build around.', taglineTl: 'Mark at wordmark na magiging basehan ng lahat ng printed materials mo.' },
  { id: 'label', name: 'Label Design', tagline: 'Product and packaging labels, sized and bled for print.', taglineTl: 'Product at packaging labels, tama ang size at bleed para sa print.' },
  { id: 'packaging', name: 'Packaging & Box', tagline: 'Dieline-aware box, carton, and pouch design.', taglineTl: 'Design ng box, carton at pouch na sakto sa dieline.' },
  { id: 'product-graphics', name: 'Product Graphics', tagline: 'Print-ready graphics for an existing product line.', taglineTl: 'Print-ready na graphics para sa existing na product line.' },
];

/**
 * What a customer can ask to have designed, in their words.
 *
 * DESIGN_SPECIALTIES above is the designer's side: the four disciplines a
 * designer says they practise, and what a request is matched on. Customers
 * were shown that same list and asked to pick a "specialty" — a question about
 * the designer, not about their own job, which is why "Product Graphics" meant
 * nothing to someone who just wanted a menu.
 *
 * Each need here maps to the specialty that does that work, so matching is
 * unchanged. Several needs share one specialty on purpose: a menu and a flyer
 * are both product graphics to a designer, but not to the café owner.
 */
export const DESIGN_NEEDS: {
  id: string;
  /** Stored: written into request notes/titles and designer bios, parsed back by name. Display `nameTl`. */
  name: string;
  nameTl?: string;
  /** Stored: used to build request titles. Display `shortTl`. */
  short: string;
  shortTl?: string;
  tagline: string;
  taglineTl?: string;
  specialty: string;
  example: string;
  exampleTl?: string;
}[] = [
  { id: 'logo', name: 'Logo & brand mark', nameTl: 'Logo at brand mark', short: 'Logo', tagline: 'A logo or wordmark to build everything else on.', taglineTl: 'Logo o wordmark na basehan ng lahat ng iba pa.', specialty: 'logo', example: 'Logo for a new coffee shop', exampleTl: 'Logo para sa bagong coffee shop' },
  { id: 'labels', name: 'Labels & stickers', nameTl: 'Labels at stickers', short: 'Labels', tagline: 'Jar, bottle and product labels, or a sticker sheet.', taglineTl: 'Labels para sa jar, bottle at product, o sticker sheet.', specialty: 'label', example: 'Labels for three sauce flavours', exampleTl: 'Labels para sa tatlong flavor ng sauce' },
  { id: 'box', name: 'Box & packaging', nameTl: 'Box at packaging', short: 'Box', tagline: 'A box, carton or sleeve on the printer’s dieline.', taglineTl: 'Box, carton o sleeve na nakabase sa dieline ng printer.', specialty: 'packaging', example: 'Mailer box for a skincare set', exampleTl: 'Mailer box para sa skincare set' },
  { id: 'bags', name: 'Bags, pouches & wraps', nameTl: 'Bags, pouches at wraps', short: 'Bags', tagline: 'Paper bags, stand-up pouches, wrappers.', specialty: 'packaging', example: 'Stand-up pouch for coffee beans', exampleTl: 'Stand-up pouch para sa coffee beans' },
  { id: 'mockup', name: 'Packaging mockup', short: 'Mockup', tagline: 'A realistic preview before anything is printed.', taglineTl: 'Makatotohanang preview bago mag-print.', specialty: 'packaging', example: 'Mockup of our new gift box', exampleTl: 'Mockup ng bago naming gift box' },
  { id: 'flyers', name: 'Flyers & posters', nameTl: 'Flyers at posters', short: 'Flyers', tagline: 'Handouts, posters, table tents.', specialty: 'product-graphics', example: 'A3 poster for our opening week', exampleTl: 'A3 poster para sa opening week namin' },
  { id: 'signage', name: 'Tarpaulin & signage', nameTl: 'Tarpaulin at signage', short: 'Signage', tagline: 'Banners, standees, storefront signs.', specialty: 'product-graphics', example: 'Tarpaulin for a weekend bazaar', exampleTl: 'Tarpaulin para sa weekend bazaar' },
  { id: 'menu', name: 'Menu & price list', nameTl: 'Menu at price list', short: 'Menu', tagline: 'A printed menu, price list or counter card.', taglineTl: 'Printed na menu, price list o counter card.', specialty: 'product-graphics', example: 'Two-page menu for a café', exampleTl: 'Two-page menu para sa café' },
  { id: 'cards', name: 'Business cards & stationery', nameTl: 'Business cards at stationery', short: 'Stationery', tagline: 'Cards, letterhead, thank-you notes.', specialty: 'product-graphics', example: 'Business cards for two partners', exampleTl: 'Business cards para sa dalawang partner' },
  { id: 'invites', name: 'Invitations & event prints', nameTl: 'Invitations at event prints', short: 'Invitations', tagline: 'Wedding, debut and party invitations, programs, place cards.', taglineTl: 'Invitations sa kasal, debut at party, programs, place cards.', specialty: 'product-graphics', example: 'Invitation suite for a debut', exampleTl: 'Invitation suite para sa debut' },
  { id: 'brochure', name: 'Brochure or catalog', nameTl: 'Brochure o catalog', short: 'Brochure', tagline: 'A folded leaflet or a product catalog.', taglineTl: 'Tinuping leaflet o product catalog.', specialty: 'product-graphics', example: 'Tri-fold brochure for our services', exampleTl: 'Tri-fold brochure para sa services namin' },
  { id: 'book', name: 'Book, magazine & yearbook layout', nameTl: 'Layout ng book, magazine at yearbook', short: 'Layout', tagline: 'Pages set for print: covers, spreads, yearbooks.', taglineTl: 'Pages na ready i-print: covers, spreads, yearbooks.', specialty: 'product-graphics', example: 'Layout for a 40-page souvenir program', exampleTl: 'Layout para sa 40-page na souvenir program' },
  { id: 'apparel', name: 'T-shirt & merch print', nameTl: 'T-shirt at merch print', short: 'Merch', tagline: 'Shirt fronts, tote bags, caps, mugs.', specialty: 'product-graphics', example: 'Shirt design for a company fun run', exampleTl: 'Shirt design para sa company fun run' },
  { id: 'ids', name: 'IDs, lanyards & certificates', nameTl: 'IDs, lanyards at certificates', short: 'IDs', tagline: 'Company IDs, event badges, awards.', specialty: 'product-graphics', example: 'Employee ID and lanyard set', exampleTl: 'Employee ID at lanyard set' },
  { id: 'artwork', name: 'Artwork for a product', nameTl: 'Artwork para sa product', short: 'Product artwork', tagline: 'New graphics for something you already sell.', taglineTl: 'Bagong graphics para sa binebenta mo na.', specialty: 'product-graphics', example: 'Holiday edition of our tea tin', exampleTl: 'Holiday edition ng tea tin namin' },
  { id: 'other', name: 'Something else', nameTl: 'Iba pa', short: 'Design', tagline: 'Describe it below — we’ll route it right.', taglineTl: 'Ilarawan mo sa ibaba — ipapadala namin sa tamang designer.', specialty: 'product-graphics', example: 'Describe what you need', exampleTl: 'Ilarawan ang kailangan mo' },
];

/**
 * How a catalog item's size is expressed.
 *
 * Printers quote three-dimensional and flat work differently, so a single
 * free-text "size" box makes customers guess at a format and leaves partners
 * reading "5x" with no idea what was meant. Each shape maps to a labelled set
 * of inputs in the project builder.
 *
 *   box  — folded cartons, trays, tubs: Length x Width x Height
 *   bag  — bags, wraps, pouches: Width x Height x Gusset (the trade's own
 *          convention; a bag has no meaningful "length")
 *   flat — anything printed on a single plane: Width x Height
 *
 * Items deliberately absent (event kits, booth builds) are genuinely bespoke
 * and keep the free-text field rather than being forced into a shape that
 * would misdescribe them.
 */
export type DimensionShape = 'box' | 'bag' | 'flat';

const DIMENSION_SHAPES: Record<string, DimensionShape> = {
  // Three-dimensional: cartons, trays, tubs, and the sleeves that wrap them
  // (a sleeve is specified by the box or cup it has to fit).
  'product-box': 'box',
  'product-insert': 'box',
  'product-mailer': 'box',
  'product-sleeve': 'box',
  'food-box': 'box',
  'food-tray': 'box',
  'food-cup': 'box',
  'coffee-cup': 'box',
  'coffee-pastry': 'box',
  'bakery-cake-box': 'box',
  'bakery-pastry': 'box',
  'beauty-box': 'box',
  'beauty-insert': 'box',
  'beauty-sleeve': 'box',
  'retail-display': 'box',

  // Bags, wraps and pouches.
  'food-wrap': 'bag',
  'coffee-bag': 'bag',
  'bakery-bag': 'bag',
  'retail-bag': 'bag',

  // Flat printed work: labels, stickers, signage, marketing collateral.
  'coffee-label': 'flat',
  'coffee-menu': 'flat',
  'coffee-loyalty': 'flat',
  'bakery-label': 'flat',
  'beauty-label': 'flat',
  'beauty-seal': 'flat',
  'retail-tag': 'flat',
  'retail-signage': 'flat',
  'marketing-flyer': 'flat',
  'marketing-brochure': 'flat',
  'marketing-poster': 'flat',
  'marketing-standee': 'flat',
  'labels-roll': 'flat',
  'labels-diecut': 'flat',
  'labels-sheet': 'flat',
  'labels-seal': 'flat',
  'corporate-cards': 'flat',
  'corporate-invite': 'flat',
};

/** Axis labels per shape, in the order they are entered and stored. */
export const DIMENSION_AXES: Record<DimensionShape, string[]> = {
  box: ['Length', 'Width', 'Height'],
  bag: ['Width', 'Height', 'Gusset'],
  flat: ['Width', 'Height'],
};

/**
 * Taglish display labels for DIMENSION_AXES. The English labels stay as they are: their initials
 * are written into the stored size string (src/lib/dimensions.ts composeDimensions).
 * Use `tlLabel(DIMENSION_AXIS_TL, axis, voice)`.
 */
export const DIMENSION_AXIS_TL: Record<string, string> = {
  Length: 'Haba',
  Width: 'Lapad',
  Height: 'Taas',
  Gusset: 'Gusset',
};

export const DIMENSION_UNITS = ['in', 'cm', 'mm'] as const;
export type DimensionUnit = (typeof DIMENSION_UNITS)[number];

/** Returns null for bespoke items, which keep the free-text size field. */
export function dimensionShapeFor(itemId: string | null | undefined): DimensionShape | null {
  if (!itemId) return null;
  return DIMENSION_SHAPES[itemId] ?? null;
}

export const PROVIDER_CAPABILITIES = [
  'Offset Printing',
  'Digital Printing',
  'Large Format',
  'Folding Cartons',
  'Corrugated Boxes',
  'Labels & Stickers',
  'Flexible Packaging',
  'Specialty Finishing',
  'Screen Printing',
  'Book Printing',
];

/**
 * Taglish display labels for PROVIDER_CAPABILITIES. The English strings are what partners' stored
 * `services` hold, so they are never translated in data; most are trade terms that stay English.
 * Use `tlLabel(PROVIDER_CAPABILITY_TL, capability, voice)`.
 */
export const PROVIDER_CAPABILITY_TL: Record<string, string> = {
  'Labels & Stickers': 'Labels at Stickers',
};

/**
 * Taglish display labels for INSPIRATION_ITEMS `category` values and the landing page's story
 * filter tabs (which also include 'All'). The English values stay: they are the filter keys.
 * Use `tlLabel(INSPIRATION_CATEGORY_TL, value, voice)`.
 */
export const INSPIRATION_CATEGORY_TL: Record<string, string> = {
  All: 'Lahat',
  'Beauty and Skincare': 'Beauty at Skincare',
  'Labels and Stickers': 'Labels at Stickers',
};

import type { Post, PostMeta } from './types';

export interface Category {
  name: string;
  scope: string;
  color: string;
  /** Suggested duration to test, in seconds (from the brief). */
  target: [number, number];
  targetLabel: string;
  keywords: string[];
  /** Phrases that are a strong signal on their own (worth 3 keywords). */
  strong: string[];
  /** Ready-made replication idea for this kind of content. */
  idea: { hook: string; adapt: string };
}

// Order matters: when keyword scores tie, the earlier category wins.
export const CATEGORIES: Category[] = [
  {
    name: 'Promotions', scope: 'Discounts, sales, giveaways and special offers.', color: '#EA088D',
    target: [5, 12], targetLabel: '5–12 sec',
    keywords: ['giveaway', 'give away', 'free ', 'discount', '% off', 'bogo', 'promo', 'deal', 'tickets', 'win ', 'enter to', 'coupon', 'competition', 'contest', 'sale '],
    strong: ['giveaway', 'free tickets', 'score a free', 'special offer'],
    idea: { hook: 'Lead with the offer in the first second ("FREE…", "2 for…"), then the cup.', adapt: 'Keep one clear offer, a deadline and where to claim it on screen.' },
  },
  {
    name: 'Party Packages', scope: 'Cart Experience+, private parties and booking opportunities.', color: '#624DA2',
    target: [10, 25], targetLabel: '10–25 sec',
    keywords: ['party', 'parties', 'cart', 'booking', 'book us', 'book your', 'private', 'catering', 'roll-up', 'roll up', 'wedding', 'guest list', 'celebration', 'corporate'],
    strong: ['cart experience', 'mobile cart', 'bring the party', 'guest list', 'party package'],
    idea: { hook: 'Open on guests reacting to the cart, then show the setup.', adapt: 'Film a real party from setup to first cup, ending with how to book.' },
  },
  {
    name: 'Merchandise', scope: 'Apparel, merchandise launches and availability.', color: '#61BB46',
    target: [5, 15], targetLabel: '5–15 sec',
    keywords: ['merch', 'shirt', 'tee ', 'apparel', 'hoodie', ' hat ', 'tote', 'sweatshirt'],
    strong: ['merch drop', 'merch'],
    idea: { hook: 'Open on someone wearing it out in the city.', adapt: 'Quick try-on cuts with the price and where to buy.' },
  },
  {
    name: 'HuckABucks-at-Home', scope: 'Online orders, 64 oz bags, recipes and tutorials.', color: '#33C1CA',
    target: [15, 30], targetLabel: '15–30 sec',
    keywords: ['at-home', 'at home', 'order online', '64 oz', '64oz', 'pouch', 'ready-to-pour', 'ready to pour', 'recipe', 'tutorial', 'shipping', 'how to', 'ninja', 'blender', 'margarita'],
    strong: ['huckabucks at-home', 'ready-to-pour', '64 oz'],
    idea: { hook: 'Show the pour from bag to cup in the first two seconds.', adapt: 'Make a short how-to: pour, freeze, serve, with the order link as the close.' },
  },
  {
    name: 'Festivals', scope: 'Festival announcements, menus, countdowns and recaps.', color: '#F5A400',
    target: [10, 25], targetLabel: '10–25 sec',
    keywords: ['festival', 'fest ', 'fest!', 'fest.', 'fcf', 'jazz fest', 'essence', 'lakefront', 'lineup', 'race day'],
    strong: [' festival', 'fried chicken fest'],
    idea: { hook: 'Open on the line or the crowd, then the cup being handed over.', adapt: 'Countdown before the festival, booth location on the day, recap after.' },
  },
  {
    name: 'Events', scope: 'Community appearances, school events and other gatherings.', color: '#8E6CC8',
    target: [15, 30], targetLabel: '15–30 sec',
    keywords: ['event', 'school', 'university', 'college', 'xula', 'homecoming', 'alumni', 'community', 'join us', 'come see us', 'graduat', 'game day', 'tailgate', 'campus', 'students', 'academy', 'decision day', 'picnic', 'exhibit'],
    strong: ['alumni', 'decision day', 'on campus'],
    idea: { hook: 'Open on the crowd or the school colors, then Jessie serving.', adapt: 'Tag the host and attendees, and post the same day while it is fresh.' },
  },
  {
    name: 'Retail Locations and Restocks', scope: 'Store announcements, restocks, retail spotlights and store locator.', color: '#1FA3AE',
    target: [10, 20], targetLabel: '10–20 sec',
    keywords: ['restock', 'location', 'store', 'stores', 'now available', 'available at', 'find us', 'aisle', 'freezer', 'grocery', 'supermarket', 'market', 'seafood', 'gas station', 'smoke shop', 'locator', 'nearest', 'stock up', 'hidden gem', 'spots', 'blvd', 'hwy', ' ave', ', la 7'],
    strong: ['location alert', 'location drop', 'new location', 'hidden gem', 'in stores', 'end cap', 'locator'],
    idea: { hook: 'Open with the product, reveal the storefront, then the exact freezer.', adapt: 'Make it a recurring store series: product, storefront, freezer and aisle, address call to action.' },
  },
  {
    name: 'Culture in a Cup', scope: 'Interviews, childhood memories and cultural storytelling.', color: '#C2187A',
    target: [15, 90], targetLabel: '15–30 sec highlights; 45–90 sec full interviews',
    keywords: ['culture', 'memories', 'memory', 'childhood', 'grandma', 'grandmother', 'story', 'stories', 'interview', 'tradition', 'growing up', 'remember', 'nostalg', 'frozen cup lady', 'first-time', 'first huckabuck', 'conversation'],
    strong: ['culture in a cup', 'frozen cup lad', 'remembers'],
    idea: { hook: 'Open with a strong quote or memory before showing the cup.', adapt: 'Cut a 15–30s highlight from the best line and link the full interview.' },
  },
  {
    name: 'Products and Flavors', scope: 'Product photography, flavor announcements, taste tests.', color: '#E66BB0',
    target: [5, 15], targetLabel: '5–15 sec',
    keywords: ['flavor', 'flavour', 'taste', 'new drop', 'strawberry', 'raspberry', 'caramel', 'pineapple', 'cherry', 'mango', 'lemonade', 'colada', 'collection', 'debate', 'vote', 'voting', 'poll', 'madness', 'peach', 'watermelon', 'king cake'],
    strong: ['new flavor', 'flavor drop', 'huckabuck madness', 'drop your flavor'],
    idea: { hook: 'Close-up of the flavor in the first second, then a first-sip reaction.', adapt: 'Run a taste test with locals guessing the flavor.' },
  },
  {
    name: 'Brand Awareness', scope: 'Jessie, milestones, appreciation, trends and general brand messaging.', color: '#7844A5',
    target: [5, 20], targetLabel: '5–20 sec',
    keywords: ['thank you', 'thanks', 'grateful', 'milestone', 'anniversary', 'appreciat', 'blessed', 'blessing', 'trend', 'birthday', 'mother', 'father', 'honor', 'election', 'pov', 'opinions'],
    strong: ['happy birthday', "mother's day", 'mothers day', 'fathers day'],
    idea: { hook: 'Open on Jessie talking straight to camera.', adapt: 'Short behind-the-scenes or thank-you clips that put a face to the brand.' },
  },
];

export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);
export const categoryByName = new Map(CATEGORIES.map((c) => [c.name, c]));

/** Suggest a category from caption keywords. Falls back to Brand Awareness. */
export function suggestCategory(title: string): string {
  const t = ` ${title.toLowerCase().replace(/[’']/g, '')} `;
  let best = { name: 'Brand Awareness', score: 0 };
  for (const c of CATEGORIES) {
    const score = c.keywords.reduce((s, k) => s + (t.includes(k) ? 1 : 0), 0)
      + c.strong.reduce((s, k) => s + (t.includes(k) ? 3 : 0), 0);
    if (score > best.score) best = { name: c.name, score };
  }
  return best.name;
}

export type MetaMap = Map<string, PostMeta>;

export function categoryOf(p: Post, meta: MetaMap): { name: string; manual: boolean } {
  const m = meta.get(p.id)?.category;
  return m && categoryByName.has(m) ? { name: m, manual: true } : { name: suggestCategory(p.title), manual: false };
}

export function formatOf(p: Post): 'Reels' | 'Photos' | 'Other posts' {
  const t = p.type.toLowerCase();
  if (t === 'reel' || t === 'video' || t === 'live') return 'Reels';
  if (t === 'photo') return 'Photos';
  return 'Other posts';
}

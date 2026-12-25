import type { MessageLanguage } from '@lead-finder/shared';

export interface DemoSite {
  label: string;
  headline: string;
  intro: string;
  action: string;
  offerTitle: string;
  offers: ReadonlyArray<{ title: string; text: string }>;
  /** Captions of the two wide photos. */
  gallery: readonly [string, string];
  /** Dark and accent colours of the page. */
  dark: string;
  accent: string;
  /** Classic serif headings, for businesses that sell a mood. */
  serif?: boolean;
}

/** Ready-made sample sites. Generic on purpose: no invented prices, ratings or claims. */
export const DEMO_SITES = {
  restaurant: {
    label: 'Restaurant',
    headline: 'Good food, made fresh for you',
    intro: 'See the menu, look at the dishes and book your table in a minute.',
    action: 'Book a table',
    offerTitle: 'Our menu',
    offers: [
      { title: 'Starters', text: 'Small plates to begin the meal.' },
      { title: 'Main course', text: 'Your most loved dishes, with photos.' },
      { title: 'Desserts', text: 'Something sweet to finish.' },
    ],
    gallery: ['Your dining area', 'Your guests'],
    dark: '#3b1210',
    accent: '#e4572e',
    serif: true,
  },
  cafe: {
    label: 'Cafe',
    headline: 'Your favourite corner for coffee',
    intro: 'Fresh brews, quick bites and a place to sit back.',
    action: 'See the menu',
    offerTitle: 'On the menu',
    offers: [
      { title: 'Hot drinks', text: 'Coffee and chai, made to order.' },
      { title: 'Cold drinks', text: 'Shakes, coolers and iced coffee.' },
      { title: 'Snacks', text: 'Light bites to go with your cup.' },
    ],
    gallery: ['Your counter', 'Your cosy corner'],
    dark: '#2e1f17',
    accent: '#c07a3e',
    serif: true,
  },
  hotel: {
    label: 'Hotel',
    headline: 'A comfortable stay, close to everything',
    intro: 'Look at the rooms and ask for a booking directly.',
    action: 'Ask for a room',
    offerTitle: 'Rooms and facilities',
    offers: [
      { title: 'Rooms', text: 'Photos and details of every room type.' },
      { title: 'Facilities', text: 'What guests can use during the stay.' },
      { title: 'Direct booking', text: 'Guests message you, with no middleman.' },
    ],
    gallery: ['Your best room', 'Your view'],
    dark: '#10273b',
    accent: '#c79a3b',
    serif: true,
  },
  gym: {
    label: 'Gym',
    headline: 'Train stronger, every day',
    intro: 'See the plans and classes, and ask for a trial session.',
    action: 'Book a trial',
    offerTitle: 'What you can join',
    offers: [
      { title: 'Membership', text: 'Your plans, explained clearly.' },
      { title: 'Classes', text: 'Group sessions and their timings.' },
      { title: 'Trainers', text: 'Meet the people who guide you.' },
    ],
    gallery: ['Your training floor', 'Your equipment'],
    dark: '#14181f',
    accent: '#7fb800',
  },
  salon: {
    label: 'Salon',
    headline: 'Look good, feel even better',
    intro: 'Choose a service and book your time without waiting.',
    action: 'Book an appointment',
    offerTitle: 'Our services',
    offers: [
      { title: 'Hair', text: 'Cuts, colour and styling.' },
      { title: 'Skin and beauty', text: 'Facials, make-up and care.' },
      { title: 'Special occasions', text: 'Packages for your big day.' },
    ],
    gallery: ['Your work stations', 'Your salon'],
    dark: '#3a1730',
    accent: '#d4578f',
    serif: true,
  },
  property: {
    label: 'Real estate',
    headline: 'Find a place that feels like home',
    intro: 'Browse available properties and arrange a visit.',
    action: 'Plan a visit',
    offerTitle: 'How we help',
    offers: [
      { title: 'Buy', text: 'Homes and shops for sale, with photos.' },
      { title: 'Rent', text: 'Places that are available now.' },
      { title: 'Site visits', text: 'Pick a time that suits you.' },
    ],
    gallery: ['A home you are selling', 'A new project'],
    dark: '#12302b',
    accent: '#2a9d74',
  },
  classes: {
    label: 'Classes',
    headline: 'Learn with people who care',
    intro: 'See the courses and batch timings, and ask about admission.',
    action: 'Ask about admission',
    offerTitle: 'Our courses',
    offers: [
      { title: 'Courses', text: 'Every subject and level you teach.' },
      { title: 'Batches', text: 'Timings that students can check any time.' },
      { title: 'Admission', text: 'A short form for new students.' },
    ],
    gallery: ['Your library', 'Your study material'],
    dark: '#1b2350',
    accent: '#f2a03d',
  },
  shop: {
    label: 'Shop',
    headline: 'Something new for you today',
    intro: 'Look through the collection and ask about any product.',
    action: 'See products',
    offerTitle: 'Shop by collection',
    offers: [
      { title: 'New arrivals', text: 'The latest products in your shop.' },
      { title: 'Popular picks', text: 'What customers ask for the most.' },
      { title: 'Festive offers', text: 'Your deals, updated when you like.' },
    ],
    gallery: ['Your store', 'Your shop front'],
    dark: '#2b1b4d',
    accent: '#8b5cf6',
  },
  interiors: {
    label: 'Interiors',
    headline: 'Spaces designed around you',
    intro: 'See finished projects and book a consultation.',
    action: 'Book a consultation',
    offerTitle: 'What we do',
    offers: [
      { title: 'Homes', text: 'Living rooms, kitchens and bedrooms.' },
      { title: 'Offices and shops', text: 'Work spaces that work well.' },
      { title: 'Furniture', text: 'Pieces made for your space.' },
    ],
    gallery: ['Your best project', 'Your designs'],
    dark: '#2c2a26',
    accent: '#b08968',
    serif: true,
  },
  health: {
    label: 'Clinic',
    headline: 'Care you can reach easily',
    intro: 'See the services and timings, and ask for an appointment.',
    action: 'Ask for an appointment',
    offerTitle: 'Our services',
    offers: [
      { title: 'Services', text: 'Everything you offer, in simple words.' },
      { title: 'Timings', text: 'When you are open, always up to date.' },
      { title: 'Appointments', text: 'Requests come straight to you.' },
    ],
    gallery: ['Your facilities', 'Your care'],
    dark: '#0f2f3d',
    accent: '#1fa2b8',
  },
  business: {
    label: 'Business',
    headline: 'Reliable service, close to you',
    intro: 'See what we do and get in touch in one tap.',
    action: 'Contact us',
    offerTitle: 'Our services',
    offers: [
      { title: 'What we do', text: 'Your services, explained simply.' },
      { title: 'Our work', text: 'Photos of the work you are proud of.' },
      { title: 'Quick enquiry', text: 'Customers write to you directly.' },
    ],
    gallery: ['Your team at work', 'Your place'],
    dark: '#172033',
    accent: '#3b82f6',
  },
} satisfies Record<string, DemoSite>;

export type DemoSiteId = keyof typeof DEMO_SITES;

/** First match wins. Covers the app's categories and the map's own type names. */
const CATEGORY_PATTERNS: ReadonlyArray<[RegExp, DemoSiteId]> = [
  [/cafe|coffee|\btea\b|ice cream|bakery/i, 'cafe'],
  [/restaurant|fast food|food court|dhaba/i, 'restaurant'],
  [/hotel|guest house|hostel|resort|motel/i, 'hotel'],
  [/gym|fitness|yoga|sports centre/i, 'gym'],
  [/salon|\bspa\b|hairdresser|beauty|parlour/i, 'salon'],
  [/estate|propert|builder/i, 'property'],
  [/coaching|class|school|college|tuition|academy|institute|kindergarten/i, 'classes'],
  [/interior|furniture/i, 'interiors'],
  [/clinic|doctor|dentist|hospital|pharmacy|chemist|optician|health/i, 'health'],
  [
    /shop|store|supermarket|clothes|electronics|jewel|shoes|mobile phone|convenience|sweets|confectionery|hardware|stationery|florist|gift|boutique/i,
    'shop',
  ],
];

export function demoSiteFor(category: string): DemoSiteId {
  return CATEGORY_PATTERNS.find(([pattern]) => pattern.test(category))?.[1] ?? 'business';
}

export function isDemoSiteId(value: string | undefined): value is DemoSiteId {
  return value !== undefined && Object.hasOwn(DEMO_SITES, value);
}

const LINK_LINES: Record<MessageLanguage, string> = {
  English: 'Here is a quick sample design:',
  Hindi: 'एक छोटा sample design यहाँ देखें:',
  Gujarati: 'એક નાનું sample design અહીં જુઓ:',
};

/** Adds the sample site's link below a message. Costs no AI: the page is already built. */
export function withDemoLink(
  text: string,
  draft: { businessName: string; category: string; language: MessageLanguage },
  baseUrl: string | null,
): string {
  if (!baseUrl || !text.trim() || text.includes('/demo/')) return text;
  const name = encodeURIComponent(draft.businessName.slice(0, 60));
  return `${text.trim()}\n\n${LINK_LINES[draft.language]}\n${baseUrl}/demo/${demoSiteFor(draft.category)}?name=${name}`;
}

import type { LeadStatus } from './enums.js';

export interface CategoryDefinition {
  id: string;
  label: string;
  iconName: string;
  suggestedFeatures: readonly string[];
}

export const BUSINESS_CATEGORIES: readonly CategoryDefinition[] = [
  {
    id: 'restaurants',
    label: 'Restaurants',
    iconName: 'UtensilsCrossed',
    suggestedFeatures: ['Digital menu', 'Food gallery', 'Location and contact', 'Table enquiries'],
  },
  {
    id: 'cafes',
    label: 'Cafes',
    iconName: 'Coffee',
    suggestedFeatures: ['Menu showcase', 'Ambience gallery', 'Opening hours', 'Event bookings'],
  },
  {
    id: 'hotels',
    label: 'Hotels',
    iconName: 'Building2',
    suggestedFeatures: [
      'Room catalogue',
      'Photo gallery',
      'Direct booking enquiry',
      'Map & amenities',
    ],
  },
  {
    id: 'gyms',
    label: 'Gyms',
    iconName: 'Dumbbell',
    suggestedFeatures: [
      'Membership plans',
      'Trainer profiles',
      'Services & classes',
      'Trial enquiry form',
    ],
  },
  {
    id: 'salons_spas',
    label: 'Salons and spas',
    iconName: 'Scissors',
    suggestedFeatures: [
      'Services and pricing',
      'Appointment enquiries',
      'Before/after gallery',
      'Contact information',
    ],
  },
  {
    id: 'real_estate',
    label: 'Real estate agencies',
    iconName: 'Home',
    suggestedFeatures: ['Property listings', 'Area guides', 'Visit scheduling', 'Agent contact'],
  },
  {
    id: 'coaching_classes',
    label: 'Coaching classes',
    iconName: 'GraduationCap',
    suggestedFeatures: ['Course catalog', 'Batch timings', 'Student results', 'Admission enquiry'],
  },
  {
    id: 'retail_shops',
    label: 'Retail shops',
    iconName: 'ShoppingBag',
    suggestedFeatures: [
      'Product catalogue',
      'Store locator',
      'Festive offers',
      'WhatsApp order enquiry',
    ],
  },
  {
    id: 'interior_designers',
    label: 'Interior designers',
    iconName: 'Compass',
    suggestedFeatures: [
      'Project portfolio',
      'Design services',
      'Consultation booking',
      'Client testimonials',
    ],
  },
  {
    id: 'other',
    label: 'Other local businesses',
    iconName: 'Store',
    suggestedFeatures: [
      'Services overview',
      'Work gallery',
      'Location & hours',
      'Quick enquiry form',
    ],
  },
] as const;

export const CATEGORY_FEATURES_MAP: Record<string, readonly string[]> = Object.fromEntries(
  BUSINESS_CATEGORIES.map((category) => [category.label, category.suggestedFeatures]),
);

export const SOCIAL_DIRECTORY_DENYLIST: readonly string[] = [
  'facebook.com',
  'fb.com',
  'instagram.com',
  'justdial.com',
  'indiamart.com',
  'zomato.com',
  'swiggy.com',
  'tripadvisor.com',
  'tripadvisor.in',
  'linktr.ee',
  'wa.me',
  'whatsapp.com',
  'youtube.com',
  'youtu.be',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'sulekha.com',
  'magicpin.in',
  'practo.com',
  'urbancompany.com',
  'pinterest.com',
  't.me',
];

export const LEAD_STATUS_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  New: ['Verified', 'Selected', 'Opted Out'],
  Verified: ['Selected', 'Message Generated', 'Opted Out'],
  Selected: ['Message Generated', 'Awaiting Approval', 'Eligible for Outreach', 'Opted Out'],
  'Message Generated': ['Awaiting Approval', 'Eligible for Outreach', 'Selected', 'Opted Out'],
  'Awaiting Approval': ['Eligible for Outreach', 'Message Generated', 'Opted Out'],
  'Eligible for Outreach': ['Contacted', 'Awaiting Approval', 'Opted Out'],
  Contacted: ['Replied', 'Interested', 'Not Interested', 'Opted Out'],
  Replied: ['Interested', 'Not Interested', 'Converted', 'Opted Out'],
  Interested: ['Converted', 'Not Interested', 'Opted Out'],
  'Not Interested': ['Interested', 'Opted Out'],
  Converted: ['Opted Out'],
  'Opted Out': [],
};

/** Upper bound for "Select all matching filter" so bulk actions stay predictable. */
export const LEAD_SELECT_ALL_LIMIT = 1000;

/** Max lead IDs accepted by one bulk request; clients chunk larger selections. */
export const BULK_LEAD_ACTION_CHUNK = 200;

/** Cities autopilot moves on to once the chosen location has nothing new. */
export const AUTOPILOT_CITIES: readonly string[] = [
  'Surat',
  'Ahmedabad',
  'Vadodara',
  'Rajkot',
  'Mumbai',
  'Pune',
  'Bengaluru',
  'Hyderabad',
  'Chennai',
  'Delhi',
  'Jaipur',
  'Indore',
  'Kochi',
  'Kolkata',
  'Nagpur',
  'Nashik',
  'Lucknow',
  'Chandigarh',
  'Coimbatore',
  'Bhopal',
  'Udaipur',
  'Goa',
  'Visakhapatnam',
  'Mysuru',
];

/**
 * True for Indian numbers (91 + 10 digits) that do not start like a mobile. These are
 * usually landlines, which are rarely on WhatsApp.
 */
export function isLikelyIndianLandline(digits: string): boolean {
  return /^91[1-5]\d{9}$/.test(digits);
}

/** Category of the one template that holds the message shared by every business. */
export const COMMON_MESSAGE_CATEGORY = 'All businesses';

export const TEMPLATE_VARIABLES = ['{{business_name}}', '{{city}}', '{{features}}'] as const;

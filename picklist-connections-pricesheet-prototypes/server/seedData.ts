// Made-up goods & services. Nine lists, in chain order (sortOrder = index).
import type { ListKind } from '../shared/types.ts';

export const LISTS: { name: string; kind: ListKind; values: string[] }[] = [
  {
    name: 'Product Line',
    kind: 'good',
    values: ['Corrugated Box', 'Folding Carton', 'Rigid Gift Box', 'Poly Mailer', 'Paper Mailer',
      'Shrink Sleeve', 'Label Roll', 'Display Stand', 'Stretch Film', 'Tube Canister',
      'Pouch Stand-up', 'Clamshell'],
  },
  {
    name: 'Material',
    kind: 'good',
    values: ['Kraft 32 ECT', 'Kraft 44 ECT', 'White-top Liner', 'SBS 18 pt', 'SBS 24 pt',
      'CCNB 20 pt', 'Greyboard 1.5 mm', 'LDPE 2.5 mil', 'PET-G 50 µm', 'BOPP 60 µm',
      'Recycled Kraft', 'Molded Fiber', 'rPET Sheet', 'Aluminium Foil Laminate'],
  },
  {
    name: 'Size Class',
    kind: 'good',
    values: ['XS (< 15 cm)', 'S (15–30 cm)', 'M (30–50 cm)', 'L (50–80 cm)', 'XL (> 80 cm)',
      'Custom Die-line', 'Standard Pallet Footprint'],
  },
  {
    name: 'Print Method',
    kind: 'service',
    values: ['Unprinted', 'Flexo 1-colour', 'Flexo 4-colour', 'Offset CMYK', 'Offset CMYK + PMS',
      'Digital Inkjet', 'Digital Toner', 'Screen Print', 'Rotogravure', 'Pad Print'],
  },
  {
    name: 'Finish',
    kind: 'good',
    values: ['No Finish', 'Matte Aqueous', 'Gloss Aqueous', 'Gloss UV', 'Soft-touch Laminate',
      'Hot Foil Stamp', 'Blind Emboss', 'Spot UV', 'Metallic Ink', 'Anti-scuff Varnish'],
  },
  {
    name: 'Insert & Accessory',
    kind: 'good',
    values: ['None', 'Corrugated Divider', 'Foam Insert', 'Molded Pulp Tray', 'Ribbon Pull',
      'Window Patch', 'Tear Strip', 'Magnetic Closure', 'Hang Tab', 'Desiccant Pack', 'Tamper Seal'],
  },
  {
    name: 'Prepress',
    kind: 'service',
    values: ['Customer-supplied Art', 'Artwork Clean-up', 'Design Assist', 'Full Structural Design',
      'PDF Proof', 'Hard Proof', 'Press Check', 'Colour Match', 'Plate Making', 'Prototype Sample'],
  },
  {
    name: 'Fulfillment',
    kind: 'service',
    values: ['Bulk on Pallet', 'Kitting & Assembly', 'Pick & Pack', 'Drop Ship', 'Warehousing 30 d',
      'Warehousing 90 d', 'Vendor-managed Inventory', 'Returns Handling', 'Shrink-wrap Bundles'],
  },
  {
    name: 'Delivery',
    kind: 'service',
    values: ['Customer Pickup', 'LTL Freight', 'FTL Freight', 'Parcel Ground', 'Parcel Express',
      'Expedited Air', 'Local Courier', 'Ocean Container', 'White-glove Delivery'],
  },
];

/** Probability that a value connects to a value `gap` lists later. Skips are rarer. */
export const LINK_ODDS: Record<number, number> = { 1: 0.38, 2: 0.1, 3: 0.04 };
export const FAR_LINK_ODDS = 0.015;
export const SHEET_COUNT = 28;
export const CURRENCIES = ['USD', 'MXN', 'EUR'];

export function codeOf(label: string): string {
  return label.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
}

/** Small seeded PRNG (mulberry32) so every reseed produces the same data. */
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

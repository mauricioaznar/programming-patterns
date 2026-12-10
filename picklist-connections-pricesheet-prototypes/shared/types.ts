// Row shapes shared by the API and the web app. Mirrors server/schema.sql.

export type ListKind = 'good' | 'service';
export type DataType = 'dropdown' | 'boolean' | 'date' | 'number';
export type Bucket = 'price' | 'non_price';

export interface AttributeDefinition {
  id: number;
  name: string;
  kind: ListKind;
  dataType: DataType;
  sortOrder: number; // connections always go from a lower sortOrder to a higher one
}

export interface PicklistValue {
  id: number;
  attributeDefinitionId: number;
  code: string;
  label: string;
  sortOrder: number;
  active: boolean;
}

export interface Connection {
  id: number;
  fromValueId: number;
  toValueId: number;
}

/**
 * List -> list link. Values inherit it: every value of `parentId` connects to every
 * value of `childId`. If `unlocks`, the child is also a sublist: hidden until a
 * value of the parent is picked.
 */
export interface ListLink {
  parentId: number;
  childId: number;
  unlocks: boolean;
}

export interface Graph {
  lists: AttributeDefinition[];
  values: PicklistValue[];
  connections: Connection[];
  listLinks: ListLink[];
}

export interface SheetSelection {
  attributeDefinitionId: number;
  picklistValueId: number;
  bucket: Bucket;
}

export interface Pricesheet {
  id: number;
  name: string;
  price: number;
  currency: string;
  validFrom: string; // YYYY-MM-DD
  validTo: string | null;
  selections: SheetSelection[];
}

export type NewPricesheet = Omit<Pricesheet, 'id' | 'selections'> & {
  selections: Omit<SheetSelection, 'attributeDefinitionId'>[];
};

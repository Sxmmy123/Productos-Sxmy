// The transaction services remain the single source of truth for Firebase writes.
import * as products from "../app/shared/services/product-service.js";
import * as sales from "../app/shared/services/sales-service.js";
import * as users from "../app/shared/services/user-service.js";
import * as purchases from "../app/shared/services/purchase-service.js";
import type { Product, Profile, Sale } from "./types";
export { auth } from "../app/shared/firebase/firebase-app.js";
type SaleFilters = {
  cursor?: any;
  pageSize?: number;
  start?: Date | null;
  end?: Date | null;
  seller?: string;
  number?: string;
};
export const api = {
  ...products,
  ...sales,
  ...users,
  ...purchases,
  getProducts: products.getProducts as () => Promise<Product[]>,
  getUsers: users.getUsers as () => Promise<Profile[]>,
  getSalesPage: sales.getSalesPage as (
    filters?: SaleFilters,
  ) => Promise<{ sales: Sale[]; cursor: any; hasMore: boolean }>,
  getPurchasesPage: purchases.getPurchasesPage as (
    cursor?: any,
  ) => Promise<{ purchases: any[]; cursor: any; hasMore: boolean }>,
};

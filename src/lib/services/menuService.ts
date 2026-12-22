import { getSupabaseServerClient } from "@/lib/db/supabase-server";
import type { Business, MenuCategory, MenuItem } from "@/lib/db/types";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/menuService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface FullMenuCatalog {
  business: Business;
  categories: MenuCategory[];
  items: MenuItem[];
}

export interface CreateMenuItemInput {
  category_id: string;
  name: string;
  description: string;
  price_cents: number;
  image_url?: string | null;
  is_available?: boolean;
  is_upsell_item?: boolean;
}

export type UpdateMenuItemPatch = Partial<
  Pick<
    MenuItem,
    | "category_id"
    | "name"
    | "description"
    | "price_cents"
    | "image_url"
    | "is_available"
    | "is_upsell_item"
  >
>;

export class MenuItemNotFoundError extends Error {
  constructor(itemId: string) {
    super(`Menu item "${itemId}" was not found.`);
    this.name = "MenuItemNotFoundError";
  }
}

export interface MenuRepository {
  getBusinessConfig(businessId?: string): Promise<Business>;
  getCategories(businessId: string): Promise<MenuCategory[]>;
  getItemsByCategory(categoryId: string): Promise<MenuItem[]>;
  getItemById(itemId: string): Promise<MenuItem | null>;
  getUpsellItem(businessId: string): Promise<MenuItem | null>;
  getAllAvailableItems(businessId: string): Promise<MenuItem[]>;
  listAllMenuWithCategories?(): Promise<FullMenuCatalog>;
  createMenuItem?(input: CreateMenuItemInput): Promise<MenuItem>;
  updateMenuItem?(id: string, patch: UpdateMenuItemPatch): Promise<MenuItem>;
}

export interface AdminMenuRepository extends MenuRepository {
  listAllMenuWithCategories(): Promise<FullMenuCatalog>;
  createMenuItem(input: CreateMenuItemInput): Promise<MenuItem>;
  updateMenuItem(id: string, patch: UpdateMenuItemPatch): Promise<MenuItem>;
}

export function createSupabaseMenuRepository(): AdminMenuRepository {
  assertServerContext();

  return {
    async getBusinessConfig(businessId?: string): Promise<Business> {
      const supabase = getSupabaseServerClient();
      const query = supabase.from("businesses").select("*");
      const { data, error } = businessId
        ? await query.eq("id", businessId).single()
        : await query.order("created_at", { ascending: true }).limit(1).single();

      if (error || !data) {
        throw new Error(
          `Failed to load business config: ${error?.message ?? "No business found"}`
        );
      }

      return data as Business;
    },

    async getCategories(businessId: string): Promise<MenuCategory[]> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("menu_categories")
        .select("*")
        .eq("business_id", businessId)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (error) {
        throw new Error(`Failed to load menu categories: ${error.message}`);
      }

      return (data ?? []) as MenuCategory[];
    },

    async getItemsByCategory(categoryId: string): Promise<MenuItem[]> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("menu_items")
        .select("*")
        .eq("category_id", categoryId)
        .eq("is_available", true)
        .order("name", { ascending: true });

      if (error) {
        throw new Error(`Failed to load items for category: ${error.message}`);
      }

      return (data ?? []) as MenuItem[];
    },

    async getItemById(itemId: string): Promise<MenuItem | null> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("menu_items")
        .select("*")
        .eq("id", itemId)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to load menu item: ${error.message}`);
      }

      return (data as MenuItem | null) ?? null;
    },

    async getUpsellItem(businessId: string): Promise<MenuItem | null> {
      const categories = await this.getCategories(businessId);
      if (categories.length === 0) {
        return null;
      }

      const categoryIds = categories.map((cat) => cat.id);
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("menu_items")
        .select("*")
        .in("category_id", categoryIds)
        .eq("is_available", true)
        .eq("is_upsell_item", true)
        .limit(1)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to load upsell item: ${error.message}`);
      }

      return (data as MenuItem | null) ?? null;
    },

    async getAllAvailableItems(businessId: string): Promise<MenuItem[]> {
      const categories = await this.getCategories(businessId);
      if (categories.length === 0) {
        return [];
      }

      const categoryIds = categories.map((cat) => cat.id);
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("menu_items")
        .select("*")
        .in("category_id", categoryIds)
        .eq("is_available", true)
        .order("name", { ascending: true });

      if (error) {
        throw new Error(`Failed to load available items: ${error.message}`);
      }

      return (data ?? []) as MenuItem[];
    },

    async listAllMenuWithCategories(): Promise<FullMenuCatalog> {
      const business = await this.getBusinessConfig();
      const supabase = getSupabaseServerClient();

      const { data: catData, error: catError } = await supabase
        .from("menu_categories")
        .select("*")
        .eq("business_id", business.id)
        .order("sort_order", { ascending: true });

      if (catError) {
        throw new Error(`Failed to list menu categories: ${catError.message}`);
      }

      const categories = (catData ?? []) as MenuCategory[];
      if (categories.length === 0) {
        return { business, categories: [], items: [] };
      }

      const categoryIds = categories.map((cat) => cat.id);
      const { data: itemData, error: itemError } = await supabase
        .from("menu_items")
        .select("*")
        .in("category_id", categoryIds)
        .order("name", { ascending: true });

      if (itemError) {
        throw new Error(`Failed to list menu items: ${itemError.message}`);
      }

      return {
        business,
        categories,
        items: (itemData ?? []) as MenuItem[],
      };
    },

    async createMenuItem(input: CreateMenuItemInput): Promise<MenuItem> {
      const supabase = getSupabaseServerClient();

      if (input.is_upsell_item) {
        const business = await this.getBusinessConfig();
        const categories = await this.getCategories(business.id);
        const categoryIds = categories.map((cat) => cat.id);
        if (categoryIds.length > 0) {
          await supabase
            .from("menu_items")
            .update({ is_upsell_item: false })
            .in("category_id", categoryIds)
            .eq("is_upsell_item", true);
        }
      }

      const { data, error } = await supabase
        .from("menu_items")
        .insert({
          category_id: input.category_id,
          name: input.name,
          description: input.description,
          price_cents: input.price_cents,
          image_url: input.image_url ?? null,
          is_available: input.is_available ?? true,
          is_upsell_item: input.is_upsell_item ?? false,
        })
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(
          `Failed to create menu item: ${error?.message ?? "No row returned"}`
        );
      }

      return data as MenuItem;
    },

    async updateMenuItem(
      id: string,
      patch: UpdateMenuItemPatch
    ): Promise<MenuItem> {
      const existing = await this.getItemById(id);
      if (!existing) {
        throw new MenuItemNotFoundError(id);
      }

      const supabase = getSupabaseServerClient();

      if (patch.is_upsell_item === true) {
        const business = await this.getBusinessConfig();
        const categories = await this.getCategories(business.id);
        const categoryIds = categories.map((cat) => cat.id);
        if (categoryIds.length > 0) {
          await supabase
            .from("menu_items")
            .update({ is_upsell_item: false })
            .in("category_id", categoryIds)
            .neq("id", id)
            .eq("is_upsell_item", true);
        }
      }

      const { data, error } = await supabase
        .from("menu_items")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(
          `Failed to update menu item: ${error?.message ?? "No row returned"}`
        );
      }

      return data as MenuItem;
    },
  };
}

export async function getBusinessConfig(
  businessId?: string,
  repository?: MenuRepository
): Promise<Business> {
  assertServerContext();
  return (repository ?? createSupabaseMenuRepository()).getBusinessConfig(
    businessId
  );
}

export async function getCategories(
  businessId: string,
  repository?: MenuRepository
): Promise<MenuCategory[]> {
  assertServerContext();
  return (repository ?? createSupabaseMenuRepository()).getCategories(
    businessId
  );
}

export async function getItemsByCategory(
  categoryId: string,
  repository?: MenuRepository
): Promise<MenuItem[]> {
  assertServerContext();
  return (repository ?? createSupabaseMenuRepository()).getItemsByCategory(
    categoryId
  );
}

export async function getItemById(
  itemId: string,
  repository?: MenuRepository
): Promise<MenuItem | null> {
  assertServerContext();
  return (repository ?? createSupabaseMenuRepository()).getItemById(itemId);
}

export async function getUpsellItem(
  businessId: string,
  repository?: MenuRepository
): Promise<MenuItem | null> {
  assertServerContext();
  return (repository ?? createSupabaseMenuRepository()).getUpsellItem(
    businessId
  );
}

export async function getAllAvailableItems(
  businessId: string,
  repository?: MenuRepository
): Promise<MenuItem[]> {
  assertServerContext();
  return (repository ?? createSupabaseMenuRepository()).getAllAvailableItems(
    businessId
  );
}

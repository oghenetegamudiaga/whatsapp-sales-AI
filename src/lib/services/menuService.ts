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

export interface MenuRepository {
  getBusinessConfig(businessId?: string): Promise<Business>;
  getCategories(businessId: string): Promise<MenuCategory[]>;
  getItemsByCategory(categoryId: string): Promise<MenuItem[]>;
  getItemById(itemId: string): Promise<MenuItem | null>;
  getUpsellItem(businessId: string): Promise<MenuItem | null>;
  getAllAvailableItems(businessId: string): Promise<MenuItem[]>;
}

export function createSupabaseMenuRepository(): MenuRepository {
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

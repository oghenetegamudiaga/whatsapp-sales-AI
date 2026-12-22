import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as createMenuItemRoute } from "@/app/api/menu/route";
import {
  PATTY_LANE_BUSINESS,
  PATTY_LANE_CATEGORIES,
} from "@/lib/simulator/pattyLaneSeed";
import {
  getSimulatorRuntime,
  resetInMemorySimulatorStore,
} from "@/lib/simulator/runtime";

describe("menuCrud", () => {
  beforeEach(() => {
    resetInMemorySimulatorStore();
  });

  it("creates a new menu item and updates its price", async () => {
    const runtime = getSimulatorRuntime();
    const burgersCategory = PATTY_LANE_CATEGORIES[0];

    const created = await runtime.menuRepo.createMenuItem({
      category_id: burgersCategory.id,
      name: "Spicy Jalapeno Burger",
      description: "Flame-grilled beef with pickled jalapenos and chipotle mayo.",
      price_cents: 1150,
    });

    expect(created.id).toBeTruthy();
    expect(created.name).toBe("Spicy Jalapeno Burger");
    expect(created.price_cents).toBe(1150);
    expect(created.is_available).toBe(true);

    const updated = await runtime.menuRepo.updateMenuItem(created.id, {
      price_cents: 1250,
    });
    expect(updated.price_cents).toBe(1250);

    const fetched = await runtime.menuRepo.getItemById(created.id);
    expect(fetched?.price_cents).toBe(1250);
  });

  it("removes item from getAllAvailableItems() when is_available = false while keeping it in listAllMenuWithCategories()", async () => {
    const runtime = getSimulatorRuntime();
    const catalog = await runtime.menuRepo.listAllMenuWithCategories();
    const target = catalog.items[0];

    await runtime.menuRepo.updateMenuItem(target.id, { is_available: false });

    const available = await runtime.menuRepo.getAllAvailableItems(
      PATTY_LANE_BUSINESS.id
    );
    expect(available.some((item) => item.id === target.id)).toBe(false);

    const fullCatalog = await runtime.menuRepo.listAllMenuWithCategories();
    const foundInAdmin = fullCatalog.items.find((item) => item.id === target.id);
    expect(foundInAdmin).toBeDefined();
    expect(foundInAdmin?.is_available).toBe(false);
  });

  it("updates getUpsellItem() when toggling is_upsell_item = true on another item", async () => {
    const runtime = getSimulatorRuntime();
    const catalog = await runtime.menuRepo.listAllMenuWithCategories();
    const onionRings = catalog.items.find(
      (item) => item.name === "Crispy Onion Rings"
    );
    expect(onionRings).toBeDefined();

    await runtime.menuRepo.updateMenuItem(onionRings!.id, {
      is_upsell_item: true,
    });

    const activeUpsell = await runtime.menuRepo.getUpsellItem(
      PATTY_LANE_BUSINESS.id
    );
    expect(activeUpsell?.id).toBe(onionRings!.id);
    expect(activeUpsell?.name).toBe("Crispy Onion Rings");
  });

  it("rejects non-HTTPS image_url and negative/non-integer price_cents via POST /api/menu", async () => {
    const badImageReq = new NextRequest("http://localhost:3000/api/menu", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category_id: PATTY_LANE_CATEGORIES[0].id,
        name: "Test Burger",
        description: "Test",
        price_cents: 900,
        image_url: "javascript:alert(1)",
      }),
    });
    const badImageRes = await createMenuItemRoute(badImageReq);
    expect(badImageRes.status).toBe(400);

    const badPriceReq = new NextRequest("http://localhost:3000/api/menu", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category_id: PATTY_LANE_CATEGORIES[0].id,
        name: "Test Burger",
        description: "Test",
        price_cents: -100,
      }),
    });
    const badPriceRes = await createMenuItemRoute(badPriceReq);
    expect(badPriceRes.status).toBe(400);
  });
});

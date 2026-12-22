import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MenuItemNotFoundError } from "@/lib/services/menuService";
import { getSimulatorRuntime } from "@/lib/simulator/runtime";
import { requireStaffSession } from "@/lib/utils/staffAuth";

export const dynamic = "force-dynamic";

const HttpsImageUrlSchema = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? null : value,
  z
    .string()
    .trim()
    .url("image_url must be a valid URL")
    .refine((val) => val.startsWith("https://"), {
      message: "image_url must start with https://",
    })
    .nullable()
    .optional()
);

const UpdateMenuItemSchema = z
  .object({
    category_id: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(200).optional(),
    price_cents: z.number().int().min(0).max(10_000_000).optional(),
    image_url: HttpsImageUrlSchema,
    is_available: z.boolean().optional(),
    is_upsell_item: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update.",
  });

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!requireStaffSession(request).authorized) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.trim().length === 0) {
    return NextResponse.json(
      { error: "Menu item id is required." },
      { status: 400 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = UpdateMenuItemSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid menu item update payload.",
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const runtime = getSimulatorRuntime();
    const item = await runtime.menuRepo.updateMenuItem(id, parsed.data);
    return NextResponse.json({ item }, { status: 200 });
  } catch (error) {
    if (error instanceof MenuItemNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error(
      "[PATCH /api/menu/[id]] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to update menu item." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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

const CreateMenuItemSchema = z.object({
  category_id: z.string().trim().min(1, "Category is required"),
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(200).default(""),
  price_cents: z.number().int().min(0).max(10_000_000),
  image_url: HttpsImageUrlSchema,
  is_available: z.boolean().optional(),
  is_upsell_item: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  if (!requireStaffSession(request).authorized) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const runtime = getSimulatorRuntime();
    const catalog = await runtime.menuRepo.listAllMenuWithCategories();

    return NextResponse.json(
      {
        mode: runtime.mode,
        business: catalog.business,
        categories: catalog.categories,
        items: catalog.items,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "[GET /api/menu] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to load menu." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!requireStaffSession(request).authorized) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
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

  const parsed = CreateMenuItemSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid menu item payload.",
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
    const item = await runtime.menuRepo.createMenuItem(parsed.data);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error(
      "[POST /api/menu] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to create menu item." },
      { status: 500 }
    );
  }
}

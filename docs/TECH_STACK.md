# Tech Stack Document
**Product:** WhatsApp AI Ordering & Sales Agent (MVP)  
**Target Environment:** Local Development in Antigravity IDE → Cloud Deployment (Vercel + Supabase)

---

## 1. Stack Overview

| Layer | Technology | Why This Choice for MVP |
| :--- | :--- | :--- |
| **Full-Stack Framework** | **Next.js 15 (App Router) + TypeScript** | Unified codebase for webhooks, REST APIs, KDS Dashboard, and Chat Simulator. Strong type safety across DB, AI tools, and UI. |
| **Styling & UI** | **Tailwind CSS v4 + Lucide Icons** | Rapid dark-mode KDS styling, responsive layout, clean badge/card primitives without heavy UI framework lock-in. |
| **Database & Realtime** | **Supabase (PostgreSQL + Realtime + Auth)** | Relational integrity for orders/items, built-in Realtime WebSockets for instant KDS updates, and simple staff login. |
| **ORM / Schema** | **Drizzle ORM** (or Supabase JS Client + SQL migrations) | Type-safe queries and clean versioned SQL migrations. *(Recommendation: Supabase JS SDK + versioned SQL migrations for minimal MVP setup.)* |
| **Messaging API** | **Meta WhatsApp Business Cloud API (Graph API v21.0+)** | Official, free tier for service conversations, native interactive buttons, list messages, and Commerce Catalog support. |
| **AI / LLM** | **Google Gemini (`gemini-2.5-flash`) via `@google/genai`** | Fast, low-latency, low-cost, native JSON structured outputs and tool/function calling. Wrapped behind an `AIProvider` interface so OpenAI/Claude can be swapped easily. |
| **Payments** | **Stripe Checkout / Payment Links (`stripe` SDK)** | Hosted secure card checkout (no PCI burden), instant webhook confirmation, test mode out of the box. *(Adapter pattern supports Paystack/Flutterwave later.)* |
| **Validation** | **Zod** | Runtime validation for webhook payloads, LLM tool arguments, and API route inputs. |
| **Testing** | **Vitest** | Fast unit tests for state machine transitions, cart pricing math, and AI tool handlers. |
| **Hosting & Tunneling** | **Vercel** (Production) + **ngrok / Cloudflare Tunnel** (Local Webhook Dev) | Zero-config HTTPS endpoints required by Meta and Stripe webhooks. |

---

## 2. Detailed Component Choices & Trade-offs

### 2.1 Why Next.js Full-Stack Instead of Separate Backend + Frontend?
- **Speed of iteration:** One repository, shared TypeScript types between the WhatsApp webhook handler, AI tools, and Kitchen Dashboard.
- **Deployment simplicity:** Single deployment target with automatic HTTPS (required by Meta Cloud API).
- **Clear separation of concerns:** Business logic lives in `src/lib/` (pure TypeScript modules), making it trivial to extract into a standalone Node/Fastify worker later if traffic scales.

### 2.2 Why Hybrid State Machine + LLM (Not Pure LLM)?
- **Deterministic reliability:** Greeting buttons, menu lists, delivery/pickup prompts, and payment links don't need an LLM call—they run in <100ms at \$0 token cost.
- **AI where it shines:** When a customer types free text (e.g., *"Yes please! And no onions"* or *"Is the chicken burger halal?"*), the LLM parses intent, executes validated backend tools (`add_upsell`, `attach_modifier`), and replies naturally.
- **Zero price hallucination:** The LLM never calculates totals; it only invokes backend cart tools that read prices from PostgreSQL.

### 2.3 Why Supabase?
- **KDS Realtime out of the box:** Kitchen screens subscribe directly to `orders` table inserts/updates via Supabase Realtime—no need to run a separate Socket.io server or Redis pub/sub for MVP.
- **Built-in Auth:** Protects the `/kitchen` and `/admin` routes for restaurant staff.

### 2.4 Why Gemini 2.5 Flash as Default LLM?
- **Sub-second tool calling:** Critical for WhatsApp chat where users expect instant replies.
- **Cost efficiency:** Handles thousands of restaurant orders for pennies.
- **Swappable:** All LLM calls go through `src/lib/ai/client.ts` so switching to `gpt-4o-mini` or `claude-haiku` requires only a new adapter implementation.

---

## 3. Environment Variables Required

```env
# App
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Meta WhatsApp Cloud API
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=

# AI Provider
GEMINI_API_KEY=

# Payments (Stripe)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

---

## 4. Development Tooling (Antigravity IDE)
- **Runtime:** Node.js v20+ LTS (`npm` or `pnpm`)
- **Linting & Formatting:** ESLint + Prettier
- **Local Webhook Testing:** `ngrok http 3000` (for live Meta/Stripe webhooks) + Built-in `/simulator` page (for offline/zero-setup testing).
- **Database Migrations:** SQL files in `supabase/migrations/` applied via Supabase CLI or SQL Editor.

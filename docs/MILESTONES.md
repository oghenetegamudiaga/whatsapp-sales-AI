# MVP Milestone & Implementation Plan
**Product:** WhatsApp AI Ordering & Sales Agent (MVP)  
**Workflow:** Built iteratively inside Antigravity IDE  

---

## Milestone Overview

| Milestone | Goal | Key Deliverable | Est. Effort |
| :--- | :--- | :--- | :--- |
| **M1: Foundation & Schema** | Bootstrap Next.js app & Supabase DB | Running app + seeded Patty Lane menu & DB tables | 0.5–1 day |
| **M2: Ordering Engine & AI Agent** | Hybrid state machine + Gemini tool calling | Working cart, upsell, and `"no onions"` parser | 1–2 days |
| **M3: Interactive Simulator** | Local WhatsApp UI emulator | End-to-end chat testing in browser (no Meta setup yet) | 1 day |
| **M4: Live Kitchen Dashboard (KDS)** | Realtime dark-mode KDS + status triggers | Live order cards, red modifier badges, status updates | 1–2 days |
| **M5: Payments (Stripe + Cash)** | Checkout links + webhook confirmation | Card payment link flow + Cash on delivery | 1 day |
| **M6: Live WhatsApp Cloud API** | Connect Meta webhook & test on real phone | Real WhatsApp messages, buttons, lists & updates | 1–2 days |
| **M7: Admin Menu & Launch Polish** | Menu CRUD, error handling, deployment | Deployed MVP on Vercel + Supabase | 1 day |

---

## Detailed Milestone Breakdown

### Milestone 1: Project Foundation & Database Schema
- [ ] Initialize Next.js 15 (App Router, TypeScript, Tailwind CSS) project in workspace.
- [ ] Configure `.env.example` and environment validation (`zod`).
- [ ] Create Supabase SQL migrations (`businesses`, `menu_categories`, `menu_items`, `customers`, `conversations`, `messages`, `orders`, `order_items`, `processed_events`).
- [ ] Write seed script with sample **Patty Lane** menu (Burgers, Pizza, Sides, Drinks, Desserts + Fries & Drink upsell combo).
- **Exit Criteria:** App boots cleanly on `localhost:3000`, database tables exist and are seeded.

### Milestone 2: Core Ordering Engine & AI Agent
- [ ] Implement `ChannelAdapter` interface (`SimulatorAdapter` first).
- [ ] Build `CartService` (deterministic pricing, delivery fee, modifier attachment) + Vitest unit tests.
- [ ] Build `OrderStateMachine` (`WELCOME` → `BROWSING_MENU` → `UPSELL_OFFERED` → `AWAITING_FULFILLMENT` → `AWAITING_ADDRESS` → `AWAITING_PAYMENT`).
- [ ] Integrate Gemini (`@google/genai`) with tool calling (`add_item_to_cart`, `accept_upsell`, `add_item_modifier`, `set_fulfillment`, `request_human_handoff`).
- **Exit Criteria:** Unit tests pass for full ordering flow, including free-text `"Yes please! And no onions 🙏"` parsing into both upsell + modifier.

### Milestone 3: Built-In WhatsApp Chat Simulator (`/simulator`)
- [ ] Build mobile WhatsApp UI frame with interactive reply buttons, category list drawer, and item cards.
- [ ] Wire `POST /api/simulator/message` to the exact same orchestrator used by WhatsApp.
- [ ] Add quick-reset button and sample prompt buttons for rapid testing.
- **Exit Criteria:** You can place a complete order from `"Hi 👋"` to confirmation directly in the browser.

### Milestone 4: Real-Time Kitchen Display System (`/kitchen`)
- [ ] Build dark-mode KDS layout with status tabs (`New`, `Preparing`, `Ready`, `Out for delivery`).
- [ ] Subscribe to Supabase Realtime on `orders` + `order_items` (with audio alert for new orders).
- [ ] Render prominent red modifier badges (e.g., `NO ONIONS`) and payment badges (`PAID` / `CASH`).
- [ ] Implement `PATCH /api/orders/[id]/status` to update order state and send automated customer messages (`Accepted · 25 min`, `Ready`, `On the way`).
- [ ] Combine `/simulator` + KDS into a split-screen demo mode.
- **Exit Criteria:** Placing an order in the simulator immediately pops onto the KDS; clicking `Accept · ready in 25 min` sends the ETA card back to the chat.

### Milestone 5: Payment Integration (Stripe + Cash on Delivery)
- [ ] Implement `PaymentService` to create Stripe Checkout Sessions with itemized line items and `metadata.order_id`.
- [ ] Build `POST /api/webhooks/stripe` with signature verification and idempotency via `processed_events`.
- [ ] Ensure unpaid card orders remain hidden from KDS until `checkout.session.completed` fires; Cash on delivery orders appear immediately with a `CASH` badge.
- **Exit Criteria:** Completing a Stripe test card payment marks the order `PAID`, notifies the customer, and alerts the KDS.

### Milestone 6: Live Meta WhatsApp Business Cloud API
- [ ] Implement `WhatsAppCloudAdapter` (text, reply buttons, list messages, product cards).
- [ ] Build `GET` (verification) and `POST` (incoming messages + `X-Hub-Signature-256` verification + deduplication) at `/api/webhooks/whatsapp`.
- [ ] Test end-to-end on a real WhatsApp phone using Meta's test number + `ngrok` tunnel.
- **Exit Criteria:** Real WhatsApp user completes an order on their phone and receives live kitchen status updates.

### Milestone 7: Admin Menu Manager, Hardening & Deployment
- [ ] Build `/admin/menu` to add/edit items, update prices, toggle stock availability, and manage upsell items.
- [ ] Add basic staff authentication (Supabase Auth) protecting `/kitchen` and `/admin`.
- [ ] Deploy to Vercel, configure production Meta & Stripe webhook URLs, and run a full smoke test.
- **Exit Criteria:** Live production URL handling real WhatsApp orders reliably.

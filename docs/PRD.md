# Project Requirement Document (PRD)
**Product Name:** WhatsApp AI Ordering & Sales Agent (MVP)  
**Target Domain:** Restaurants & Food Businesses (extensible to general retail/ordering)  
**Version:** 1.0 (MVP)  
**Status:** Draft for Implementation  

---

## 1. Executive Summary
Restaurants and local businesses lose orders due to slow phone responses, missed WhatsApp messages, manual order transcription errors, and missed upsell opportunities.

This MVP delivers an end-to-end **WhatsApp AI Ordering & Sales Agent** that lets customers browse a menu, place orders, customize items in natural language, accept AI-driven upsells, pay via card or cash, and receive automated real-time order status updates—all inside WhatsApp. On the business side, staff manage incoming orders through a real-time **Kitchen Display System (KDS) Dashboard** with highlighted dietary/preparation modifiers and one-click status triggers.

---

## 2. Goals & Success Metrics

### MVP Goals
1. **End-to-End Ordering on WhatsApp:** Complete a full customer order from greeting to payment/confirmation without human intervention.
2. **Hybrid Conversational UX:** Combine fast native WhatsApp interactive UI (buttons, lists, product catalog) with LLM-powered natural language understanding for free-text replies, upsells, and special instructions (e.g., *"Yes please! And no onions 🙏"*).
3. **Real-Time Kitchen Operations:** Surface paid/confirmed orders instantly on a live KDS dashboard with clearly highlighted modifiers and one-click status updates (`Accept`, `Ready`, `On the way`, `Delivered`).
4. **Local Testability:** Include a built-in **WhatsApp Chat Simulator** in the web dashboard so the entire ordering + KDS flow can be tested locally before connecting a live Meta WhatsApp Business number.

### Key Success Metrics (Post-Launch)
- **Order Completion Rate:** ≥ 65% of customers who open the menu complete an order.
- **Upsell Conversion Rate:** ≥ 20% acceptance rate on AI combo/add-on suggestions.
- **Response Latency:** < 2.5 seconds for button/list steps; < 4 seconds for AI-processed messages.
- **Order Accuracy:** 0 missed dietary/preparation modifiers between WhatsApp chat and KDS ticket.

---

## 3. Target Users & Personas

| Persona | Role | Primary Needs |
| :--- | :--- | :--- |
| **Hungry Customer** | End-user on WhatsApp | Fast menu browsing, easy customization in plain text, quick checkout (card or cash), live ETA updates without calling. |
| **Kitchen / Counter Staff** | Restaurant operator | Instant visual/audio alert for new orders, unmistakable modifier badges (e.g., `NO ONIONS`), one-click status updates to notify customers. |
| **Business Owner / Admin** | Store manager | Manage menu items, prices, stock availability, upsell pairings, and delivery fees without touching code. |

---

## 4. Functional Requirements (MVP Scope)

### 4.1 Customer WhatsApp Experience
- **FR-01 Welcome & Main Menu:** When a customer messages the bot (e.g., `"Hi"`), reply within seconds with a welcome message and 3 interactive buttons:
  - `View menu`
  - `Track my order`
  - `Talk to our team` (triggers human handoff)
- **FR-02 Category & Item Browsing:** Display menu categories via WhatsApp Interactive List Messages (e.g., *Burgers, Pizza, Sides, Drinks, Desserts*), followed by items with photo, description, and price (via WhatsApp Commerce Catalog or interactive item selection).
- **FR-03 Cart Management:** Allow customers to select item quantities, add multiple items across categories, view cart summary, or return to the menu.
- **FR-04 AI Upsell & Natural-Language Parsing:**
  - Before checkout, suggest a relevant add-on/combo (e.g., *"Add fries and a drink for \$6?"* with `Yes, add it` / `No thanks` buttons).
  - If the customer responds with free text instead of tapping a button (e.g., *"Yes please! And no onions on both burgers"*), the AI must parse both the upsell acceptance and item-level modifiers, update the order, and confirm clearly.
  - Answer general menu questions (ingredients, spice level, allergens, opening hours) using only verified menu data.
- **FR-05 Fulfillment Selection:** Prompt for `Delivery` (with configurable delivery fee) or `Pickup`. If `Delivery`, collect and validate the delivery address.
- **FR-06 Itemized Receipt & Payment:**
  - Send a formatted itemized summary with Order ID (e.g., `#PL-208`), line items, modifiers, subtotal, delivery fee, and total.
  - Offer `Pay by card` (generates a Stripe Checkout / Payment Link) and `Cash on delivery`.
- **FR-07 Automated Order Status Notifications:** Automatically send WhatsApp updates when kitchen status changes:
  - Order Confirmed / Paid
  - Accepted + ETA (e.g., *"Ready in about 25 min"*)
  - Order Ready for Pickup / Dispatch
  - Rider on the Way
- **FR-08 Order Tracking & Human Handoff:**
  - `Track my order` returns the latest active order status and ETA.
  - `Talk to our team` pauses automated AI replies for that phone number and flags the conversation in the staff dashboard.

### 4.2 Kitchen Display System (KDS) & Admin Dashboard
- **FR-09 Live Order Queue:** Display incoming orders in real time (no manual refresh) grouped by status (`NEW`, `PREPARING`, `READY`, `OUT_FOR_DELIVERY`, `COMPLETED`).
- **FR-10 Modifier Highlighting:** Visually highlight special instructions/modifiers (e.g., red `NO ONIONS` pill badges directly under the relevant item).
- **FR-11 One-Click Status Progression:** Staff can accept an order (with preset ETA options like `15 min`, `25 min`, `40 min`), mark it `Ready`, or mark it `On the way`, automatically triggering the customer WhatsApp notification.
- **FR-12 Basic Menu & Upsell Management:** Admin CRUD page to add/edit menu items, toggle in-stock/out-of-stock, set delivery fee, and configure upsell rules.
- **FR-13 Built-In Chat Simulator (MVP Dev Tool):** A split-screen preview in the dashboard where a developer/business owner can simulate a WhatsApp customer on the left and watch the live KDS update on the right.

---

## 5. Non-Functional Requirements
- **NFR-01 Security:** Verify Meta webhook signatures (`X-Hub-Signature-256`) and Stripe webhook signatures (`stripe-signature`). Never expose API keys to the client.
- **NFR-02 Reliability & Idempotency:** Deduplicate incoming WhatsApp webhook events by `message_id` and payment webhooks by `event_id` so retries never create duplicate orders.
- **NFR-03 Fast Webhook ACK:** Return HTTP `200 OK` to Meta webhooks promptly; process AI calls safely without timing out Meta's webhook retry window.
- **NFR-04 Guardrails / Zero Hallucination:** The AI must never invent menu items, prices, or discounts. All prices and totals must be calculated deterministically on the backend from database records.
- **NFR-05 WhatsApp Policy Compliance:** Operate strictly on the official Meta WhatsApp Business Cloud API within the 24-hour customer service window (using approved templates only if out-of-window follow-ups are added later).

---

## 6. Out of Scope for MVP (Future Phases)
- Voice note transcription (Whisper / Gemini Audio) and photo-based ordering.
- Multi-branch / multi-tenant SaaS billing and franchise routing.
- Native POS hardware integrations (Toast, Square, Clover) and thermal receipt printer bridges.
- Live GPS rider tracking map and third-party courier dispatch APIs (Uber Direct, DoorDash Drive).
- Loyalty points, promo codes, and outbound promotional broadcast campaigns.

---

## 7. Key Assumptions & Constraints
- Single restaurant/store instance for MVP (multi-tenancy prepared via `business_id` column for future expansion).
- Store uses one primary currency (default `USD`, configurable via environment/store settings).
- Meta Business Manager verification and a dedicated WhatsApp phone number are required before going live to real customers (the simulator allows full local development beforehand).

# System Design Document
**Product:** WhatsApp AI Ordering & Sales Agent (MVP)  

---

## 1. End-to-End Sequence Flow (Happy Path)

```mermaid
sequenceDiagram
    participant C as Customer (WhatsApp)
    participant W as Meta Cloud API
    participant B as Backend Orchestrator
    participant AI as Gemini LLM
    participant S as Stripe
    participant DB as Supabase DB
    participant K as Kitchen Dashboard (KDS)

    C->>W: "Hi 👋"
    W->>B: POST /api/webhooks/whatsapp
    B->>DB: Upsert customer & session (state: WELCOME)
    B->>W: Send 3 Buttons (View menu, Track order, Talk to team)
    W->>C: Interactive Buttons

    C->>W: Tap "View menu" -> Category -> Select 2x Beef Patty Burger
    W->>B: Interactive / Cart webhook
    B->>DB: Save cart items ($18) & set state: UPSELL_OFFERED
    B->>W: "Got it: 2x Beef Patty Burger. Add fries & drink for $6?"

    C->>W: "Yes please! And no onions 🙏"
    W->>B: Text webhook
    B->>AI: Prompt + Cart + Tools (accept_upsell, add_modifier)
    AI-->>B: Tool calls: accept_upsell(combo_id), add_modifier(item, "NO ONIONS")
    B->>DB: Update cart ($24) + modifier "NO ONIONS"
    B->>W: "Done ✅ Fries & drink added. No onions on both burgers." + Delivery/Pickup buttons

    C->>W: Tap "Delivery" -> "12 Park Avenue, Apt 4B"
    W->>B: Address captured -> state: AWAITING_PAYMENT
    B->>W: Itemized Receipt #PL-208 ($27) + Pay by card / Cash buttons

    C->>W: Tap "Pay by card"
    B->>S: Create Checkout Session ($27, metadata: order_id)
    B->>W: Send Stripe Payment Link
    C->>S: Completes Card Payment
    S->>B: POST /api/webhooks/stripe (checkout.session.completed)
    B->>DB: Update Order #PL-208 (payment_status: PAID, status: NEW)
    DB-->>K: Realtime INSERT event (Audio + Visual Alert)
    B->>W: "$27 received. Order #PL-208 confirmed!"

    K->>B: PATCH /api/orders/:id/status { status: "PREPARING", eta_minutes: 25 }
    B->>DB: Update Order status & ETA
    B->>W: "The kitchen has your order! Ready in about 25 min."
```

---

## 2. Database Schema (PostgreSQL / Supabase)

```mermaid
erDiagram
    businesses ||--o{ menu_categories : has
    menu_categories ||--o{ menu_items : contains
    businesses ||--o{ customers : serves
    customers ||--o{ conversations : has
    customers ||--o{ orders : places
    orders ||--o{ order_items : contains
    menu_items ||--o{ order_items : references
    conversations ||--o{ messages : logs

    businesses {
        uuid id PK
        text name
        text order_prefix
        int delivery_fee_cents
        text currency
        jsonb settings
    }

    menu_categories {
        uuid id PK
        uuid business_id FK
        text name
        text description
        int sort_order
        boolean is_active
    }

    menu_items {
        uuid id PK
        uuid category_id FK
        text name
        text description
        int price_cents
        text image_url
        text meta_retailer_id
        boolean is_available
        boolean is_upsell_item
    }

    customers {
        uuid id PK
        uuid business_id FK
        text phone_number UK
        text name
        text last_address
        timestamptz created_at
    }

    conversations {
        uuid id PK
        uuid customer_id FK
        text channel
        text state
        jsonb draft_cart
        boolean handoff_active
        timestamptz updated_at
    }

    messages {
        uuid id PK
        uuid conversation_id FK
        text direction
        text content_type
        text body
        jsonb payload
        timestamptz created_at
    }

    orders {
        uuid id PK
        uuid business_id FK
        uuid customer_id FK
        text order_number UK
        text status
        text fulfillment_type
        text delivery_address
        text payment_method
        text payment_status
        text stripe_session_id
        int subtotal_cents
        int delivery_fee_cents
        int total_cents
        int eta_minutes
        timestamptz created_at
        timestamptz updated_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        text item_name_snapshot
        int unit_price_cents
        int quantity
        text[] modifiers
    }
```

### Additional System Table
- `processed_events (event_id TEXT PRIMARY KEY, source TEXT, processed_at TIMESTAMPTZ)` — guarantees webhook idempotency for Meta and Stripe retries.

---

## 3. Conversation State Machine

| State | Trigger / Expected Input | Next State |
| :--- | :--- | :--- |
| `IDLE` / `WELCOME` | Any greeting (`"Hi"`) or `btn_menu` | `BROWSING_MENU` |
| `BROWSING_MENU` | Category selection → Item selection / Quantity | `CART_REVIEW` |
| `CART_REVIEW` | `btn_checkout` (or catalog order submission) | `UPSELL_OFFERED` |
| `UPSELL_OFFERED` | `btn_upsell_yes` / `btn_upsell_no` / Free text (AI parsed) | `AWAITING_FULFILLMENT` |
| `AWAITING_FULFILLMENT` | `btn_delivery` or `btn_pickup` | `AWAITING_ADDRESS` (if delivery) or `AWAITING_PAYMENT` (if pickup) |
| `AWAITING_ADDRESS` | Text address input | `AWAITING_PAYMENT` |
| `AWAITING_PAYMENT` | `btn_pay_card` (Stripe link) or `btn_pay_cash` | `ORDER_PLACED` (immediately for cash; via Stripe webhook for card) |
| `HANDOFF` | `btn_human` or AI escalates | Paused until staff resolves |

> **Free-Text Escape Hatch:** In *any* active ordering state, if the user sends free text instead of tapping a button, the message is routed to the **AI Agent** with the current state & cart context. The AI can answer questions, modify cart items, or advance the state cleanly.

---

## 4. AI Agent Tool Definitions (Function Calling)

The Gemini agent is constrained to call only these validated tools:
1. `add_item_to_cart({ menu_item_id: string, quantity: number, modifiers?: string[] })`
2. `remove_item_from_cart({ menu_item_id: string })`
3. `add_item_modifier({ menu_item_id: string, modifier: string })` — e.g., `"NO ONIONS"`, `"EXTRA CHEESE"`
4. `accept_upsell({ upsell_item_id: string })`
5. `decline_upsell()`
6. `set_fulfillment({ type: "DELIVERY" | "PICKUP", address?: string })`
7. `request_human_handoff({ reason: string })`

**Strict Prompt Guardrails:**
- Only reference items present in the injected `menu_catalog` JSON.
- Never quote custom discounts or invent prices; always read back server-computed totals returned by tool results.
- Keep WhatsApp replies short (1–3 sentences, scannable, warm tone).

---

## 5. REST & Webhook API Specification

| Method & Endpoint | Purpose | Auth / Verification |
| :--- | :--- | :--- |
| `GET /api/webhooks/whatsapp` | Meta webhook verification challenge | `WHATSAPP_VERIFY_TOKEN` |
| `POST /api/webhooks/whatsapp` | Receive customer messages, button taps, catalog carts | `X-Hub-Signature-256` HMAC |
| `POST /api/webhooks/stripe` | Confirm card payment & dispatch order to KDS | `stripe-signature` |
| `POST /api/simulator/message` | Send a simulated customer message/button tap locally | Dev / Staff session |
| `GET /api/orders` | List active KDS orders with items & modifiers | Staff Auth |
| `PATCH /api/orders/[id]/status` | Update order status (`PREPARING`, `READY`, `OUT_FOR_DELIVERY`, `DELIVERED`) + optional `eta_minutes`; triggers WhatsApp update | Staff Auth |
| `GET / POST / PATCH /api/menu` | Manage categories, items, availability, upsell flags | Staff Auth |

---

## 6. Edge Cases & Failure Handling
- **Multiple Rapid Messages (Debouncing):** Customers frequently send *"Yes please"* followed 1 second later by *"and no onions"*. For MVP, process sequentially with optimistic locking on `conversations.id`; in v1.1 add a 2-second debounce buffer if needed.
- **Out-of-Stock Race Condition:** Re-verify `menu_items.is_available` at checkout before creating the Stripe payment link.
- **Abandoned Payment Link:** Orders in `AWAITING_PAYMENT` stay out of the Kitchen Display until `payment_status = 'PAID'` (or `payment_method = 'CASH'`), preventing kitchens from cooking unpaid card orders.
- **AI Timeout / API Error:** Fallback gracefully to deterministic button prompt (*"Sorry, I had trouble catching that—please tap one of the options below or type 'menu' to restart."*).

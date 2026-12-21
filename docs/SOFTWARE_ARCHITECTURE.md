# Software Architecture Document
**Product:** WhatsApp AI Ordering & Sales Agent (MVP)  
**Architecture Style:** Modular Monolith (Next.js Full-Stack) with Event-Driven Webhooks & Realtime Push  

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Customer["Customer (WhatsApp)"] <--> Meta["Meta WhatsApp Cloud API"]
    Meta -- "POST /api/webhooks/whatsapp" --> API["Next.js Backend (App Router)"]
    Sim["Built-in Chat Simulator"] <--> API

    subgraph Core["Application Core (src/lib/)"]
        Router["Message Router & Deduplicator"]
        FSM["Order State Machine"]
        AI["AI Agent (Gemini + Tools)"]
        Cart["Cart & Pricing Engine"]
        Notify["Notification Service"]
    end

    API --> Router
    Router --> FSM
    FSM <--> AI
    FSM --> Cart
    AI --> Cart
    Cart <--> DB[("Supabase PostgreSQL")]
    Notify --> Meta
    Notify --> Sim

    API -- "Create Checkout Link" --> Stripe["Stripe Checkout"]
    Stripe -- "POST /api/webhooks/stripe" --> API

    DB -- "Supabase Realtime" --> KDS["Kitchen Display System (KDS)"]
    KDS -- "PATCH /api/orders/:id/status" --> Notify
```

---

## 2. Layer Responsibilities & Module Boundaries

### 2.1 Channel Adapter Layer (`src/lib/channels/`)
Abstracts the messaging transport so the exact same ordering engine works for both **Live WhatsApp** and the **Local Chat Simulator**:
- `ChannelAdapter` interface:
  - `sendText(to, body)`
  - `sendButtons(to, body, buttons[])`
  - `sendList(to, header, body, buttonLabel, sections[])`
  - `sendProductCard(to, item)` / `sendCatalogList(to, category)`
- Implementations:
  - `WhatsAppCloudAdapter`: Sends payloads to Meta Graph API `/{PHONE_NUMBER_ID}/messages`.
  - `SimulatorAdapter`: Persists outbound bot messages to `messages` table so the `/simulator` UI renders them instantly.

### 2.2 Conversation & Order Orchestrator (`src/lib/orchestrator/`)
A **Hybrid State Machine + LLM** design:
- **Deterministic Handler (`stateMachine.ts`):** Handles structured button taps, list selections, cart submissions, and fixed checkout transitions (`WELCOME` → `BROWSING_MENU` → `UPSELL_OFFERED` → `AWAITING_FULFILLMENT` → `AWAITING_ADDRESS` → `AWAITING_PAYMENT` → `CONFIRMED`).
- **AI Agent Handler (`aiAgent.ts`):** Invoked whenever the user sends free-text messages (e.g., *"Yes please! And no onions 🙏"*, *"Add 2 cokes"*, *"Do you have gluten-free buns?"*).
  - Receives: Store rules, active menu catalog, current cart state, recent conversation history (last 10 turns).
  - Executes validated **Tools** against the Cart & Order Service rather than mutating state directly via text.

### 2.3 Domain Services (`src/lib/services/`)
- **MenuService:** Reads categories, items, availability, and upsell pairings from PostgreSQL.
- **CartService:** Deterministic cart math (subtotal, delivery fee, tax, total) and item-level modifier storage (`["NO ONIONS"]`).
- **OrderService:** Generates human-readable order numbers (`#PL-208`), manages status lifecycle (`NEW` → `PREPARING` → `READY` → `OUT_FOR_DELIVERY` → `DELIVERED`), and emits customer notifications.
- **PaymentService:** Creates Stripe Checkout sessions with `metadata.order_id` and handles webhook fulfillment idempotently.

### 2.4 Presentation Layer (`src/app/`)
- `/kitchen` — Dark-mode Kitchen Display System (KDS) subscribed to Supabase Realtime.
- `/admin/menu` — Menu items, pricing, stock toggles, and upsell rules editor.
- `/simulator` — Split-screen WhatsApp preview + Live KDS view for rapid local testing.

---

## 3. Proposed Repository Structure

```text
whatsapp-ai-bot/
├── docs/                           # Planning & architecture documents
├── supabase/
│   └── migrations/                 # Versioned SQL schema & seed data
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── webhooks/
│   │   │   │   ├── whatsapp/route.ts   # GET verify + POST incoming messages
│   │   │   │   └── stripe/route.ts     # POST payment confirmation
│   │   │   ├── orders/
│   │   │   │   ├── route.ts            # GET active orders
│   │   │   │   └── [id]/status/route.ts # PATCH kitchen status + notify customer
│   │   │   ├── menu/route.ts           # CRUD menu items
│   │   │   └── simulator/route.ts      # POST simulated customer message
│   │   ├── kitchen/page.tsx            # Live KDS dashboard
│   │   ├── admin/menu/page.tsx         # Menu & upsell management
│   │   └── simulator/page.tsx          # WhatsApp simulator + KDS split view
│   ├── components/
│   │   ├── kds/                        # OrderCard, ModifierBadge, StatusControls
│   │   ├── simulator/                  # PhoneFrame, ChatBubble, InteractiveButtons
│   │   └── admin/                      # MenuTable, ItemForm
│   └── lib/
│       ├── ai/                         # Gemini client, system prompt, tool schemas
│       ├── channels/                   # WhatsAppCloudAdapter, SimulatorAdapter
│       ├── orchestrator/               # Hybrid state machine + message router
│       ├── services/                   # menu, cart, order, payment services
│       ├── db/                         # Supabase client + generated TS types
│       └── utils/                      # Signature verification, currency formatting
├── .env.example
└── package.json
```

---

## 4. Security & Reliability Patterns
1. **Webhook Signature Verification:** Every `POST /api/webhooks/whatsapp` verifies `X-Hub-Signature-256` using `WHATSAPP_APP_SECRET`; every `POST /api/webhooks/stripe` verifies `stripe-signature`.
2. **Idempotency:** Incoming `whatsapp_message_id` and `stripe_event_id` are stored in a `processed_events` table with a `UNIQUE` constraint—duplicate deliveries are ignored cleanly.
3. **Human Handoff Lock:** When a session has `handoff_active = true`, incoming messages are logged to the DB and surfaced to staff without triggering the AI bot until staff click *"Resume Bot"*.
4. **Server-Side Pricing Authority:** All totals are computed from DB `menu_items.price_cents` on the server—client or LLM inputs can only reference item IDs and quantities.

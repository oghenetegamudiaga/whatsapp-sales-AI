# UI/UX Design Document
**Product:** WhatsApp AI Ordering & Sales Agent (MVP)  
**Surfaces Covered:** (1) Customer WhatsApp Conversational UX, (2) Kitchen Display System (KDS), (3) Admin Menu Manager & Built-in Simulator

---

## 1. Customer WhatsApp Conversational UX

### Design Principles
- **Tap-first, type-friendly:** Every step provides native WhatsApp buttons or lists for 1-tap ordering, while seamlessly understanding free-text messages at any point.
- **Scannable micro-copy:** Max 2–3 short lines per bubble; use bolding for order numbers/totals and minimal, purposeful emojis.
- **Zero dead ends:** Every confirmation clearly states what happened and presents the next action.

### Message-by-Message Blueprint

1. **Welcome Message (`interactive: button`, max 3 buttons)**
   > **Welcome to Patty Lane 🍔**  
   > What would you like to do?  
   > `[ View menu ]` `[ Track my order ]` `[ Talk to our team ]`

2. **Category Selector (`interactive: list`)**
   > **Our Menu** — Choose a category to browse:
   > - **Burgers** — *Beef, chicken, smash, double*
   > - **Pizza** — *Small, medium, large*
   > - **Sides** — *Fries, wings, onion rings*
   > - **Drinks** — *Soft drinks, shakes, water*
   > - **Desserts** — *Brownies, ice cream*

3. **Item Selection & Cart**
   - Displays item photo, title, short description, and price (e.g., *Beef Patty Burger — \$9*).
   - Supports quantity selection + `[ Back to menu ]` or `[ Checkout ]`.

4. **AI Upsell Prompt (`interactive: button` + free-text AI parsing)**
   > Got it: **2 × Beef Patty Burger** 🍔  
   > Add fries and a drink for **\$6**?  
   > `[ Yes, add it ]` `[ No thanks ]`
   - *Free-text example:* Customer replies `"Yes please! And no onions 🙏"`
   - *AI Confirmation:*
     > Done ✅ Fries and a drink added. **No onions** on both burgers.

5. **Fulfillment & Address**
   > How would you like to get your order?  
   > `[ Delivery ($3) ]` `[ Pickup ]`
   - If Delivery → `"Great! What's your delivery address?"`

6. **Itemized Receipt & Payment**
   > **ORDER #PL-208**  
   > • 2 × Beef Patty Burger — \$18 *(No onions)*  
   > • Fries + Drink Combo — \$6  
   > • Delivery — \$3  
   > **Total: \$27**  
   > `[ Pay by card ]` `[ Cash on delivery ]`

7. **Automated Status Updates**
   - **Paid / Confirmed:** `"✅ $27 received — Order #PL-208 confirmed! Sending it to the kitchen now."`
   - **Accepted:** `"👨‍🍳 The kitchen has your order! Ready in about 25 min."`
   - **Ready:** `"🛍️ Your order #PL-208 is ready!"`
   - **On the way:** `"🛵 Your rider is on the way to 12 Park Avenue, Apt 4B!"`

---

## 2. Kitchen Display System (KDS) — Dark Mode UI

### Visual Design System
- **Theme:** High-contrast dark mode (reduces glare in busy kitchens and makes status/modifier badges pop instantly).
- **Color Tokens:**
  - Background Canvas: `#0B0F14`
  - Order Card Surface: `#141A23` with subtle `#232C3B` border
  - **NEW / Alert Accent:** Emerald `#10B981` + Amber pulse border for newly arrived orders
  - **Dietary / Prep Modifier Badge:** High-contrast Crimson `#EF4444` background tint (`rgba(239,68,68,0.18)`) with `#FCA5A5` bold uppercase text (e.g., `NO ONIONS`)
  - **Paid Badge:** Green pill (`PAID`) | **Cash Badge:** Amber pill (`CASH ON DELIVERY`)
- **Typography:** Inter / Geist Sans; tabular numerals (`font-variant-numeric: tabular-nums`) for prices, order numbers, and elapsed timers.

### KDS Layout Wireframe

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  🍔 Patty Lane · Kitchen        [ Live ● ]   [ Simulator ] [ Menu ]     │
├─────────────────────────────────────────────────────────────────────────┤
│  Tabs:  [ All Active (4) ]  [ New (1) ]  [ Preparing (2) ]  [ Ready (1) ]│
├───────────────────────────┬───────────────────────────┬─────────────────┤
│  #PL-208   [NEW] [PAID]   │  #PL-207  [PREPARING]     │  #PL-206 [READY]│
│  2m ago · Delivery        │  12m ago · Pickup         │  18m ago        │
│  ───────────────────────  │  ───────────────────────  │  ─────────────  │
│  2 × Beef Patty Burger    │  1 × Crispy Chicken       │  1 × Double Beef│
│      [ NO ONIONS ]  (red) │  1 × Onion Rings          │  2 × Soft Drink │
│  1 × Fries                │                           │                 │
│  1 × Drink                │  Total: $14.00 · PAID     │  Total: $19.00  │
│                           │                           │                 │
│  📍 12 Park Ave, Apt 4B   │                           │                 │
│  Total: $27.00            │                           │                 │
│                           │                           │                 │
│  [ Accept · Ready 25m ]   │  [ Mark Ready ]           │  [ On the way ] │
│  (15m | 25m | 40m)        │                           │                 │
└───────────────────────────┴───────────────────────────┴─────────────────┘
```

### Key UX Interactions on KDS
- **Audio + Visual Chime:** Plays a subtle chime and highlights the card border when a new order arrives via Realtime.
- **One-Click ETA Selector:** Default primary CTA `Accept · ready in 25 min` with quick pill overrides (`15m`, `25m`, `40m`).
- **Handoff Alert Banner:** If a customer taps `Talk to our team`, a slim top banner shows the customer's phone/name with a `View Chat / Resume Bot` button.

---

## 3. Built-In Simulator & Admin Pages

### 3.1 Split-Screen Simulator (`/simulator`)
- **Left Pane (40%):** Realistic WhatsApp mobile frame showing chat bubbles, clickable interactive reply buttons, interactive category/item modal sheet, and a text input box (with quick-test chips like `"Hi 👋"` and `"Yes please! And no onions 🙏"`).
- **Right Pane (60%):** Embedded live KDS view so you can watch `#PL-208` pop in, click `Accept · ready in 25 min`, and immediately see the WhatsApp confirmation appear in the left pane.

### 3.2 Menu & Upsell Manager (`/admin/menu`)
- Clean table of menu items grouped by category with inline **Available / Sold Out** toggle switches, price editing, and an **Upsell Offer** toggle to configure what the AI suggests before checkout.

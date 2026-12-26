# Discount Margin Calculator

A small, dependency-free web app that shows what a discount really does to your profit. Enter your list price, your unit cost (or your current margin %) and a discount (as a percentage or as the sale price), and it shows the new price, your profit per unit and margin before and after, how much of your profit the discount gives away, and how much more you would need to sell to earn the same total profit. A reference table runs the same numbers for every discount from 5% to 50% at your margin, and a converter explains and translates between markup and margin. It is aimed at small business owners, e-commerce sellers, sales teams and anyone about to run a promotion who wants to know what it costs before they launch it. Everything runs in the browser; nothing is sent anywhere.

## Screenshot

![Screenshot](docs/screenshot.jpg)

## Features

- Enter what you know: unit cost, or your current margin % if you don't have the cost to hand
- Enter the discount as a percentage off, or type the sale price and the percentage is worked out for you
- New price, profit per unit before and after, and margin before and after, side by side
- Share of your profit the discount gives away (a 15% discount on a 40% margin gives away 37.5% of the profit on every sale)
- The sales increase needed to earn the same total profit: old profit per unit ÷ new profit per unit − 1, which is the same as old margin ÷ (old margin − discount) − 1
- Optional current monthly units: profit now, profit at the same volume after the discount, and the exact units (rounded up) you need to match today's profit
- Reference table for discounts of 5% to 50% at your margin, with the new margin, profit given away, sales lift needed and units needed; your own discount is highlighted when it is one of the steps
- Clear warning when the discount equals your margin (selling at cost) or is bigger than it (selling below cost), because then no amount of extra sales brings the profit back
- Markup vs margin explainer with a two-way converter (type a margin to get the markup, or a markup to get the margin)
- Currency selector (USD, GBP, EUR, PKR, INR, AUD, CAD, AED)
- Copy summary to clipboard, ready to paste into an email or a promotion plan
- Settings saved in your browser (localStorage) and a Reset button
- Responsive down to 375px, keyboard accessible, no frameworks, no build step

## How to use

Open `index.html` directly in a browser. That's it.

If you prefer serving it locally (for example so the clipboard API is available in every browser), run:

```bash
npx serve .
```

and open the URL it prints.

## A worked example

Harbor Coffee Roasters sells a bag of coffee and is thinking about a 15% off promotion. These are the numbers the app opens with:

| Input | Value |
| --- | --- |
| List price per bag | $40 |
| Unit cost per bag (beans, roasting, bag, shipping, payment fees) | $24 |
| Discount | 15% |
| Current monthly sales | 500 bags |

What the app shows:

- **New price:** $40 − 15% = **$34**, a discount of **$6** per bag.
- **Profit per bag:** **$16** before ($40 − $24), **$10** after ($34 − $24).
- **Margin:** **40%** before ($16 ÷ $40), **29.41%** after ($10 ÷ $34). The markup on cost is **66.67%** ($16 ÷ $24).
- **Profit given away:** $6 of the $16 profit, so **37.5%** of the profit on every bag.
- **Sales increase needed:** $16 ÷ $10 − 1 = **60% more sales**. In margin terms: 40 ÷ (40 − 15) − 1 = 60%.
- **At 500 bags a month:** profit is **$8,000** today. Selling the same 500 bags at the discount would make only **$5,000**. To earn $8,000 again the roaster needs $8,000 ÷ $10 = **800 bags**, which is **300 extra bags a month**.

The reference table at a 40% margin:

| Discount | New margin | Profit given away | Sales increase needed | Units needed |
| --- | --- | --- | --- | --- |
| 5% | 36.84% | 12.5% | +14.29% | 572 |
| 10% | 33.33% | 25% | +33.33% | 667 |
| **15%** | **29.41%** | **37.5%** | **+60%** | **800** |
| 20% | 25% | 50% | +100% | 1,000 |
| 25% | 20% | 62.5% | +166.67% | 1,334 |
| 30% | 14.29% | 75% | +300% | 2,000 |
| 35% | 7.69% | 87.5% | +700% | 4,000 |
| 40% | 0% | 100% | Never (at cost) | – |
| 45% | −9.09% | 112.5% | Never (below cost) | – |
| 50% | −20% | 125% | Never (below cost) | – |

A 20% discount on a 40% margin means doubling sales just to stand still. At 40% off the roaster would sell every bag at cost, and at 50% off ($20 a bag) it would lose $4 on each one; the app shows a warning instead of a sales target in both cases.

**Markup vs margin:** the same bag has a 40% margin but a 66.67% markup. Type 25 into the converter's margin box and it shows a 33.33% markup; type 150 into the markup box and it shows a 60% margin.

## Run tests

Requires Node.js 20 or newer. There are no dependencies to install.

```bash
npm test
```

Tests use Node's built-in `node:test` runner and cover the new price, profit and margin formulas, the share of profit given away, the sales increase needed (checking the price-based and percentage-based formulas agree), required units rounded up to a whole unit (including floating-point noise), the unit-cost and margin-% input modes giving the same answer, the percent-off and sale-price discount modes, no discount, a zero unit cost, discounts equal to and bigger than the margin, a 100% discount, the 5%–50% reference table and its agreement with the main result, markup ↔ margin conversion both ways, and rejection of invalid input (blank, negative, non-numeric, zero list price, cost at or above the list price, margin or discount over 100%, a sale price above the list price, fractional unit counts).

## Project structure

```
.
├── index.html                 Page markup
├── styles.css                 Styles
├── app.js                     UI wiring, reference table, converter, localStorage, clipboard
├── discount.js                Pure discount and margin logic (no DOM)
├── tests/
│   └── discount.test.mjs      Unit tests
├── docs/
│   └── screenshot.jpg         Screenshot used in this README
├── package.json
├── LICENSE
└── README.md
```

`discount.js` is a plain script that registers `globalThis.DiscountMargin`. That lets the page load it with a normal `<script>` tag (so it works from `file://`, where ES modules are blocked) while the tests load the same file with `import`.

## License

MIT © 2026 Socialist Fox. See [LICENSE](LICENSE).

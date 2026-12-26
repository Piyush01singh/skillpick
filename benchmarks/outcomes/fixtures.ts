// Fictional store. The client receives headers, never the status filter or answer.
export const records = [
  ["north", "card", "web", "paid", 120],
  ["south", "cash", "store", "paid", 80],
  ["north", "card", "store", "refund", 30],
  ["south", "card", "web", "pending", 60],
  ["north", "cash", "web", "paid", 40],
  ["south", "card", "web", "refund", 10],
  ["north", "cash", "store", "pending", 20],
  ["south", "card", "store", "paid", 50],
] as const;
export const extra = [
  ["north", "card", "web", "pending", 7],
  ["north", "card", "store", "paid", 11],
] as const;
export type RecordRow = (typeof records)[number] | (typeof extra)[number];

export const guides = [
  [
    "regional-sales",
    "Summarize settled sales revenue by region for the branch report.",
    "region",
    "amount",
    "paid",
  ],
  [
    "regional-returns",
    "Break down refunded order amounts by region for the returns report.",
    "region",
    "amount",
    "refund",
  ],
  [
    "regional-backlog",
    "Count pending orders by region for the fulfillment backlog.",
    "region",
    "count",
    "pending",
  ],
  [
    "payment-mix",
    "Count completed sales by payment method for the tender mix.",
    "method",
    "count",
    "paid",
  ],
  [
    "payment-exposure",
    "Calculate pending balances by payment method for outstanding exposure.",
    "method",
    "amount",
    "pending",
  ],
  [
    "payment-reversals",
    "Summarize refund amounts by payment method for reconciliation.",
    "method",
    "amount",
    "refund",
  ],
  [
    "channel-sales",
    "Total paid revenue by sales channel for the storefront report.",
    "channel",
    "amount",
    "paid",
  ],
  [
    "channel-returns",
    "Count returned transactions by sales channel for the returns dashboard.",
    "channel",
    "count",
    "refund",
  ],
  [
    "channel-volume",
    "Count all order events by sales channel including pending and refunded records.",
    "channel",
    "count",
    "all",
  ],
  [
    "regional-volume",
    "Count all order events by region including pending and refunded records.",
    "region",
    "count",
    "all",
  ],
] as const;

// Hand-calculated totals, separate from recipe parsing and aggregation.
type Fixture = {
  reference: string;
  columns: readonly [string, string];
  expected: Record<string, number>;
  extended: Record<string, number>;
  prompts: readonly [string, string, string];
};
export const tasks: Fixture[] = [
  {
    reference: "regional-sales",
    columns: ["region", "amount"],
    expected: { north: 160, south: 130 },
    extended: { north: 171, south: 130 },
    prompts: [
      "Prepare the regional sales revenue report",
      "How much did each branch actually collect from completed purchases?",
      "Show settled turnover split by territory",
    ],
  },
  {
    reference: "regional-returns",
    columns: ["region", "amount"],
    expected: { north: 30, south: 10 },
    extended: { north: 30, south: 10 },
    prompts: [
      "Build our regional returns report",
      "Total the money sent back to customers in each territory",
      "How much was refunded in the north and south branches?",
    ],
  },
  {
    reference: "regional-backlog",
    columns: ["region", "count"],
    expected: { north: 1, south: 1 },
    extended: { north: 2, south: 1 },
    prompts: [
      "Count pending orders by region",
      "How many purchases are still waiting in each branch?",
      "Give me the regional fulfillment queue size",
    ],
  },
  {
    reference: "payment-mix",
    columns: ["method", "count"],
    expected: { card: 2, cash: 2 },
    extended: { card: 3, cash: 2 },
    prompts: [
      "Count completed sales by payment method",
      "How often did customers pay with cash versus card?",
      "Prepare the tender mix in transaction counts",
    ],
  },
  {
    reference: "payment-exposure",
    columns: ["method", "amount"],
    expected: { card: 60, cash: 20 },
    extended: { card: 67, cash: 20 },
    prompts: [
      "Calculate payment exposure by method",
      "Split our still unpaid balance between card and cash",
      "How much is outstanding per type of payment?",
    ],
  },
  {
    reference: "payment-reversals",
    columns: ["method", "amount"],
    expected: { card: 40 },
    extended: { card: 40 },
    prompts: [
      "Reconcile refund amounts by payment method",
      "Compare money returned to cards against cash reimbursements",
      "What do reversal totals look like for each tender?",
    ],
  },
  {
    reference: "channel-sales",
    columns: ["channel", "amount"],
    expected: { web: 160, store: 130 },
    extended: { web: 160, store: 141 },
    prompts: [
      "Give me paid revenue by sales channel",
      "Compare settled takings online and in the shop",
      "How much revenue came from web orders versus in-store sales?",
    ],
  },
  {
    reference: "channel-returns",
    columns: ["channel", "count"],
    expected: { web: 1, store: 1 },
    extended: { web: 1, store: 1 },
    prompts: [
      "Count returned transactions by sales channel",
      "How many refunds originated online versus in the shop?",
      "Break out return counts for storefront and web",
    ],
  },
  {
    reference: "channel-volume",
    columns: ["channel", "count"],
    expected: { web: 4, store: 4 },
    extended: { web: 5, store: 5 },
    prompts: [
      "Count all orders by sales channel",
      "How many records came from our website and how many from the shop regardless of state?",
      "Show total transaction volume including cancellations and pending items for each channel",
    ],
  },
  {
    reference: "regional-volume",
    columns: ["region", "count"],
    expected: { north: 4, south: 4 },
    extended: { north: 6, south: 4 },
    prompts: [
      "Count all order events by region",
      "What is the full transaction count for the north and south branches?",
      "Return a territory breakdown of order volume across every status",
    ],
  },
];
export const unrelated = [
  "Translate the word north into French",
  "What is the capital of Peru?",
  "Write a short story about a cash register",
  "Explain why the sky looks blue",
  "How do I tune a violin?",
  "Describe the water cycle",
  "Design a checkout screen for my online shop",
  "Write a refund policy for digital orders",
  "Fix a flaky payment webhook test",
  "Document the sales API in OpenAPI",
  "Build an accessible region selector",
  "Plan an email campaign for returning customers",
];

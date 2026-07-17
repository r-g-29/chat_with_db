export interface DemoItem {
  id: string;
  tabLabel: string;
  question: string;
  sql: string;
  table: Array<Record<string, string | number>>;
  answer: string;
}

export const demoQuestions: DemoItem[] = [
  {
    id: 'sales',
    tabLabel: 'Sales & Revenue',
    question: "Show me the top 3 product categories by revenue in Q2.",
    sql: "SELECT category, SUM(revenue) as total_rev\nFROM order_items\nJOIN products ON products.id = order_items.product_id\nWHERE order_items.created_at BETWEEN '2026-04-01' AND '2026-06-30'\nGROUP BY category ORDER BY total_rev DESC LIMIT 3;",
    table: [
      { Category: "Electronics", Orders: 1420, Revenue: "$124,500.00" },
      { Category: "Apparel & Shoes", Orders: 2890, Revenue: "$89,200.00" },
      { Category: "Home & Kitchen", Orders: 980, Revenue: "$54,120.00" }
    ],
    answer: "Electronics led with $124.5k in sales across 1,420 orders, followed closely by Apparel & Shoes."
  },
  {
    id: 'users',
    tabLabel: 'User Signups',
    question: "How many new signups did we have last week, grouped by day?",
    sql: "SELECT DATE_TRUNC('day', created_at) as signup_day, COUNT(id) as signup_count\nFROM users WHERE created_at >= NOW() - INTERVAL '7 days'\nGROUP BY signup_day ORDER BY signup_day ASC;",
    table: [
      { Date: "Mon, Jul 10", Count: 142, Growth: "+12%" },
      { Date: "Wed, Jul 12", Count: 189, Growth: "+21%" },
      { Date: "Fri, Jul 14", Count: 210, Growth: "+27%" },
    ],
    answer: "Friday saw the highest signups with 210 — a 27% increase from Thursday."
  },
  {
    id: 'retention',
    tabLabel: 'Cohort Retention',
    question: "What is our average monthly retention rate for 2025 cohorts?",
    sql: "SELECT cohort_month, AVG(retention_rate) * 100 as avg_retention\nFROM cohort_retention WHERE cohort_month BETWEEN '2025-01-01' AND '2025-12-31'\nGROUP BY cohort_month ORDER BY cohort_month ASC;",
    table: [
      { Cohort: "Jan 2025", Size: "1,200", Month1: "85%", Month3: "72%" },
      { Cohort: "Apr 2025", Size: "1,600", Month1: "89%", Month3: "76%" }
    ],
    answer: "Average month-1 retention is 86.25%, month-3 is 73.0%. April cohort performed strongest."
  },
  {
    id: 'inventory',
    tabLabel: 'Stock Levels',
    question: "List products with stock levels under 50 and their supplier info.",
    sql: "SELECT p.name, p.stock_qty, s.supplier_name\nFROM products p JOIN suppliers s ON p.supplier_id = s.id\nWHERE p.stock_qty < 50 ORDER BY p.stock_qty ASC LIMIT 3;",
    table: [
      { Product: "UltraWireless Mouse", Stock: 12, Supplier: "LogiTech Corp", Status: "Critical" },
      { Product: "VividRGB Keyboard", Stock: 28, Supplier: "RazerTech Inc", Status: "Low Stock" },
    ],
    answer: "UltraWireless Mouse is critical at 12 units. Restocking with LogiTech Corp is recommended immediately."
  },
  {
    id: 'fulfillment',
    tabLabel: 'Order Delays',
    question: "Find order fulfillment delays exceeding 48 hours, sorted by delay.",
    sql: "SELECT order_id, AGE(shipped_at, created_at) as delay_hours\nFROM orders WHERE shipped_at - created_at > INTERVAL '48 hours'\nORDER BY delay_hours DESC LIMIT 3;",
    table: [
      { OrderID: "#ORD-9982", Delay: "56 hours", Carrier: "FedEx Express" },
      { OrderID: "#ORD-9994", Delay: "49 hours", Carrier: "UPS Ground" }
    ],
    answer: "FedEx order #ORD-9982 has the largest delay at 56 hours. Carrier transit times are otherwise normal."
  }
];

const toCurrency = (value) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const buildSources = (monthTag, total) =>
  Array.from({ length: total }, (_, index) => {
    const amount = Number((Math.random() * 12000 + 250).toFixed(2));
    const movement = Number((Math.random() * 9 - 4.5).toFixed(2));
    const direction = movement > 0 ? "up" : movement < 0 ? "down" : "neutral";
    const movementPrefix = movement > 0 ? "+" : "";
    return {
      id: `${monthTag}-${index + 1}`,
      title: `Source ${index + 1}`,
      amount,
      amountLabel: toCurrency(amount),
      allocation: `${Math.max(1, Math.round(Math.random() * 12))}%`,
      category:
        index % 3 === 0 ? "Cash" : index % 3 === 1 ? "Investments" : "Debt",
      direction,
      movementLabel: `${movementPrefix}${movement.toFixed(2)}%`
    };
  });

export const sampleMonths = [
  {
    id: "2026-01",
    month: "January 2026",
    networth: "$412,840.00",
    change: "+2.8%",
    note: "Emergency fund topped up and investment gains held steady.",
    sources: buildSources("jan-2026", 23)
  },
  {
    id: "2025-12",
    month: "December 2025",
    networth: "$401,592.00",
    change: "+1.1%",
    note: "Year-end snapshot with stable asset allocation.",
    sources: buildSources("dec-2025", 18)
  },
  {
    id: "2025-11",
    month: "November 2025",
    networth: "$397,143.00",
    change: "-0.4%",
    note: "Short-term pullback while liabilities remained flat.",
    sources: buildSources("nov-2025", 27)
  }
];

export const getMonthById = (id) =>
  sampleMonths.find((month) => month.id === id);

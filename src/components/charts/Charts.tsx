"use client";

import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { compactKHR, formatKHR, formatPct } from "@/lib/format";

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

// ប្រើពុម្ពអក្សរ Kantumruy Pro ដូចទំព័រ (canvas មិនស្គាល់ CSS variable)
if (typeof document !== "undefined") {
  ChartJS.defaults.font.family = getComputedStyle(document.body).fontFamily;
}
ChartJS.defaults.color = "#57534e";

/** ចំណូល vs ទិញចូល ៧ ថ្ងៃ + Food cost % ក្នុង tooltip */
export function TrendChart({
  labels,
  revenue,
  purchases,
  foodCostCap,
}: {
  labels: string[];
  revenue: number[];
  purchases: number[];
  foodCostCap: number;
}) {
  const data: ChartData<"bar", number[], string> = {
    labels,
    datasets: [
      { label: "ចំណូលលក់", data: revenue, backgroundColor: "#2a9778", borderRadius: 6, maxBarThickness: 28 },
      { label: "ទិញចូល (អនុម័ត)", data: purchases, backgroundColor: "#fbbf24", borderRadius: 6, maxBarThickness: 28 },
    ],
  };
  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { position: "bottom", labels: { boxWidth: 12, boxHeight: 12, usePointStyle: true } },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${formatKHR(ctx.parsed.y)}`,
          footer: (items) => {
            const i = items[0]?.dataIndex ?? 0;
            if (!revenue[i]) return "";
            const pct = (purchases[i] / revenue[i]) * 100;
            return `Food cost: ${formatPct(pct)} ${pct > foodCostCap ? "⚠️" : "✓"}`;
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false } },
      y: { beginAtZero: true, ticks: { callback: (v) => compactKHR(Number(v)) }, grid: { color: "#f0efed" } },
    },
  };
  return (
    <div className="h-64 md:h-72">
      <Bar data={data} options={options} />
    </div>
  );
}

/** ចំណាយតាមប្រភេទ */
export function CategoryDoughnut({ labels, values, colors }: { labels: string[]; values: number[]; colors: string[] }) {
  const data: ChartData<"doughnut", number[], string> = {
    labels,
    datasets: [{ data: values, backgroundColor: colors, borderWidth: 2, borderColor: "#fff" }],
  };
  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "62%",
    plugins: {
      legend: { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, padding: 10 } },
      tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatKHR(ctx.parsed)}` } },
    },
  };
  return (
    <div className="h-64 md:h-72">
      <Doughnut data={data} options={options} />
    </div>
  );
}

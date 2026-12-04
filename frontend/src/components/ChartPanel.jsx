import tokens from '../../../shared/designTokens.json';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';

ChartJS.defaults.font.family = 'Poppins, sans-serif';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend);

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: { backgroundColor: tokens.colors.primaryDark, padding: 10 }
  },
  scales: {
    x: { grid: { display: false }, ticks: { color: tokens.colors.muted } },
    y: { grid: { color: tokens.colors.border }, ticks: { color: tokens.colors.muted }, beginAtZero: true }
  }
};

export function ChartPanel({ title, labels, values, type = 'bar', color = tokens.colors.primary }) {
  const data = {
    labels,
    datasets: [
      {
        data: values,
        borderColor: color,
        backgroundColor: color,
        borderRadius: 6,
        tension: 0.35
      }
    ]
  };
  const Chart = type === 'line' ? Line : Bar;

  return (
    <div className="card p-4">
      <h2 className="font-black">{title}</h2>
      <div className="mt-4 h-72">
        <Chart data={data} options={baseOptions} />
      </div>
    </div>
  );
}

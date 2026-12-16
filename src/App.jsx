import { useEffect, useMemo, useState } from "react";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);

const compact = (value) => value == null ? "—" : Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
const formatted = (value) => value == null ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 });

export default function App() {
  const [country, setCountry] = useState("World");
  const [year, setYear] = useState("latest");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ country });
    if (year !== "latest") params.set("year", year);
    fetch(`/api/dashboard?${params.toString()}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Dashboard request failed.");
        return result;
      })
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [country, year]);

  const trend = data?.trend || [];
  const topCountries = data?.topCountries || [];
  const summary = data?.summary;

  const trendChart = useMemo(() => ({
    labels: trend.map((row) => row.year),
    datasets: [
      { label: "Total energy supply (TWh)", data: trend.map((row) => row.total_energy_twh), borderColor: "#2563eb", backgroundColor: "rgba(37,99,235,.12)", fill: true, tension: .28, pointRadius: 0 },
      { label: "Electricity generation (TWh)", data: trend.map((row) => row.electricity_generation_twh), borderColor: "#0d9488", backgroundColor: "rgba(13,148,136,.08)", fill: false, tension: .28, pointRadius: 0 }
    ]
  }), [trend]);

  const barChart = {
    labels: topCountries.map((row) => row.country),
    datasets: [{ label: "Total energy supply (TWh)", data: topCountries.map((row) => row.total_energy_twh), backgroundColor: "#3b82f6", borderRadius: 6 }]
  };
  const mixChart = {
    labels: (data?.energyMix || []).map((row) => row.label),
    datasets: [{ data: (data?.energyMix || []).map((row) => row.value), backgroundColor: ["#64748b", "#f59e0b", "#0ea5e9", "#8b5cf6", "#10b981"], borderWidth: 0 }]
  };

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <p className="eyebrow">DATAINSIGHTS CORP. · CLOUD ANALYTICS</p>
          <h1>Global Energy Analytics</h1>
          <p className="subtitle">Explore energy supply, electricity generation, and energy sources around the world.</p>
        </div>
        <div className="source-pill">OUR WORLD IN DATA</div>
      </header>

      <section className="toolbar">
        <div className="filter">
          <label htmlFor="country">Country / region</label>
          <select id="country" value={country} onChange={(event) => { setCountry(event.target.value); setYear("latest"); }}>
            {(data?.countries || ["World"]).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        <div className="filter">
          <label htmlFor="year">Observation year</label>
          <select id="year" value={year} onChange={(event) => setYear(event.target.value)}>
            <option value="latest">Latest available</option>
            {(data?.years || []).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <span className="updated">Data source: OWID Energy dataset</span>
      </section>

      {loading && <div className="notice">Loading energy analytics from MongoDB…</div>}
      {error && <div className="notice error">{error}<p>Check your MongoDB environment variables and confirm that the dataset has been imported.</p></div>}

      {data && !loading && <>
        <section className="kpis">
          <KPI label="Total energy supply" value={compact(summary?.total_energy_twh)} unit="TWh" note={`Observation year: ${summary?.year ?? "Not available"}`} />
          <KPI label="Energy supply per person" value={formatted(summary?.total_energy_per_capita_kwh)} unit="kWh/person" note="Annual energy supply per capita" />
          <KPI label="Renewables share" value={summary?.renewables_energy_share_pct == null ? "—" : `${formatted(summary.renewables_energy_share_pct)}%`} unit="" note="Share of total energy supply" />
          <KPI label="Electricity generation" value={compact(summary?.electricity_generation_twh)} unit="TWh" note="Total generated electricity" />
        </section>

        <section className="charts">
          <article className="panel wide">
            <div className="panel-heading"><div><h2>Energy supply over time</h2><p>{country} · annual energy supply and electricity generation</p></div><span className="chart-tag">LINE</span></div>
            <div className="chart-area large"><Line data={trendChart} options={{ responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Terawatt-hours (TWh)" } } } }} /></div>
          </article>
          <article className="panel">
            <div className="panel-heading"><div><h2>Top 10 countries</h2><p>By total energy supply in {data.latestYear ?? "latest year"}</p></div><span className="chart-tag">BAR</span></div>
            <div className="chart-area"><Bar data={barChart} options={{ indexAxis: "y", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, title: { display: true, text: "TWh" } } } }} /></div>
          </article>
          <article className="panel">
            <div className="panel-heading"><div><h2>Energy source mix</h2><p>{country} · {summary?.year ?? "No year selected"}</p></div><span className="chart-tag">DOUGHNUT</span></div>
            <div className="chart-area"><Doughnut data={mixChart} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }} /></div>
          </article>
        </section>

        <section className="panel table-panel">
          <div className="panel-heading"><div><h2>Top countries by total energy supply</h2><p>MongoDB aggregation result · {data.latestYear ?? "latest year"}</p></div></div>
          <div className="table-wrap"><table><thead><tr><th>Rank</th><th>Country</th><th>Year</th><th>Total energy supply (TWh)</th></tr></thead>
            <tbody>{topCountries.map((row, index) => <tr key={row.country}><td>{index + 1}</td><td>{row.country}</td><td>{row.year}</td><td>{formatted(row.total_energy_twh)}</td></tr>)}</tbody>
          </table></div>
        </section>
        <p className="record-note">{formatted(data.records)} country-year records loaded for {country} in MongoDB.</p>
      </>}

      <footer>
        <p>Data: Our World in Data Energy dataset. Values are subject to source revisions and coverage differences.</p>
        <p>Educational project · MongoDB Atlas + Vercel</p>
      </footer>
    </main>
  );
}

function KPI({ label, value, unit, note }) {
  return <article className="kpi"><p>{label}</p><strong>{value}</strong>{unit && <small>{unit}</small>}<span>{note}</span></article>;
}

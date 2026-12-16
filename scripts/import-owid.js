import "dotenv/config";
import { MongoClient } from "mongodb";
import csv from "csv-parser";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";

const INPUT = resolve("data/raw/owid_energy.csv");
const DB_NAME = process.env.MONGODB_DB || "owid_energy_analytics";
const COLLECTION = process.env.MONGODB_COLLECTION || "energy_records";
const MONGODB_URI = process.env.MONGODB_URI;
const BATCH_SIZE = 500;

if (!MONGODB_URI) {
  console.error("Missing MONGODB_URI. Create a .env file using .env.example.");
  process.exit(1);
}

function parseCell(key, value) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const trimmed = String(value).trim();
  if (key === "country" || key === "iso_code") return trimmed;
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? numeric : null;
}

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

async function readCsv() {
  const records = [];
  await new Promise((resolvePromise, reject) => {
    createReadStream(INPUT)
      .pipe(csv())
      .on("data", (row) => {
        const doc = {};
        for (const [key, value] of Object.entries(row)) {
          if (key === "year") {
            const year = Number.parseInt(value, 10);
            doc.year = Number.isFinite(year) ? year : null;
          } else {
            doc[key] = parseCell(key, value);
          }
        }
        if (doc.country && doc.year !== null) records.push(doc);
      })
      .on("end", resolvePromise)
      .on("error", reject);
  });
  return records;
}

async function main() {
  console.log(`Reading ${INPUT}...`);
  const rawRecords = await readCsv();
  if (rawRecords.length < 10000) {
    throw new Error(`Only ${rawRecords.length} usable records found. The assignment requires at least 10,000 rows.`);
  }

  // IQR outlier filtering on annual change in total energy supply.
  // Rows with no annual-change value are kept; the indicator is not available for every year.
  const annualChanges = rawRecords
    .map((row) => row.total_energy_annual_change_pct)
    .filter((value) => value !== null)
    .sort((a, b) => a - b);
  const q1 = quantile(annualChanges, 0.25);
  const q3 = quantile(annualChanges, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  const cleanedRecords = rawRecords.filter((row) => {
    const change = row.total_energy_annual_change_pct;
    return change === null || (change >= lowerFence && change <= upperFence);
  });
  if (cleanedRecords.length < 10000) {
    throw new Error(`Only ${cleanedRecords.length} records remain after cleaning. Adjust the outlier rule to preserve the assignment minimum of 10,000 rows.`);
  }

  // Min-max normalization of total energy supply per person.
  const perCapitaValues = cleanedRecords
    .map((row) => row.total_energy_per_capita_kwh)
    .filter((value) => value !== null);
  const minPerCapita = Math.min(...perCapitaValues);
  const maxPerCapita = Math.max(...perCapitaValues);
  for (const row of cleanedRecords) {
    const value = row.total_energy_per_capita_kwh;
    row.total_energy_per_capita_normalized = value === null || maxPerCapita === minPerCapita
      ? null
      : (value - minPerCapita) / (maxPerCapita - minPerCapita);
  }

  console.log(`Usable source records: ${rawRecords.length}`);
  console.log(`Records excluded by IQR filter: ${rawRecords.length - cleanedRecords.length}`);
  console.log(`Cleaned records to load: ${cleanedRecords.length}`);
  console.log(`Annual-change IQR fences: ${lowerFence.toFixed(3)} to ${upperFence.toFixed(3)} percent`);

  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  try {
    const collection = client.db(DB_NAME).collection(COLLECTION);
    await collection.createIndex({ country: 1, year: 1 }, { unique: true });
    await collection.createIndex({ year: -1, total_energy_twh: -1 });
    await collection.createIndex({ iso_code: 1, year: -1 });

    // Clear the previous import so rerunning the script will not duplicate records.
    await collection.deleteMany({});
    let inserted = 0;
    for (let index = 0; index < cleanedRecords.length; index += BATCH_SIZE) {
      const batch = cleanedRecords.slice(index, index + BATCH_SIZE);
      await collection.insertMany(batch, { ordered: false });
      inserted += batch.length;
      console.log(`Inserted ${inserted} / ${cleanedRecords.length}`);
    }
    console.log(`Import finished. MongoDB document count: ${await collection.countDocuments()}`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

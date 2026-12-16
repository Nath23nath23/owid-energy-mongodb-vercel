
import dns from "node:dns";
import "dotenv/config";
import { MongoClient } from "mongodb";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "owid_energy_analytics";
const collectionName = process.env.MONGODB_COLLECTION || "energy_records";

function escapeCsv(value) {
  if (value === null || value === undefined) return "";

  const text = typeof value === "object"
    ? JSON.stringify(value)
    : String(value);

  return /[",\r\n]/.test(text)
    ? `"${text.replace(/"/g, '""')}"`
    : text;
}

async function main() {
  if (!uri) {
    throw new Error("MONGODB_URI is missing from .env");
  }

  const client = new MongoClient(uri);

  try {
    await client.connect();

    const collection = client
      .db(dbName)
      .collection(collectionName);

    const records = await collection
      .find({}, { projection: { _id: 0 } })
      .toArray();

    if (records.length === 0) {
      throw new Error("No records found in the collection.");
    }

    const columns = [
      ...new Set(records.flatMap(record => Object.keys(record)))
    ];

    const csv = [
      columns.map(escapeCsv).join(","),
      ...records.map(record =>
        columns.map(column => escapeCsv(record[column])).join(",")
      )
    ].join("\n");

    const outputDir = resolve("data", "cleaned");
    mkdirSync(outputDir, { recursive: true });

    const outputFile = resolve(
      outputDir,
      "owid_energy_cleaned.csv"
    );

    writeFileSync(outputFile, csv, "utf8");

    console.log("Export completed successfully!");
    console.log(`Total exported records: ${records.length}`);
    console.log(`Saved to: ${outputFile}`);
  } finally {
    await client.close();
  }
}

main().catch(error => {
  console.error("Export failed:", error);
  process.exit(1);
});

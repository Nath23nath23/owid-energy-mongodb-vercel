import dns from "node:dns";
import { MongoClient } from "mongodb";

// Workaround for Node.js 24.13.x Windows DNS SRV issue
if (process.platform === "win32") {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
}

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "owid_energy_analytics";
const collectionName = process.env.MONGODB_COLLECTION || "energy_records";

async function getCollection() {
  if (!uri) throw new Error("MONGODB_URI is not configured.");
  if (!globalThis.__owidMongoClientPromise) {
    const client = new MongoClient(uri);
    globalThis.__owidMongoClientPromise = client.connect();
  }
  const client = await globalThis.__owidMongoClientPromise;
  return client.db(dbName).collection(collectionName);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    const collection = await getCollection();
    const country = String(req.query.country || "World");
    const requestedYear = req.query.year ? Number(req.query.year) : null;
    const baseMatch = { country };

    const latestOverall = await collection.find({ total_energy_twh: { $ne: null } })
      .sort({ year: -1 }).project({ _id: 0, year: 1 }).limit(1).next();
    const latestYear = latestOverall?.year ?? null;
    const summaryMatch = requestedYear && Number.isFinite(requestedYear)
      ? { country, year: requestedYear }
      : baseMatch;

    const [summary, trend, topCountries, countries, years, recordCount] = await Promise.all([
      collection.find(summaryMatch).sort({ year: -1 }).limit(1).project({ _id: 0 }).next(),
      collection.find({ ...baseMatch, total_energy_twh: { $ne: null } })
        .sort({ year: 1 })
        .project({ _id: 0, year: 1, total_energy_twh: 1, electricity_generation_twh: 1, renewables_energy_twh: 1 })
        .toArray(),
      latestYear === null ? [] : collection.find({
        year: latestYear,
        iso_code: { $regex: "^[A-Z]{3}$" },
        total_energy_twh: { $ne: null }
      }).sort({ total_energy_twh: -1 }).limit(10)
        .project({ _id: 0, country: 1, total_energy_twh: 1, year: 1 }).toArray(),
      collection.distinct("country"),
      collection.distinct("year", baseMatch),
      collection.countDocuments(baseMatch)
    ]);

    const mixFields = [
      ["Coal", "coal_energy_twh"],
      ["Oil", "oil_energy_twh"],
      ["Gas", "gas_energy_twh"],
      ["Nuclear", "nuclear_energy_twh"],
      ["Renewables", "renewables_energy_twh"]
    ];
    const energyMix = summary
      ? mixFields.map(([label, field]) => ({ label, value: summary[field] ?? 0 })).filter((item) => item.value > 0)
      : [];

    return res.status(200).json({
      country,
      summary,
      trend,
      topCountries,
      energyMix,
      countries: ["World", ...countries.filter((name) => name !== "World").sort()],
      years: years.sort((a, b) => b - a),
      latestYear,
      records: recordCount
    });
  } catch (error) {
    console.error("Energy dashboard API error:", error);
    return res.status(500).json({
      error: "Unable to load energy data. Verify that MongoDB is configured and the OWID dataset has been imported."
    });
  }
}

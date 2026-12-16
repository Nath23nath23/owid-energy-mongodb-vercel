
import "dotenv/config";
import dns from "node:dns";
import { MongoClient } from "mongodb";

// DNS configuration used for MongoDB connection
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const client = new MongoClient(process.env.MONGODB_URI);

const DB_NAME = process.env.MONGODB_DB || "owid_energy_analytics";
const COLLECTION_NAME =
  process.env.MONGODB_COLLECTION || "energy_records";

async function runQueries() {
  try {
    await client.connect();

    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    console.log("Connected to MongoDB successfully.");

    // Find the latest available year in country-level records
    const latestYearResult = await collection.aggregate([
      {
        $match: {
          iso_code: {
            $type: "string",
            $not: /^OWID_/
          },
          total_energy_twh: {
            $type: "number"
          }
        }
      },
      {
        $group: {
          _id: null,
          latestYear: { $max: "$year" }
        }
      }
    ]).toArray();

    if (latestYearResult.length === 0) {
      console.log("No country-level energy records found.");
      return;
    }

    const latestYear = latestYearResult[0].latestYear;

    // ==========================================
    // QUERY 1: TOP 10 COUNTRIES BY TOTAL ENERGY
    // ==========================================

    const query1 = await collection.aggregate([
      {
        $match: {
          year: latestYear,
          iso_code: {
            $type: "string",
            $not: /^OWID_/
          },
          total_energy_twh: {
            $type: "number"
          }
        }
      },
      {
        $sort: {
          total_energy_twh: -1
        }
      },
      {
        $limit: 10
      },
      {
        $project: {
          _id: 0,
          iso_code: 1,
          year: 1,
          total_energy_twh: 1,
          country: "$country"
        }
      }
    ]).toArray();

    console.log(
      `\nQUERY 1: TOP 10 COUNTRIES BY TOTAL ENERGY CONSUMPTION (${latestYear})`
    );
    console.table(query1);

    // ==========================================
    // QUERY 2: GLOBAL ENERGY CONSUMPTION OVER YEARS
    // ==========================================

    const query2 = await collection.aggregate([
      {
        $match: {
          iso_code: {
            $type: "string",
            $not: /^OWID_/
          },
          total_energy_twh: {
            $type: "number"
          }
        }
      },
      {
        $group: {
          _id: "$year",
          total_energy_consumption_twh: {
            $sum: "$total_energy_twh"
          }
        }
      },
      {
        $sort: {
          _id: 1
        }
      },
      {
        $project: {
          _id: 0,
          year: "$_id",
          total_energy_consumption_twh: 1
        }
      }
    ]).toArray();

    console.log(
      "\nQUERY 2: GLOBAL ENERGY CONSUMPTION OVER THE YEARS"
    );
    console.table(query2);

    // ==========================================
    // QUERY 3: ENERGY CONSUMPTION BY SOURCE
    // ==========================================

    const query3 = await collection.aggregate([
      {
        $match: {
          year: latestYear,
          iso_code: {
            $type: "string",
            $not: /^OWID_/
          }
        }
      },
      {
        $group: {
          _id: null,

          coal_energy_twh: {
            $sum: { $ifNull: ["$coal_energy_twh", 0] }
          },

          oil_energy_twh: {
            $sum: { $ifNull: ["$oil_energy_twh", 0] }
          },

          gas_energy_twh: {
            $sum: { $ifNull: ["$gas_energy_twh", 0] }
          },

          nuclear_energy_twh: {
            $sum: { $ifNull: ["$nuclear_energy_twh", 0] }
          },

          renewables_energy_twh: {
            $sum: { $ifNull: ["$renewables_energy_twh", 0] }
          }
        }
      },
      {
        $project: {
          _id: 0,
          year: { $literal: latestYear },
          coal_energy_twh: 1,
          oil_energy_twh: 1,
          gas_energy_twh: 1,
          nuclear_energy_twh: 1,
          renewables_energy_twh: 1
        }
      }
    ]).toArray();

    console.log(
      `\nQUERY 3: ENERGY CONSUMPTION BY SOURCE (${latestYear})`
    );
    console.table(query3);

    console.log("\nAll three analytical queries completed.");

  } catch (error) {
    console.error("Error running analytical queries:", error);
  } finally {
    await client.close();
    console.log("MongoDB connection closed.");
  }
}

runQueries();

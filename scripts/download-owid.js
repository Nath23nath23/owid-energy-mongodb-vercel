import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

const DATA_URL = "https://catalog.ourworldindata.org/energy/owid_energy/owid_energy.csv";
const OUTPUT = resolve("data/raw/owid_energy.csv");

async function main() {
  await mkdir(dirname(OUTPUT), { recursive: true });
  console.log("Downloading the Our World in Data Energy dataset...");
  const response = await fetch(DATA_URL);
  if (!response.ok || !response.body) {
    throw new Error(`Dataset download failed: HTTP ${response.status}`);
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(OUTPUT));
  console.log(`Dataset saved to ${OUTPUT}`);
  console.log("You can now upload this original CSV to Google Drive or another accepted cloud storage service for the assignment.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

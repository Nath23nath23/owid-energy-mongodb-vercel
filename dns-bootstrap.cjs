
const dns = require("node:dns");

// Workaround for Windows Node.js 24.13.x SRV lookup issue
dns.setServers(["8.8.8.8", "8.8.4.4"]);

console.log("Using Google DNS for MongoDB connection...");

// Start the original importer after setting DNS
import("./import-owid.js").catch((error) => {
  console.error("Import failed:", error);
  process.exit(1);
});

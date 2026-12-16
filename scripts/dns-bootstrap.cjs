const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

console.log("Using Google DNS for MongoDB connection...");

import("./import-owid.js").catch((error) => {
  console.error("Import failed:", error);
  process.exit(1);
});

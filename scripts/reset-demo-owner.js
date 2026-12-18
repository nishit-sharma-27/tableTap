require("dotenv/config");

const bcrypt = require("bcryptjs");
const mariadb = require("mariadb");
const { createInterface } = require("node:readline/promises");
const { stdin, stdout } = require("node:process");

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL must be set in .env.");
  const databaseUrl = new URL(connectionString);
  if (databaseUrl.protocol !== "mysql:") throw new Error("DATABASE_URL must use the mysql: protocol.");

  const readline = createInterface({ input: stdin, output: stdout });
  let connection;
  try {
    const password = await readline.question("New password for owner@royalhighwaydhaba.in (12+ characters): ");
    if (password.length < 12 || password.length > 128) {
      throw new Error("Password must contain between 12 and 128 characters.");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    connection = await mariadb.createConnection({
      host: databaseUrl.hostname,
      port: Number(databaseUrl.port || 3306),
      user: decodeURIComponent(databaseUrl.username),
      password: decodeURIComponent(databaseUrl.password),
      database: decodeURIComponent(databaseUrl.pathname.replace(/^\//, "")),
    });

    const result = await connection.query(
      "UPDATE users SET password_hash = ? WHERE email = ?",
      [passwordHash, "owner@royalhighwaydhaba.in"],
    );
    if (result.affectedRows !== 1) {
      throw new Error("Expected exactly one seeded demo owner account; no password was changed.");
    }
    console.log("Seeded demo owner password updated.");
  } finally {
    readline.close();
    if (connection) await connection.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

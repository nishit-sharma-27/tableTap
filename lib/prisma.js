import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis;

function redactDatabaseUrl(message) {
  return String(message || "Unknown database error")
    .replace(/(?:mysql|mariadb):\/\/[^\s"'`]+/gi, "[redacted database URL]");
}

function createPrismaResources() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL must be set before creating the Prisma client.");
  }

  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL must be a valid MySQL connection URL.");
  }
  if (url.protocol !== "mysql:") {
    throw new Error("DATABASE_URL must use the mysql: protocol.");
  }

  const targetHost = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const isLoopbackHost = ["localhost", "127.0.0.1", "::1"].includes(targetHost);
  const publicKeyRetrievalSetting = url.searchParams.get("allowPublicKeyRetrieval");
  let allowPublicKeyRetrieval = isLoopbackHost;
  if (publicKeyRetrievalSetting === "true") {
    allowPublicKeyRetrieval = true;
  } else if (publicKeyRetrievalSetting === "false") {
    allowPublicKeyRetrieval = false;
  } else if (publicKeyRetrievalSetting !== null) {
    throw new Error("DATABASE_URL allowPublicKeyRetrieval must be 'true' or 'false'.");
  }

  const adapter = new PrismaMariaDb({
    host: targetHost === "localhost" ? "127.0.0.1" : targetHost,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    connectionLimit: 10,
    connectTimeout: 10_000,
    acquireTimeout: 10_000,
    allowPublicKeyRetrieval,
  }, {
    onConnectionError(error) {
      console.error("[database] MariaDB connection error", {
        code: error.code || "UNKNOWN",
        message: redactDatabaseUrl(error.message),
      });
    },
  });

  return {
    adapter,
    client: new PrismaClient({
      adapter,
      transactionOptions: {
        maxWait: 10_000,
        timeout: 15_000,
      },
    }),
  };
}

const resources = globalForPrisma.prismaResources
  || (globalForPrisma.prisma
    ? { adapter: globalForPrisma.prismaAdapter || null, client: globalForPrisma.prisma }
    : createPrismaResources());

globalForPrisma.prismaResources = resources;
globalForPrisma.prismaAdapter = resources.adapter;
globalForPrisma.prisma = resources.client;

export const prisma = resources.client;

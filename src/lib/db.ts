import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const databaseUrl = new URL(
  process.env.DATABASE_URL ?? "mysql://knoa:knoa_local_password@localhost:3306/knowledge_workbench",
);
const localMysqlHosts = new Set(["localhost", "127.0.0.1", "::1", "mysql"]);
const allowPublicKeyRetrieval = databaseUrl.searchParams.has("allowPublicKeyRetrieval")
  ? databaseUrl.searchParams.get("allowPublicKeyRetrieval") === "true"
  : localMysqlHosts.has(databaseUrl.hostname);

const adapter = new PrismaMariaDb({
  host: databaseUrl.hostname,
  port: Number(databaseUrl.port || 3306),
  user: decodeURIComponent(databaseUrl.username),
  password: decodeURIComponent(databaseUrl.password),
  database: databaseUrl.pathname.slice(1),
  connectionLimit: 10,
  allowPublicKeyRetrieval,
});

export const db = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

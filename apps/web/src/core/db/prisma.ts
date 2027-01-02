import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

function createClient(url: string) {
  // The mariadb driver speaks MySQL too, but expects the mariadb:// scheme.
  const adapter = new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://"));
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaUrl?: string; prismaSchema?: string };

/**
 * Models and fields this bundle was generated with. Dev only. Compared by content, not by class:
 * every page bundle has its own copy of the class, and replacing the client for each copy
 * closed the pool while another page was using it.
 */
const schemaKey =
  process.env.NODE_ENV === "production"
    ? ""
    : JSON.stringify(Object.entries(Prisma).filter(([name]) => name.endsWith("ScalarFieldEnum")).map(([name, fields]) => [name, Object.keys(fields as object)]));

function getClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // Rebuild if .env changed while `next dev` was running (it reloads env, not globals),
  // or `prisma generate` produced new models or fields after a migration.
  if (!globalForPrisma.prisma || globalForPrisma.prismaUrl !== url || globalForPrisma.prismaSchema !== schemaKey) {
    void globalForPrisma.prisma?.$disconnect();
    globalForPrisma.prisma = createClient(url);
    globalForPrisma.prismaUrl = url;
    globalForPrisma.prismaSchema = schemaKey;
  }
  return globalForPrisma.prisma;
}

/**
 * Created on first use, not at import, so a missing DATABASE_URL surfaces
 * inside the caller's try/catch instead of crashing module load.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

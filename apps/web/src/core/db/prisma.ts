import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

function createClient(url: string) {
  // The mariadb driver speaks MySQL too, but expects the mariadb:// scheme.
  const adapter = new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://"));
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaUrl?: string; prismaClass?: typeof PrismaClient };

function getClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // Rebuild if .env changed while `next dev` was running (it reloads env, not globals),
  // or `prisma generate` produced a new client class (new models after a migration).
  // Only in dev: a production build holds several copies of the class (one per bundle), and
  // replacing the client for each of them closed the pool while another page was using it.
  const newClass = process.env.NODE_ENV !== "production" && globalForPrisma.prismaClass !== PrismaClient;
  if (!globalForPrisma.prisma || globalForPrisma.prismaUrl !== url || newClass) {
    void globalForPrisma.prisma?.$disconnect();
    globalForPrisma.prisma = createClient(url);
    globalForPrisma.prismaUrl = url;
    globalForPrisma.prismaClass = PrismaClient;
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

import "dotenv/config";
import prisma from "../src/lib/prisma.js";
import { resetAndSeedAll } from "./seedData.js";

async function main() {
  const result = await resetAndSeedAll(prisma, { includeUserAndSettings: true });
  console.log(
    `Seeded MySQL database: ${result.cabins} cabins, ${result.guests} guests, ${result.bookings} bookings`,
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import { seedTagGlossaryFromLibrary } from "../lib/tag-glossary/seed";
import {
  countTagGlossaryEntries,
  getTagGlossaryEntry,
} from "../lib/tag-glossary/repository";
import { prisma } from "../lib/db/client";

async function main() {
  const seeded = await seedTagGlossaryFromLibrary();
  const count = await countTagGlossaryEntries();
  const noise = await getTagGlossaryEntry("internet-noise");
  console.log(
    JSON.stringify({
      seeded,
      count,
      noise: noise?.origin,
      desc: noise?.description?.slice(0, 80),
    })
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

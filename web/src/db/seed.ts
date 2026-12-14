import "dotenv/config";
import { db } from "./index";
import { voices } from "./schema";
import { VOICE_SEEDS } from "../lib/voices-data";
import { sql } from "drizzle-orm";

async function main() {
  console.log(`Seeding ${VOICE_SEEDS.length} voices...`);
  for (const v of VOICE_SEEDS) {
    await db
      .insert(voices)
      .values({ ...v, isNew: v.isNew ?? false, tags: v.tags })
      .onConflictDoUpdate({
        target: voices.id,
        set: {
          name: v.name,
          edgeVoice: v.edgeVoice,
          gender: v.gender,
          accent: v.accent,
          language: v.language,
          languageCode: v.languageCode,
          category: v.category,
          description: v.description,
          tags: v.tags,
          popularity: v.popularity,
          hue: v.hue,
          isNew: v.isNew ?? false,
        },
      });
  }
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(voices);
  console.log(`Done. voices table now holds ${row.count} rows.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

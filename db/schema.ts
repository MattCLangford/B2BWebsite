import { sql } from "drizzle-orm";
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const enquiries = sqliteTable("enquiries", {
  id: text("id").primaryKey(),
  createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  name: text("name").notNull(),
  email: text("email").notNull(),
  business: text("business").notNull(),
  tools: text("tools").notNull(),
  workflow: text("workflow").notNull(),
}, (table) => [
  index("enquiries_time").on(table.createdAt),
]);

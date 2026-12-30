import {sqliteTable, text, integer} from 'drizzle-orm/sqlite-core';
export const checkouts=sqliteTable("checkouts", {
  fingerprint:text("fingerprint").primaryKey(),
  id:text("id").notNull().unique(),
  owner:text("owner").notNull(),
  channel:text("channel").notNull(),
  mode:text("mode").notNull(),
  state:text("state").notNull(),
  created:integer("created").notNull(),
  expires:integer("expires").notNull(),
  binding:text("binding").notNull(),
  summary:text("summary").notNull(),
  remote:text("remote"),
  receipt:text("receipt"),
});

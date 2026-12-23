/**
 * Database configuration placeholder for FoodRescue.
 *
 * Current runtime status:
 *   FoodRescue currently persists demo user info (`foodRescueUser`) and food
 *   listings (`foodListings`, including optional AI scan metadata) client-side
 *   in browser `localStorage`. No live database connection is required to run
 *   the application.
 *
 * Future relational database migration:
 *   Reference SQL schemas and seed scripts live in `../../database/`.
 *   Set `DATABASE_URL` in your environment when wiring a real database driver
 *   (e.g., PostgreSQL) into `backend/models/`.
 */

const DATABASE_CONFIG = {
  mode: process.env.DATABASE_URL ? "configured" : "localStorage-only",
  url: process.env.DATABASE_URL || "",
  ssl: process.env.DATABASE_SSL === "true",
};

function getDatabaseStatus() {
  return {
    activeStorage: "browser localStorage (client-side)",
    sqlUrlConfigured: Boolean(DATABASE_CONFIG.url),
  };
}

module.exports = {
  DATABASE_CONFIG,
  getDatabaseStatus,
};

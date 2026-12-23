-- FoodRescue Reference Relational Schema (PostgreSQL-compatible)
-- NOTE: The current application persists data client-side in browser localStorage.
-- This schema mirrors the active entities so a relational database can be wired
-- into backend/config/database.js and backend/models/ without changing data contracts.

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY,
    full_name       VARCHAR(150) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   TEXT,
    role            VARCHAR(32) NOT NULL CHECK (role IN ('restaurant', 'ngo', 'volunteer')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS food_listings (
    id                  UUID PRIMARY KEY,
    donor_user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    name                VARCHAR(160) NOT NULL,
    category            VARCHAR(64) NOT NULL CHECK (
                            category IN (
                                'Cooked meal',
                                'Bakery',
                                'Fruits & vegetables',
                                'Dairy',
                                'Snacks',
                                'Beverages',
                                'Packaged food',
                                'Other'
                            )
                        ),
    description         TEXT NOT NULL,
    quantity            INTEGER NOT NULL CHECK (quantity > 0),
    prepared_at         TIMESTAMPTZ,
    available_until     VARCHAR(32) NOT NULL,
    pickup_location     TEXT NOT NULL,
    storage_conditions  VARCHAR(80),
    additional_info     TEXT,
    status              VARCHAR(32) NOT NULL DEFAULT 'available' CHECK (
                            status IN ('available', 'claimed', 'collected')
                        ),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_recognition_metadata (
    id                          UUID PRIMARY KEY,
    food_listing_id             UUID NOT NULL UNIQUE REFERENCES food_listings(id) ON DELETE CASCADE,
    image_ref                   TEXT,
    original_filename           VARCHAR(255),
    overall_category            VARCHAR(64) NOT NULL,
    suggested_description       TEXT,
    visual_observations         JSONB NOT NULL DEFAULT '[]'::jsonb,
    requires_manual_inspection  BOOLEAN NOT NULL DEFAULT FALSE,
    analyzed_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_food_items (
    id                  UUID PRIMARY KEY,
    recognition_id      UUID NOT NULL REFERENCES ai_recognition_metadata(id) ON DELETE CASCADE,
    name                VARCHAR(120) NOT NULL,
    category            VARCHAR(64) NOT NULL,
    confidence          NUMERIC(4, 2) CHECK (confidence >= 0 AND confidence <= 1),
    description         TEXT
);

CREATE INDEX IF NOT EXISTS idx_food_listings_status ON food_listings(status);
CREATE INDEX IF NOT EXISTS idx_food_listings_category ON food_listings(category);
CREATE INDEX IF NOT EXISTS idx_ai_food_items_recognition_id ON ai_food_items(recognition_id);

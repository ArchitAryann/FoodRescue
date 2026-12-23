# FoodRescue Data Model

## Active Runtime Storage

FoodRescue currently stores application state **client-side in browser `localStorage`**. No live database server is required to run the app.

### `localStorage.foodRescueUser`
Stored when registering on `frontend/pages/register.html`:

```json
{
  "name": "string",
  "email": "string",
  "role": "restaurant | ngo | volunteer"
}
```

### `localStorage.foodListings`
Array of food donation records managed by `frontend/services/script.js`:

```json
[
  {
    "id": 1700000000000,
    "name": "Cooked Rice, Dal & Vegetable Curry",
    "quantity": "20",
    "time": "20:30",
    "location": "14 Market Street",
    "category": "Cooked meal",
    "description": "A combination of cooked rice, lentil preparation and vegetable curry.",
    "preparedAt": "",
    "storageConditions": "Kept hot / insulated",
    "additionalInfo": "",
    "status": "available | claimed | collected",
    "aiMetadata": {
      "imageRef": "data:image/jpeg;base64,...",
      "originalFilename": "meal.jpg",
      "recognizedItems": [
        {
          "name": "Cooked rice",
          "category": "Cooked meal",
          "confidence": 0.96,
          "description": "Visible cooked white rice"
        }
      ],
      "overallCategory": "Cooked meal",
      "suggestedDescription": "A combination of cooked rice, lentil preparation and vegetable curry.",
      "visualObservations": [],
      "requiresManualInspection": false,
      "analyzedAt": "2026-12-22T10:00:00.000Z"
    }
  }
]
```

## Future Relational Database Schema

Reference SQL files are provided for migrating from `localStorage` to a relational database (PostgreSQL-compatible):

- `database/schema/schema.sql` — `users`, `food_listings`, `ai_recognition_metadata`, and `ai_food_items`
- `database/seeds/sample_data.sql` — optional sample rows for testing
- `database/migrations/` — place incremental schema migrations here
- `database/procedures/` — place stored procedures or SQL helper functions here

Backend database connection configuration belongs in `backend/config/database.js`.

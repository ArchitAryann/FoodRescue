# FoodRescue

FoodRescue connects restaurants, NGOs, and volunteers to reduce surplus food waste and help feed communities. It also includes an AI-powered Food Scanner and assistant powered by the Gemini API.

## Technology Stack

- **Frontend**: Multi-page HTML5, CSS3, and vanilla JavaScript (served from `frontend/`)
- **Backend**: Node.js (CommonJS), Express 4, `@google/genai` (Gemini Interactions API), `dotenv`
- **Database / Storage**: Browser `localStorage` (active runtime storage), with a PostgreSQL-compatible reference schema prepared in `database/`

## Folder Structure

```text
FoodRescue/
├── frontend/
│   ├── pages/                 # index.html, login.html, register.html, restaurant.html, ngo.html, volunteer.html
│   ├── styles/                # style.css
│   ├── services/              # script.js, foodScanner.js, chatbot.js
│   ├── components/            # Reserved for reusable UI components
│   ├── layouts/               # Reserved for shared layout templates
│   ├── assets/                # Reserved for images/icons
│   ├── hooks/                 # Reserved for client hooks
│   ├── context/               # Reserved for client state/context
│   ├── utils/                 # Reserved for frontend helpers
│   ├── public/                # Reserved for static public files
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── config/                # env.js, database.js
│   ├── controllers/           # ai.controller.js
│   ├── routes/                # ai.routes.js
│   ├── middleware/            # error.middleware.js
│   ├── services/              # gemini.service.js, foodRecognition.service.js
│   ├── validators/            # image.validator.js
│   ├── models/                # Reserved for database models
│   ├── utils/                 # Reserved for backend helpers
│   ├── server.js              # Express entry point
│   ├── .env.example
│   └── package.json
├── database/
│   ├── schema/                # schema.sql (PostgreSQL-compatible reference schema)
│   ├── migrations/            # Reserved for SQL migrations
│   ├── seeds/                 # sample_data.sql
│   ├── procedures/            # Reserved for SQL procedures
│   └── documentation/         # data-model.md
├── .env.example
├── .gitignore
├── bun.lock
├── metadata.json
├── package.json
└── README.md
```

## Setup Instructions

### 1. Install Dependencies

From the project root (using npm or Bun):

```bash
npm install
# or
bun install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (or `backend/.env`) and set your key:

```env
PORT=3000
HOST=0.0.0.0
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-helium
GEMINI_TIMEOUT_MS=25000
DATABASE_URL=
DATABASE_SSL=false
```

Never commit real API keys or `.env` files to Git.

### 3. Database Setup

FoodRescue currently runs using **browser `localStorage`** for demo users (`foodRescueUser`) and donations (`foodListings`, including optional AI scan metadata), so no database server is required to run the app.

When you are ready to adopt a relational database (e.g., PostgreSQL):
1. Review `database/documentation/data-model.md`.
2. Apply `database/schema/schema.sql` (and optionally `database/seeds/sample_data.sql`).
3. Set `DATABASE_URL` in your environment and connect your driver in `backend/config/database.js` and `backend/models/`.

## Commands

Run from the project root:

```bash
npm run dev       # Start the Express server (serves both API and frontend) on port 3000
npm start         # Production start command
npm run backend   # Start backend server directly
npm run frontend  # Run frontend syntax checks
npm run build     # Run frontend and backend verification checks
npm run lint      # Run syntax checks across frontend and backend
```

## Frontend / Backend API Connection

The Express server in `backend/server.js` serves the organized `frontend/` directories at clean root URLs (zero duplicate files):

- `frontend/pages/*` → `/` (`/index.html`, `/login.html`, `/register.html`, `/restaurant.html`, `/ngo.html`, `/volunteer.html`)
- `frontend/styles/*` → `/styles/style.css`
- `frontend/services/*` → `/services/script.js`, `/services/foodScanner.js`, `/services/chatbot.js`
- `frontend/assets/*` → `/assets/...`
- `frontend/public/*` → `/`

API endpoints mounted under `/api`:

- `POST /api/chat` — FoodRescue assistant chatbot
- `POST /api/analyze-image` — AI Food Scanner image analysis (JPEG, JPG, PNG, WEBP, max 8 MB)
- `POST /api/ai/analyze-food` — Semantic alias for `/api/analyze-image`

Frontend service scripts default to same-origin `/api/*` requests. If hosting the frontend separately, set `window.FOODRESCUE_API_BASE` before loading `frontend/services/*.js`.

## Food Safety Note

AI food image recognition provides visual estimates only and cannot detect bacteria, pathogens, or chemical contamination. It does not certify food safety or automatically approve/reject donations. All food safety decisions must follow human inspection and proper food-handling procedures.
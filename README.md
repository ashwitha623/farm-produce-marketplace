# Farm Produce Marketplace API

**Course:** Backend Development Fundamentals (Modules 1–7, Phase 1)  
**Section:** 223 (S-016) | **Group:** LG-2  
**Tag:** `v1-sqlite` (SQLite Phase 1)

A clean, modular REST API where farmers list harvest lots, buyers place orders, and admins publish daily mandi reference prices.

---

## Tech Stack
- **Runtime:** Node.js + Express.js (`express`)
- **Database (Phase 1):** SQLite (`sqlite3`, parameterized queries, foreign keys enabled)
- **Authentication:** `bcryptjs` password hashing + `jsonwebtoken` (JWT)
- **Config:** `dotenv`
- **Files & Streams:** built-in `fs/promises`, `Buffer`, and `stream` (`Transform` + `Writable` + `pipeline`)

---

## Team Ownership (Presentation Order)

| Order | Member | Owned Module / Resource | Key Responsibility |
| :---: | :--- | :--- | :--- |
| **1** | **Samala Ashwitha** | `farmers` + Sales Statement File Task (M6) | Project kick-off overview, Express structure, `farmers` CRUD, JOIN with `users`, `fs/promises` sales statement generation & retrieval |
| 2 | `[Teammate 2]` | `produce-types` + Auth (M4) | Register/login (`bcryptjs` + JWT), `produce-types` CRUD, admin-only RBAC |
| 3 | `[Teammate 3]` | `lots` + Query API | `lots` CRUD, multi-table JOIN, search/filter/sort/pagination |
| 4 | `[Teammate 4]` | `orders` | `orders` CRUD, multi-table JOIN, stock deduction/restoration & role-based status updates |
| 5 | `[Teammate 5]` | `reference-prices` + CSV Stream Task (M7) | `reference-prices` CRUD, mandi CSV stream import (`Transform` + `Writable` + `pipeline`, bad-row reporting) |

*Remaining Section 223 LG-2 members to assign to placeholders 2–5: Sadhu Jahnavi, Sambu Bhavishya, Sampath Uday Kumar, S. Venkata Dattathreya.*

---

## Setup Steps

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env`:
   - Windows PowerShell: `Copy-Item .env.example .env`
   - macOS/Linux: `cp .env.example .env`

   Update `JWT_SECRET` (and optionally admin credentials).

3. **Start the server** (automatically creates SQLite tables + default admin account)
   ```bash
   npm start
   ```
   For auto-reload during development:
   ```bash
   npm run dev
   ```

4. **(Optional) Seed demo data**
   Adds 5 produce types (`Tomato`, `Onion`, `Rice`, `Red Chilli`, `Cotton`), 1 sample farmer, 1 sample buyer, 2 lots, and 1 completed order so the sales statement and CSV stream import can be tested right away:
   ```bash
   npm run seed
   ```

---

## Environment Variables

| Variable | Example | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | Environment mode |
| `DB_PATH` | `./data/marketplace.sqlite` | SQLite database file path |
| `JWT_SECRET` | `replace_with_a_strong_random_secret` | Secret key used to sign/verify JWT tokens |
| `JWT_EXPIRES_IN` | `1d` | JWT expiry duration |
| `ADMIN_NAME` | `System Admin` | Default admin display name |
| `ADMIN_EMAIL` | `admin@marketplace.local` | Default admin login email |
| `ADMIN_PASSWORD` | `Admin@123` | Default admin login password |

### Default Accounts (after `npm run seed`)
- **Admin:** `admin@marketplace.local` / `Admin@123` (created automatically on startup from `.env`)
- **Farmer:** `farmer1@marketplace.local` / `Farmer@123`
- **Buyer:** `buyer1@marketplace.local` / `Buyer@123`

---

## API Response Format

Every endpoint (except `204 No Content` deletes) returns one consistent JSON shape:

**Success**
```json
{
  "success": true,
  "message": "Description of the result.",
  "data": {}
}
```

**Error**
```json
{
  "success": false,
  "message": "Error summary.",
  "errors": ["Optional validation details"]
}
```

---

## Endpoints Table

All routes except `/api/health`, `/api/auth/register`, and `/api/auth/login` require header:  
`Authorization: Bearer <JWT_TOKEN>`

| Method | Endpoint | Roles Allowed | Owner | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Samala Ashwitha | Server health check |
| `POST` | `/api/auth/register` | Public | `[Teammate 2]` | Register a `farmer` or `buyer` (bcrypt password hash) |
| `POST` | `/api/auth/login` | Public | `[Teammate 2]` | Authenticate user and receive JWT |
| `GET` | `/api/auth/me` | Any auth | `[Teammate 2]` | Get currently logged-in user profile |
| `GET` | `/api/farmers` | admin, farmer, buyer | **Samala Ashwitha** | List farmers (JOIN `users` + lot count) |
| `GET` | `/api/farmers/:id` | admin, farmer, buyer | **Samala Ashwitha** | Get single farmer profile (JOIN `users`) |
| `POST` | `/api/farmers` | admin, farmer | **Samala Ashwitha** | Create farmer profile |
| `PUT` | `/api/farmers/:id` | admin, owning farmer | **Samala Ashwitha** | Update farmer profile |
| `DELETE` | `/api/farmers/:id` | admin, owning farmer | **Samala Ashwitha** | Delete farmer profile (`204`) |
| `POST` | `/api/farmers/:id/sales-statement` | admin, owning farmer | **Samala Ashwitha** | **M6 File Task:** Generate sales statement `.txt` using `fs/promises` + `async/await` |
| `GET` | `/api/farmers/:id/sales-statement` | admin, owning farmer | **Samala Ashwitha** | **M6 File Task:** Read generated sales statement `.txt` using `fs/promises` |
| `GET` | `/api/produce-types` | admin, farmer, buyer | `[Teammate 2]` | List all produce types |
| `GET` | `/api/produce-types/:id` | admin, farmer, buyer | `[Teammate 2]` | Get single produce type |
| `POST` | `/api/produce-types` | admin | `[Teammate 2]` | Create produce type |
| `PUT` | `/api/produce-types/:id` | admin | `[Teammate 2]` | Update produce type |
| `DELETE` | `/api/produce-types/:id` | admin | `[Teammate 2]` | Delete produce type (`204`) |
| `GET` | `/api/lots` | admin, farmer, buyer | `[Teammate 3]` | List/query lots (JOIN `farmers`, `produce_types`, `users`). Query params: `search`, `district`, `qualityGrade`, `status`, `minPrice`, `maxPrice`, `sortBy` (`price`\|`harvestDate`), `order` (`asc`\|`desc`), `page`, `limit` |
| `GET` | `/api/lots/:id` | admin, farmer, buyer | `[Teammate 3]` | Get single lot (JOIN) |
| `POST` | `/api/lots` | admin, farmer | `[Teammate 3]` | Create harvest lot |
| `PUT` | `/api/lots/:id` | admin, owning farmer | `[Teammate 3]` | Update lot |
| `DELETE` | `/api/lots/:id` | admin, owning farmer | `[Teammate 3]` | Delete lot (`204`) |
| `GET` | `/api/orders` | admin, farmer, buyer | `[Teammate 4]` | List orders scoped by role (JOIN `lots`, `farmers`, `produce_types`, `users`) |
| `GET` | `/api/orders/:id` | admin, owning farmer/buyer | `[Teammate 4]` | Get single order (JOIN) |
| `POST` | `/api/orders` | admin, buyer | `[Teammate 4]` | Place order (server computes total & deducts lot stock) |
| `PUT` | `/api/orders/:id` | admin, owning farmer/buyer | `[Teammate 4]` | Update status (`cancelled` restores stock) |
| `DELETE` | `/api/orders/:id` | admin, owning buyer | `[Teammate 4]` | Delete non-completed order (`204`) |
| `GET` | `/api/reference-prices` | admin, farmer, buyer | `[Teammate 5]` | List daily reference prices (JOIN `produce_types`) |
| `GET` | `/api/reference-prices/:id` | admin, farmer, buyer | `[Teammate 5]` | Get single reference price (JOIN) |
| `POST` | `/api/reference-prices` | admin | `[Teammate 5]` | Create reference price |
| `PUT` | `/api/reference-prices/:id` | admin | `[Teammate 5]` | Update reference price |
| `DELETE` | `/api/reference-prices/:id` | admin | `[Teammate 5]` | Delete reference price (`204`) |
| `POST` | `/api/reference-prices/import` | admin | `[Teammate 5]` | **M7 Stream Task:** Import mandi CSV via `Readable` → `Transform` → `Writable` (`pipeline`) |

---

## File & Stream Tasks

### M6 – Per-Farmer Sales Statement (`fs/promises`)
- Generates `data/statements/farmer-<id>-sales-statement.txt` asynchronously using `fs/promises` (`mkdir`, `writeFile`, `readFile`, `stat`) and `Buffer.byteLength`.
- No synchronous `fs` calls are used in any handler.
- Errors are handled cleanly (e.g., `404` when reading before generating).

### M7 – Mandi Price Sheet CSV Stream Import (`Transform` + `pipeline`)
- Sample file included: `data/sample-mandi-prices.csv` (contains 5 valid rows and 5 intentionally invalid rows).
- Uses `fs.createReadStream` (or raw `text/csv` request body stream) → `MandiPriceTransform` (handles chunk boundaries, validates columns/date/price order) → `MandiPriceWritable` (inserts/updates SQLite) joined with `stream/promises` `pipeline`.
- Rejected rows are returned in the response **and** saved to `data/rejected-mandi-prices.csv`.
- Call `POST /api/reference-prices/import` as `admin` with JSON `{ "filePath": "data/sample-mandi-prices.csv" }` (or empty body to use the default sample CSV), or send raw `Content-Type: text/csv`.

---

## Error Logging
- Every HTTP request is logged to the console (`method`, `url`, `status`, `duration`).
- Unexpected / `500` errors are appended asynchronously to `logs/error.log` using `fs/promises`.

---

## Postman Collection
Import `postman/farm-produce-marketplace.postman_collection.json` into Postman.
- Set collection variable `baseUrl` (default: `http://localhost:3000`).
- Run the **Auth** login requests first — test scripts automatically save `adminToken`, `farmerToken`, and `buyerToken`.
- Includes both **success** and **failure** cases (`400`, `401`, `403`, `404`, `409`).

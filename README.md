# Farm Produce Marketplace API (Phase 2: MongoDB)

**Course:** Backend Development Fundamentals (Modules 8–10, Phase 2)  
**Section:** 211 (S-016) | **Group:** LG-2  
**Tag:** `v2-mongodb` (MongoDB + Mongoose Phase 2; Phase 1 SQLite is tagged `v1-sqlite`)

A clean, modular REST API where farmers list harvest lots, buyers place orders, and admins publish daily mandi reference prices — powered by **MongoDB + Mongoose**, **JWT authentication**, **RBAC**, **async file handling**, and **CSV streams**.

---

## Tech Stack
- **Runtime:** Node.js + Express.js (`express`)
- **Database (Phase 2):** MongoDB + Mongoose (`mongoose`) — local instance or MongoDB Atlas via `MONGO_URI`
- **Authentication:** `bcryptjs` password hashing + `jsonwebtoken` (JWT)
- **Config:** `dotenv`
- **Files & Streams:** built-in `fs/promises`, `Buffer`, and `stream` (`Transform` + `Writable` + `pipeline`)

---

## Schema Design: Embed vs Reference (M8)

| Model | Relationship Choice | Why |
| :--- | :--- | :--- |
| `Farmer` | **Reference** `user` → `User` (`ObjectId`) | Avoids duplicating user name/email; fetched via `.populate('user')` |
| `Lot` | **Reference** `farmer` → `Farmer`, `produceType` → `ProduceType` | Updates to a farm profile or produce unit reflect everywhere automatically |
| `Order` | **Reference** `lot` → `Lot`, `buyer` → `User` + **snapshot** `unitPrice`, `totalAmount` | References keep relations normalized; price snapshots preserve historical bills if lot price changes later |
| `ReferencePrice` | **Reference** `produceType` → `ProduceType` + unique index `{ produceType, district, priceDate }` | Prevents duplicate daily prices per district while keeping produce metadata normalized |

All schemas enforce Mongoose validation (`required`, `minlength`, `min`, `enum`, regex `match`, unique constraints, and a pre-validate hook for `minPrice <= modalPrice <= maxPrice`).

---

## Team Ownership (Presentation Order)

| Order | Member | Owned Module / Resource | Key Responsibility |
| :---: | :--- | :--- | :--- |
| **1** | **Samala Ashwitha** | `farmers` + Sales Statement File Task (M6) | Project kick-off, `Farmer` Mongoose schema, CRUD with `.populate('user')`, `fs/promises` sales statement generation & retrieval |
| **2** | **Sambu Bhavishya** | `produce-types` + Auth (M4/M10) | `User` & `ProduceType` schemas, register/login (`bcryptjs` + JWT), admin-only RBAC |
| **3** | **S. Venkata Dattathreya** | `lots` + **M9 Query API** | `Lot` schema, CRUD, `GET /api/lots` with filtering, case-insensitive search, sorting & pagination |
| **4** | **Sadhu Jahnavi** | `orders` | `Order` schema, CRUD, stock deduction/restoration & role-based status updates |
| **5** | **Sampath Uday Kumar** | `reference-prices` + CSV Stream Task (M7) | `ReferencePrice` schema, CRUD, mandi CSV stream import (`Transform` + `Writable` + `pipeline`) |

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

   Set `MONGO_URI` (local MongoDB **or** MongoDB Atlas connection string) and a strong `JWT_SECRET`.

3. **Start the server** (connects to MongoDB and ensures the default admin account exists)
   ```bash
   npm start
   ```
   For auto-reload during development:
   ```bash
   npm run dev
   ```

4. **(Optional) Seed demo data**
   Creates 5 produce types (`Tomato`, `Onion`, `Rice`, `Red Chilli`, `Cotton`), 1 sample farmer, 1 sample buyer, 2 lots, and 1 completed order:
   ```bash
   npm run seed
   ```

---

## Environment Variables

| Variable | Example | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | Environment mode |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/farm_produce_marketplace` | Local MongoDB or Atlas `mongodb+srv://...` URI |
| `JWT_SECRET` | `replace_with_a_strong_random_secret` | Secret key used to sign/verify JWT tokens |
| `JWT_EXPIRES_IN` | `1d` | JWT expiry duration |
| `ADMIN_NAME` | `System Admin` | Default admin display name |
| `ADMIN_EMAIL` | `admin@marketplace.local` | Default admin login email |
| `ADMIN_PASSWORD` | `Admin@123` | Default admin login password |

### Default Accounts (after `npm run seed`)
- **Admin:** `admin@marketplace.local` / `Admin@123` (auto-created on startup from `.env`)
- **Farmer:** `farmer1@marketplace.local` / `Farmer@123`
- **Buyer:** `buyer1@marketplace.local` / `Buyer@123`

---

## Endpoints Table

All routes except `/api/health`, `/api/auth/register`, and `/api/auth/login` require header:  
`Authorization: Bearer <JWT_TOKEN>`

| Method | Endpoint | Roles Allowed | Owner | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Samala Ashwitha | Server health check (`phase: "v2-mongodb"`) |
| `POST` | `/api/auth/register` | Public | Sambu Bhavishya | Register a `farmer` or `buyer` (bcrypt hash) |
| `POST` | `/api/auth/login` | Public | Sambu Bhavishya | Login and receive JWT token |
| `GET` | `/api/auth/me` | Any auth | Sambu Bhavishya | Get currently logged-in user |
| `GET` | `/api/farmers` | admin, farmer, buyer | **Samala Ashwitha** | List farmers (`.populate('user')` + lot count) |
| `GET` | `/api/farmers/:id` | admin, farmer, buyer | **Samala Ashwitha** | Get single farmer (`.populate('user')`) |
| `POST` | `/api/farmers` | admin, farmer | **Samala Ashwitha** | Create farmer profile |
| `PUT` | `/api/farmers/:id` | admin, owning farmer | **Samala Ashwitha** | Update farmer profile |
| `DELETE` | `/api/farmers/:id` | admin, owning farmer | **Samala Ashwitha** | Delete farmer profile (`204`) |
| `POST` | `/api/farmers/:id/sales-statement` | admin, owning farmer | **Samala Ashwitha** | **M6 File Task:** Generate `.txt` sales statement (`fs/promises`) |
| `GET` | `/api/farmers/:id/sales-statement` | admin, owning farmer | **Samala Ashwitha** | **M6 File Task:** Read `.txt` sales statement (`fs/promises`) |
| `GET` | `/api/produce-types` | admin, farmer, buyer | Sambu Bhavishya | List produce types |
| `GET` | `/api/produce-types/:id` | admin, farmer, buyer | Sambu Bhavishya | Get single produce type |
| `POST` | `/api/produce-types` | admin | Sambu Bhavishya | Create produce type |
| `PUT` | `/api/produce-types/:id` | admin | Sambu Bhavishya | Update produce type |
| `DELETE` | `/api/produce-types/:id` | admin | Sambu Bhavishya | Delete produce type (`204`) |
| `GET` | `/api/lots` | admin, farmer, buyer | S. Venkata Dattathreya | **M9 Query API:** `search` (case-insensitive produce name), `district`, `qualityGrade`, `status`, `minPrice`, `maxPrice`, `sortBy` (`price`\|`harvestDate`), `order` (`asc`\|`desc`), `page`, `limit` |
| `GET` | `/api/lots/:id` | admin, farmer, buyer | S. Venkata Dattathreya | Get single lot (`.populate()`) |
| `POST` | `/api/lots` | admin, farmer | S. Venkata Dattathreya | Create harvest lot |
| `PUT` | `/api/lots/:id` | admin, owning farmer | S. Venkata Dattathreya | Update lot |
| `DELETE` | `/api/lots/:id` | admin, owning farmer | S. Venkata Dattathreya | Delete lot (`204`) |
| `GET` | `/api/orders` | admin, farmer, buyer | Sadhu Jahnavi | List orders scoped by role (`.populate()`) |
| `GET` | `/api/orders/:id` | admin, owning farmer/buyer | Sadhu Jahnavi | Get single order (`.populate()`) |
| `POST` | `/api/orders` | admin, buyer | Sadhu Jahnavi | Place order (server calculates total & deducts stock) |
| `PUT` | `/api/orders/:id` | admin, owning farmer/buyer | Sadhu Jahnavi | Update order status (`cancelled` restores stock) |
| `DELETE` | `/api/orders/:id` | admin, owning buyer | Sadhu Jahnavi | Delete non-completed order (`204`) |
| `GET` | `/api/reference-prices` | admin, farmer, buyer | Sampath Uday Kumar | List reference prices (`.populate('produceType')`) |
| `GET` | `/api/reference-prices/:id` | admin, farmer, buyer | Sampath Uday Kumar | Get single reference price |
| `POST` | `/api/reference-prices` | admin | Sampath Uday Kumar | Create reference price |
| `PUT` | `/api/reference-prices/:id` | admin | Sampath Uday Kumar | Update reference price |
| `DELETE` | `/api/reference-prices/:id` | admin | Sampath Uday Kumar | Delete reference price (`204`) |
| `POST` | `/api/reference-prices/import` | admin | Sampath Uday Kumar | **M7 Stream Task:** Import mandi CSV via `Readable` → `Transform` → `Writable` (`pipeline`) |

---

## Postman Collection
Import `postman/farm-produce-marketplace-v2.postman_collection.json` into Postman.
- Run the **Auth** login requests first — scripts automatically store `adminToken`, `farmerToken`, and `buyerToken`.
- List/create requests automatically save MongoDB IDs (`farmerId`, `produceTypeId`, `lotId`, `orderId`, `referencePriceId`).
- Covers both success and failure cases (`400`, `401`, `403`, `404`, `409`).

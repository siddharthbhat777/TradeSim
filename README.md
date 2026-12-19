# TradeSim

**A risk-free virtual stock trading simulator built to help beginners learn how real stock markets and trading platforms work.**

Real brokerage apps leave little room for error—one misunderstood order type, margin rule, or currency conversion can cost real money. TradeSim provides a safe, realistic sandbox where users can practice placing trades, managing portfolios, subscribing to IPOs, and observing live market behavior with virtual funds before stepping into real markets.

---

## Key Capabilities

### Trading Engine & Order Book

- **In-Memory Matching Engine:** Per-stock `ReentrantLock`-synchronized `OrderBook` using price-time priority queues with self-trade prevention and price-band circuit checks.
- **Order Types & Time-In-Force:** Supports `MARKET` and `LIMIT` orders across `DAY`, `IOC` (Immediate-or-Cancel), and `GTC` (Good-Til-Cancelled) execution rules, along with pre-trade cost estimates and protected market-buy slippage buffers.
- **Real-Time Market Data:** Live STOMP WebSocket broadcasts (`/topic/market-ticks`, `/topic/index-ticks`), multi-interval OHLCV candle aggregation, and historical CSV daily candle bootstrapping.

### Multi-Currency & Forex Support

- **Dual-Currency Accounting:** Accounts aggregate portfolio equity, P&L, and margin loans in the user's **Base Currency** (`INR` by default), while stocks trade in their exchange's **Native Currency** (such as `INR` on NSE and `USD` on NASDAQ).
- **Multi-Currency Wallets:** Currency-scoped wallet buckets with simulated bank deposits and withdrawals, admin-approved multi-currency upgrades, and cross-currency conversions.
- **Automated FX & Fee Schedules:** Hourly exchange rate sync against the Frankfurter API (anchored to `INR`) and category-based FX conversion fees (`MAJOR`, `MINOR`, `EXOTIC`).

### Portfolio, Margin & Risk Management

- **Base-Currency Rollup:** Tracks realized/unrealized P&L, asset exposure breakdown, and scheduled daily portfolio equity snapshots.
- **Leverage & Liquidation:** Demonstrates how leveraged margin trading works (`5x` default), with automated margin locking/unlocking recorded in an immutable transaction ledger and a scheduled liquidation engine that monitors account health.

### Three Role-Based Workspaces

- **Retail Trader (`USER`):** Live market terminal, interactive candlestick and area charts, order ticket with live estimates, multi-currency wallet, IPO subscription hub (including UPI-style bank-balance mandate locking for Indian accounts), and portfolio risk analytics.
- **Corporate Workspace (`COMPANY_REPRESENTATIVE`):** Dual-mode workspace switcher (Trader Mode & Corporate Mode), representative management, Primary Contact transfers, and **Direct / IPO / Hybrid Listing** workflows with Cap Table allocations and internal maker-checker approvals.
- **Admin Portal (`ADMIN`):** Exchange management with timezone-aware market clocks (ICU4J), stock status controls (`ACTIVE`, `HALTED`, `DELISTED`), market index builder with SEBI rank-based Large/Mid/Small-cap classification for Indian exchanges, centralized approval queues (Listings, IPOs, Multi-Currency Wallets), user management, and bot simulation controls.

### Autonomous Simulation Engine

- **Trading Bots:** Four active strategies (`MARKET_MAKER`, `TREND_FOLLOWER`, `MEAN_REVERTER`, `RETAIL_NOISE`) that keep order books liquid and respond to configurable market regimes (`NORMAL`, `BULL_RUN`, `FLASH_CRASH`, `HIGH_VOLATILITY`) so learners always have an active market to trade against.
- **Corporate Bots:** Autonomous company managers and primary contacts that draft listings, run corporate governance checks, launch IPO offers, subscribe to open issues, and release insider float.
- **Visibility Filtering:** Admin toggle (`ALL`, `HUMANS_ONLY`, `BOTS_ONLY`) to separate human activity from simulated traffic across the platform.

### Security & Custom UI Kit

- **Authentication:** Stateless JWT access tokens paired with SHA-256 hashed, rotating refresh tokens in `HttpOnly` cookies, BCrypt password hashing, and email OTP verification for registration, password resets, and email changes.
- **Custom Design System:** Built from scratch in Angular 21 without external UI component libraries—includes custom charts, tables, drawers, dialogs, dropdowns, sliders, regional currency formatting (`1,00,000.00` and `100,000.00`), and an interactive Platform Guide & Component Library built directly into the app.

---

## Tech Stack

| Layer           | Technologies                                                                                                           |
| :-------------- | :--------------------------------------------------------------------------------------------------------------------- |
| **Backend**     | Java 25, Spring Boot 4.0.1, Spring Security, Spring Data JPA (Hibernate), Spring WebSocket (STOMP), Spring Mail, Maven |
| **Frontend**    | Angular 21 (Standalone Components, Signals, `OnPush`), TypeScript 5.9, RxJS, SCSS                                      |
| **Database**    | PostgreSQL 17 (Production / Docker), H2 In-Memory (Test Profile)                                                       |
| **Testing**     | JUnit 5, Mockito, Spring MockMvc (Backend) · Vitest, jsdom (Frontend)                                                  |
| **DevOps & CI** | Docker (BellSoft Hardened Liberica JRE 25 non-root), Docker Compose, GitHub Actions CI                                 |

---

## Repository Structure

```text
TradeSim/
├── .github/workflows/       # GitHub Actions CI pipeline (test, build, Docker smoke test)
├── tradesim-backend/        # Spring Boot 4 / Java 25 API, matching engine, and bot simulator
│   ├── src/main/java/com/siddharth/tradesim_backend/
│   │   ├── admin/           # Admin dashboard stats & operations
│   │   ├── auth/            # JWT, rotating refresh tokens, OTP & email services
│   │   ├── bot/             # Market seeder, trading strategies & corporate bot engine
│   │   ├── candle/          # Multi-interval OHLCV candles & WebSocket tick broadcasting
│   │   ├── company/         # Company onboarding & representative management
│   │   ├── exchange/        # Exchanges & timezone-aware market clocks
│   │   ├── forex/           # Frankfurter rate sync, country defaults & FX fees
│   │   ├── ipo/             # IPO offers, subscriptions & lottery allotment
│   │   ├── ledger/          # Immutable financial transaction ledger
│   │   ├── listing/         # Direct, IPO & Hybrid listing workflow + Cap Tables
│   │   ├── market_index/    # Benchmark indices & constituent management
│   │   ├── notification/    # Real-time user alerts & admin sync events
│   │   ├── order/           # Lock-based OrderBook, OrderMatchingEngine & order lifecycle
│   │   ├── portfolio/       # Base-currency rollup, exposure & daily snapshots
│   │   ├── position/        # Share holdings & share-locking invariants
│   │   ├── risk/            # Margin ratio monitoring & automated liquidation
│   │   ├── scheduler/       # Forex sync, day-order expiry, snapshots & liquidation jobs
│   │   ├── stock/           # Stock catalog, indicative pricing & market-cap classification
│   │   ├── trading_account/ # Leverage, maintenance margin & margin loans
│   │   ├── user/            # User profiles, role/status management & bank balance
│   │   └── wallet/          # Multi-currency buckets & conversion workflows
│   └── Dockerfile
├── tradesim-frontend/       # Angular 21 SPA, custom UI component library & /docs portal
└── docker-compose.yml       # Local PostgreSQL 17 + containerized backend stack
```

---

## Local Setup

### Prerequisites

- **Java 25** (JDK 25)
- **Node.js 22+** and **npm 11+**
- **PostgreSQL 17** (or **Docker Desktop**)

### 1. Clone the Repository

```bash
git clone [https://github.com/siddharthbhat777/TradeSim.git](https://github.com/siddharthbhat777/TradeSim.git)
cd TradeSim
```

### 2. Configure Environment Variables

Provide the following environment variables for the backend (via your IDE run configuration or the `.env` files referenced by `docker-compose.yml`):

| Variable            | Description                          | Example                                     |
| :------------------ | :----------------------------------- | :------------------------------------------ |
| `DATABASE_URL`      | PostgreSQL JDBC connection URL       | `jdbc:postgresql://localhost:5432/tradesim` |
| `DATABASE_USERNAME` | PostgreSQL username                  | `postgres`                                  |
| `DATABASE_PASSWORD` | PostgreSQL password                  | `your_db_password`                          |
| `JWT_SECRET`        | Base64-encoded 256-bit+ HMAC secret  | `base64-encoded-secret-key`                 |
| `MAIL_USERNAME`     | SMTP sender email (for OTP delivery) | `you@gmail.com`                             |
| `MAIL_PASSWORD`     | SMTP app password                    | `your-app-password`                         |

### 3. Run the Backend

```bash
cd tradesim-backend
./mvnw spring-boot:run
```

The API and WebSocket server start on `http://localhost:8080`. On first boot, `BotMarketSeeder` initializes the **NSE** (`NIFTY50`) and **NASDAQ** (`NDX100`) exchanges, flagship equities, historical daily candles, and autonomous trading/corporate bots (toggleable via `tradesim.bot.seed-on-startup`).

### 4. Run the Frontend

```bash
cd tradesim-frontend
npm install
npm start
```

The Angular application runs at `http://localhost:4200`.

### Running with Docker Compose

Build the backend JAR first, then start PostgreSQL and the backend container together:

```bash
cd tradesim-backend
./mvnw package -DskipTests
cd ..
docker compose up --build
```

---

## Running Tests

**Backend (JUnit 5 + Mockito + H2):**

```bash
cd tradesim-backend
./mvnw clean verify -Dspring.profiles.active=test
```

**Frontend (Vitest):**

```bash
cd tradesim-frontend
npm test
```

---

## CI Pipeline

Every push and pull request to `main` triggers the GitHub Actions CI workflow (`.github/workflows/`), which:

1. Sets up Java 25 (Temurin) with Maven caching.
2. Runs the full backend test suite under the `test` profile (`mvn clean verify`).
3. Packages the executable JAR and builds the hardened BellSoft Liberica JRE 25 Docker image.
4. Starts the container and verifies startup logs before tearing it down.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

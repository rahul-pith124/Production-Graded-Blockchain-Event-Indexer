# Production-Grade Blockchain Event Indexer

A production-oriented EVM blockchain indexer built with **NestJS**, **TypeScript**, **Prisma 7**, **PostgreSQL 17**, **Redis 7**, and **viem**. It fetches Ethereum blocks and transactions from an RPC node, persists them atomically and idempotently in PostgreSQL, maintains a durable indexing cursor, polls sequentially for new blocks, and exposes versioned REST APIs under `/api/v1`.

---

## Project Progress

**Overall Progress:** `8 / 11` Milestones Completed (~73% of Full Stack | 100% of Backend)  
**Target Pace:** `1–2.5 hours` per daily session

| Area                       | Completed | Remaining | Status    |
| :------------------------- | :-------: | :-------: | :-------- |
| **Backend Core & Indexer** |     8     |     0     | Completed |
| **Frontend Explorer**      |     0     |     2     | Planned   |
| **Deployment & Hosting**   |     0     |     1     | Planned   |

---

## What This Project Does

1. **Queued & Sequential Block Ingestion:** Polls the Ethereum RPC (`viem`) on a configurable interval (`INDEXER_POLL_INTERVAL_MS`) and enqueues missed blocks into a Redis-backed **BullMQ** queue (`block-indexing`), where a sequential worker processes them with exponential backoff retries.
2. **Atomic Persistence:** Saves each block, its transactions, its smart contract event logs (`logs`), and the `IndexCheckPoint` cursor inside a single PostgreSQL `$transaction` so block data, logs, and indexing state never drift out of sync.
3. **Idempotent Processing:** Checks `(chainId, blockHash)` before inserting and handles concurrent `P2002` collisions gracefully so duplicate runs never crash or duplicate data.
4. **Durable Cursor & Recovery:** Resumes from `lastProcessedBlock + 1` on restart (or from `INDEXER_START_BLOCK` / chain tip on a fresh database) and protects against backward cursor overwrites.
5. **Versioned REST APIs:** Exposes health checks, block queries (with `BigInt`-safe string serialization), manual block ingestion endpoints, and live checkpoint lag metrics.

---

## Tech Stack

- **Backend Framework:** NestJS 11 (TypeScript)
- **Database & ORM:** PostgreSQL 17, Prisma 7 (`@prisma/adapter-pg`)
- **Cache / Queue Infrastructure:** Redis 7, BullMQ (`@nestjs/bullmq`, `ioredis`)
- **Blockchain RPC Client:** `viem`
- **Validation:** `class-validator`, `class-transformer`, `joi`
- **Containerization:** Docker & Docker Compose

---

## Implemented Endpoints (`/api/v1`)

| Method | Endpoint                                  | Description                                                                                    |
| :----- | :---------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/health`                          | Verifies PostgreSQL and Redis connectivity                                                     |
| `GET`  | `/api/v1/blocks`                          | Lists canonical blocks (`offset`, `limit`, `chainId` query params)                             |
| `GET`  | `/api/v1/blocks/:blockNumber`             | Fetches a single canonical block with its transactions and event logs                          |
| `POST` | `/api/v1/blocks`                          | Manually inserts a single block                                                                |
| `POST` | `/api/v1/blocks/bulk`                     | Manually inserts multiple blocks                                                               |
| `GET`  | `/api/v1/transactions`                    | Lists paginated canonical transactions (`from`, `to`, `address`, `blockNumber`, `chainId`)     |
| `GET`  | `/api/v1/transactions/:hash`              | Fetches a single canonical transaction with block metadata and its event logs                  |
| `GET`  | `/api/v1/logs`                            | Lists paginated canonical event logs (`address`, `topic0`, `blockNumber`, `transactionHash`)   |
| `GET`  | `/api/v1/blockchain/latest-block`         | Fetches current chain tip block number via RPC                                                 |
| `GET`  | `/api/v1/blockchain/latest-block-details` | Fetches and indexes the latest block with transactions and logs                                |
| `GET`  | `/api/v1/blockchain/checkpoint`           | Returns cursor state (`lastProcessedBlock`, `nextBlockToIndex`, `latestBlock`, `blocksBehind`) |

---

## Local Setup & Running

### 1. Start Infrastructure (PostgreSQL + Redis)

```bash
docker compose up -d
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set your `ETHEREUM_RPC_URL` (plus optional indexer settings):

```env
NODE_ENV=development
APP_PORT=3000

DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=blockchain_indexer
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres

REDIS_HOST=localhost
REDIS_PORT=6379

ETHEREUM_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/YOUR_KEY

# Optional Indexer Settings
INDEXER_START_BLOCK=26614287
INDEXER_ENABLED=true
INDEXER_POLL_INTERVAL_MS=12000
```

### 3. Install, Migrate & Run

```bash
npm install
npx prisma migrate dev
npm run build
npm run start:dev
```

---

## Milestones & Task Tracker

> Updated on every milestone/commit to track completed work vs remaining scope.

### Completed Milestones

#### Milestone 1: Project Foundation & Infrastructure

- [x] NestJS setup with `/api/v1` global prefix and global `ValidationPipe`
- [x] Joi `.env` validation (`src/config/env.validation.ts`)
- [x] Docker Compose setup (PostgreSQL 17 + Redis 7) and `InfrastructureModule`
- [x] Health check endpoint (`GET /api/v1/health`)

#### Milestone 2: Core Schema, Block APIs & RPC Ingestion

- [x] `Block` and `Transaction` Prisma models + migrations
- [x] Block endpoints (`GET /api/v1/blocks`, `POST /api/v1/blocks`, `POST /api/v1/blocks/bulk`)
- [x] `viem` `PublicClient` setup and `GET /api/v1/blockchain/latest-block`
- [x] Atomic block + transaction persistence (`saveBlockWithTransactions`) and `GET /api/v1/blockchain/latest-block-details`

#### Milestone 3: Idempotency & Service Refactoring

- [x] Pre-insert idempotency check on `(chainId, blockHash)` with sorted transactions
- [x] `P2002` concurrent-insert fallback and consistent `{ block, transactions }` return shape
- [x] Full `BigInt` serialization in `SerializedBlock` (`gasLimit`, `gasUsed`, `baseFeePerGas`)
- [x] Extract pure helpers (`src/block/block.helper.ts`) and constants (`src/common/constant.global.ts`)

#### Milestone 4: Durable Checkpoint & Continuous Sequential Polling

- [x] Add `IndexCheckPoint` model (`chainId @unique`, `lastProcessedBlock`, `lastProcessedBlockHash`) + migrations
- [x] Unify empty and non-empty block persistence inside `$transaction` with atomic forward-only checkpoint updates
- [x] Add `getCheckPoint`, `getNextBlocktoIndex`, `getCheckpointStatus`, and `GET /api/v1/blockchain/checkpoint`
- [x] Implement `indexBlockByNumber`, batched sequential `syncBlocks` (`isSyncing` lock, max 10 blocks/cycle), and recursive `setTimeout` polling with graceful shutdown (`OnModuleInit` / `OnModuleDestroy` + `app.enableShutdownHooks()`)

#### Milestone 5: Redis Queues & Retries

- [x] Install and configure BullMQ (`@nestjs/bullmq`, `bullmq`, `ioredis`) using the existing Redis setup
- [x] Create `block-indexing` queue and `BlockIndexingProcessor` (`concurrency: 1`) with `@OnWorkerEvent('failed')` failure logging
- [x] Wire `syncBlocks()` to enqueue block jobs with deterministic `jobId` deduplication and exponential backoff retries (`attempts: 5`, `delay: 2000`)
- [x] Verify end-to-end live queue enqueueing and sequential worker processing

#### Milestone 6: Smart Contract Event Logs Indexing

- [x] Add `EventLog` (`logs`) Prisma model + migration (relations to `Block` and `Transaction`, indexes on `address`, `topic0`, `(chainId, blockNumber)`)
- [x] Fetch block logs via `viem` `getLogs({ blockHash })` and map `address`, `topic0..topic3`, `data`, `logIndex`, `transactionHash`
- [x] Persist event logs atomically inside `saveBlockWithTransactions` `$transaction` and return `eventLogs` across all paths
- [x] Verify live indexing of blocks + transactions + event logs in PostgreSQL

#### Milestone 7: Chain Reorganization (Reorg) Handling

- [x] Verify `newBlock.parentHash === checkpoint.lastProcessedBlockHash` before advancing the cursor
- [x] Implement common-ancestor walkback (`MAX_REORG_DEPTH = 64`) when a parent hash mismatch is detected
- [x] Mark orphaned blocks as `isCanonical = false`, clean orphaned logs/transactions atomically, rewind `IndexCheckPoint`, and re-index the canonical branch
- [x] Write Jest unit tests simulating 1-block and multi-block reorgs (`blockchain.service.spec.ts` & `block.service.spec.ts`)

#### Milestone 8: Frontend-Ready Query APIs & CORS

- [x] Add `serializeTransaction` and `serializeEventLog` helpers for JSON-safe `BigInt` responses
- [x] Filter `GET /api/v1/blocks` to canonical blocks and implement `GET /api/v1/blocks/:blockNumber` (block + transactions + logs)
- [x] Implement `GET /api/v1/transactions` (pagination + `from`, `to`, `address`, `blockNumber` filters) and `GET /api/v1/transactions/:hash`
- [x] Implement `GET /api/v1/logs` (pagination + contract `address`, `topic0`, `blockNumber`, `transactionHash` filters)
- [x] Enable CORS in `src/main.ts` (`app.enableCors()`) and add unit tests for `BlockService`, `TransactionService`, and `EventLogService`
- [x] Fix Jest `src/` & `.js` ESM path resolution (`blockchain.service.spec.ts`, `blockchain.controller.spec.ts`, `block.service.spec.ts`)

---

### Upcoming Frontend & Deployment Milestones

#### Milestone 9: Frontend Setup & Live Indexer Dashboard _(Session 9 — ~2 hrs)_

- [ ] Initialize React / Next.js frontend project with clean component structure and API client
- [ ] Build Live Indexer Overview page: chain health, checkpoint cursor (`lastProcessedBlock`, `latestBlock`, `blocksBehind`), and auto-refreshing latest blocks table

#### Milestone 10: Explorer Views (Blocks, Transactions & Event Logs) _(Session 10 — ~2–2.5 hrs)_

- [ ] Build Blocks list (paginated) and Block Detail page (`/blocks/:blockNumber`) showing block metadata, transactions, and logs
- [ ] Build Transactions Explorer with `from` / `to` address filter and Transaction Detail view
- [ ] Build Event Logs Explorer with contract `address` and `topic0` filtering + formatted log viewer

#### Milestone 11: Production Dockerization & Free VPS Hosting _(Session 11 — ~2 hrs)_

- [ ] Add `DATABASE_URL` / `REDIS_URL` env support and production Dockerfiles / Compose setup
- [ ] Deploy Postgres + Redis + Backend + Frontend on a free VPS (or free PaaS + Neon/Upstash stack)
- [ ] Configure Caddy/Nginx reverse proxy + free domain (`DuckDNS` / `sslip.io`) with automatic HTTPS and run end-to-end verification

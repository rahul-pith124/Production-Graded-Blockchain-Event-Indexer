---
trigger: always_on
---

# Project Context: Production-Grade Blockchain Event Indexer

## 1. Project Overview

We are building a full-stack **Production-Grade Blockchain Event Indexer** (`Production-Graded-Blockchain-Event-Indexer` backend + `Production-Graded-Blockchain-Event-Indexer-Frontend` Next.js explorer) that fetches blocks, transactions, and smart contract event logs from EVM blockchains, persists them reliably in PostgreSQL, handles chain reorganizations, exposes versioned REST APIs, and presents them in a Next.js explorer UI.

## 2. Tech Stack & Tooling

- **Backend Framework:** NestJS 11 (TypeScript) on port `3000`
- **Database:** PostgreSQL 17 (via Docker)
- **ORM:** Prisma 7.10.x with `@prisma/adapter-pg` (generated client output at `src/generated/prisma`)
- **Cache / Queue:** Redis 7 (via Docker) + BullMQ (`@nestjs/bullmq`, `bullmq`, `ioredis`)
- **Blockchain Client:** `viem` (`createPublicClient`, `http`, `mainnet`)
- **Validation:** `class-validator`, `class-transformer`, and `joi` (for `.env` validation)
- **Frontend (Starting Next):** Next.js (TypeScript + Tailwind CSS + App Router) on port `3001`, located at `/Users/rahulpithadia/Documents/Projects/Production-Graded-Blockchain-Event-Indexer-Frontend`

## 3. Architecture & Coding Conventions

- **Global API Prefix:** `/api/v1` + `app.enableCors()` + `app.enableShutdownHooks()` (configured in `src/main.ts`)
- **Primary Keys:** Always use `UUID` (`@id @default(uuid()) @db.Uuid`) for internal database IDs.
- **BigInt Handling:** Store chain IDs, block numbers, gas fields, and timestamps as `BigInt` in PostgreSQL, and `value` (Wei) as `String`. Always serialize `BigInt` fields to `string` before returning JSON responses (`serializeBlock`, `serializeTransaction`, `serializeEventLog` in `src/block/block.helper.ts`).
- **Separation of Responsibilities:**
    - `BlockchainService` (`src/blockchain/`): Handles multi-chain RPC connections via `viem`, recursive `setTimeout` polling (`syncBlocks`), per-chain BullMQ `Queue`/`Worker` management (`block-indexing-<chainId>`, `concurrency: 1` per chain, retries/backoff), and reorg walkback (`handleReorg`).
    - `BlockService` (`src/block/`): Handles Prisma queries, idempotent atomic `$transaction` persistence (`Block` + `Transaction` + `EventLog` + forward-only `IndexCheckPoint`), and `rollBackToBlock`.
    - `TransactionService` (`src/transaction/`) & `EventLogService` (`src/event-log/`): Canonical paginated query APIs with case-insensitive hex filtering.
    - `DatabaseModule` (`src/database/`) & `InfrastructureModule` (`src/infrastructure/`).
- **Future RAG / pgvector Readiness:** Keep raw/structured blockchain tables (`blocks`, `transactions`, `logs`) strictly normalized and separate from any future AI/embedding tables.

## 4. What Is Already Implemented (Milestones 1–8 Complete — Backend 100% Done)

1. **Foundation & Infra:** NestJS setup, Joi `.env` validation, Docker Compose (Postgres 17 + Redis 7), `ValidationPipe`, CORS, shutdown hooks, and `GET /api/v1/health`.
2. **Prisma Schema & Migrations:**
    - `Block` (`blocks`), `Transaction`, `IndexCheckPoint` (`index_check_points`), and `EventLog` (`logs`).
3. **Ingestion, Idempotency, Queues & Reorg Handling:**
    - Idempotent `(chainId, blockHash)` checks + `P2002` concurrency fallback.
    - Durable forward-only `IndexCheckPoint` cursor + recursive `setTimeout` sequential poller.
    - BullMQ `block-indexing` queue (`attempts: 5`, exponential backoff `2000ms`, `concurrency: 1` worker).
    - `viem` `getLogs({ blockHash })` event log ingestion inside atomic `$transaction`.
    - Common-ancestor reorg detection & `rollBackToBlock` (`isCanonical = false`, orphaned logs/txs cleanup, checkpoint rewind), verified with mocked Jest unit tests (`npm test`: 6 suites, 17 tests passing).
4. **All Backend REST Endpoints (`/api/v1`):**
    - `GET /api/v1/health`
    - `GET /api/v1/blocks` (canonical blocks, `offset`, `limit`, `chainId`)
    - `GET /api/v1/blocks/:blockNumber` (`{ block, transactions, eventLogs }`)
    - `POST /api/v1/blocks` & `POST /api/v1/blocks/bulk`
    - `GET /api/v1/transactions` (`offset`, `limit`, `from`, `to`, `address`, `blockNumber`, `chainId`)
    - `GET /api/v1/transactions/:hash` (`{ transaction, blockNumber, blockHash, blockTimestamp, eventLogs }`)
    - `GET /api/v1/logs` (`offset`, `limit`, `address`, `topic0`, `blockNumber`, `transactionHash`, `chainId`)
    - `GET /api/v1/blockchain/chains`, `GET /api/v1/blockchain/checkpoints`, `GET /api/v1/blockchain/latest-block`, `GET /api/v1/blockchain/latest-block-details`, `GET /api/v1/blockchain/checkpoint` (multi-chain via `SUPPORTED_CHAINS` in `src/config/chains.config.ts`: Ethereum, Sepolia, Base, Arbitrum, Polygon)

## 5. Current Step & Immediate Next Tasks

- **Current Milestone (In Progress):** **Milestone 9 — Frontend Setup & Live Indexer Dashboard** (in `Production-Graded-Blockchain-Event-Indexer-Frontend` using Next.js App Router + TypeScript + Tailwind CSS on port `3001`).
- **Upcoming Roadmap:**
    1. **Milestone 9:** Next.js setup (`NEXT_PUBLIC_API_BASE_URL=http://localhost:3000/api/v1`, port `3001`), typed API client, and Live Indexer Overview Dashboard (`/`).
    2. **Milestone 10:** Explorer pages (`/blocks`, `/blocks/[blockNumber]`, `/transactions`, `/transactions/[hash]`, `/logs` with contract `address` & `topic0` search).
    3. **Milestone 11:** Production Dockerization & Free VPS Deployment (Postgres + Redis + Backend + Frontend behind Caddy/Nginx + free domain like DuckDNS/sslip.io).
- **Progress Tracking Rule:** Whenever a milestone or sub-task is completed and committed, update `README.md` (`Production-Graded-Blockchain-Event-Indexer/README.md`) to mark it `[x]`.

## 6. Assistant Guidance Rules

- Act as a senior mentor (in Hinglish/English matching the user): explain *why* and *what* to build step-by-step rather than dumping full code files blindly.
- Keep explanations simple, concrete, and non-vague — let the user write the implementation and review their code for types, edge cases, and production readiness unless the user explicitly asks to write a part.
- Keep explanations practical and grounded in the existing codebase.

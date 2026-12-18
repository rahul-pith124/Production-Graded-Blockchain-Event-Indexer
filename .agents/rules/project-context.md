---
trigger: always_on
---

# Project Context: Production-Grade Blockchain Event Indexer

## 1. Project Overview

We are building a **Production-Grade Blockchain Event Indexer** backend that fetches blocks, transactions, and smart contract event logs from EVM blockchains, persists them reliably in PostgreSQL, and exposes versioned REST APIs.

## 2. Tech Stack & Tooling

- **Framework:** NestJS (TypeScript)
- **Database:** PostgreSQL 17 (via Docker)
- **ORM:** Prisma 7.10.0 with `@prisma/adapter-pg` (generated client output at `src/generated/prisma`)
- **Cache / Queue:** Redis 7 (via Docker)
- **Blockchain Client:** `viem` (`createPublicClient`, `http`, `mainnet`)
- **Validation:** `class-validator`, `class-transformer`, and `joi` (for `.env` validation)

## 3. Architecture & Coding Conventions

- **Global API Prefix:** `/api/v1` (configured in `src/main.ts`)
- **Primary Keys:** Always use `UUID` (`@id @default(uuid()) @db.Uuid`) for internal database IDs.
- **BigInt Handling:** Store chain IDs, block numbers, gas fields, and timestamps as `BigInt` in PostgreSQL, and `value` (Wei) as `String`. Always serialize `BigInt` fields to `string` before returning JSON responses.
- **Separation of Responsibilities:**
    - `BlockchainService` (`src/blockchain/`): Handles RPC connections via `viem` and maps raw RPC responses to internal types.
    - `BlockService` (`src/block/`): Handles Prisma database queries, validation errors (`P2002` -> `409 Conflict` for manual APIs), and atomic persistence (`$transaction()`).
    - `DatabaseModule` (`src/database/`): Global module providing `PrismaService`.
    - `InfrastructureModule` (`src/infrastructure/`): Manages direct PG/Redis health checks exposed at `GET /api/v1/health`.
- **Future RAG / pgvector Readiness:** Keep raw/structured blockchain tables (`blocks`, `transactions`, future `logs`) strictly normalized and separate from any future AI/embedding tables (`documents`, `embeddings`).

## 4. What Is Already Implemented

1. **Foundation:** NestJS setup, Joi `.env` validation, Docker Compose (Postgres + Redis), global `ValidationPipe`, structured NestJS `Logger`, and `/api/v1/health`.
2. **Prisma Schema & Migrations:**
    - `Block` (`blocks` table): `id` (UUID), `chainId`, `blockNumber`, `blockHash`, `parentHash`, `blockTimestamp`, `isCanonical`, `feeRecipient`, `gasLimit`, `gasUsed`, `baseFeePerGas`, `stateRoot`, `transactionsRoot`, `receiptsRoot`, `logsBloom`, `extraData`, unique `(chainId, blockHash)`, index `(chainId, blockNumber)`.
    - `Transaction` (`Transaction` table): `id` (UUID), `chainId`, `blockId` (FK), `transactionHash`, `transactionIndex`, `from`, `to` (nullable), `value` (String), `nonce`, `gas`, `gasPrice`, `input`, `transactionType`, `maxFeePerGas`, `maxPriorityFeePerGas`, unique `(chainId, transactionHash)`, unique `(blockId, transactionIndex)`, indexes `(chainId, from)` and `(chainId, to)`.
3. **Endpoints:**
    - `GET /api/v1/health`
    - `GET /api/v1/blocks` (supports `offset`, `limit` default 10 max 100, and `chainId` filter)
    - `POST /api/v1/blocks` & `POST /api/v1/blocks/bulk`
    - `GET /api/v1/blockchain/latest-block` & `GET /api/v1/blockchain/latest-block-details`
4. **Atomic Block + Transaction Ingestion:** `BlockchainService.indexLatestBlock()` fetches the latest Ethereum block with transactions, maps fields, and calls `BlockService.saveBlockWithTransactions()` (uses normal `create` if `transactions.length === 0`, otherwise Prisma `$transaction`).

## 5. Current Step & Immediate Next Tasks

- **Current Task (In Progress):** Implement **Idempotency** in `BlockService.saveBlockWithTransactions()`. Before inserting, check if `(chainId, blockHash)` already exists using `findUnique`. If it exists, skip insertion and return the existing serialized block instead of throwing a `409 Conflict` during automated indexing.
- **Upcoming Roadmap:**
    1. **Checkpoint / Indexing Cursor:** Track `lastProcessedBlock` and `lastProcessedHash` per `chainId` so the indexer knows where to start and resume after restarts.
    2. **Continuous Polling & Sequential Block Processing:** Automatically poll for new blocks and process missing block ranges sequentially.
    3. **Redis Queues & Retries:** Offload block processing jobs with retry/backoff for RPC failures or rate limits.
    4. **Event Logs & Reorg Handling:** Index smart contract event logs and handle chain reorganizations using `parentHash` and `isCanonical`.

## 6. Assistant Guidance Rules

- Act as a senior backend mentor: explain _why_ and _what_ to build step-by-step rather than dumping full code files blindly.
- Let the user write the implementation and review their code for types, edge cases, and production readiness.
- Keep explanations practical and grounded in the existing codebase.

-- CreateTable
CREATE TABLE "blocks" (
    "id" UUID NOT NULL,
    "chainId" BIGINT NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "blockHash" VARCHAR(66) NOT NULL,
    "parentHash" VARCHAR(66) NOT NULL,
    "blockTimestamp" BIGINT NOT NULL,
    "isCanonical" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "blocks_chainId_blockNumber_idx" ON "blocks"("chainId", "blockNumber");

-- CreateIndex
CREATE UNIQUE INDEX "blocks_chainId_blockHash_key" ON "blocks"("chainId", "blockHash");

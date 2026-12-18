-- CreateTable
CREATE TABLE "logs" (
    "id" UUID NOT NULL,
    "chainId" BIGINT NOT NULL,
    "blockId" UUID NOT NULL,
    "transactionId" UUID NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "blockHash" VARCHAR(66) NOT NULL,
    "transactionHash" VARCHAR(66) NOT NULL,
    "transactionIndex" INTEGER NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "topic0" VARCHAR(66),
    "topic1" VARCHAR(66),
    "topic2" VARCHAR(66),
    "topic3" VARCHAR(66),
    "data" TEXT NOT NULL,
    "removed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "logs_chainId_address_idx" ON "logs"("chainId", "address");

-- CreateIndex
CREATE INDEX "logs_chainId_topic0_idx" ON "logs"("chainId", "topic0");

-- CreateIndex
CREATE INDEX "logs_chainId_blockNumber_idx" ON "logs"("chainId", "blockNumber");

-- CreateIndex
CREATE UNIQUE INDEX "logs_blockId_logIndex_key" ON "logs"("blockId", "logIndex");

-- AddForeignKey
ALTER TABLE "logs" ADD CONSTRAINT "logs_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "blocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logs" ADD CONSTRAINT "logs_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

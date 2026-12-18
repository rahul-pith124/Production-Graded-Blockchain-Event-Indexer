-- AlterTable
ALTER TABLE "blocks" ADD COLUMN     "baseFeePerGas" BIGINT,
ADD COLUMN     "extraData" VARCHAR(66),
ADD COLUMN     "feeRecipient" VARCHAR(42),
ADD COLUMN     "gasLimit" BIGINT,
ADD COLUMN     "gasUsed" BIGINT,
ADD COLUMN     "logsBloom" VARCHAR(514),
ADD COLUMN     "receiptsRoot" VARCHAR(66),
ADD COLUMN     "stateRoot" VARCHAR(66),
ADD COLUMN     "transactionsRoot" VARCHAR(66);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" UUID NOT NULL,
    "chainId" BIGINT NOT NULL,
    "blockId" UUID NOT NULL,
    "transactionHash" VARCHAR(66) NOT NULL,
    "transactionIndex" INTEGER NOT NULL,
    "from" VARCHAR(42) NOT NULL,
    "to" VARCHAR(42),
    "value" TEXT NOT NULL,
    "nonce" BIGINT NOT NULL,
    "gas" BIGINT NOT NULL,
    "gasPrice" BIGINT,
    "input" TEXT NOT NULL,
    "transactionType" INTEGER,
    "maxFeePerGas" BIGINT,
    "maxPriorityFeePerGas" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Transaction_chainId_from_idx" ON "Transaction"("chainId", "from");

-- CreateIndex
CREATE INDEX "Transaction_chainId_to_idx" ON "Transaction"("chainId", "to");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_chainId_transactionHash_key" ON "Transaction"("chainId", "transactionHash");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_blockId_transactionIndex_key" ON "Transaction"("blockId", "transactionIndex");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "blocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

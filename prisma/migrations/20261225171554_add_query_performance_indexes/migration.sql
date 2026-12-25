-- CreateIndex
CREATE INDEX "blocks_isCanonical_blockNumber_idx" ON "blocks"("isCanonical", "blockNumber" DESC);

-- CreateIndex
CREATE INDEX "blocks_chainId_isCanonical_blockNumber_idx" ON "blocks"("chainId", "isCanonical", "blockNumber" DESC);

-- CreateIndex
CREATE INDEX "logs_blockNumber_logIndex_idx" ON "logs"("blockNumber" DESC, "logIndex");

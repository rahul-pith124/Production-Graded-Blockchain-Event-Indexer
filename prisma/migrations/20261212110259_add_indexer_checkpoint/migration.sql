-- CreateTable
CREATE TABLE "index_check_points" (
    "id" UUID NOT NULL,
    "lastProcessedBlock" BIGINT NOT NULL,
    "lastProcessedBlockHash" VARCHAR(66) NOT NULL,
    "chainId" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "index_check_points_pkey" PRIMARY KEY ("id")
);

/*
  Warnings:

  - A unique constraint covering the columns `[chainId]` on the table `index_check_points` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "index_check_points_chainId_key" ON "index_check_points"("chainId");

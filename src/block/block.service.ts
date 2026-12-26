import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { mainnet } from 'viem/chains';
import { PrismaService } from '../database/prisma.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { Prisma } from '../generated/prisma/client';
import { GetBlocksDto } from './dto/get-blocks.dto';
import {
    BlockDetail,
    EventLogDetail,
    TransactionDetail,
} from '../common/common.types';
import {
    handlePrismaError,
    SerializedBlock,
    SerializedEventLog,
    SerializedTransaction,
    serializeBlock,
    serializeEventLog,
    serializeTransaction,
    toBlockCreateInput,
    toCreateInput,
    toTransactionCreateManyInput,
    toEventLogCreateManyInput,
} from './block.helper';

export type {
    SerializedBlock,
    SerializedEventLog,
    SerializedTransaction,
} from './block.helper';

export interface BlockWithDetailsResponse {
    block: SerializedBlock;
    transactions: SerializedTransaction[];
    eventLogs: SerializedEventLog[];
}

export interface CreateBlocksResponse {
    count: number;
    blocks: SerializedBlock[];
}

@Injectable()
export class BlockService {
    constructor(private readonly prisma: PrismaService) {}
    private readonly logger = new Logger(BlockService.name);
    private readonly txOptions = { maxWait: 10_000, timeout: 30_000 };

    async findAll(query: GetBlocksDto): Promise<SerializedBlock[]> {
        const where: Prisma.BlockWhereInput = {
            isCanonical: true,
            ...(query.chainId ? { chainId: BigInt(query.chainId) } : {}),
        };
        const blocks = await this.prisma.block.findMany({
            orderBy: {
                blockNumber: 'desc',
            },
            where,
            skip: query.offset,
            take: query.limit,
        });

        return blocks.map((block) => serializeBlock(block));
    }

    async findByBlockNumber(
        blockNumber: string,
        chainId?: string,
    ): Promise<BlockWithDetailsResponse> {
        const resolvedChainId = chainId ? BigInt(chainId) : BigInt(mainnet.id);
        const block = await this.prisma.block.findFirst({
            where: {
                chainId: resolvedChainId,
                blockNumber: BigInt(blockNumber),
                isCanonical: true,
            },
            include: {
                transactions: {
                    orderBy: {
                        transactionIndex: 'asc',
                    },
                },
                eventLogs: {
                    orderBy: {
                        logIndex: 'asc',
                    },
                },
            },
        });

        if (!block) {
            throw new NotFoundException(
                `Canonical block ${blockNumber} not found`,
            );
        }

        const { transactions, eventLogs, ...blockData } = block;
        return {
            block: serializeBlock(blockData),
            transactions: transactions.map((tx) => serializeTransaction(tx)),
            eventLogs: eventLogs.map((log) => serializeEventLog(log)),
        };
    }

    async create(createBlockDto: CreateBlockDto): Promise<SerializedBlock> {
        try {
            const block = await this.prisma.block.create({
                data: toCreateInput(createBlockDto),
            });

            return serializeBlock(block);
        } catch (error: unknown) {
            handlePrismaError(
                error,
                'A block with this chainId and blockHash already exists',
            );
        }
    }

    async createMany(
        createBlockDtos: CreateBlockDto[],
    ): Promise<CreateBlocksResponse> {
        try {
            const blocks = await this.prisma.block.createManyAndReturn({
                data: createBlockDtos.map((dto) => toCreateInput(dto)),
            });

            return {
                count: blocks.length,
                blocks: blocks.map((block) => serializeBlock(block)),
            };
        } catch (error: unknown) {
            handlePrismaError(
                error,
                'One or more blocks with the given chainId and blockHash already exist',
            );
        }
    }

    private async findExistingBlockWithTransactions(
        chainId: bigint,
        blockHash: string,
    ) {
        const existingBlock = await this.prisma.block.findUnique({
            where: {
                chainId_blockHash: {
                    chainId,
                    blockHash,
                },
            },
            include: {
                transactions: {
                    orderBy: {
                        transactionIndex: 'asc',
                    },
                },
                eventLogs: {
                    orderBy: {
                        logIndex: 'asc',
                    },
                },
            },
        });

        if (!existingBlock) {
            return null;
        }

        const { transactions, eventLogs, ...block } = existingBlock;
        return {
            block: serializeBlock(block),
            transactions: transactions.map((tx) => serializeTransaction(tx)),
            eventLogs: eventLogs.map((log) => serializeEventLog(log)),
        };
    }

    async saveBlockWithTransactions(
        blockDetail: BlockDetail,
        transactionDetails: TransactionDetail[],
        eventLogDetails: EventLogDetail[],
        includeDetails = true,
    ) {
        try {
            if (
                blockDetail.blockNumber === null ||
                blockDetail.blockHash === null
            ) {
                throw new Error(
                    'Cannot save a pending block without blockNumber and blockHash',
                );
            }

            if (includeDetails) {
                const existingBlock =
                    await this.findExistingBlockWithTransactions(
                        blockDetail.chainId,
                        blockDetail.blockHash,
                    );

                if (existingBlock) {
                    this.logger.debug(
                        `Block ${blockDetail.blockNumber} (${blockDetail.blockHash}) already exists, skipping insert`,
                    );
                    return existingBlock;
                }
            } else {
                const existingBlock = await this.prisma.block.findUnique({
                    where: {
                        chainId_blockHash: {
                            chainId: blockDetail.chainId,
                            blockHash: blockDetail.blockHash,
                        },
                    },
                });

                if (existingBlock) {
                    this.logger.debug(
                        `Block ${blockDetail.blockNumber} (${blockDetail.blockHash}) already exists, skipping insert`,
                    );
                    return {
                        block: serializeBlock(existingBlock),
                        transactions: [],
                        eventLogs: [],
                    };
                }
            }

            const blockData = toBlockCreateInput({
                ...blockDetail,
                blockNumber: blockDetail.blockNumber,
                blockHash: blockDetail.blockHash,
            });

            const tx = await this.prisma.$transaction(async (tx) => {
                const block = await tx.block.create({
                    data: blockData,
                });

                let insertedTxs: SerializedTransaction[] = [];
                const txIdsByHash = new Map<string, string>();

                if (transactionDetails.length > 0) {
                    const txCreateData = transactionDetails.map((transaction) =>
                        toTransactionCreateManyInput(
                            transaction,
                            blockDetail.chainId,
                            block.id,
                        ),
                    );

                    if (includeDetails) {
                        const transactions =
                            await tx.transaction.createManyAndReturn({
                                data: txCreateData,
                            });
                        for (const transaction of transactions) {
                            txIdsByHash.set(
                                transaction.transactionHash.toLowerCase(),
                                transaction.id,
                            );
                        }
                        insertedTxs = transactions.map((item) =>
                            serializeTransaction(item),
                        );
                    } else if (eventLogDetails.length > 0) {
                        const transactions =
                            await tx.transaction.createManyAndReturn({
                                data: txCreateData,
                                select: {
                                    id: true,
                                    transactionHash: true,
                                },
                            });
                        for (const transaction of transactions) {
                            txIdsByHash.set(
                                transaction.transactionHash.toLowerCase(),
                                transaction.id,
                            );
                        }
                    } else {
                        await tx.transaction.createMany({
                            data: txCreateData,
                        });
                    }
                }

                let insertedLogs: SerializedEventLog[] = [];

                if (eventLogDetails.length > 0) {
                    const logCreateData = eventLogDetails.map((data) => {
                        const transactionId = txIdsByHash.get(
                            data.transactionHash.toLowerCase(),
                        );

                        if (!transactionId)
                            throw new Error(
                                `transaction hash not found for ${data.transactionHash}`,
                            );

                        return toEventLogCreateManyInput(
                            data,
                            block.chainId,
                            block.id,
                            transactionId,
                        );
                    });

                    if (includeDetails) {
                        const eventLogs = await tx.eventLog.createManyAndReturn(
                            {
                                data: logCreateData,
                            },
                        );
                        insertedLogs = eventLogs.map((log) =>
                            serializeEventLog(log),
                        );
                    } else {
                        await tx.eventLog.createMany({
                            data: logCreateData,
                        });
                    }
                }

                const currentCheckPoint = await tx.indexCheckPoint.findUnique({
                    where: { chainId: block.chainId },
                });

                if (!currentCheckPoint) {
                    await tx.indexCheckPoint.create({
                        data: {
                            chainId: block.chainId,
                            lastProcessedBlock: block.blockNumber,
                            lastProcessedBlockHash: block.blockHash,
                        },
                    });
                } else if (
                    block.blockNumber > currentCheckPoint.lastProcessedBlock
                ) {
                    await tx.indexCheckPoint.update({
                        where: {
                            chainId: block.chainId,
                        },
                        data: {
                            lastProcessedBlock: block.blockNumber,
                            lastProcessedBlockHash: block.blockHash,
                        },
                    });
                }

                return {
                    block: serializeBlock(block),
                    transactions: insertedTxs,
                    eventLogs: insertedLogs,
                };
            }, this.txOptions);

            return tx;
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002' &&
                blockDetail.blockHash !== null
            ) {
                const existingBlock =
                    await this.findExistingBlockWithTransactions(
                        blockDetail.chainId,
                        blockDetail.blockHash,
                    );
                if (existingBlock) {
                    this.logger.debug(
                        `Concurrent insert detected for block ${blockDetail.blockNumber} (${blockDetail.blockHash}), returning existing block`,
                    );
                    return existingBlock;
                }
            }

            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );
            throw error;
        }
    }

    async getCheckPoint(chainId: bigint) {
        try {
            const checkPoint = await this.prisma.indexCheckPoint.findUnique({
                where: {
                    chainId,
                },
            });

            return {
                data: checkPoint,
            };
        } catch (error) {
            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );
            throw error;
        }
    }

    async getCanonicalBlockByNumber(chainId: bigint, blockNumber: bigint) {
        try {
            const block = await this.prisma.block.findFirst({
                where: {
                    chainId: chainId,
                    blockNumber: blockNumber,
                    isCanonical: true,
                },
            });

            return {
                data: block,
            };
        } catch (error) {
            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );
            throw error;
        }
    }

    async rollBackToBlock(
        chainId: bigint,
        ancestorBlockNumber: bigint,
        ancestorBlockHash: string,
    ) {
        try {
            const tx = await this.prisma.$transaction(async (tx) => {
                const orphanedBlockIds = await tx.block.findMany({
                    where: {
                        chainId: chainId,
                        isCanonical: true,
                        blockNumber: {
                            gt: ancestorBlockNumber,
                        },
                    },
                    select: { id: true },
                });

                const ids = orphanedBlockIds.map((b) => b.id);

                if (orphanedBlockIds.length > 0) {
                    await tx.eventLog.deleteMany({
                        where: {
                            blockId: {
                                in: ids,
                            },
                        },
                    });

                    await tx.transaction.deleteMany({
                        where: {
                            blockId: {
                                in: ids,
                            },
                        },
                    });

                    await tx.block.updateMany({
                        where: {
                            id: {
                                in: ids,
                            },
                        },
                        data: {
                            isCanonical: false,
                        },
                    });
                }

                await tx.indexCheckPoint.upsert({
                    where: { chainId },
                    create: {
                        chainId: chainId,
                        lastProcessedBlock: ancestorBlockNumber,
                        lastProcessedBlockHash: ancestorBlockHash,
                    },
                    update: {
                        lastProcessedBlock: ancestorBlockNumber,
                        lastProcessedBlockHash: ancestorBlockHash,
                    },
                });

                return ids.length;
            }, this.txOptions);

            return tx;
        } catch (error) {
            this.logger.error(
                error instanceof Error ? error.message : String(error),
            );
            throw error;
        }
    }
}

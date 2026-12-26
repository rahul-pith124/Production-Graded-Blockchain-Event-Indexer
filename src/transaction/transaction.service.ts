import { Injectable, NotFoundException } from '@nestjs/common';
import { mainnet } from 'viem/chains';
import {
    SerializedEventLog,
    SerializedTransaction,
    serializeEventLog,
    serializeTransaction,
} from '../block/block.helper';
import { PaginatedResponse } from '../common/common.types';
import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { GetTransactionsDto } from './dto/get-transactions.dto';

export interface TransactionDetailResponse {
    transaction: SerializedTransaction;
    blockNumber: string;
    blockHash: string;
    blockTimestamp: string;
    eventLogs: SerializedEventLog[];
}

@Injectable()
export class TransactionService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(
        query: GetTransactionsDto,
    ): Promise<PaginatedResponse<SerializedTransaction>> {
        const blockFilter: Prisma.BlockWhereInput = {
            isCanonical: true,
            ...(query.blockNumber
                ? { blockNumber: BigInt(query.blockNumber) }
                : {}),
        };

        const where: Prisma.TransactionWhereInput = {
            block: blockFilter,
            ...(query.chainId ? { chainId: BigInt(query.chainId) } : {}),
            ...(query.from
                ? { from: { equals: query.from, mode: 'insensitive' } }
                : {}),
            ...(query.to
                ? { to: { equals: query.to, mode: 'insensitive' } }
                : {}),
            ...(query.address
                ? {
                      OR: [
                          {
                              from: {
                                  equals: query.address,
                                  mode: 'insensitive',
                              },
                          },
                          {
                              to: {
                                  equals: query.address,
                                  mode: 'insensitive',
                              },
                          },
                      ],
                  }
                : {}),
        };

        const [transactions, total] = await Promise.all([
            this.prisma.transaction.findMany({
                where,
                orderBy: [
                    { block: { blockNumber: 'desc' } },
                    { transactionIndex: 'asc' },
                ],
                skip: query.offset,
                take: query.limit,
            }),
            this.prisma.transaction.count({ where }),
        ]);

        return {
            data: transactions.map((tx) => serializeTransaction(tx)),
            pagination: {
                offset: query.offset,
                limit: query.limit,
                total,
            },
        };
    }

    async findByHash(
        hash: string,
        chainId?: string,
    ): Promise<TransactionDetailResponse> {
        const resolvedChainId = chainId ? BigInt(chainId) : BigInt(mainnet.id);
        const transaction = await this.prisma.transaction.findFirst({
            where: {
                chainId: resolvedChainId,
                transactionHash: { equals: hash, mode: 'insensitive' },
                block: { isCanonical: true },
            },
            include: {
                block: {
                    select: {
                        blockNumber: true,
                        blockHash: true,
                        blockTimestamp: true,
                    },
                },
                eventLogs: {
                    orderBy: {
                        logIndex: 'asc',
                    },
                },
            },
        });

        if (!transaction) {
            throw new NotFoundException(`Transaction ${hash} not found`);
        }

        const { block, eventLogs, ...txData } = transaction;
        return {
            transaction: serializeTransaction(txData),
            blockNumber: block.blockNumber.toString(),
            blockHash: block.blockHash,
            blockTimestamp: block.blockTimestamp.toString(),
            eventLogs: eventLogs.map((log) => serializeEventLog(log)),
        };
    }
}

import { ConflictException } from '@nestjs/common';
import {
    BlockDetail,
    EventLogDetail,
    TransactionDetail,
} from '../common/common.types';
import { TRANSACTION_TYPE_MAP } from '../common/constant.global';
import {
    Block,
    EventLog,
    Prisma,
    Transaction,
} from '../generated/prisma/client';
import { CreateBlockDto } from './dto/create-block.dto';

export type SerializedBlock = Omit<
    Block,
    | 'chainId'
    | 'blockNumber'
    | 'blockTimestamp'
    | 'gasLimit'
    | 'gasUsed'
    | 'baseFeePerGas'
> & {
    chainId: string;
    blockNumber: string;
    blockTimestamp: string;
    gasLimit: string | null;
    gasUsed: string | null;
    baseFeePerGas: string | null;
};

export type SerializedTransaction = Omit<
    Transaction,
    | 'chainId'
    | 'nonce'
    | 'gas'
    | 'gasPrice'
    | 'maxFeePerGas'
    | 'maxPriorityFeePerGas'
> & {
    chainId: string;
    nonce: string;
    gas: string;
    gasPrice: string | null;
    maxFeePerGas: string | null;
    maxPriorityFeePerGas: string | null;
};

export type SerializedEventLog = Omit<EventLog, 'chainId' | 'blockNumber'> & {
    chainId: string;
    blockNumber: string;
};

/** Maps a manual CreateBlockDto payload into a Prisma block insert input. */
export function toCreateInput(
    createBlockDto: CreateBlockDto,
): Prisma.BlockCreateManyInput {
    return {
        chainId: BigInt(createBlockDto.chainId),
        blockNumber: BigInt(createBlockDto.blockNumber),
        blockHash: createBlockDto.blockHash,
        parentHash: createBlockDto.parentHash,
        blockTimestamp: BigInt(createBlockDto.blockTimestamp),
    };
}

/** Converts BigInt fields on a Block record to strings for JSON serialization. */
export function serializeBlock(block: Block): SerializedBlock {
    return {
        ...block,
        chainId: block.chainId.toString(),
        blockNumber: block.blockNumber.toString(),
        blockTimestamp: block.blockTimestamp.toString(),
        gasLimit: block.gasLimit?.toString() ?? null,
        gasUsed: block.gasUsed?.toString() ?? null,
        baseFeePerGas: block.baseFeePerGas?.toString() ?? null,
    };
}

/** Converts BigInt fields on a Transaction record to strings for JSON serialization. */
export function serializeTransaction(
    transaction: Transaction,
): SerializedTransaction {
    return {
        ...transaction,
        chainId: transaction.chainId.toString(),
        nonce: transaction.nonce.toString(),
        gas: transaction.gas.toString(),
        gasPrice: transaction.gasPrice?.toString() ?? null,
        maxFeePerGas: transaction.maxFeePerGas?.toString() ?? null,
        maxPriorityFeePerGas:
            transaction.maxPriorityFeePerGas?.toString() ?? null,
    };
}

/** Converts BigInt fields on an EventLog record to strings for JSON serialization. */
export function serializeEventLog(eventLog: EventLog): SerializedEventLog {
    return {
        ...eventLog,
        chainId: eventLog.chainId.toString(),
        blockNumber: eventLog.blockNumber.toString(),
    };
}

/** Maps Prisma unique-constraint violations (P2002) to 409 Conflict for manual endpoints. */
export function handlePrismaError(
    error: unknown,
    conflictMessage: string,
): never {
    if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
    ) {
        throw new ConflictException(conflictMessage);
    }

    throw error;
}

/** Maps a finalized RPC BlockDetail into a Prisma BlockCreateInput. */
export function toBlockCreateInput(
    blockDetail: BlockDetail & {
        blockNumber: bigint;
        blockHash: `0x${string}`;
    },
): Prisma.BlockCreateInput {
    return {
        chainId: blockDetail.chainId,
        blockNumber: blockDetail.blockNumber,
        blockHash: blockDetail.blockHash,
        parentHash: blockDetail.parentHash,
        blockTimestamp: blockDetail.blockTimestamp,
        feeRecipient: blockDetail.feeRecipient,
        gasLimit: blockDetail.gasLimit,
        gasUsed: blockDetail.gasUsed,
        baseFeePerGas: blockDetail.baseFeePerGas,
        stateRoot: blockDetail.stateRoot,
        transactionsRoot: blockDetail.transactionsRoot,
        receiptsRoot: blockDetail.receiptsRoot,
        logsBloom: blockDetail.logBloom,
        extraData: blockDetail.extraData,
    };
}

/** Maps an RPC TransactionDetail into a Prisma TransactionCreateManyInput. */
export function toTransactionCreateManyInput(
    transaction: TransactionDetail,
    chainId: bigint,
    blockId: string,
): Prisma.TransactionCreateManyInput {
    if (transaction.transactionIndex == null || !transaction.from) {
        throw new Error(
            `Cannot save transaction ${transaction.transactionHash} without transactionIndex and from address`,
        );
    }

    return {
        chainId,
        blockId,
        transactionHash: transaction.transactionHash,
        transactionIndex: transaction.transactionIndex,
        from: transaction.from,
        to: transaction.to ?? null,
        value: transaction.value.toString(),
        nonce: BigInt(transaction.nonce),
        gasPrice: transaction.gasPrice,
        gas: transaction.gas,
        input: transaction.input,
        transactionType:
            TRANSACTION_TYPE_MAP[transaction.transactionType] ?? null,
        maxFeePerGas: transaction.maxFeePerGas,
        maxPriorityFeePerGas: transaction.maxPriorityFeePerGas,
    };
}

export function toEventLogCreateManyInput(
    eventLog: EventLogDetail,
    chainId: bigint,
    blockId: string,
    transactionId: string,
): Prisma.EventLogCreateManyInput {
    if (eventLog.logIndex == null || !eventLog.address) {
        throw new Error(
            `Cannot save event log ${eventLog.logIndex} without logIndex and address`,
        );
    }

    return {
        chainId,
        blockId,
        transactionId,
        blockNumber: eventLog.blockNumber,
        blockHash: eventLog.blockHash,
        transactionHash: eventLog.transactionHash,
        transactionIndex: eventLog.transactionIndex,
        logIndex: eventLog.logIndex,
        address: eventLog.address,
        data: eventLog.data,
        topic0: eventLog?.topic0,
        topic1: eventLog.topic1,
        topic2: eventLog.topic2,
        topic3: eventLog.topic3,
        removed: eventLog.removed,
    };
}

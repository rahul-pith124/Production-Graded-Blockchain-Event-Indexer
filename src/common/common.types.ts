export interface BlockDetail {
    chainId: bigint;
    blockNumber: bigint | null;
    blockHash: `0x${string}` | null;
    parentHash: `0x${string}`;
    blockTimestamp: bigint;
    feeRecipient: `0x${string}`;
    gasLimit: bigint;
    gasUsed: bigint;
    baseFeePerGas: bigint | null;
    stateRoot: `0x${string}`;
    transactionsRoot: `0x${string}`;
    receiptsRoot: `0x${string}`;
    logBloom: `0x${string}` | null;
    extraData: `0x${string}`;
}

export interface TransactionDetail {
    chainId: bigint;
    transactionHash: `0x${string}`;
    transactionIndex?: number | null;
    from?: `0x${string}`;
    to?: `0x${string}` | null;
    value: bigint;
    nonce: number;
    gas: bigint;
    gasPrice?: bigint;
    input: `0x${string}`;
    transactionType: 'legacy' | 'eip2930' | 'eip1559' | 'eip4844' | 'eip7702';
    maxFeePerGas?: bigint;
    maxPriorityFeePerGas?: bigint | undefined;
}

export interface IndexBlockJobData {
    blockNumber: string;
    chainId: string;
}

export interface EventLogDetail {
    chainId: bigint;
    blockNumber: bigint;
    blockHash: `0x${string}`;
    transactionHash: `0x${string}`;
    transactionIndex: number;
    logIndex: number;
    address: `0x${string}`;
    topic0: `0x${string}` | null;
    topic1: `0x${string}` | null;
    topic2: `0x${string}` | null;
    topic3: `0x${string}` | null;
    data: `0x${string}`;
    removed: boolean;
}

export interface PaginatedResponse<T> {
    data: T[];
    pagination: {
        offset: number;
        limit: number;
        total: number;
    };
}

export interface PaginatedResponse<T> {
    data: T[];
    pagination: {
        offset: number;
        limit: number;
        total: number;
    };
}


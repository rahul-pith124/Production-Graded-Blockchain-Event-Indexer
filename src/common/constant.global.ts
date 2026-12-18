import { TransactionDetail } from './common.types';

export const TRANSACTION_TYPE_MAP: Record<
    TransactionDetail['transactionType'],
    number
> = {
    legacy: 0,
    eip2930: 1,
    eip1559: 2,
    eip4844: 3,
    eip7702: 4,
};

export const BLOCK_INDEXING_QUEUE = 'block-indexing';

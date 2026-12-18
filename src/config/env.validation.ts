import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
    NODE_ENV: Joi.string()
        .valid('development', 'test', 'production')
        .default('development'),

    APP_PORT: Joi.number().port().default(3000),

    DATABASE_HOST: Joi.string().required(),

    DATABASE_PORT: Joi.number().port().default(5432),

    DATABASE_NAME: Joi.string().required(),

    DATABASE_USER: Joi.string().required(),

    DATABASE_PASSWORD: Joi.string().required(),

    REDIS_HOST: Joi.string().required(),

    REDIS_PORT: Joi.number().port().default(6379),

    ETHEREUM_RPC_URL: Joi.string().uri().required(),

    INDEXER_START_BLOCK: Joi.string().pattern(/^\d+$/).optional(),

    INDEXER_ENABLED: Joi.boolean().default(true),

    INDEXER_POLL_INTERVAL_MS: Joi.number().integer().min(100).default(12000),
});

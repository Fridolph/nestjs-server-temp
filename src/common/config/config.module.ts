import { Global, Module } from '@nestjs/common'
import { ConfigModule as Config } from '@nestjs/config'
import Joi from 'joi'
import { HttpConfigService } from './http-config.service.ts'

const nodeEnv = process.env.NODE_ENV ?? 'development'
const envFilePath = [`.env.${nodeEnv}`, '.env']

@Global()
@Module({
	imports: [
		Config.forRoot({
			isGlobal: true,
			envFilePath,
			validationSchema: Joi.object({
				NODE_ENV: Joi.string().valid('development', 'production').default('development'),
				DB_HOST: Joi.string(),
				DB_PORT: Joi.number().integer().min(1).max(65535).default(3306),
				DB_USERNAME: Joi.string().required(),
				DB_PASSWORD: Joi.string().required(),
				DB_DATABASE: Joi.string().required(),
			}),
		}),
	],
	providers: [HttpConfigService],
	exports: [HttpConfigService],
})
export class ConfigModule {}

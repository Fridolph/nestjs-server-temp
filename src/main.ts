import { HttpAdapterHost, NestFactory } from '@nestjs/core'
import { type LoggerService } from '@nestjs/common'
import { AppModule } from './app.module.js'
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston'
import { AllExceptionFilter } from './common/filters/all-exception.filter.ts'
import { HttpConfigService } from './common/config/http-config.service.ts'

async function bootstrap() {
	const app = await NestFactory.create(AppModule, {
		// instrument: ObserveInstrument,
		bufferLogs: true,
	})
	const logger = app.get<LoggerService>(WINSTON_MODULE_NEST_PROVIDER)
	app.useLogger(logger)
	// 注：Nestjs 中 虽可定义多个 GlobalFilter 但只有第一个生效
	app.useGlobalFilters(new AllExceptionFilter(logger, app.get(HttpAdapterHost)))

	const httpConfig = app.get(HttpConfigService)
	app.setGlobalPrefix(httpConfig.prefix)
	app.enableVersioning(httpConfig.versioningOptions)
	if (httpConfig.enableCors) app.enableCors(httpConfig.corsOptions)

	// 全局管道
	// app.useGlobalPipes(
	// 	new ValidationPipe({
	// 		// 去除在类上不存在的字段
	// 		whitelist: true,
	// 	})
	// )

	// 全局拦截器
	// 认证响应包含令牌，不记录完整响应或请求 headers。

	await app.listen(httpConfig.port)
}
await bootstrap()

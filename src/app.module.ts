import { Module } from '@nestjs/common'
import { createObserveModule } from '@nestjs/observe'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AppController } from './app.controller.ts'
import { AppService } from './app.service.ts'
import { UserModule } from './user/user.module.ts'
import { LogsController } from './common/logs/logs.controller.ts'
import { LogsModule } from './common/logs/logs.module.ts'
import { connectionParams } from '../ormconfig.ts'
import { AuthModule } from './auth/auth.module.js'
import { RolesModule } from './roles/roles.module.js'
import { AdminGuard } from './common/guards/admin.guard.ts'
import { MenusModule } from './menus/menus.module.js'
import { PermissionsModule } from './permissions/permissions.module.js'
import { ConfigModule } from './common/config/config.module.js'
import User from './user/user.entity.ts'

export const { ObserveModule, ObserveInstrument } = createObserveModule()

@Module({
	imports: [
		// Distributed tracing, auto-correlated logs, request/job metrics, error
		// telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
		// then run `npx @nestjs/observe link` to write your key pair into .env.
		// ObserveModule.forRoot({
		//   appKey: process.env.OBSERVE_APP_KEY,
		//   appSecret: process.env.OBSERVE_APP_SECRET,
		//   serviceId: 'nestjs-demo',
		// }),

		// 封装为 config/ConfigModule 全局组件只调用一次
		ConfigModule,

		TypeOrmModule.forRoot(connectionParams),
		// LogsController 在本模块使用 AdminGuard，守卫依赖的用户仓库也必须在本模块可见。
		TypeOrmModule.forFeature([User]),

		LogsModule,

		UserModule,

		AuthModule,

		RolesModule,

		MenusModule,

		PermissionsModule,
	],
	controllers: [AppController, LogsController],
	providers: [AppService, AdminGuard],
})
export class AppModule {}

import { Injectable, VERSION_NEUTRAL, VersioningType, type VersioningOptions } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js'
import Joi from 'joi'

interface HttpSettings {
	PREFIX: string
	VERSION?: string
	SERVER_PORT: number
	ENABLE_CORS: boolean
}

const httpSchema = Joi.object<HttpSettings>({
	PREFIX: Joi.string().trim().pattern(/^\/*[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/*$/).default('api'),
	VERSION: Joi.string().trim().empty('').pattern(/^v?[1-9]\d*(?:\s*,\s*v?[1-9]\d*)*$/).optional(),
	SERVER_PORT: Joi.number().integer().min(1).max(65535).default(3000),
	ENABLE_CORS: Joi.boolean().default(false),
})

/** 集中解析 HTTP 启动配置；环境变量错误在启动阶段暴露，不把字符串当作布尔值。 */
@Injectable()
export class HttpConfigService {
	readonly prefix: string
	readonly versions: string[]
	readonly port: number
	readonly enableCors: boolean
	readonly production: boolean
	private readonly origins: string[]

	constructor(config: ConfigService) {
		const { value, error } = httpSchema.validate({
			PREFIX: config.get('PREFIX'),
			VERSION: config.get('VERSION'),
			SERVER_PORT: config.get('SERVER_PORT'),
			ENABLE_CORS: config.get('ENABLE_CORS'),
		})
		if (error) throw new Error(`HTTP 配置无效：${error.message}`)
		this.prefix = value.PREFIX.replace(/^\/+|\/+$/g, '')
		this.versions = [...new Set(value.VERSION?.split(',').map(version => version.trim().replace(/^v/, '')) ?? [])]
		this.port = value.SERVER_PORT
		this.enableCors = value.ENABLE_CORS
		this.production = config.get<string>('NODE_ENV') === 'production'

		const configured = config.get<string>('AUTH_ALLOWED_ORIGINS')
		if (this.production && !configured) throw new Error('生产环境必须配置 AUTH_ALLOWED_ORIGINS')
		this.origins = (configured ??
			'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3050,http://127.0.0.1:3050')
			.split(',').map(origin => origin.trim())
		if (this.origins.some(origin => {
			if (origin === '*') return false
			if (origin.includes('*')) return true
			try {
				const url = new URL(origin)
				return !['http:', 'https:'].includes(url.protocol) || url.origin !== origin
			} catch { return true }
		})) {
			throw new Error('AUTH_ALLOWED_ORIGINS 必须为 * 或 HTTP(S) origin 列表，不能包含路径或局部通配符')
		}
	}

	/** 未配置 VERSION 时默认不带版本；仅显式 @Version 的接口带版本路径。 */
	get versioningOptions(): VersioningOptions {
		return { type: VersioningType.URI, defaultVersion: this.versions.length ? this.versions : VERSION_NEUTRAL }
	}

	/** credentials 与字面量 * 不兼容，允许任意来源时改为回显请求 Origin。 */
	get corsOptions(): CorsOptions {
		return { origin: this.origins.includes('*') ? true : this.origins, credentials: true }
	}

	isOriginAllowed(origin: string) {
		return this.origins.includes('*') || this.origins.includes(origin)
	}

	/** 无版本及单版本使用认证窄路径，多版本共享 API 前缀。 */
	get authCookiePath() {
		if (!this.versions.length) return `/${this.prefix}/auth`
		return this.versions.length === 1 ? `/${this.prefix}/v${this.versions[0]}/auth` : `/${this.prefix}`
	}

	/** 切换单/多版本时清理另一种作用域，防止浏览器发送同名新旧凭据。 */
	get legacyAuthCookiePaths() {
		return [`/${this.prefix}`, `/${this.prefix}/auth`, ...this.versions.map(version => `/${this.prefix}/v${version}/auth`)]
			.filter(path => path !== this.authCookiePath)
	}
}

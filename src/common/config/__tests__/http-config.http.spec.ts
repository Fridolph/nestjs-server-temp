import 'reflect-metadata'
import { Controller, Get, Post, Res, Version, VERSION_NEUTRAL, type INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import type { Response } from 'express'
import request from 'supertest'
import { HttpConfigService } from '../http-config.service.ts'
import { AuthHttp } from '../../../auth/auth-http.ts'

@Controller('probe')
class VersionProbeController {
	constructor(private readonly http: AuthHttp) {}

	@Get()
	shared() { return 'shared' }

	@Get('changed')
	@Version('2')
	changed() { return 'v2-only' }

	@Post('cookie')
	cookie(@Res({ passthrough: true }) response: Response) {
		this.http.writeRefresh(response, 'test-token', new Date(Date.now() + 60_000))
		return 'ok'
	}
}

describe.each([
	{ version: undefined, cors: 'false', versions: [] as string[], cookiePath: '/api/auth' },
	{ version: '', cors: 'true', versions: [] as string[], cookiePath: '/api/auth' },
	{ version: 'v1', cors: 'false', versions: ['1'], cookiePath: '/api/v1/auth' },
	{ version: ' v1, 2, v2 ', cors: 'true', versions: ['1', '2'], cookiePath: '/api' },
	{ version: 'v2', cors: 'false', versions: ['2'], cookiePath: '/api/v2/auth' },
])('HTTP 启动配置 VERSION=$version ENABLE_CORS=$cors', ({ version, cors, versions, cookiePath }) => {
	let app: INestApplication
	beforeAll(async () => {
		const module = await Test.createTestingModule({
			controllers: [VersionProbeController],
			providers: [HttpConfigService, AuthHttp, { provide: ConfigService, useValue: new ConfigService({
				PREFIX: '/api/', VERSION: version, ENABLE_CORS: cors, AUTH_ALLOWED_ORIGINS: '*',
			}) }],
		}).compile()
		app = module.createNestApplication()
		const config = app.get(HttpConfigService)
		app.setGlobalPrefix(config.prefix)
		app.enableVersioning(config.versioningOptions)
		if (config.enableCors) app.enableCors(config.corsOptions)
		await app.init()
	})
	afterAll(async () => { await app?.close() })

	it('共用接口只注册配置中的版本，保持 /api/v1 原路径并拒绝错误路径', async () => {
		for (const supported of versions) await request(app.getHttpServer()).get(`/api/v${supported}/probe`).expect(200, 'shared')
		for (const unsupported of ['1', '2', '3'].filter(value => !versions.includes(value))) {
			await request(app.getHttpServer()).get(`/api/v${unsupported}/probe`).expect(404)
		}
		await request(app.getHttpServer()).get('/api/probe').expect(versions.length ? 404 : 200)
		await request(app.getHttpServer()).get('/api/v1,v2/probe').expect(404)
	})

	it('显式版本用于区分业务实现，不继承 defaultVersion 数组', async () => {
		await request(app.getHttpServer()).get('/api/v2/probe/changed').expect(200, 'v2-only')
		await request(app.getHttpServer()).get('/api/v1/probe/changed').expect(404)
	})

	it('仅打开开关时返回 CORS 头；字符串 false 不被误判为 true', async () => {
		const response = await request(app.getHttpServer()).get(versions.length ? `/api/v${versions[0]}/probe` : '/api/probe')
			.set('Origin', 'https://client.example').expect(200)
		expect(response.headers['access-control-allow-origin']).toBe(cors === 'true' ? 'https://client.example' : undefined)
		expect(response.headers['access-control-allow-credentials']).toBe(cors === 'true' ? 'true' : undefined)
	})

	it('Cookie 使用单版本窄路径或多版本共享路径，并清理另一种作用域', async () => {
		const response = await request(app.getHttpServer()).post(versions.length ? `/api/v${versions[0]}/probe/cookie` : '/api/probe/cookie').expect(201)
		const cookies = response.headers['set-cookie'] as unknown as string[]
		expect(cookies[0]).toContain(`Path=${cookiePath};`)
		const legacyPaths = versions.length > 1 ? versions.map(value => `/api/v${value}/auth`) : ['/api']
		for (const path of legacyPaths) {
			expect(cookies.slice(1).some(cookie => cookie.includes(`Path=${path};`) && cookie.includes('Expires=Thu, 01 Jan 1970'))).toBe(true)
		}
	})
})

it.each([
	{ VERSION: 'v1,' }, { VERSION: 'v0' }, { VERSION: 'v1/v2' },
	{ ENABLE_CORS: 'maybe' }, { SERVER_PORT: 'not-a-port' }, { SERVER_PORT: '70000' },
])('启动时拒绝非法 HTTP 配置：%j', settings => {
	expect(() => new HttpConfigService(new ConfigService(settings))).toThrow('HTTP 配置无效')
})

it('缺省值与端口字符串会被规范化', () => {
	const config = new HttpConfigService(new ConfigService({ SERVER_PORT: '3051' }))
	expect(config.prefix).toBe('api')
	expect(config.versions).toEqual([])
	expect(config.versioningOptions.defaultVersion).toBe(VERSION_NEUTRAL)
	expect(config.enableCors).toBe(false)
	expect(config.port).toBe(3051)
})

import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common'
import type { CookieOptions, Request, Response } from 'express'
import { HttpConfigService } from '../common/config/http-config.service.ts'

export const REFRESH_COOKIE = 'refresh_token'

@Injectable()
export class AuthHttp {
	private readonly cookieOptions: CookieOptions
	constructor(private readonly config: HttpConfigService) {
		this.cookieOptions = {
			httpOnly: true,
			secure: config.production,
			sameSite: 'lax',
			path: config.authCookiePath,
		}
	}

	/** CORS 与认证写接口共用来源规则；配置 * 表示信任任意来源。 */
	isOriginAllowed(origin: string) {
		return this.config.isOriginAllowed(origin)
	}

	/** 不依赖 cookie-parser；只读取严格格式的 refresh cookie，不解析其他业务 Cookie。 */
	readRefresh(request: Request) {
		return request.headers.cookie
			?.split(';')
			.map(value => value.trim())
			.find(value => value.startsWith(`${REFRESH_COOKIE}=`))
			?.slice(REFRESH_COOKIE.length + 1)
	}
	writeRefresh(response: Response, token: string, expires: Date) {
		response.cookie(REFRESH_COOKIE, token, { ...this.cookieOptions, expires })
		this.clearLegacyRefresh(response)
	}
	clearRefresh(response: Response) {
		response.clearCookie(REFRESH_COOKIE, this.cookieOptions)
		this.clearLegacyRefresh(response)
	}

	private clearLegacyRefresh(response: Response) {
		for (const path of this.config.legacyAuthCookiePaths) {
			response.clearCookie(REFRESH_COOKIE, { ...this.cookieOptions, path })
		}
	}
}

/** 认证写接口要求自定义头；Origin 按配置校验，* 模式下不限制来源。 */
@Injectable()
export class AuthRequestGuard implements CanActivate {
	constructor(private readonly http: AuthHttp) {}
	canActivate(context: ExecutionContext) {
		const request = context.switchToHttp().getRequest<Request>()
		context.switchToHttp().getResponse<Response>().setHeader('Cache-Control', 'no-store')
		const origin = request.get('origin')
		if (request.get('x-auth-request') !== '1' || (origin && !this.http.isOriginAllowed(origin))) {
			throw new ForbiddenException('认证请求来源无效')
		}
		return true
	}
}

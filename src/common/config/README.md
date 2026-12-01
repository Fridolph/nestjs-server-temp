# HTTP 启动配置

`ConfigModule` 加载环境变量；`HttpConfigService` 负责 HTTP 配置的转换、校验与派生值；`main.ts` 只调用 Nest 启动 API。业务模块继续按需注入 `ConfigService`，不重复调用 `forRoot`。

```dotenv
PREFIX=api
SERVER_PORT=3000
# 可选；不设置或留空时，共用接口默认 /api/...
# VERSION=v1,v2
ENABLE_CORS=true
AUTH_ALLOWED_ORIGINS=*
```

`PREFIX` 会去除首尾斜杠；`SERVER_PORT` 转成合法端口数值；`ENABLE_CORS` 转成布尔值，字符串 `false` 不会当作真值。版本支持正整数，允许 `v1,v2` 或 `1,2`，会去空格、去重。非法配置在启动时拒绝；修改配置后需重启服务。

## 版本兼容与淘汰

全局前缀只设置 `api`。不配置 `VERSION`（或留空）时，使用 `defaultVersion: VERSION_NEUTRAL`，普通接口保持 `/api/...`。`enableVersioning` 仍开启，以便个别接口可以通过 `@Version('2')` 声明 `/api/v2/...`。

```ts
@Get()
findAll() {} // 未配置 VERSION 时：/api/users

@Get()
@Version('2')
findAllV2() {} // /api/v2/users
```

只有配置 `VERSION=v1,v2` 时，才把默认版本改为 `['1', '2']`，由 Nest 为未标注版本的接口生成 `/api/v1/...`、`/api/v2/...`；此时这些接口不再自动提供无版本路径。已有 `.env` 的 `VERSION=v1` 仍保持 `/api/v1`，切换无版本路径需同步调用方和代理。

没有标注版本的 Controller/方法共享 `VERSION` 列表中的版本，实现完全相同。移除配置中的 `v1`，这些共用接口的 v1 路径会返回 404。

当接口行为不同，在具体方法使用 `@Version('1')`、`@Version('2')`，或者在 Controller 上指定 `version`。这些显式声明优先于 `defaultVersion`，因此 `VERSION` **不是全局版本白名单**：淘汰显式版本时也必须删除对应的版本声明或实现，不能只改环境变量。

旧接口逐步停用时，先通知调用方迁移、保留兼容期，再移除路径；本例不自动执行淘汰日程，也不把不同业务实现隐式转换。

## CORS 与认证

只有 `ENABLE_CORS=true` 才应用 `corsOptions`。来源仍由 `AUTH_ALLOWED_ORIGINS` 指定，支持逗号列表或 `*`。携带 Cookie 时，`*` 转为回显请求 Origin。关闭 CORS 不会取消 JwtGuard 或认证来源校验；CORS 控制浏览器跨域访问，不是接口身份鉴权。

无版本 refresh Cookie 使用 `/api/auth`，单版本使用 `/api/v1/auth` 这样的窄路径；多版本使用 `/api` 共享路径，使不同版本能读取同一个 refresh Cookie。签发/清理时清理配置中可推导的其他作用域；历史上已移除的版本无法自动推导。上线切换版本时仍应验证客户端 Cookie 与代理配置。前端目前调用 `/api/v1`，切换为无版本路径前需要同步客户端及代理地址。

`ENABLE_ERROR_FILTER` 的接线留给后续异常过滤器课程，本轮不改变全局过滤器行为。

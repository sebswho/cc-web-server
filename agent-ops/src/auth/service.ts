import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export type PermissionKey =
  | 'process.read'
  | 'process.control.start'
  | 'process.control.stop'
  | 'process.control.restart'
  | 'process.control.interrupt'
  | 'user.manage'
  | 'role.manage'
  | 'audit.read'

export const ALL_PERMISSIONS: PermissionKey[] = [
  'process.read',
  'process.control.start',
  'process.control.stop',
  'process.control.restart',
  'process.control.interrupt',
  'user.manage',
  'role.manage',
  'audit.read',
]

export interface AuthTokenPair {
  accessToken: string
  refreshToken: string
  accessTokenExpiresAt: number
  refreshTokenExpiresAt: number
}

export interface AuthenticatedUser {
  id: string
  username: string
  displayName: string
  permissions: string[]
}

interface UserRecord {
  id: string
  username: string
  displayName: string
  passwordHash: string
  createdAt: number
}

interface RoleRecord {
  id: string
  name: string
}

interface RefreshSessionRecord {
  id: string
  userId: string
  tokenHash: string
  createdAt: number
  expiresAt: number
  revokedAt: number | null
  ip: string | null
  userAgent: string | null
}

interface AuditLogRecord {
  id: string
  action: string
  userId: string | null
  ip: string | null
  userAgent: string | null
  createdAt: number
  metadata: Record<string, unknown>
}

interface AccessTokenPayload {
  sub: string
  username: string
  iat: number
  exp: number
  jti: string
}

export class PermissionDeniedError extends Error {
  constructor(permission: string) {
    super(`Permission denied: ${permission}`)
    this.name = 'PermissionDeniedError'
  }
}

export class InMemoryAuthRepository {
  private readonly usersById = new Map<string, UserRecord>()
  private readonly userIdByUsername = new Map<string, string>()
  private readonly rolesById = new Map<string, RoleRecord>()
  private readonly roleIdByName = new Map<string, string>()
  private readonly rolePermissions = new Map<string, Set<string>>()
  private readonly userRoles = new Map<string, Set<string>>()
  private readonly refreshSessionsById = new Map<string, RefreshSessionRecord>()
  private readonly refreshSessionIdByHash = new Map<string, string>()
  private readonly auditLogs: AuditLogRecord[] = []

  async createUser(input: {
    username: string
    displayName: string
    passwordHash: string
  }): Promise<string> {
    if (this.userIdByUsername.has(input.username)) {
      throw new Error(`User "${input.username}" already exists`)
    }

    const id = randomUUID()
    this.usersById.set(id, {
      id,
      username: input.username,
      displayName: input.displayName,
      passwordHash: input.passwordHash,
      createdAt: Date.now(),
    })
    this.userIdByUsername.set(input.username, id)
    return id
  }

  async getUserByUsername(username: string): Promise<UserRecord | null> {
    const userId = this.userIdByUsername.get(username)
    if (!userId) {
      return null
    }
    return this.usersById.get(userId) ?? null
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    return this.usersById.get(userId) ?? null
  }

  async upsertRole(name: string): Promise<string> {
    const existing = this.roleIdByName.get(name)
    if (existing) {
      return existing
    }

    const id = randomUUID()
    this.rolesById.set(id, { id, name })
    this.roleIdByName.set(name, id)
    this.rolePermissions.set(id, new Set())
    return id
  }

  async grantRolePermission(roleId: string, permission: string): Promise<void> {
    const granted = this.rolePermissions.get(roleId)
    if (!granted) {
      throw new Error(`Unknown role: ${roleId}`)
    }
    granted.add(permission)
  }

  async assignUserRole(userId: string, roleId: string): Promise<void> {
    const assigned = this.userRoles.get(userId) ?? new Set<string>()
    assigned.add(roleId)
    this.userRoles.set(userId, assigned)
  }

  async listPermissionsForUser(userId: string): Promise<string[]> {
    const roleIds = this.userRoles.get(userId)
    if (!roleIds) {
      return []
    }

    const permissions = new Set<string>()
    for (const roleId of roleIds) {
      const rolePerms = this.rolePermissions.get(roleId)
      if (!rolePerms) {
        continue
      }
      for (const permission of rolePerms) {
        permissions.add(permission)
      }
    }
    return [...permissions]
  }

  async createRefreshSession(
    session: Omit<RefreshSessionRecord, 'revokedAt'>,
  ): Promise<void> {
    const record: RefreshSessionRecord = {
      ...session,
      revokedAt: null,
    }
    this.refreshSessionsById.set(session.id, record)
    this.refreshSessionIdByHash.set(session.tokenHash, session.id)
  }

  async getRefreshSessionByHash(
    tokenHash: string,
  ): Promise<RefreshSessionRecord | null> {
    const sessionId = this.refreshSessionIdByHash.get(tokenHash)
    if (!sessionId) {
      return null
    }
    return this.refreshSessionsById.get(sessionId) ?? null
  }

  async revokeRefreshSession(sessionId: string): Promise<void> {
    const session = this.refreshSessionsById.get(sessionId)
    if (!session || session.revokedAt !== null) {
      return
    }
    session.revokedAt = Date.now()
  }

  async appendAuditLog(
    auditLog: Omit<AuditLogRecord, 'id' | 'createdAt'>,
  ): Promise<void> {
    this.auditLogs.push({
      ...auditLog,
      id: randomUUID(),
      createdAt: Date.now(),
    })
  }

  listAuditLogs(): AuditLogRecord[] {
    return this.auditLogs.map(log => ({ ...log, metadata: { ...log.metadata } }))
  }
}

export interface AuthServiceOptions {
  repo: InMemoryAuthRepository
  jwtSecret: string
  accessTokenTtlSec: number
  refreshTokenTtlSec: number
}

export class AuthService {
  private readonly repo: InMemoryAuthRepository
  private readonly jwtSecret: string
  private readonly accessTokenTtlSec: number
  private readonly refreshTokenTtlSec: number

  constructor(options: AuthServiceOptions) {
    this.repo = options.repo
    this.jwtSecret = options.jwtSecret
    this.accessTokenTtlSec = options.accessTokenTtlSec
    this.refreshTokenTtlSec = options.refreshTokenTtlSec
  }

  async bootstrapAdmin(input: {
    username: string
    password: string
    displayName: string
  }): Promise<string> {
    const existing = await this.repo.getUserByUsername(input.username)
    if (existing) {
      return existing.id
    }

    const roleId = await this.repo.upsertRole('admin')
    for (const permission of ALL_PERMISSIONS) {
      await this.repo.grantRolePermission(roleId, permission)
    }

    const userId = await this.repo.createUser({
      username: input.username,
      displayName: input.displayName,
      passwordHash: await hashPassword(input.password),
    })
    await this.repo.assignUserRole(userId, roleId)

    await this.repo.appendAuditLog({
      action: 'auth.bootstrap_admin',
      userId,
      ip: null,
      userAgent: null,
      metadata: {},
    })

    return userId
  }

  async createUserWithRole(input: {
    username: string
    password: string
    displayName: string
    roleName: string
    permissions: string[]
  }): Promise<string> {
    const roleId = await this.repo.upsertRole(input.roleName)
    for (const permission of input.permissions) {
      await this.repo.grantRolePermission(roleId, permission)
    }

    const userId = await this.repo.createUser({
      username: input.username,
      displayName: input.displayName,
      passwordHash: await hashPassword(input.password),
    })
    await this.repo.assignUserRole(userId, roleId)

    await this.repo.appendAuditLog({
      action: 'user.create',
      userId,
      ip: null,
      userAgent: null,
      metadata: {
        role: input.roleName,
      },
    })

    return userId
  }

  async login(input: {
    username: string
    password: string
    ip: string
    userAgent: string
  }): Promise<AuthTokenPair | null> {
    const user = await this.repo.getUserByUsername(input.username)
    if (!user) {
      await this.repo.appendAuditLog({
        action: 'auth.login.failed',
        userId: null,
        ip: input.ip,
        userAgent: input.userAgent,
        metadata: {
          reason: 'unknown_user',
          username: input.username,
        },
      })
      return null
    }

    const valid = await verifyPassword(user.passwordHash, input.password)
    if (!valid) {
      await this.repo.appendAuditLog({
        action: 'auth.login.failed',
        userId: user.id,
        ip: input.ip,
        userAgent: input.userAgent,
        metadata: {
          reason: 'invalid_password',
        },
      })
      return null
    }

    const tokens = await this.issueTokenPair(user, {
      ip: input.ip,
      userAgent: input.userAgent,
    })
    await this.repo.appendAuditLog({
      action: 'auth.login.success',
      userId: user.id,
      ip: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    })

    return tokens
  }

  async refresh(input: {
    refreshToken: string
    ip: string
    userAgent: string
  }): Promise<AuthTokenPair | null> {
    const tokenHash = sha256(input.refreshToken)
    const session = await this.repo.getRefreshSessionByHash(tokenHash)
    if (!session || session.revokedAt !== null || session.expiresAt <= Date.now()) {
      await this.repo.appendAuditLog({
        action: 'auth.refresh.failed',
        userId: session?.userId ?? null,
        ip: input.ip,
        userAgent: input.userAgent,
        metadata: {
          reason: 'invalid_session',
        },
      })
      return null
    }

    const user = await this.repo.getUserById(session.userId)
    if (!user) {
      await this.repo.revokeRefreshSession(session.id)
      return null
    }

    await this.repo.revokeRefreshSession(session.id)

    const tokens = await this.issueTokenPair(user, {
      ip: input.ip,
      userAgent: input.userAgent,
    })
    await this.repo.appendAuditLog({
      action: 'auth.refresh.success',
      userId: user.id,
      ip: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    })
    return tokens
  }

  async logout(input: {
    refreshToken: string
    ip: string
    userAgent: string
  }): Promise<void> {
    const session = await this.repo.getRefreshSessionByHash(sha256(input.refreshToken))
    if (session) {
      await this.repo.revokeRefreshSession(session.id)
    }
    await this.repo.appendAuditLog({
      action: 'auth.logout',
      userId: session?.userId ?? null,
      ip: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    })
  }

  async authenticateAccessToken(token: string): Promise<AuthenticatedUser | null> {
    const payload = verifyAccessToken(token, this.jwtSecret)
    if (!payload) {
      return null
    }

    const user = await this.repo.getUserById(payload.sub)
    if (!user) {
      return null
    }

    const permissions = await this.repo.listPermissionsForUser(user.id)

    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      permissions,
    }
  }

  async assertPermission(userId: string, permission: string): Promise<void> {
    const permissions = await this.repo.listPermissionsForUser(userId)
    if (permissions.includes(permission)) {
      return
    }
    throw new PermissionDeniedError(permission)
  }

  async logAuditEvent(input: {
    action: string
    userId?: string | null
    ip?: string | null
    userAgent?: string | null
    metadata?: Record<string, unknown>
  }): Promise<void> {
    await this.repo.appendAuditLog({
      action: input.action,
      userId: input.userId ?? null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      metadata: input.metadata ?? {},
    })
  }

  private async issueTokenPair(
    user: Pick<UserRecord, 'id' | 'username'>,
    context: {
      ip: string
      userAgent: string
    },
  ): Promise<AuthTokenPair> {
    const now = Math.floor(Date.now() / 1_000)
    const accessTokenExpiresAt = (now + this.accessTokenTtlSec) * 1_000
    const refreshTokenExpiresAt = (now + this.refreshTokenTtlSec) * 1_000

    const accessToken = signAccessToken(
      {
        sub: user.id,
        username: user.username,
        iat: now,
        exp: now + this.accessTokenTtlSec,
        jti: randomUUID(),
      },
      this.jwtSecret,
    )

    const refreshToken = randomBytes(32).toString('base64url')
    await this.repo.createRefreshSession({
      id: randomUUID(),
      userId: user.id,
      tokenHash: sha256(refreshToken),
      createdAt: Date.now(),
      expiresAt: refreshTokenExpiresAt,
      ip: context.ip,
      userAgent: context.userAgent,
    })

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
    }
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function signAccessToken(payload: AccessTokenPayload, secret: string): string {
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  }

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url')
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const signature = createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url')

  return `${signingInput}.${signature}`
}

function verifyAccessToken(
  token: string,
  secret: string,
): AccessTokenPayload | null {
  const parts = token.split('.')
  if (parts.length !== 3) {
    return null
  }

  const [header, payload, signature] = parts
  const signingInput = `${header}.${payload}`
  const expected = createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url')

  if (!safeEqual(signature, expected)) {
    return null
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as Partial<AccessTokenPayload>

    if (!decoded.sub || !decoded.username || !decoded.exp || !decoded.iat) {
      return null
    }

    if (decoded.exp <= Math.floor(Date.now() / 1_000)) {
      return null
    }

    return decoded as AccessTokenPayload
  } catch {
    return null
  }
}

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a)
  const bBuf = Buffer.from(b)
  if (aBuf.length !== bBuf.length) {
    return false
  }
  return timingSafeEqual(aBuf, bBuf)
}

async function hashPassword(password: string): Promise<string> {
  if (typeof Bun !== 'undefined' && Bun.password?.hash) {
    return Bun.password.hash(password, {
      algorithm: 'argon2id',
    })
  }
  throw new Error('Password hashing requires Bun runtime')
}

async function verifyPassword(hash: string, password: string): Promise<boolean> {
  if (typeof Bun !== 'undefined' && Bun.password?.verify) {
    return Bun.password.verify(password, hash)
  }
  throw new Error('Password verification requires Bun runtime')
}

function randomUUID(): string {
  return globalThis.crypto.randomUUID()
}

import { AuditService } from '../audit/audit.service';
import { recordAdministrativeChange } from '../audit/administrative-audit';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { UserSession } from 'src/entities/user-sessions/user-sessions.entity';
import { User } from 'src/entities/users/users.entity';
import { MoreThan, Not, Repository } from 'typeorm';
import { matchesRefresh, refreshDigest } from '@common/utils/refresh-digest';
import { sessionDeadline } from '@common/utils/session-policy';
import { ConflictException } from '@nestjs/common';
import { SessionRevokeReasons } from '@common/enums/sessionRevokeReasons';
import { SessionQueryDto } from 'src/dtos/sessions/session-query.dto';
import { normalizeIp } from '@common/utils/normalize-ip';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import {
  assertManagedMember,
  requireAdministrativeCareer,
} from '@common/utils/career-administration-scope';

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(UserSession)
    private readonly sessionRepository: Repository<UserSession>,
    private readonly audit: AuditService = new AuditService(),
  ) {}

  async createSession(params: {
    user: User;
    issueTokens: (idSession: number) => { accessToken: string; refreshToken: string };
    ipAddress?: string;
    userAgent?: string;
    browser?: string;
    os?: string;
    device?: string;
    lastUsedAt: Date;
    rememberMe?: boolean;
    expiresAt?: Date;
  }) {
    const expiresAt =
      params.expiresAt ?? sessionDeadline(params.rememberMe ?? false, params.lastUsedAt);

    return this.sessionRepository.manager.transaction(async (manager) => {
      const account = await manager.getRepository(User).findOne({
        where: { idUser: params.user.idUser, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !account ||
        (params.user.updatedAt !== undefined &&
          account.updatedAt?.getTime() !== params.user.updatedAt.getTime())
      )
        throw new UnauthorizedException('Tu cuenta cambió. Inicia sesión nuevamente.');
      const repository = manager.getRepository(UserSession);
      const session = await repository.save(
        repository.create({
          user: params.user,
          // Only visible inside this transaction until tokens and their hash are ready.
          isActive: false,
          refreshToken: '',
          ipAddress: normalizeIp(params.ipAddress),
          userAgent: params.userAgent,
          browser: params.browser,
          os: params.os,
          device: params.device,
          lastUsedAt: params.lastUsedAt,
          expiresAt,
          rememberMe: params.rememberMe ?? false,
        }),
      );
      const tokens = params.issueTokens(session.idSession);
      session.refreshToken = refreshDigest(tokens.refreshToken);
      session.isActive = true;
      const userSession = await repository.save(session);
      return { ...tokens, userSession };
    });
  }

  async assertActiveSession(idSession: number, idUser: number): Promise<void> {
    const active = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoin('session.user', 'account', 'account.isActive = true AND account.deletedAt IS NULL')
      .where(
        'session.id_session = :idSession AND session.id_user = :idUser ' +
          'AND session.is_active = true AND session.expires_at > :now',
        { idSession, idUser, now: new Date() },
      )
      .getExists();
    if (!active)
      throw new UnauthorizedException('Tu sesión ya no está activa. Inicia sesión nuevamente.');
  }

  async getAllSessions(query: SessionQueryDto) {
    const { page = 1, limit = 20 } = query;
    const [data, total] = await this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.user', 'user')
      .orderBy('session.isActive', 'DESC')
      .addOrderBy('session.lastUsedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('session.idSession', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getOwnActiveSessions(idUser: number, currentSession: number, query: SessionQueryDto) {
    const { page = 1, limit = 20 } = query;
    const [sessions, total] = await this.sessionRepository
      .createQueryBuilder('session')
      .select([
        'session.idSession',
        'session.browser',
        'session.os',
        'session.device',
        'session.createdAt',
        'session.lastUsedAt',
      ])
      .where(
        'session.id_user = :idUser AND session.is_active = true AND session.expires_at > :now',
        {
          idUser,
          now: new Date(),
        },
      )
      .orderBy('CASE WHEN session.id_session = :currentSession THEN 0 ELSE 1 END', 'ASC')
      .setParameter('currentSession', currentSession)
      .addOrderBy('session.lastUsedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('session.idSession', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: sessions.map(({ idSession, browser, os, device, createdAt, lastUsedAt }) => ({
        idSession,
        browser,
        os,
        device,
        createdAt,
        lastUsedAt,
        current: idSession === currentSession,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async revokeOwnOtherSessions(idUser: number, currentSession: number, target?: number) {
    if (target === currentSession) {
      throw new BadRequestException('Usa la opción de salir para cerrar tu sesión actual.');
    }
    const now = new Date();
    const result = await this.sessionRepository.update(
      {
        user: { idUser },
        idSession: target ?? Not(currentSession),
        isActive: true,
        expiresAt: MoreThan(now),
      },
      {
        isActive: false,
        revokedAt: now,
        revokedReason:
          target === undefined ? SessionRevokeReasons.LOGOUT_ALL : SessionRevokeReasons.LOGOUT,
        revokedBy: { idUser },
      },
    );
    if (target !== undefined && !result.affected) {
      throw new NotFoundException('No encontramos esa sesión activa.');
    }
  }

  async getUserSessions(idUser: number): Promise<UserSession[]> {
    return this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.user', 'user')
      .where('user.id_user = :idUser', { idUser })
      .orderBy('session.isActive', 'DESC')
      .addOrderBy('session.lastUsedAt', 'DESC', 'NULLS LAST')
      .getMany();
  }

  async findActiveSessionByUser(idUser: number): Promise<UserSession | null> {
    return this.sessionRepository.findOne({
      where: {
        user: { idUser },
        isActive: true,
      },
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });
  }

  async validateRefreshToken(
    refreshToken: string,
    idUser?: number,
    idSession?: number,
  ): Promise<UserSession> {
    const now = new Date();
    const options = {
      where: {
        isActive: true,
        expiresAt: MoreThan(now),
        ...(idUser === undefined ? {} : { user: { idUser } }),
        ...(idSession === undefined ? {} : { idSession }),
      },
      relations: ['user'],
    };
    const selected =
      idSession === undefined ? undefined : await this.sessionRepository.findOne(options);
    const sessions =
      idSession === undefined
        ? await this.sessionRepository.find(options)
        : selected
          ? [selected]
          : [];

    for (const session of sessions) {
      if (
        !session.isActive ||
        !(session.expiresAt > now) ||
        (idSession !== undefined && session.idSession !== idSession) ||
        (idUser !== undefined && session.user.idUser !== idUser)
      ) {
        continue;
      }
      const isMatch = await matchesRefresh(refreshToken, session.refreshToken);
      if (isMatch) {
        return session;
      }
    }

    throw new UnauthorizedException('No pudimos renovar tu sesión. Inicia sesión nuevamente.');
  }

  /** Compare-and-swap is shared by every API instance; only one successor can commit. */
  async rotateRefresh(session: UserSession, previous: string, next: string): Promise<void> {
    const result = await this.sessionRepository.update(
      {
        idSession: session.idSession,
        isActive: true,
        refreshToken: previous,
        expiresAt: MoreThan(new Date()),
      },
      { refreshToken: refreshDigest(next), lastUsedAt: new Date() },
    );
    if (!result.affected)
      throw new ConflictException('Tu sesión ya se renovó. Vuelve a intentar la operación.');
  }

  async updateLastSessionUsed(session: UserSession): Promise<UserSession> {
    const now = new Date();
    // Never save a stale entity here: it could reactivate a remotely revoked session.
    const result = await this.sessionRepository.update(
      { idSession: session.idSession, isActive: true, expiresAt: MoreThan(now) },
      { lastUsedAt: now },
    );
    if (!result.affected)
      throw new UnauthorizedException('Tu sesión ya no está activa. Inicia sesión nuevamente.');

    session.lastUsedAt = now;
    return session;
  }

  async revokeSession(session: UserSession, revokedBy?: User): Promise<UserSession> {
    session.isActive = false;

    session.revokedAt = new Date();
    session.revokedReason = SessionRevokeReasons.LOGOUT;

    if (revokedBy) session.revokedBy = revokedBy;

    return this.sessionRepository.save(session);
  }

  async revokeSessionById(
    idSession: number,
    revokedBy?: Pick<User, 'idUser'>,
    administrator?: JwtPayload,
  ): Promise<UserSession> {
    return this.sessionRepository.manager.transaction(async (manager) => {
      const idCareer = administrator
        ? await requireAdministrativeCareer(manager, administrator)
        : undefined;
      const repository = manager.getRepository(UserSession);
      if (idCareer !== undefined) {
        const target = await repository.findOne({
          where: { idSession },
          relations: { user: true },
        });
        if (!target) throw new NotFoundException('No encontramos la sesión solicitada.');
        await assertManagedMember(manager, idCareer, target.user.idUser);
        await manager.getRepository(User).findOne({
          where: { idUser: target.user.idUser },
          lock: { mode: 'pessimistic_write' },
        });
      }
      await repository.findOne({ where: { idSession }, lock: { mode: 'pessimistic_write' } });
      const session = await repository.findOne({ where: { idSession }, relations: ['user'] });
      if (!session) throw new NotFoundException('No encontramos la sesión solicitada.');
      if (idCareer !== undefined) await assertManagedMember(manager, idCareer, session.user.idUser);
      if (!session.isActive) return session;
      session.isActive = false;
      session.revokedAt = new Date();
      session.revokedReason = SessionRevokeReasons.ADMIN_ACTION;
      if (revokedBy) session.revokedBy = Object.assign(new User(), revokedBy);
      const saved = await repository.save(session);
      if (revokedBy)
        await recordAdministrativeChange(this.audit, manager, revokedBy.idUser, {
          entityType: 'USER_SESSION',
          entityId: session.user.idUser,
          action: 'UPDATE',
          before: { single: true, revokedCount: 0 },
          after: { single: true, revokedCount: 1 },
        });
      return saved;
    });
  }

  async revokeAllSessions(idUser: number, revokedBy?: User, actorId?: number): Promise<void> {
    await this.sessionRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(UserSession);
      const result = await repository.update(
        { user: { idUser }, isActive: true },
        {
          isActive: false,
          revokedAt: new Date(),
          revokedReason: SessionRevokeReasons.LOGOUT_ALL,
          ...(revokedBy ? { revokedBy } : {}),
        },
      );
      if (actorId !== undefined && result.affected)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'USER_SESSION',
          entityId: idUser,
          action: 'UPDATE',
          before: { single: false, revokedCount: 0 },
          after: { single: false, revokedCount: result.affected },
        });
    });
  }

  async logoutByIdentity(idSession: number, idUser: number): Promise<void> {
    await this.sessionRepository.update(
      { idSession, user: { idUser }, isActive: true },
      { isActive: false, revokedAt: new Date(), revokedReason: SessionRevokeReasons.LOGOUT },
    );
  }

  async logout(refreshToken: string, revokedBy?: Pick<User, 'idUser'> & { idSession?: number }) {
    const session = await this.validateRefreshToken(
      refreshToken,
      revokedBy?.idUser,
      revokedBy?.idSession,
    );

    return this.revokeSession(
      session,
      revokedBy ? Object.assign(new User(), { idUser: revokedBy.idUser }) : undefined,
    );
  }
}

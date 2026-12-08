import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { PERMISSIONS_KEY } from '@core/decorators/permissions/permissions.decorator';
import { RequestWithUser } from '@common/types/jwt-payload.type';
import { allowsScopedPermission } from '@common/utils/academic-role-scope';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean> {
    const requiredPermissions = this.reflector.get<string[]>(PERMISSIONS_KEY, context.getHandler());

    if (!requiredPermissions) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (user?.roles.includes('SUPERADMIN')) return true;

    if (!user?.permissions)
      throw new ForbiddenException('No tienes permiso para realizar esta acción.');

    const hasPermission = requiredPermissions.some(
      (permission) =>
        user.permissions.includes(permission) && allowsScopedPermission(user, permission),
    );
    if (!hasPermission)
      throw new ForbiddenException('No tienes permiso para realizar esta acción.');

    return true;
  }
}

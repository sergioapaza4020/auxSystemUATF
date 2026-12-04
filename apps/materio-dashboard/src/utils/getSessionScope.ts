import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';

export function getSessionScope(user: ICurrentUser) {
  return JSON.stringify([user.idUser, user.idSession, [...user.roles].sort(), [...user.permissions].sort()]);
}

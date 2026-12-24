import { User, UserLevel } from '../types';

export type PermissionModule = keyof NonNullable<User['permissions']>;

export const REPORT_PERMISSION_MODULES: PermissionModule[] = ['achados', 'armarios', 'notificacoes'];

/**
 * Mesma lógica de acesso usada historicamente em App.tsx, centralizada para
 * que a página de relatórios derivem exatamente as mesmas permissões.
 */
export const hasModuleAccess = (user: User | null | undefined, mod: PermissionModule): boolean => {
  if (!user) return false;
  if (user.level === UserLevel.ADMIN) return true;
  if (!user.setor_id) return false;

  if (user.permissions && user.permissions[mod] !== undefined) {
    return !!user.permissions[mod];
  }

  if (mod === 'nadaconsta') return true;
  if (mod === 'copias' || mod === 'insumos' || mod === 'notificacoes' || mod === 'frequencia') return false;
  if (user.level === UserLevel.STANDARD) return false;

  return true;
};

export const hasReportsAccess = (user: User | null | undefined): boolean => {
  return REPORT_PERMISSION_MODULES.some(mod => hasModuleAccess(user, mod));
};

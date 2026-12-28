export type UserRole =
  | 'guest'
  | 'student'
  | 'content_creator'
  | 'content_reviewer'
  | 'moderator'
  | 'admin'
  | 'super_admin';

export const USER_ROLES: readonly UserRole[] = [
  'guest',
  'student',
  'content_creator',
  'content_reviewer',
  'moderator',
  'admin',
  'super_admin',
] as const;

export const ROLE_HIERARCHY: Record<UserRole, number> = {
  guest: 0,
  student: 10,
  content_creator: 20,
  content_reviewer: 30,
  moderator: 35,
  admin: 80,
  super_admin: 100,
};

export type Permission =
  | 'catalog:read'
  | 'profile:read_self'
  | 'profile:update_self'
  | 'question:create'
  | 'question:edit_own'
  | 'question:edit_any'
  | 'question:review'
  | 'question:publish'
  | 'question:import'
  | 'question:export'
  | 'assessment:create'
  | 'assessment:publish'
  | 'community:post'
  | 'community:moderate'
  | 'community:manage_reports'
  | 'users:read'
  | 'users:manage'
  | 'roles:manage'
  | 'config:read'
  | 'config:manage'
  | 'features:read'
  | 'features:manage'
  | 'ai:read'
  | 'ai:manage'
  | 'ai:use'
  | 'audit:read'
  | 'analytics:read'
  | 'notifications:manage'
  | 'banners:manage';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  guest: ['catalog:read'],
  student: ['catalog:read', 'profile:read_self', 'profile:update_self', 'community:post', 'ai:use'],
  content_creator: [
    'catalog:read',
    'profile:read_self',
    'profile:update_self',
    'question:create',
    'question:edit_own',
    'question:import',
    'assessment:create',
    'ai:use',
  ],
  content_reviewer: [
    'catalog:read',
    'profile:read_self',
    'profile:update_self',
    'question:edit_any',
    'question:review',
    'question:publish',
    'question:export',
    'assessment:publish',
    'ai:use',
  ],
  moderator: [
    'catalog:read',
    'profile:read_self',
    'profile:update_self',
    'community:post',
    'community:moderate',
    'community:manage_reports',
    'users:read',
  ],
  admin: [
    'catalog:read',
    'profile:read_self',
    'profile:update_self',
    'question:create',
    'question:edit_own',
    'question:edit_any',
    'question:review',
    'question:publish',
    'question:import',
    'question:export',
    'assessment:create',
    'assessment:publish',
    'community:post',
    'community:moderate',
    'community:manage_reports',
    'users:read',
    'users:manage',
    'config:read',
    'config:manage',
    'features:read',
    'features:manage',
    'ai:read',
    'ai:manage',
    'ai:use',
    'analytics:read',
    'notifications:manage',
    'banners:manage',
  ],
  super_admin: [
    'catalog:read',
    'profile:read_self',
    'profile:update_self',
    'question:create',
    'question:edit_own',
    'question:edit_any',
    'question:review',
    'question:publish',
    'question:import',
    'question:export',
    'assessment:create',
    'assessment:publish',
    'community:post',
    'community:moderate',
    'community:manage_reports',
    'users:read',
    'users:manage',
    'roles:manage',
    'config:read',
    'config:manage',
    'features:read',
    'features:manage',
    'ai:read',
    'ai:manage',
    'ai:use',
    'audit:read',
    'analytics:read',
    'notifications:manage',
    'banners:manage',
  ],
};

export function hasRole(role: UserRole, required: UserRole): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[required];
}

export function getPermissionsForRoles(roles: readonly UserRole[]): Set<Permission> {
  const perms = new Set<Permission>();
  for (const role of roles) {
    const rolePerms = ROLE_PERMISSIONS[role];
    if (rolePerms) {
      for (const perm of rolePerms) {
        perms.add(perm);
      }
    }
  }
  return perms;
}

export function hasPermission(roles: readonly UserRole[], permission: Permission): boolean {
  if (roles.includes('super_admin')) return true;
  return getPermissionsForRoles(roles).has(permission);
}

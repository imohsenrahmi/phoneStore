/**
 * Central role-based access control.
 *
 * Roles from both backends are mapped onto one permission model and every
 * sensitive endpoint checks permissions here. Frontend hiding of buttons is
 * never treated as authorization.
 */

export type StaffRole =
  | 'ADMIN' | 'MANAGER' | 'WAREHOUSE' | 'SIM_MANAGER' | 'WHOLESALE_MANAGER' | 'ACCOUNTANT' | 'SUPPORT'
  | 'OWNER' | 'TECHNICIAN' | 'CASHIER';

export type Permission =
  | 'repair.view' | 'repair.edit' | 'repair.deliver' | 'repair.parts' | 'repair.quote'
  | 'store.view' | 'store.edit' | 'store.orders'
  | 'inventory.view' | 'inventory.adjust'
  | 'wholesale.view' | 'wholesale.approve' | 'wholesale.price' | 'wholesale.partner-review'
  | 'sim.view' | 'sim.edit' | 'sim.sell' | 'sim.finalize-transfer'
  | 'finance.view' | 'finance.record'
  | 'loyalty.manage'
  | 'customers.view' | 'customers.edit'
  | 'notifications.view'
  | 'audit.view'
  | 'users.manage'
  | 'settings.manage';

const ALL: Permission[] = [
  'repair.view', 'repair.edit', 'repair.deliver', 'repair.parts', 'repair.quote',
  'store.view', 'store.edit', 'store.orders',
  'inventory.view', 'inventory.adjust',
  'wholesale.view', 'wholesale.approve', 'wholesale.price', 'wholesale.partner-review',
  'sim.view', 'sim.edit', 'sim.sell', 'sim.finalize-transfer',
  'finance.view', 'finance.record',
  'loyalty.manage',
  'customers.view', 'customers.edit',
  'notifications.view',
  'audit.view',
  'users.manage',
  'settings.manage',
];

export const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  // Repair module roles
  OWNER: ALL,
  CASHIER: [
    'repair.view', 'repair.edit', 'repair.deliver', 'repair.parts', 'repair.quote',
    'customers.view', 'customers.edit', 'finance.view', 'finance.record', 'inventory.view', 'inventory.adjust',
    'sim.view', 'store.view', 'notifications.view',
  ],
  TECHNICIAN: ['repair.view', 'repair.edit', 'repair.parts'],
  // Store / platform staff roles
  ADMIN: ALL,
  MANAGER: [
    'store.view', 'store.edit', 'store.orders', 'inventory.view', 'inventory.adjust',
    'wholesale.view', 'wholesale.approve', 'wholesale.price', 'wholesale.partner-review',
    'customers.view', 'customers.edit', 'loyalty.manage', 'notifications.view', 'audit.view',
    'sim.view', 'finance.view', 'repair.view',
  ],
  WAREHOUSE: ['store.view', 'inventory.view', 'inventory.adjust'],
  SIM_MANAGER: ['sim.view', 'sim.edit', 'sim.sell', 'sim.finalize-transfer', 'customers.view', 'notifications.view'],
  WHOLESALE_MANAGER: ['wholesale.view', 'wholesale.approve', 'wholesale.price', 'wholesale.partner-review', 'store.view', 'customers.view', 'notifications.view'],
  ACCOUNTANT: ['finance.view', 'finance.record', 'loyalty.manage', 'store.view', 'wholesale.view', 'sim.view', 'repair.view', 'customers.view', 'audit.view'],
  SUPPORT: ['customers.view', 'notifications.view', 'store.view', 'sim.view', 'repair.view'],
};

export function can(role: string, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role as StaffRole];
  return Boolean(permissions?.includes(permission));
}

export function permissionsOf(role: string): readonly Permission[] {
  return ROLE_PERMISSIONS[role as StaffRole] ?? [];
}

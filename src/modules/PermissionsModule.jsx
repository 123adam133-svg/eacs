import React from 'react';
import PermissionManager from '../components/PermissionManager';

export function PermissionsModule({ roles = [], setRoles, setSyncStatus, users = [] }) {
  return (
    <PermissionManager
      roles={roles}
      setRoles={setRoles}
      setSyncStatus={setSyncStatus}
      users={users}
    />
  );
}

export default PermissionsModule;

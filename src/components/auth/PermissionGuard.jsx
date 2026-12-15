import React from "react";
import { useStore } from "@nanostores/react";
import { $userPermissions } from "@stores/permissions";
import { $superAdmin } from "@stores/auth";

const PermissionGuard = ({ permission = null, anyOf = null, fallback = null, children }) => {
  const perms = useStore($userPermissions);
  const superAdmin = useStore($superAdmin);

  if (superAdmin || perms.has("*")) {
    return <>{children}</>;
  }

  let allowed = true;
  if (permission) {
    allowed = perms.has(permission);
  } else if (Array.isArray(anyOf) && anyOf.length > 0) {
    allowed = anyOf.some((k) => perms.has(k));
  }

  return allowed ? <>{children}</> : fallback;
};

export default PermissionGuard;

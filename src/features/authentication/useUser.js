import { useQuery } from "@tanstack/react-query";
import { getCurrentUser } from "../../services/apiAuth";
import { hasPermission, isValidRole } from "../../utils/rbac";

export function useUser() {
  const { isLoading, data: user } = useQuery({
    queryKey: ["users"],
    queryFn: getCurrentUser,
  });

  const role = user?.role ?? null;
  const isAuthenticated = Boolean(user && isValidRole(role));

  return {
    isLoading,
    user,
    role,
    isAuthenticated,
    hasPermission: (permission) => hasPermission(role, permission),
  };
}

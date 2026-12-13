import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { deleteUser, getUsers, updateUser } from "../../services/apiUsers";

export function useStaff() {
  const { isLoading, data, error } = useQuery({
    queryKey: ["staff"],
    queryFn: getUsers,
  });

  return {
    isLoading,
    staff: data?.data ?? [],
    summary: data?.summary ?? {},
    error,
  };
}

export function useUpdateStaff() {
  const queryClient = useQueryClient();

  const { mutate: updateStaff, isPending: isUpdating } = useMutation({
    mutationFn: ({ id, data }) => updateUser(id, data),
    onSuccess: () => {
      toast.success("Staff member updated");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => toast.error(err.message),
  });

  return { updateStaff, isUpdating };
}

export function useDeleteStaff() {
  const queryClient = useQueryClient();

  const { mutate: deleteStaff, isPending: isDeleting } = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => {
      toast.success("Staff member removed");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err) => toast.error(err.message),
  });

  return { deleteStaff, isDeleting };
}

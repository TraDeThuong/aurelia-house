import { useMutation, useQueryClient } from "@tanstack/react-query"
import toast from "react-hot-toast"
import { updateCurrentUser } from "../../services/apiAuth";


export function useUpdateUser() {
    const queryClient = useQueryClient();

    const {mutate: updateUser, isLoading: isUpdatingUser} = useMutation ({
    mutationFn: updateCurrentUser,
    onSuccess: ({user}) => {
      toast.success ("User Account successfully updated")
      queryClient.setQueryData(["users"], user)
      queryClient.invalidateQueries ({queryKey : ["users"]})
      
    },

    onError: (err) => toast.error (err.message)
  })
  return {isUpdatingUser, updateUser}
}
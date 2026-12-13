import { useForm } from "react-hook-form";
import styled from "styled-components";
import Button from "../../ui/Button";
import Form from "../../ui/Form";
import FormRow from "../../ui/FormRow";
import Input from "../../ui/Input";
import { ROLE_LABELS, ROLES } from "../../utils/rbac";
import { useUpdateStaff } from "./useStaff";
import { useUser } from "./useUser";

const StyledSelect = styled.select`
  font-size: 1.4rem;
  padding: 0.9rem 1.2rem;
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  box-shadow: var(--shadow-sm);
`;

export default function EditStaffForm({ member, onCloseModal }) {
  const { user: currentUser } = useUser();
  const { updateStaff, isUpdating } = useUpdateStaff();
  const isSelf = currentUser?.id === member.id;
  const { register, handleSubmit, formState } = useForm({
    defaultValues: {
      fullName: member.fullName,
      role: member.role || "RECEPTIONIST",
      jobTitle: member.jobTitle,
      department: member.department,
    },
  });

  function onSubmit(values) {
    const payload = isSelf ? { ...values, role: undefined } : values;
    updateStaff(
      { id: member.id, data: payload },
      { onSuccess: () => onCloseModal?.() },
    );
  }

  return (
    <Form type="modal" onSubmit={handleSubmit(onSubmit)}>
      <FormRow label="Full name" error={formState.errors?.fullName?.message}>
        <Input
          type="text"
          id="edit-fullName"
          disabled={isUpdating}
          {...register("fullName", { required: "This field is required" })}
        />
      </FormRow>

      <FormRow label="Access role">
        <StyledSelect
          id="edit-role"
          disabled={isUpdating || isSelf}
          {...register("role")}
        >
          {ROLES.map((roleOption) => (
            <option key={roleOption} value={roleOption}>
              {ROLE_LABELS[roleOption]} ({roleOption})
            </option>
          ))}
        </StyledSelect>
      </FormRow>

      <FormRow label="Job title" error={formState.errors?.jobTitle?.message}>
        <Input
          type="text"
          id="edit-jobTitle"
          disabled={isUpdating}
          {...register("jobTitle", { required: "This field is required" })}
        />
      </FormRow>

      <FormRow label="Department">
        <StyledSelect
          id="edit-department"
          disabled={isUpdating}
          {...register("department")}
        >
          <option value="Management">Management</option>
          <option value="Reception">Reception</option>
          <option value="Housekeeping">Housekeeping</option>
          <option value="Concierge">Concierge</option>
          <option value="F&B">F&amp;B / Kitchen</option>
        </StyledSelect>
      </FormRow>

      <FormRow>
        <Button
          type="button"
          variation="secondary"
          disabled={isUpdating}
          onClick={() => onCloseModal?.()}
        >
          Cancel
        </Button>
        <Button disabled={isUpdating}>Save changes</Button>
      </FormRow>
    </Form>
  );
}

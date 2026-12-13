import { useForm } from "react-hook-form";
import styled from "styled-components";
import Button from "../../ui/Button";
import Form from "../../ui/Form";
import FormRow from "../../ui/FormRow";
import Input from "../../ui/Input";
import { ROLE_LABELS, ROLES } from "../../utils/rbac";
import { useSignup } from "./useSignup";

const StyledSelect = styled.select`
  font-size: 1.4rem;
  padding: 0.9rem 1.2rem;
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  box-shadow: var(--shadow-sm);
`;

function SignupForm({ onCloseModal }) {
  const { signup, isLoading: isSignupLoading } = useSignup();

  const { register, formState, getValues, handleSubmit, reset } = useForm({
    defaultValues: {
      role: "RECEPTIONIST",
      jobTitle: "Front Desk Receptionist",
      department: "Reception",
    },
  });

  const { errors } = formState;

  function onSubmit({ fullName, email, password, role, jobTitle, department }) {
    signup(
      { fullName, email, password, role, jobTitle, department },
      {
        onSuccess: () => {
          reset();
          onCloseModal?.();
        },
      },
    );
  }

  return (
    <Form
      type={onCloseModal ? "modal" : "regular"}
      onSubmit={handleSubmit(onSubmit)}
    >
      <FormRow label="Full name" error={errors?.fullName?.message}>
        <Input
          type="text"
          id="fullName"
          disabled={isSignupLoading}
          {...register("fullName", { required: "This field is required" })}
        />
      </FormRow>

      <FormRow label="Email address" error={errors?.email?.message}>
        <Input
          type="email"
          id="email"
          disabled={isSignupLoading}
          {...register("email", {
            required: "This field is required",
            pattern: {
              value: /\S+@\S+\.\S+/,
              message: "Please provide a valid email address",
            },
          })}
        />
      </FormRow>

      <FormRow label="Access role" error={errors?.role?.message}>
        <StyledSelect
          id="role"
          disabled={isSignupLoading}
          {...register("role", { required: "This field is required" })}
        >
          {ROLES.map((roleOption) => (
            <option key={roleOption} value={roleOption}>
              {ROLE_LABELS[roleOption]} ({roleOption})
            </option>
          ))}
        </StyledSelect>
      </FormRow>

      <FormRow label="Job title" error={errors?.jobTitle?.message}>
        <Input
          type="text"
          id="jobTitle"
          disabled={isSignupLoading}
          {...register("jobTitle", { required: "This field is required" })}
        />
      </FormRow>

      <FormRow label="Department" error={errors?.department?.message}>
        <StyledSelect
          id="department"
          disabled={isSignupLoading}
          {...register("department", { required: "This field is required" })}
        >
          <option value="Management">Management</option>
          <option value="Reception">Reception</option>
          <option value="Housekeeping">Housekeeping</option>
          <option value="Concierge">Concierge</option>
          <option value="F&B">F&amp;B / Kitchen</option>
        </StyledSelect>
      </FormRow>

      <FormRow label="Password (min 8 characters)" error={errors?.password?.message}>
        <Input
          type="password"
          id="password"
          disabled={isSignupLoading}
          {...register("password", {
            required: "This field is required",
            minLength: {
              value: 8,
              message: "Password needs a minimum of 8 characters",
            },
          })}
        />
      </FormRow>

      <FormRow label="Repeat password" error={errors?.passwordConfirm?.message}>
        <Input
          type="password"
          id="passwordConfirm"
          disabled={isSignupLoading}
          {...register("passwordConfirm", {
            required: "This field is required",
            validate: (value) =>
              value === getValues().password || "Passwords need to match",
          })}
        />
      </FormRow>

      <FormRow>
        <Button
          variation="secondary"
          type="reset"
          disabled={isSignupLoading}
          onClick={() => {
            reset();
            onCloseModal?.();
          }}
        >
          Cancel
        </Button>
        <Button disabled={isSignupLoading}>Create staff account</Button>
      </FormRow>
    </Form>
  );
}

export default SignupForm;

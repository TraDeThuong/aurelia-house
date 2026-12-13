import styled from "styled-components";
import { useNavigate } from "react-router-dom";
import { HiOutlineShieldExclamation } from "react-icons/hi2";
import { useUser } from "../features/authentication/useUser";
import Button from "./Button";
import Heading from "./Heading";
import { ROLE_LABELS } from "../utils/rbac";

const AccessDeniedBox = styled.div`
  max-width: 56rem;
  margin: 4.8rem auto;
  padding: 3.6rem;
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1.4rem;

  & svg {
    width: 4.8rem;
    height: 4.8rem;
    color: var(--color-red-700);
  }

  & p {
    font-size: 1.45rem;
    color: var(--color-grey-600);
    line-height: 1.6;
  }
`;

export default function RoleRoute({ allowedRoles = [], children }) {
  const { role } = useUser();
  const navigate = useNavigate();

  if (!allowedRoles.includes(role)) {
    return (
      <AccessDeniedBox>
        <HiOutlineShieldExclamation />
        <Heading as="h2">Access Restricted</Heading>
        <p>
          Your current role (<strong>{ROLE_LABELS[role] || role || "Staff"}</strong>)
          does not have permission to view this section. Please contact a Resort
          Administrator if you need access.
        </p>
        <Button onClick={() => navigate("/dashboard", { replace: true })}>
          Back to Dashboard
        </Button>
      </AccessDeniedBox>
    );
  }

  return children;
}

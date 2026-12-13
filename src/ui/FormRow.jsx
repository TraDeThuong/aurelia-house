import styled from "styled-components";

const StyledFormRow = styled.div`
  display: grid;
  align-items: center;
  grid-template-columns: 22rem 1fr 1.1fr;
  gap: 2.4rem;

  padding: 1.4rem 0;

  &:first-child {
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }

  &:not(:last-child) {
    border-bottom: 1px solid var(--color-grey-200);
  }

  &:has(> button) {
    display: flex;
    justify-content: flex-end;
    gap: 1.2rem;
    padding-top: 2rem;
  }
`;

const Label = styled.label`
  font-weight: 600;
  font-size: 1.4rem;
  color: var(--color-grey-700);
`;

const Error = styled.span`
  font-size: 1.35rem;
  color: var(--color-red-700);
`;

export default function FormRow({ label, error, htmlFor, children }) {
  return (
    <StyledFormRow>
      {label && (
        <Label htmlFor={htmlFor || children?.props?.id}>{label}</Label>
      )}
      {children}
      {error && <Error>{error}</Error>}
    </StyledFormRow>
  );
}

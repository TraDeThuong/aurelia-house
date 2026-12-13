import styled from "styled-components";

const Input = styled.input`
  font-size: 1.4rem;
  padding: 0.95rem 1.4rem;
  border: 1px solid var(--color-grey-300);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  box-shadow: var(--shadow-sm);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  &::placeholder {
    color: var(--color-grey-400);
  }

  &:focus {
    border-color: var(--color-brand-500);
    box-shadow: 0 0 0 3px rgba(195, 167, 125, 0.2);
    outline: none;
  }
`;

export default Input;

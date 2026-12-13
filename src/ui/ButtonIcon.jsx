import styled from "styled-components";

const ButtonIcon = styled.button`
  background: transparent;
  border: 1px solid transparent;
  padding: 0.8rem;
  border-radius: var(--border-radius-sm);
  transition: all 0.2s ease;

  &:hover {
    background-color: var(--color-grey-100);
    border-color: var(--color-grey-200);
  }

  & svg {
    width: 2.1rem;
    height: 2.1rem;
    color: var(--color-brand-600);
  }
`;

export default ButtonIcon;

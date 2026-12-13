import styled from "styled-components";

const Textarea = styled.textarea`
  font-size: 1.4rem;
  padding: 1rem 1.4rem;
  border: 1px solid var(--color-grey-300);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  box-shadow: var(--shadow-sm);
  width: 100%;
  min-height: 9.6rem;
  resize: vertical;

  &:focus {
    border-color: var(--color-brand-500);
    box-shadow: 0 0 0 3px rgba(195, 167, 125, 0.2);
    outline: none;
  }
`;

export default Textarea;

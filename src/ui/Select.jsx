import styled from "styled-components";

const StyledSelect = styled.select`
  font-size: 1.4rem;
  padding: 0.9rem 1.4rem;
  border: 1px solid
    ${(props) =>
      props.type === "white"
        ? "var(--color-grey-200)"
        : "var(--color-grey-300)"};
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  font-weight: 500;
  box-shadow: var(--shadow-sm);
  cursor: pointer;

  &:focus {
    border-color: var(--color-brand-500);
    outline: none;
  }
`;

export default function Select({ options, value, onChange, ...props }) {
  return (
    <StyledSelect value={value} onChange={onChange} {...props}>
      {options.map((option) => (
        <option value={option.value} key={option.value}>
          {option.label}
        </option>
      ))}
    </StyledSelect>
  );
}

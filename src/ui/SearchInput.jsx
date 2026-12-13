import styled from "styled-components";
import { HiMagnifyingGlass, HiXMark } from "react-icons/hi2";

const Wrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  min-width: 24rem;
`;

const SearchIcon = styled(HiMagnifyingGlass)`
  position: absolute;
  left: 1.2rem;
  width: 1.7rem;
  height: 1.7rem;
  color: var(--color-grey-400);
  pointer-events: none;
`;

const StyledInput = styled.input`
  width: 100%;
  font-size: 1.35rem;
  padding: 0.75rem 3.2rem 0.75rem 3.6rem;
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  box-shadow: var(--shadow-sm);

  &::placeholder {
    color: var(--color-grey-400);
  }
`;

const ClearButton = styled.button`
  position: absolute;
  right: 0.8rem;
  background: none;
  border: none;
  padding: 0.3rem;
  border-radius: var(--border-radius-sm);
  color: var(--color-grey-400);
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    color: var(--color-grey-700);
    background-color: var(--color-grey-100);
  }

  & svg {
    width: 1.5rem;
    height: 1.5rem;
  }
`;

export default function SearchInput({ value, onChange, placeholder = "Search..." }) {
  return (
    <Wrapper>
      <SearchIcon />
      <StyledInput
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <ClearButton
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
        >
          <HiXMark />
        </ClearButton>
      )}
    </Wrapper>
  );
}

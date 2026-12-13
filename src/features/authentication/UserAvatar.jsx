import styled from "styled-components";
import { ROLE_LABELS } from "../../utils/rbac";
import { useUser } from "./useUser";

const StyledUserAvatar = styled.div`
  display: flex;
  gap: 1.2rem;
  align-items: center;
  font-weight: 500;
  font-size: 1.4rem;
  color: var(--color-grey-700);
`;

const Avatar = styled.img`
  display: block;
  width: 3.8rem;
  height: 3.8rem;
  aspect-ratio: 1;
  object-fit: cover;
  object-position: center;
  border-radius: 50%;
  outline: 2px solid var(--color-brand-500);
  outline-offset: 2px;
`;

const UserInfo = styled.div`
  display: flex;
  flex-direction: column;
  line-height: 1.25;
`;

const UserName = styled.span`
  font-weight: 600;
  color: var(--color-grey-800);
`;

const UserRole = styled.span`
  font-size: 1.15rem;
  color: var(--color-grey-500);
`;

export default function UserAvatar() {
  const { user, role } = useUser();
  const { fullName, avatar, jobTitle } = user?.user_metadata || {};

  return (
    <StyledUserAvatar>
      <Avatar
        src={avatar || "/default-user.jpg"}
        alt={`Avatar of ${fullName}`}
      />
      <UserInfo>
        <UserName>{fullName}</UserName>
        <UserRole>{jobTitle || ROLE_LABELS[role] || role}</UserRole>
      </UserInfo>
    </StyledUserAvatar>
  );
}

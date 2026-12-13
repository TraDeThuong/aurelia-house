import styled from "styled-components";
import { format } from "date-fns";
import {
  HiOutlineNoSymbol,
  HiOutlineCheckCircle,
  HiPencil,
  HiTrash,
} from "react-icons/hi2";
import Table from "../../ui/Table";
import Tag from "../../ui/Tag";
import Menus from "../../ui/Menus";
import Modal from "../../ui/Modal";
import ConfirmDelete from "../../ui/ConfirmDelete";
import EditStaffForm from "./EditStaffForm";
import { ROLE_TAG_COLORS } from "../../utils/rbac";
import { useDeleteStaff, useUpdateStaff } from "./useStaff";
import { useUser } from "./useUser";

const MemberCell = styled.div`
  display: flex;
  align-items: center;
  gap: 1.2rem;
`;

const AvatarCircle = styled.div`
  width: 3.8rem;
  height: 3.8rem;
  border-radius: 50%;
  flex-shrink: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.35rem;
  color: var(--color-brand-800);
  background-color: var(--color-brand-100);
  border: 1px solid var(--color-brand-200);

  & img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

const Stacked = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;

  & span:first-child {
    font-weight: 600;
    color: var(--color-grey-800);
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  & span:last-child {
    font-size: 1.2rem;
    color: var(--color-grey-500);
  }
`;

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function StaffRow({ member }) {
  const { user: currentUser, hasPermission } = useUser();
  const { updateStaff, isUpdating } = useUpdateStaff();
  const { deleteStaff, isDeleting } = useDeleteStaff();

  const isSelf = currentUser?.id === member.id;
  const canManageStaff = hasPermission("staff:manage");

  return (
    <Table.Row>
      <MemberCell>
        <AvatarCircle>
          {member.avatar ? (
            <img src={member.avatar} alt={member.fullName} />
          ) : (
            getInitials(member.fullName)
          )}
        </AvatarCircle>
        <Stacked>
          <span>
            {member.fullName}
            {isSelf && <Tag type="indigo">You</Tag>}
          </span>
          <span>{member.email}</span>
        </Stacked>
      </MemberCell>

      <Stacked>
        <span>
          {member.jobTitle}
          <Tag type={ROLE_TAG_COLORS[member.role] || "silver"}>
            {member.role}
          </Tag>
        </span>
        <span>{member.department}</span>
      </Stacked>

      <Tag type={member.isActive ? "green" : "red"}>
        {member.isActive ? "Active" : "Inactive"}
      </Tag>

      <div>
        {member.created_at
          ? format(new Date(member.created_at), "dd/MM/yyyy")
          : "-"}
      </div>

      <div>
        {canManageStaff && (
          <Modal>
            <Menus.Menu>
              <Menus.Toggle id={member.id} />
              <Menus.List id={member.id}>
                <Modal.Open opens="edit-staff">
                  <Menus.Button icon={<HiPencil />}>Edit role</Menus.Button>
                </Modal.Open>

                {!isSelf && (
                  <Menus.Button
                    icon={
                      member.isActive ? (
                        <HiOutlineNoSymbol />
                      ) : (
                        <HiOutlineCheckCircle />
                      )
                    }
                    disabled={isUpdating}
                    onClick={() =>
                      updateStaff({
                        id: member.id,
                        data: { isActive: !member.isActive },
                      })
                    }
                  >
                    {member.isActive ? "Deactivate" : "Activate"}
                  </Menus.Button>
                )}

                {!isSelf && (
                  <Modal.Open opens="delete-staff">
                    <Menus.Button icon={<HiTrash />}>Remove</Menus.Button>
                  </Modal.Open>
                )}
              </Menus.List>

              <Modal.Window name="edit-staff">
                <EditStaffForm member={member} />
              </Modal.Window>

              <Modal.Window name="delete-staff">
                <ConfirmDelete
                  resourceName="staff member"
                  disabled={isDeleting}
                  onConfirm={() => deleteStaff(member.id)}
                />
              </Modal.Window>
            </Menus.Menu>
          </Modal>
        )}
      </div>
    </Table.Row>
  );
}

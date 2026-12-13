import { useEffect } from "react";
import { useForm } from "react-hook-form";
import styled from "styled-components";
import {
  HiOutlineBanknotes,
  HiOutlineBuildingOffice2,
  HiOutlineCalendarDays,
  HiOutlineClock,
  HiOutlineReceiptPercent,
} from "react-icons/hi2";
import Button from "../../ui/Button";
import FormRow from "../../ui/FormRow";
import Heading from "../../ui/Heading";
import Input from "../../ui/Input";
import Spinner from "../../ui/Spinner";
import SummaryGrid from "../../ui/SummaryGrid";
import Stat from "../dashboard/Stat";
import { formatCurrency } from "../../utils/helpers";
import { useSettings } from "./useSettings";
import { useUpdateSetting } from "./useUpdateSetting";

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
`;

const CardsForm = styled.form`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2.4rem;

  @media (max-width: 1024px) {
    grid-template-columns: 1fr;
  }
`;

const Card = styled.section`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  padding: 2.4rem 2.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
`;

const FullSpanCard = styled(Card)`
  grid-column: 1 / -1;
`;

const CardHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1.4rem;
  margin-bottom: 0.6rem;
  border-bottom: 1px solid var(--color-grey-200);

  & svg {
    width: 2.2rem;
    height: 2.2rem;
    color: var(--color-brand-600);
  }
`;

const CardDesc = styled.p`
  font-size: 1.25rem;
  color: var(--color-grey-500);
`;

const ActionsBar = styled.div`
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 1.2rem;
`;

function UpdateSettingsForm() {
  const { isLoading, settings = {} } = useSettings();
  const { isUpdating, updateSettings } = useUpdateSetting();

  const {
    minBookingLength = 1,
    maxBookingLeng = 30,
    maxGuestPerBooking = 10,
    breakfastPrice = 150000,
    checkInTime = "14:00",
    checkOutTime = "11:00",
    taxRate = 8,
    depositRate = 30,
    resortName = "The Wild Oasis Đà Lạt",
    contactEmail = "concierge@thewildoasis.vn",
    contactPhone = "+84 263 388 9999",
    resortAddress = "Hồ Tuyền Lâm, Phường 4, TP. Đà Lạt, Lâm Đồng",
  } = settings;

  const { register, handleSubmit, reset, formState } = useForm({
    defaultValues: {
      minBookingLength,
      maxBookingLeng,
      maxGuestPerBooking,
      breakfastPrice,
      checkInTime,
      checkOutTime,
      taxRate,
      depositRate,
      resortName,
      contactEmail,
      contactPhone,
      resortAddress,
    },
  });

  useEffect(() => {
    if (!isLoading && settings?.id) {
      reset({
        minBookingLength,
        maxBookingLeng,
        maxGuestPerBooking,
        breakfastPrice,
        checkInTime,
        checkOutTime,
        taxRate,
        depositRate,
        resortName,
        contactEmail,
        contactPhone,
        resortAddress,
      });
    }
  }, [
    isLoading,
    settings?.id,
    minBookingLength,
    maxBookingLeng,
    maxGuestPerBooking,
    breakfastPrice,
    checkInTime,
    checkOutTime,
    taxRate,
    depositRate,
    resortName,
    contactEmail,
    contactPhone,
    resortAddress,
    reset,
  ]);

  if (isLoading) return <Spinner />;

  function onSubmit(values) {
    updateSettings(values);
  }

  return (
    <Wrapper>
      <SummaryGrid>
        <Stat
          title="Stay Window"
          color="blue"
          icon={<HiOutlineCalendarDays />}
          value={`${minBookingLength}–${maxBookingLeng} nights`}
          hint={`Max ${maxGuestPerBooking} guests / booking`}
        />
        <Stat
          title="Check-in / Out"
          color="indigo"
          icon={<HiOutlineClock />}
          value={`${checkInTime} / ${checkOutTime}`}
          hint="Standard resort hours"
        />
        <Stat
          title="Breakfast Fee"
          color="green"
          icon={<HiOutlineBanknotes />}
          value={formatCurrency(breakfastPrice)}
          hint="Per guest / night"
        />
        <Stat
          title="Tax & Deposit"
          color="yellow"
          icon={<HiOutlineReceiptPercent />}
          value={`${taxRate}% / ${depositRate}%`}
          hint="VAT rate & upfront deposit"
        />
      </SummaryGrid>

      <CardsForm onSubmit={handleSubmit(onSubmit)}>
        <Card>
          <CardHeader>
            <HiOutlineCalendarDays />
            <div>
              <Heading as="h2">Booking &amp; Stay Rules</Heading>
              <CardDesc>
                Control minimum/maximum nights, guest limits, and check-in hours.
              </CardDesc>
            </div>
          </CardHeader>

          <FormRow label="Minimum nights/booking">
            <Input
              type="number"
              id="min-nights"
              disabled={isUpdating}
              {...register("minBookingLength", { valueAsNumber: true })}
            />
          </FormRow>

          <FormRow label="Maximum nights/booking">
            <Input
              type="number"
              id="max-nights"
              disabled={isUpdating}
              {...register("maxBookingLeng", { valueAsNumber: true })}
            />
          </FormRow>

          <FormRow label="Maximum guests/booking">
            <Input
              type="number"
              id="max-guests"
              disabled={isUpdating}
              {...register("maxGuestPerBooking", { valueAsNumber: true })}
            />
          </FormRow>

          <FormRow label="Check-in time">
            <Input
              type="time"
              id="check-in-time"
              disabled={isUpdating}
              {...register("checkInTime")}
            />
          </FormRow>

          <FormRow label="Check-out time">
            <Input
              type="time"
              id="check-out-time"
              disabled={isUpdating}
              {...register("checkOutTime")}
            />
          </FormRow>
        </Card>

        <Card>
          <CardHeader>
            <HiOutlineBanknotes />
            <div>
              <Heading as="h2">Pricing, Taxes &amp; Deposits</Heading>
              <CardDesc>
                Configure add-on meal fees, tax percentage, and booking deposits.
              </CardDesc>
            </div>
          </CardHeader>

          <FormRow label="Breakfast price (VND)">
            <Input
              type="number"
              id="breakfast-price"
              disabled={isUpdating}
              {...register("breakfastPrice", { valueAsNumber: true })}
            />
          </FormRow>

          <FormRow label="VAT / Service tax (%)">
            <Input
              type="number"
              step="0.5"
              id="tax-rate"
              disabled={isUpdating}
              {...register("taxRate", { valueAsNumber: true })}
            />
          </FormRow>

          <FormRow label="Upfront deposit (%)">
            <Input
              type="number"
              id="deposit-rate"
              disabled={isUpdating}
              {...register("depositRate", { valueAsNumber: true })}
            />
          </FormRow>
        </Card>

        <FullSpanCard>
          <CardHeader>
            <HiOutlineBuildingOffice2 />
            <div>
              <Heading as="h2">Property Information</Heading>
              <CardDesc>
                Resort identity and front-desk contact details shown on guest confirmations.
              </CardDesc>
            </div>
          </CardHeader>

          <FormRow label="Resort name">
            <Input
              type="text"
              id="resort-name"
              disabled={isUpdating}
              {...register("resortName")}
            />
          </FormRow>

          <FormRow label="Hotline phone">
            <Input
              type="text"
              id="contact-phone"
              disabled={isUpdating}
              {...register("contactPhone")}
            />
          </FormRow>

          <FormRow label="Contact email">
            <Input
              type="email"
              id="contact-email"
              disabled={isUpdating}
              {...register("contactEmail")}
            />
          </FormRow>

          <FormRow label="Address">
            <Input
              type="text"
              id="resort-address"
              disabled={isUpdating}
              {...register("resortAddress")}
            />
          </FormRow>
        </FullSpanCard>

        <ActionsBar>
          <Button
            type="button"
            variation="secondary"
            disabled={isUpdating || !formState.isDirty}
            onClick={() => reset()}
          >
            Reset changes
          </Button>
          <Button disabled={isUpdating}>
            {isUpdating ? "Saving..." : "Save hotel settings"}
          </Button>
        </ActionsBar>
      </CardsForm>
    </Wrapper>
  );
}

export default UpdateSettingsForm;

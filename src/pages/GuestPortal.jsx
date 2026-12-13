import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import styled from "styled-components";
import {
  HiOutlineCalendarDays,
  HiOutlineCheckBadge,
  HiOutlineMapPin,
  HiOutlineSparkles,
  HiOutlineUsers,
} from "react-icons/hi2";
import heroImg from "../data/cabins/cabin-008.jpg";
import { getPublicAvailability, getPublicPortalInfo } from "../services/apiPublic";
import { formatCurrency } from "../utils/helpers";
import Button from "../ui/Button";
import Spinner from "../ui/Spinner";
import Tag from "../ui/Tag";

const Hero = styled.section`
  position: relative;
  min-height: 46rem;
  display: flex;
  align-items: flex-end;
  padding: 5.6rem 2.8rem;
  background-color: #211d19;
  overflow: hidden;
`;

const HeroBg = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.68) saturate(0.9);
`;

const HeroOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(27, 21, 16, 0.25) 0%,
    rgba(27, 21, 16, 0.85) 100%
  );
`;

const HeroInner = styled.div`
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 124rem;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
  color: #f5f0e8;
`;

const Eyebrow = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.2rem;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: #dfc7a9;
  font-weight: 600;
`;

const HeroTitle = styled.h1`
  font-family: var(--font-display);
  font-size: clamp(3.6rem, 5vw, 5.8rem);
  font-weight: 500;
  line-height: 1.05;
  max-width: 72rem;
  color: #faf7f2;
`;

const HeroSubtitle = styled.p`
  font-size: 1.65rem;
  max-width: 62rem;
  color: #e7dccb;
  line-height: 1.6;
`;

const SearchBar = styled.form`
  background-color: var(--color-grey-0);
  color: var(--color-grey-700);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-lg);
  padding: 1.8rem 2.2rem;
  display: grid;
  grid-template-columns: 1fr 1fr 0.8fr auto auto;
  gap: 1.4rem;
  align-items: end;

  @media (max-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }
  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;

const FieldGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  & label {
    font-size: 1.2rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-grey-500);
  }

  & input,
  & select {
    padding: 0.95rem 1.2rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-0);
    color: var(--color-grey-800);
    font-size: 1.4rem;
  }
`;

const Section = styled.section`
  max-width: 124rem;
  margin: 0 auto;
  padding: 4.8rem 2.8rem 2rem;
`;

const SectionHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1.6rem;
  margin-bottom: 2.8rem;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 3.4rem;
  font-weight: 600;
  color: var(--color-grey-900);
`;

const SectionSub = styled.p`
  font-size: 1.5rem;
  color: var(--color-grey-500);
  margin-top: 0.4rem;
`;

const PolicyStrip = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
`;

const CabinsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(34rem, 1fr));
  gap: 2.4rem;
`;

const CabinCard = styled.article`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  transition: transform 0.2s ease, box-shadow 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
  }
`;

const CabinPhotoWrap = styled.div`
  position: relative;
  height: 22rem;
  overflow: hidden;
  background-color: var(--color-grey-100);

  & img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

const DiscountPill = styled.span`
  position: absolute;
  top: 1.2rem;
  right: 1.2rem;
  background-color: var(--color-green-700);
  color: #faf7f2;
  font-size: 1.2rem;
  font-weight: 700;
  padding: 0.4rem 1rem;
  border-radius: 999px;
`;

const CardBody = styled.div`
  padding: 2rem 2.2rem 2.2rem;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  flex: 1;
`;

const CardTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
`;

const CabinTitle = styled.h3`
  font-family: var(--font-display);
  font-size: 2.4rem;
  font-weight: 600;
  color: var(--color-grey-900);
`;

const CapacityBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.3rem;
  color: var(--color-grey-600);
`;

const CabinDesc = styled.p`
  font-size: 1.4rem;
  color: var(--color-grey-500);
  line-height: 1.55;
  flex: 1;
`;

const CardFooter = styled.div`
  padding-top: 1.4rem;
  border-top: 1px solid var(--color-grey-200);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.2rem;
`;

const PriceGroup = styled.div`
  display: flex;
  flex-direction: column;
`;

const OldPrice = styled.span`
  font-family: var(--font-mono);
  font-size: 1.2rem;
  color: var(--color-grey-400);
  text-decoration: line-through;
`;

const NightlyPrice = styled.span`
  font-family: var(--font-mono);
  font-size: 1.9rem;
  font-weight: 700;
  color: var(--color-grey-900);

  & small {
    font-family: var(--font-sans);
    font-size: 1.2rem;
    font-weight: 500;
    color: var(--color-grey-500);
  }
`;

const ReserveButton = styled(Link)`
  padding: 1rem 1.8rem;
  border-radius: var(--border-radius-sm);
  background-color: var(--color-brand-600);
  color: #faf7f2;
  font-size: 1.4rem;
  font-weight: 600;
  white-space: nowrap;

  &:hover {
    background-color: var(--color-brand-700);
  }
`;

const EmptyBox = styled.div`
  padding: 4.8rem 2.4rem;
  text-align: center;
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  color: var(--color-grey-600);
`;

function toInputDate(date) {
  return date.toISOString().slice(0, 10);
}

export default function GuestPortal() {
  const today = new Date();
  const minDateStr = toInputDate(today);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [numGuests, setNumGuests] = useState("");
  const [appliedFilter, setAppliedFilter] = useState(null);

  const { data: portalData, isLoading: isPortalLoading } = useQuery({
    queryKey: ["public-portal-info"],
    queryFn: getPublicPortalInfo,
  });

  const { data: availabilityData, isFetching: isCheckingAvailability } = useQuery({
    queryKey: ["public-availability", appliedFilter],
    queryFn: () => getPublicAvailability(appliedFilter),
    enabled: Boolean(appliedFilter),
  });

  if (isPortalLoading) {
    return (
      <Section>
        <Spinner />
      </Section>
    );
  }

  const settings = portalData?.settings || {};
  const cabins = appliedFilter
    ? availabilityData?.cabins ?? []
    : portalData?.cabins ?? [];

  function handleSearch(e) {
    e.preventDefault();
    if ((startDate && !endDate) || (!startDate && endDate)) {
      toast.error("Please select both check-in and check-out dates");
      return;
    }
    if (startDate && endDate && endDate <= startDate) {
      toast.error("Check-out date must be after check-in date");
      return;
    }
    if (!startDate && !endDate && !numGuests) {
      setAppliedFilter(null);
      return;
    }
    setAppliedFilter({
      ...(startDate && endDate ? { startDate, endDate } : {}),
      ...(numGuests ? { numGuests: Number(numGuests) } : {}),
    });
  }

  function handleReset() {
    setStartDate("");
    setEndDate("");
    setNumGuests("");
    setAppliedFilter(null);
  }

  const querySuffix =
    startDate && endDate
      ? `?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${numGuests ? `&numGuests=${numGuests}` : ""}`
      : numGuests
        ? `?numGuests=${numGuests}`
        : "";

  return (
    <>
      <Hero>
        <HeroBg src={heroImg} alt={settings.resortName || "The Wild Oasis"} />
        <HeroOverlay />
        <HeroInner>
          <Eyebrow>
            <HiOutlineMapPin />
            {settings.resortAddress || "Hồ Tuyền Lâm, Đà Lạt"}
          </Eyebrow>
          <HeroTitle>
            Timber sanctuaries tucked deep inside the pine forest.
          </HeroTitle>
          <HeroSubtitle>
            Reserve private luxury cabins directly with real-time availability,
            transparent tax &amp; deposit breakdown, and instant VietQR confirmation.
          </HeroSubtitle>

          <SearchBar onSubmit={handleSearch}>
            <FieldGroup>
              <label htmlFor="portal-start">Check-in</label>
              <input
                id="portal-start"
                type="date"
                min={minDateStr}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </FieldGroup>

            <FieldGroup>
              <label htmlFor="portal-end">Check-out</label>
              <input
                id="portal-end"
                type="date"
                min={startDate || minDateStr}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </FieldGroup>

            <FieldGroup>
              <label htmlFor="portal-guests">Guests</label>
              <select
                id="portal-guests"
                value={numGuests}
                onChange={(e) => setNumGuests(e.target.value)}
              >
                <option value="">Any capacity</option>
                {[1, 2, 3, 4, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}+ guests
                  </option>
                ))}
              </select>
            </FieldGroup>

            <Button type="submit" disabled={isCheckingAvailability}>
              {isCheckingAvailability ? "Checking..." : "Check Availability"}
            </Button>

            {appliedFilter && (
              <Button type="button" variation="secondary" onClick={handleReset}>
                Reset
              </Button>
            )}
          </SearchBar>
        </HeroInner>
      </Hero>

      <Section>
        <SectionHeader>
          <div>
            <SectionTitle>Private Cabins &amp; Villas</SectionTitle>
            <SectionSub>
              {appliedFilter
                ? `Showing ${cabins.length} available residences matching your filter`
                : `Choose from ${cabins.length} handcrafted highland residences`}
            </SectionSub>
          </div>

          <PolicyStrip>
            <Tag type="indigo">
              <HiOutlineCalendarDays /> Check-in {settings.checkInTime || "14:00"} / Out{" "}
              {settings.checkOutTime || "11:00"}
            </Tag>
            <Tag type="green">
              <HiOutlineCheckBadge /> {settings.depositRate ?? 30}% Deposit Hold
            </Tag>
            <Tag type="yellow">
              <HiOutlineSparkles /> VAT {settings.taxRate ?? 8}% Transparent
            </Tag>
          </PolicyStrip>
        </SectionHeader>

        {cabins.length === 0 ? (
          <EmptyBox>
            No cabins match those dates or guest capacity. Try adjusting your
            check-in window or{" "}
            <button
              type="button"
              onClick={handleReset}
              style={{
                background: "none",
                border: "none",
                color: "var(--color-brand-700)",
                fontWeight: 600,
                textDecoration: "underline",
              }}
            >
              view all cabins
            </button>
            .
          </EmptyBox>
        ) : (
          <CabinsGrid>
            {cabins.map((cabin) => {
              const finalNightRate = Math.max(
                0,
                (cabin.regularPrice ?? 0) - (cabin.discount ?? 0),
              );
              return (
                <CabinCard key={cabin.id}>
                  <CabinPhotoWrap>
                    <img src={cabin.image} alt={`Cabin ${cabin.name}`} />
                    {cabin.discount > 0 && (
                      <DiscountPill>
                        Save {formatCurrency(cabin.discount)}/night
                      </DiscountPill>
                    )}
                  </CabinPhotoWrap>

                  <CardBody>
                    <CardTop>
                      <CabinTitle>Cabin {cabin.name}</CabinTitle>
                      <CapacityBadge>
                        <HiOutlineUsers />
                        Up to {cabin.maxCapacity} guests
                      </CapacityBadge>
                    </CardTop>

                    <CabinDesc>{cabin.description}</CabinDesc>

                    <CardFooter>
                      <PriceGroup>
                        {cabin.discount > 0 && (
                          <OldPrice>{formatCurrency(cabin.regularPrice)}</OldPrice>
                        )}
                        <NightlyPrice>
                          {formatCurrency(finalNightRate)} <small>/ night</small>
                        </NightlyPrice>
                      </PriceGroup>

                      <ReserveButton to={`/stay/book/${cabin.id}${querySuffix}`}>
                        Reserve &rarr;
                      </ReserveButton>
                    </CardFooter>
                  </CardBody>
                </CabinCard>
              );
            })}
          </CabinsGrid>
        )}
      </Section>
    </>
  );
}

import { HiOutlineBanknotes, HiOutlineBriefcase, HiOutlineCalendarDays, HiOutlineChartBar } from "react-icons/hi2"
import Stat from "../../features/dashboard/Stat"
import { formatCurrency } from "../../utils/helpers"

export default function Stats({bookings, confirmedStays, numDays, cabinCount}) {

    const numBookings = bookings.length

    const sales = bookings.reduce((acc, cur) => acc + (cur.totalPrice ?? 0), 0)
    const extrasSales = bookings.reduce((acc, cur) => acc + (cur.extrasPrice ?? 0), 0)
    const paidCount = bookings.filter((b) => b.isPaid).length
    const unpaidCount = numBookings - paidCount

    const checkins = confirmedStays.length
    const breakfastStays = confirmedStays.filter((s) => s.hasBreakFast).length

    const occupiedNights = confirmedStays.reduce((acc, cur) => acc + (cur.numNights ?? 0), 0)
    const totalAvailableNights = numDays * cabinCount
    const occupation = totalAvailableNights > 0 ? occupiedNights / totalAvailableNights : 0

  return (
    <>
      <Stat 
        title = "Bookings" 
        color = "blue"
        icon = {<HiOutlineBriefcase/>}
        value = {numBookings}
        hint = {`${paidCount} paid • ${unpaidCount} unpaid`}
        />

        <Stat 
        title = "Sales" 
        color = "green"
        icon = {<HiOutlineBanknotes/>}
        value = {formatCurrency(sales)}
        hint = {`Extras: ${formatCurrency(extrasSales)}`}
        />

        <Stat 
        title = "Check ins" 
        color = "indigo"
        icon = {<HiOutlineCalendarDays/>}
        value = {checkins}
        hint = {`${breakfastStays} stays incl. breakfast`}
        />

        <Stat 
        title = "Occupancy rate" 
        color = "yellow"
        icon = {<HiOutlineChartBar/>}
        value = {Math.round(occupation * 100) + "%"}
        hint = {`${occupiedNights} / ${totalAvailableNights} cabin nights`}
        />
      
    </>
  )
}

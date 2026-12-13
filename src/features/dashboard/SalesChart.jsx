import styled from "styled-components";
import DashboardBox from "./DashboardBox";
import Heading from "../../ui/Heading";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDarkMode } from "../../context/DarkModeContext";
import { eachDayOfInterval, format, isSameDay, subDays } from "date-fns";
import { formatCurrency } from "../../utils/helpers";

const StyledSalesChart = styled(DashboardBox)`
  grid-column: 1 / -1;

  & .recharts-cartesian-grid-horizontal line,
  & .recharts-cartesian-grid-vertical line {
    stroke: var(--color-grey-200);
  }
`;

export default function SalesChart({ bookings, numdDays }) {
  const { isDarkMode } = useDarkMode();

  const allDates = eachDayOfInterval({
    start: subDays(new Date(), numdDays - 1),
    end: new Date(),
  });

  const data = allDates.map((date) => ({
    label: format(date, "MMM dd"),
    totalSales: bookings
      .filter((booking) => isSameDay(date, new Date(booking.created_at)))
      .reduce((acc, cur) => acc + cur.totalPrice, 0),
    extrasSales: bookings
      .filter((booking) => isSameDay(date, new Date(booking.created_at)))
      .reduce((acc, cur) => acc + cur.extrasPrice, 0),
  }));

  const colors = isDarkMode
    ? {
        totalSales: { stroke: "#C9AE8D", fill: "#C9AE8D" },
        extrasSales: { stroke: "#A88B68", fill: "#A88B68" },
        text: "#C9AE8D",
        background: "#302923",
        border: "#52463B",
      }
    : {
        totalSales: { stroke: "#77624D", fill: "#C3A77D" },
        extrasSales: { stroke: "#C3A77D", fill: "#E7DCCB" },
        text: "#77624D",
        background: "#FAF7F2",
        border: "#DFD2BE",
      };

  return (
    <StyledSalesChart>
      <Heading as="h2">
        Sales from {format(allDates.at(0), "MMM dd yyyy")} &mdash;{" "}
        {format(allDates.at(-1), "MMM dd yyyy")}
      </Heading>

      <ResponsiveContainer height={300} width="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="totalSalesGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor={colors.totalSales.fill}
                stopOpacity={0.45}
              />
              <stop
                offset="95%"
                stopColor={colors.totalSales.fill}
                stopOpacity={0.04}
              />
            </linearGradient>
            <linearGradient id="extrasSalesGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor={colors.extrasSales.fill}
                stopOpacity={0.45}
              />
              <stop
                offset="95%"
                stopColor={colors.extrasSales.fill}
                stopOpacity={0.04}
              />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="label"
            tick={{ fill: colors.text, fontSize: 12 }}
            tickLine={{ stroke: colors.text }}
            axisLine={{ stroke: colors.border }}
          />
          <YAxis
            width={68}
            tickFormatter={(value) => {
              if (value >= 1_000_000) {
                const m = value / 1_000_000;
                return `${Number.isInteger(m) ? m : m.toFixed(1)}tr ₫`;
              }
              if (value >= 1_000) return `${Math.round(value / 1_000)}k ₫`;
              return `${value} ₫`;
            }}
            tick={{ fill: colors.text, fontSize: 12 }}
            tickLine={{ stroke: colors.text }}
            axisLine={{ stroke: colors.border }}
          />
          <CartesianGrid strokeDasharray="3 3" />
          <Tooltip
            formatter={(value) => formatCurrency(value)}
            contentStyle={{
              backgroundColor: colors.background,
              border: `1px solid ${colors.border}`,
              borderRadius: "8px",
              color: isDarkMode ? "#F5F0E8" : "#30271F",
            }}
          />
          <Area
            dataKey="totalSales"
            type="monotone"
            stroke={colors.totalSales.stroke}
            fill="url(#totalSalesGrad)"
            strokeWidth={2.2}
            name="Total Sales"
          />
          <Area
            dataKey="extrasSales"
            type="monotone"
            stroke={colors.extrasSales.stroke}
            fill="url(#extrasSalesGrad)"
            strokeWidth={2}
            name="Extras Sales"
          />
        </AreaChart>
      </ResponsiveContainer>
    </StyledSalesChart>
  );
}

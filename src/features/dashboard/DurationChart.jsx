import styled from "styled-components";
import Heading from "../../ui/Heading";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useDarkMode } from "../../context/DarkModeContext";

const ChartBox = styled.div`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);

  padding: 2.8rem 3.2rem;
  grid-column: 3 / span 2;

  & > *:first-child {
    margin-bottom: 1.6rem;
  }

  & .recharts-pie-label-text {
    font-weight: 600;
  }
`;

const startDataLight = [
  { duration: "1 night", value: 0, color: "#9E342D" },
  { duration: "2 nights", value: 0, color: "#B86B35" },
  { duration: "3 nights", value: 0, color: "#C3A77D" },
  { duration: "4-5 nights", value: 0, color: "#8E7146" },
  { duration: "6-7 nights", value: 0, color: "#4E6B53" },
  { duration: "8-14 nights", value: 0, color: "#3A5F6B" },
  { duration: "15-21 nights", value: 0, color: "#77624D" },
  { duration: "21+ nights", value: 0, color: "#30271F" },
];

const startDataDark = [
  { duration: "1 night", value: 0, color: "#C76D66" },
  { duration: "2 nights", value: 0, color: "#D49263" },
  { duration: "3 nights", value: 0, color: "#DFC7A9" },
  { duration: "4-5 nights", value: 0, color: "#C9AE8D" },
  { duration: "6-7 nights", value: 0, color: "#7AA180" },
  { duration: "8-14 nights", value: 0, color: "#779BA6" },
  { duration: "15-21 nights", value: 0, color: "#A88B68" },
  { duration: "21+ nights", value: 0, color: "#E7DCCB" },
];

function prepareData(startData, stays) {
  function incArrayValue(arr, field) {
    return arr.map((obj) =>
      obj.duration === field ? { ...obj, value: obj.value + 1 } : obj,
    );
  }

  return stays
    .reduce((arr, cur) => {
      const num = cur.numNights;
      if (num === 1) return incArrayValue(arr, "1 night");
      if (num === 2) return incArrayValue(arr, "2 nights");
      if (num === 3) return incArrayValue(arr, "3 nights");
      if ([4, 5].includes(num)) return incArrayValue(arr, "4-5 nights");
      if ([6, 7].includes(num)) return incArrayValue(arr, "6-7 nights");
      if (num >= 8 && num <= 14) return incArrayValue(arr, "8-14 nights");
      if (num >= 15 && num <= 21) return incArrayValue(arr, "15-21 nights");
      if (num >= 21) return incArrayValue(arr, "21+ nights");
      return arr;
    }, startData)
    .filter((obj) => obj.value > 0);
}

export default function DurationChart({ confirmedStays }) {
  const { isDarkMode } = useDarkMode();
  const startData = isDarkMode ? startDataDark : startDataLight;
  const data = prepareData(startData, confirmedStays);

  return (
    <ChartBox>
      <Heading as="h2">Stay duration summary</Heading>
      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie
            data={data}
            nameKey="duration"
            dataKey="value"
            innerRadius={72}
            outerRadius={106}
            cx="40%"
            cy="50%"
            paddingAngle={3}
          >
            {data.map((entry) => (
              <Cell
                fill={entry.color}
                stroke={isDarkMode ? "#2A241F" : "#FAF7F2"}
                strokeWidth={2}
                key={entry.duration}
              />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: isDarkMode ? "#302923" : "#FAF7F2",
              border: `1px solid ${isDarkMode ? "#52463B" : "#DFD2BE"}`,
              borderRadius: "8px",
              color: isDarkMode ? "#F5F0E8" : "#30271F",
            }}
          />
          <Legend
            verticalAlign="middle"
            align="right"
            width="34%"
            layout="vertical"
            iconSize={12}
            iconType="circle"
          />
        </PieChart>
      </ResponsiveContainer>
    </ChartBox>
  );
}

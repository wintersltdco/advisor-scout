import type { SearchParams } from "./types";

export interface SearchPreset {
  id: string;
  label: string;
  description: string;
  params: SearchParams;
  icon: string; // lucide icon name
}

const sixMonthsAgo = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 6);
  return d.toISOString().slice(0, 10);
};

const oneYearAgo = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return d.toISOString().slice(0, 10);
};

const thisYear = () => `${new Date().getFullYear()}-01-01`;

export const SEARCH_PRESETS: SearchPreset[] = [
  {
    id: "dst-national",
    label: "DST / 1031 Reps — National",
    description: "Advisors selling DST and 1031 exchange offerings",
    params: {
      strategy: "dst",
      keywords: ["DST", "1031", "Delaware Statutory Trust"],
      dateFrom: oneYearAgo(),
      limit: 1000,
      repsFocus: true,
    },
    icon: "globe",
  },
  {
    id: "advisors-co",
    label: "Advisors — Colorado",
    description: "Reps listed on Form D filings in Colorado",
    params: {
      strategy: "advisors",
      state: "CO",
      dateFrom: sixMonthsAgo(),
      limit: 500,
      repsFocus: true,
    },
    icon: "mountain",
  },
  {
    id: "advisors-tx",
    label: "Advisors — Texas",
    description: "Reps listed on Form D filings in Texas",
    params: {
      strategy: "advisors",
      state: "TX",
      dateFrom: sixMonthsAgo(),
      limit: 500,
      repsFocus: true,
    },
    icon: "map-pin",
  },
  {
    id: "real-estate-reps",
    label: "Real Estate Reps",
    description: "Advisors selling real estate private placements",
    params: {
      strategy: "regD",
      industryGroup: "Real Estate",
      dateFrom: oneYearAgo(),
      limit: 1000,
      repsFocus: true,
    },
    icon: "building",
  },
  {
    id: "high-volume-reps",
    label: "High-Volume Reps",
    description: "Reps appearing on 5+ offerings this year",
    params: {
      strategy: "advisors",
      dateFrom: thisYear(),
      limit: 2000,
      repsFocus: true,
    },
    icon: "trending-up",
  },
  {
    id: "506c-reps",
    label: "506(c) Reps",
    description: "Advisors selling accredited-investor-only offerings",
    params: {
      strategy: "regD",
      exemption: "06c",
      dateFrom: oneYearAgo(),
      limit: 1000,
      repsFocus: true,
    },
    icon: "shield-check",
  },
];

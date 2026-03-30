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

const thisYear = () => `${new Date().getFullYear()}-01-01`;

export const SEARCH_PRESETS: SearchPreset[] = [
  {
    id: "dst-national",
    label: "DST Sponsors — National",
    description: "All DST/1031 offerings filed in the last 6 months",
    params: {
      strategy: "dst",
      keywords: ["DST", "1031", "Delaware Statutory Trust"],
      dateFrom: sixMonthsAgo(),
      limit: 500,
    },
    icon: "globe",
  },
  {
    id: "advisors-co",
    label: "Advisors — Colorado",
    description: "All Form D sales comp recipients in Colorado",
    params: {
      strategy: "advisors",
      state: "CO",
      dateFrom: thisYear(),
      limit: 300,
    },
    icon: "mountain",
  },
  {
    id: "advisors-tx",
    label: "Advisors — Texas",
    description: "All Form D sales comp recipients in Texas",
    params: {
      strategy: "advisors",
      state: "TX",
      dateFrom: thisYear(),
      limit: 300,
    },
    icon: "map-pin",
  },
  {
    id: "real-estate-funds",
    label: "Real Estate Offerings",
    description: "Real estate industry offerings with sales compensation",
    params: {
      strategy: "custom",
      keywords: ["Real Estate"],
      dateFrom: sixMonthsAgo(),
      limit: 300,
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
      limit: 1000,
      repsFocus: true,
    },
    icon: "trending-up",
  },
  {
    id: "506c-offerings",
    label: "Reg D 506(c) Only",
    description: "Accredited investor-only offerings (506c verification required)",
    params: {
      strategy: "custom",
      keywords: ["506(c)"],
      dateFrom: sixMonthsAgo(),
      limit: 300,
    },
    icon: "shield-check",
  },
];

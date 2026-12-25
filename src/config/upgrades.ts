/** Track definitions and display names for permanent boss reward upgrades. */
export const rewardModules = [
  {
    id: "damage",
    x: 96,
    label: "DAMAGE",
    tiers: [
      "plasma-core-1",
      "plasma-core-2",
      "plasma-core-3",
      "plasma-core-4",
      "plasma-core-5",
    ],
  },
  {
    id: "shield",
    x: 240,
    label: "SHIELD",
    tiers: ["aegis-capacitor", "aegis-2", "aegis-3", "aegis-4", "aegis-5"],
  },
  {
    id: "speed",
    x: 384,
    label: "SPEED",
    tiers: [
      "thruster-boost-1",
      "thruster-2",
      "thruster-3",
      "thruster-4",
      "thruster-5",
    ],
  },
] as const;

export type RewardTrackId = (typeof rewardModules)[number]["id"];
export type RewardModuleSpec = (typeof rewardModules)[number];
export type UpgradeId =
  (typeof rewardModules)[number]["tiers"][number] | "vanguard-emblem";

/** Look up a boss reward track by stable ID instead of positional array index. */
export function getRewardModule(id: RewardTrackId): RewardModuleSpec {
  const found = rewardModules.find((module) => module.id === id);
  return found ?? rewardModules[0];
}

/** Complete display names for all permanent upgrade IDs across v1 and M9 tiers. */
export const upgradeNames: Readonly<Record<UpgradeId, string>> = {
  "plasma-core-1": "Plasma Core I",
  "plasma-core-2": "Plasma Core II",
  "plasma-core-3": "Plasma Core III",
  "plasma-core-4": "Plasma Core IV",
  "plasma-core-5": "Plasma Core V",
  "aegis-capacitor": "Aegis Capacitor I",
  "aegis-2": "Aegis Capacitor II",
  "aegis-3": "Aegis Capacitor III",
  "aegis-4": "Aegis Capacitor IV",
  "aegis-5": "Aegis Capacitor V",
  "thruster-boost-1": "Thruster Boost I",
  "thruster-2": "Thruster Boost II",
  "thruster-3": "Thruster Boost III",
  "thruster-4": "Thruster Boost IV",
  "thruster-5": "Thruster Boost V",
  "vanguard-emblem": "Vanguard Emblem",
};

/** Regular kill thresholds between automatic pickup drops (M13 tuning). */
export const dropThresholds = {
  recovery: 6,
  first: 9,
  normal: 18,
  special: 14,
} as const;

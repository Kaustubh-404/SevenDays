// The 12 avatar costume presets (§17.10; IDs and display names are the contract in @sd/contracts/costumes, see
// docs/spec-decisions.md #1). The code-drawn SVG figures are retired (ui-brief §0.1, §9 "Avatars"): every costume now
// renders through `CostumeAvatar`, which shows the S4 paper-cut capture (COSTUME_ART) or its grey placeholder. These
// exports keep their names so existing imports still compile.
import type { CostumeId } from "@sd/contracts";
import type { ReactNode } from "react";
import { CostumeAvatar } from "../objects/CostumeAvatar";

/** The S4 silhouette captures per costume (re-exported from the object kit; empty until the scans land). */
export { COSTUME_ART } from "../objects/ShadowPuppet";

export interface CostumeSvgProps {
  /** Rendered size in px (square). Default 64. */
  size?: number | undefined;
  className?: string | undefined;
}

/** A decorative costume disc (aria-hidden). Use `AvatarCostume` / `CostumeAvatar` where it needs a name. */
function CostumeSvg({ id, size = 64, className }: CostumeSvgProps & { id: CostumeId }) {
  return <CostumeAvatar costumeId={id} size={size} alt="" className={className} />;
}

export const PumpkinCostume = (p: CostumeSvgProps) => <CostumeSvg id="pumpkin" {...p} />;
export const BedsheetGhostCostume = (p: CostumeSvgProps) => <CostumeSvg id="bedsheet_ghost" {...p} />;
export const VampireCostume = (p: CostumeSvgProps) => <CostumeSvg id="vampire" {...p} />;
export const WitchCostume = (p: CostumeSvgProps) => <CostumeSvg id="witch" {...p} />;
export const SkeletonCostume = (p: CostumeSvgProps) => <CostumeSvg id="skeleton" {...p} />;
export const MummyCostume = (p: CostumeSvgProps) => <CostumeSvg id="mummy" {...p} />;
export const ZombieCostume = (p: CostumeSvgProps) => <CostumeSvg id="zombie" {...p} />;
export const BlackCatCostume = (p: CostumeSvgProps) => <CostumeSvg id="black_cat" {...p} />;
export const BatCostume = (p: CostumeSvgProps) => <CostumeSvg id="bat" {...p} />;
export const ScarecrowCostume = (p: CostumeSvgProps) => <CostumeSvg id="scarecrow" {...p} />;
export const LanternWispCostume = (p: CostumeSvgProps) => <CostumeSvg id="diya_spirit" {...p} />;
export const VhsHeadCostume = (p: CostumeSvgProps) => <CostumeSvg id="vhs_head" {...p} />;

export const COSTUME_COMPONENTS: Record<CostumeId, (p: CostumeSvgProps) => ReactNode> = {
  pumpkin: PumpkinCostume,
  bedsheet_ghost: BedsheetGhostCostume,
  vampire: VampireCostume,
  witch: WitchCostume,
  skeleton: SkeletonCostume,
  mummy: MummyCostume,
  zombie: ZombieCostume,
  black_cat: BlackCatCostume,
  bat: BatCostume,
  scarecrow: ScarecrowCostume,
  diya_spirit: LanternWispCostume,
  vhs_head: VhsHeadCostume,
};

export { CostumeSvg };

"use client";
// AvatarCostume: the legacy name for the one avatar object. It renders `CostumeAvatar` (components/objects), the S4
// paper-cut silhouette on a paper disc or the player's photo, with the same props and the same alt-text rule
// ("{handle}'s costume: {costume}"). The 12 code-drawn presets are no longer rendered anywhere (ui-brief §0.1, §9).
import { CostumeAvatar, type CostumeAvatarProps, costumeAlt } from "../objects/CostumeAvatar";

export type AvatarCostumeProps = CostumeAvatarProps;
export { costumeAlt };

export function AvatarCostume(props: AvatarCostumeProps) {
  return <CostumeAvatar {...props} />;
}

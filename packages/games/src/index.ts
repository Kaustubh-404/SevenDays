// @sd/games — pure Arcade core shared by client and server (§10.4). No React, no network, no clock.
export * from "./types";
export * from "./engine";
export * from "./crypto";
export * from "./decks";
export * from "./rng";
export * from "./registry";
export * from "./bot";
export { agreedScores } from "./sealed";

// One namespace per game (they share function names: init, reduce, project, checkInvariants, …).
export * as sinceWeLastSpoke from "./sinceWeLastSpoke";
export * as rememberWhen from "./rememberWhen";
export * as coffinDrop from "./coffinDrop";
export * as trickOrTreat from "./trickOrTreat";
export * as tracking from "./tracking";

// The client-side payload schemas (validated before encryption) also at the top level.
export { WritePayload, GuessPayload, scoreSwls } from "./sinceWeLastSpoke";
export { AnswerPayload, MarkPayload, DeeperPayload, combineMarks, promptIdsFor } from "./rememberWhen";
export type { SwlsState } from "./sinceWeLastSpoke";
export type { RwState } from "./rememberWhen";
export type { CoffinState } from "./coffinDrop";
export type { TotState, Choice as TotChoice } from "./trickOrTreat";
export type { TrackingRoomState, TrackingSession } from "./tracking";

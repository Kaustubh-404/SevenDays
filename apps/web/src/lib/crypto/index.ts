"use client";
// Thin client wrapper over @sd/games crypto for catch-up rooms (AES-GCM-256, AAD-bound; FR-ENGINE-003/007).
export { generateRoomKey, encryptPayload, decryptPayload } from "@sd/games/crypto";

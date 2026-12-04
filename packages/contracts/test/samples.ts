// Representative valid samples for every request and response schema in packages/contracts (§13, §18.1 contract layer).
// schemas.test.ts enumerates the package's exports and fails when a request or response schema has no sample here, so
// a new schema can't slip past the contract tests. routes.contract.test.ts (supabase/tests) sends the request samples
// to the running app. All values are fictional. Query samples hold strings only (they travel as URL parameters).

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const at = (minutesFromNow = 0) => new Date(Date.UTC(2031, 0, 1, 12, 0, 0) + minutesFromNow * 60_000).toISOString();
const TOKEN = "AbCdEfGhIjKlMnOpQrStUv"; // 22 base64url chars (§13.1.7), not a real link
/** Handles that do not exist (route controls must never touch a real player). */
export const NOBODY_HANDLE = "zz_contract_nobody";

/** Request bodies and queries, by exported schema name. Several samples exercise nested objects and union arms. */
export const REQUEST_SAMPLES: Record<string, readonly Record<string, unknown>[]> = {
  // curse (§13.2)
  CurseClaimRequest: [{ token: TOKEN, ageOk: true, cityOptIn: false, clientEventId: uuid(1) }],
  CurseRootRequest: [{ ageOk: true, cityOptIn: false, fromUsedInvite: false, clientEventId: uuid(2) }],
  CurseDemoRequest: [{ ageOk: true, clientEventId: uuid(3) }],
  CursePassRequest: [{ nodeId: uuid(4), clientEventId: uuid(5) }],
  CurseAdvanceRequest: [
    { nodeId: uuid(4), event: "warm", clientEventId: uuid(6) },
    { nodeId: uuid(4), event: "ghost_replied", value: "not_yet", clientEventId: uuid(7) },
  ],
  CurseRewindRequest: [{ nodeId: uuid(4), clientEventId: uuid(8) }],
  GhostLinkCreateRequest: [{ nodeId: uuid(4), clientEventId: uuid(9) }],
  GhostLinkVerifyRequest: [{ token: TOKEN, response: "none", ageOk: false, startCurse: false, clientEventId: uuid(10) }],
  GhostLinkReportRequest: [{ token: TOKEN }],
  ChainQuery: [{}, { limit: "10" }, { since: at(), limit: "5" }],
  // drafting (§14)
  DraftRequest: [
    { nodeId: uuid(4), lang: "en", vibe: "warm", howWeKnew: "hostel", gap: "1-3y" },
    { nodeId: uuid(4), lang: "hinglish", vibe: "funny", howWeKnew: "school", gap: "3-10y", memory: "the {friend} canteen runs", includeCandleLink: true, regen: 1 },
  ],
  // analytics and ops
  ClientEventRequest: [{ type: "tape_opened", meta: { channel: "whatsapp", lang: "en" } }, { type: "demo_complete" }],
  ClientErrorReport: [{ kind: "error", errorClass: "TypeError", where: "app-3f2a.js:12:34", page: "/t/*", digest: null, clientRid: uuid(11) }],
  // The Haunt (§13.3)
  HauntClaimRequest: [{ handle: NOBODY_HANDLE, displayName: "Riya Ghost", costumeId: "pumpkin", tz: "Asia/Kolkata", ageOk: true }],
  ProfilePatchRequest: [{ displayName: "Riya Lantern" }, { epitaph: "Still owes me a samosa", showCity: false }],
  ProfileDeleteRequest: [{ confirm: "DELETE" }],
  SearchQuery: [{ handle: NOBODY_HANDLE }],
  BondRequestRequest: [{ handle: NOBODY_HANDLE }, { handle: NOBODY_HANDLE, origin: "chain_pass" }],
  BondRespondRequest: [{ bondId: uuid(12), accept: true }],
  BondEndRequest: [{ bondId: uuid(12) }],
  BondInviteRequest: [{ clientRef: uuid(13) }],
  BondInviteClaimRequest: [{ token: TOKEN }],
  WhisperListQuery: [{}],
  WhisperReadRequest: [{ ids: [uuid(14)] }, { all: true }],
  BlockRequest: [{ handle: NOBODY_HANDLE, action: "unblock" }],
  ReportRequest: [
    { targetType: "polaroid", targetId: uuid(15), reason: "other" },
    { targetType: "profile", handle: NOBODY_HANDLE, reason: "impersonation", note: "Not the real Riya" },
  ],
  // Memory Wall (§13.4)
  UploadUrlRequest: [{ ext: "webp", bytes: 120_000, width: 1200, height: 900 }],
  PolaroidCreateRequest: [{ path: `${uuid(16)}/p.webp`, caption: "Terrace, monsoon", alt: "Two friends on a rainy terrace", tagHandles: [], width: 1200, height: 900, clientRef: uuid(17) }],
  WallQuery: [{}, { author: NOBODY_HANDLE }],
  ReactionRequest: [{ polaroidId: uuid(18), kind: "candle", on: true }],
  UntagRequest: [{ polaroidId: uuid(18) }],
  // Summons (§13.4)
  SummonCreateRequest: [
    {
      kind: "call",
      title: "Chai and catch-up",
      inviteeHandles: [NOBODY_HANDLE],
      options: [{ startsAt: at(60 * 24) }, { startsAt: at(60 * 48), durationMin: 45 }],
      tz: "Asia/Kolkata",
      clientRef: uuid(19),
    },
  ],
  SummonListQuery: [{}, { status: "open" }],
  SummonVoteRequest: [{ votes: [{ optionId: uuid(20), value: "yes" }] }],
  SummonConfirmRequest: [{ optionId: uuid(20) }],
  SummonAddOptionsRequest: [{ options: [{ startsAt: at(60 * 72), durationMin: 30 }] }],
  SummonResolveQuery: [{ token: TOKEN }],
  // Arcade rooms (§9.1, §13.4)
  RoomCreateRequest: [{ kind: "coffin_drop", clientRef: uuid(21) }, { kind: "remember_when", bondId: uuid(12), deck: "india", clientRef: uuid(22) }],
  RoomJoinRequest: [{ token: TOKEN }, { roomId: uuid(23) }],
  RoomMoveRequest: [
    { version: 3, move: { type: "drop", column: 3 } },
    { version: 1, move: { type: "seal", phase: "answer", round: 1, env: { v: 1, iv: "AAAAAAAAAAAAAAAA", ct: "c2VhbGVk" } } },
    { version: 9, move: { type: "result", summary: { scores: [2, 1] } } },
    { version: 4, move: { type: "choose", round: 2, choice: "treat" } },
  ],
};

// ---- response samples -----------------------------------------------------------------------------------------------
const node = {
  id: uuid(100),
  parentId: uuid(101),
  state: "lifted",
  edge: "pass",
  depth: 2,
  cursedAt: at(),
  deadlineAt: at(7 * 24 * 60),
  warmedAt: at(10),
  summonedAt: at(20),
  reachedOutAt: at(30),
  liftedAt: at(30),
  lapsedAt: null,
  brokenAt: null,
  passesUsed: 1,
  rewindsUsed: 0,
  ghostReplied: "unknown",
  replyLevel: 0,
  ghostVerified: false,
  ghostLinksUsed: 0,
  isDemo: false,
};
const avatar = { kind: "costume", costumeId: "pumpkin", url: null };
const profile = { handle: "riya_ghost", displayName: "Riya Ghost", epitaph: null, avatar };
const minimal = { handle: "kabir_ghost", displayName: "Kabir Lantern", avatar: { kind: "costume", costumeId: "bat" } };
const polaroid = {
  id: uuid(102),
  author: { handle: "riya_ghost", displayName: "Riya Ghost", avatar },
  isMine: true,
  imageUrl: null,
  width: 1200,
  height: 900,
  caption: "Terrace, monsoon",
  alt: "Two friends on a rainy terrace",
  tags: [{ handle: "kabir_ghost" }],
  reactions: { mine: ["candle"], list: [{ kind: "candle", handles: ["kabir_ghost"] }] },
  hidden: false,
  createdAt: at(),
};
const bondSummary = { id: uuid(103), flame: 72.5, candle: "lit", lastEventAt: at(), lastEventKind: "relight", formedAt: at(-60) };
const summon = {
  id: uuid(104),
  kind: "call",
  title: "Chai and catch-up",
  status: "open",
  creatorTz: "Asia/Kolkata",
  isCreator: true,
  members: [{ handle: "riya_ghost", displayName: "Riya Ghost", costumeId: "pumpkin", isCreator: true, isYou: true }],
  options: [{ id: uuid(105), startsAt: at(60 * 24), durationMin: 30, votes: [{ handle: "riya_ghost", value: "yes" }], allYes: false, past: false }],
  riseCount: 0,
  nextRiseAt: at(7 * 24 * 60),
  confirmedOptionId: null,
  createdAt: at(),
  url: "http://localhost:3000/s/AbCdEfGhIjKlMnOpQrStUv",
  allOptionsPast: false,
};
const opener = { id: "o1", text: "Hey {friend}, the hostel canteen still makes that terrible chai.", tone: "warm", language: "en", source: "template" };

/** Response bodies, by exported schema name (§13). */
export const RESPONSE_SAMPLES: Record<string, readonly unknown[]> = {
  CurseClaimResponse: [{ node, parent: { depth: 1, city: null } }],
  NodeResponse: [{ node }],
  CursePassResponse: [{ inviteId: uuid(106), url: "http://localhost:3000/t/AbCdEfGhIjKlMnOpQrStUv", passNumber: 1, passesLeft: 2, expiresAt: at() }],
  GhostLinkCreateResponse: [{ url: "http://localhost:3000/r/AbCdEfGhIjKlMnOpQrStUv", expiresAt: at(), linkId: uuid(107) }],
  GhostLinkVerifyResponse: [
    { ok: true, response: "heart", bondId: null, bondStatus: null, node: null },
    { ok: true, response: "joined", bondId: uuid(103), bondStatus: "active", node: { ...node, edge: "ghost", state: "received" } },
  ],
  StatsDto: [
    { cursed: 12, passed: 7, reachedOut: 5, verified: 2, repliesSelf: 1, repliesVerified: 2, replies: 3, ghostsJoined: 1, lifted: 5, maxDepth: 4, bonds: 3, gamesFinished: 2, cities: 0, updatedAt: at() },
  ],
  ChainResponse: [
    {
      cols: { id: ["a1b2c3d4e5"], p: [null], d: [0], s: ["l"], e: ["o"], t: [1700000000], lt: [1700000100], rp: [1], v: [0], demo: [0] },
      nextSince: at(),
      nextCursor: null,
      serverTime: at(),
    },
  ],
  CitiesResponse: [{ cities: [{ city: "Reelton", band: 10 }, { city: "Lantern Bay", band: 3 }], asOf: at() }, { cities: [], asOf: at() }],
  MeResponse: [
    {
      player: { ageOk: true, cityOptIn: false },
      activeNode: null,
      latestNode: node,
      passes: [{ inviteId: uuid(106), passNumber: 1, status: "open", createdAt: at(), expiresAt: at(7 * 24 * 60) }],
      ghostLinks: [{ id: uuid(107), response: "none", verified: false, createdAt: at(), expiresAt: at(30 * 24 * 60) }],
      profile: { handle: "riya_ghost", displayName: "Riya Ghost", costumeId: "pumpkin", avatarKind: "costume", avatarUrl: null, epitaph: null, tz: "Asia/Kolkata", saved: true, handleChangedAt: null },
      unread: 0,
      rootAvailableAt: null,
      ghostLinksDisabled: false,
    },
    { player: null, activeNode: null, latestNode: null, passes: [], ghostLinks: [], profile: null, unread: 0, rootAvailableAt: null, ghostLinksDisabled: false },
  ],
  DraftResponse: [{ mode: "mock", openers: [opener, { ...opener, id: "o2", tone: "funny" }, { ...opener, id: "o3", tone: "nostalgic" }], remainingThisHour: 7 }],
  HauntClaimResponse: [{ profile, pendingBonds: 0, suggestions: 1 }],
  HandleAvailableResponse: [{ available: true, reason: null }, { available: false, reason: "taken" }],
  ProfileResponse: [{ profile }],
  ProfileViewResponse: [
    { kind: "self", profile, polaroids: [polaroid] },
    { kind: "bonded", profile, bond: bondSummary, mutualBonds: [{ handle: "meera_ghost", costumeId: "witch" }], polaroids: [], record: [{ kind: "coffin_drop", wins: 1, losses: 0, draws: 0 }] },
    { kind: "minimal", profile: minimal, bond: null, canRequest: true, pending: null },
    { kind: "redirect", redirect: "/u/riya_lantern" },
  ],
  SearchResponse: [{ result: { ...minimal, bondStatus: "none" } }],
  BondResponse: [{ bond: { id: uuid(103), status: "pending", origin: "handle_request" } }],
  BondInviteResponse: [{ url: "http://localhost:3000/h/AbCdEfGhIjKlMnOpQrStUv", expiresAt: at() }],
  BondListResponse: [
    {
      bonds: [{ id: uuid(103), status: "active", origin: "haunt_invite", other: { handle: "kabir_ghost", displayName: "Kabir Lantern", avatar }, flame: 72.5, candle: "lit", lastEventAt: at(), lastEventKind: "formed", requestedByMe: false, formedAt: at() }],
      suggestions: [{ handle: "meera_ghost", displayName: "Meera Moth", costumeId: "witch", origin: "chain_pass", passedAt: at(), direction: "you_passed_to_them" }],
      serverTime: at(),
    },
  ],
  RelightResponse: [{ flame: 80, candle: "lit", capped: false, delta: 5, shareText: "I relit our candle." }],
  WhisperListResponse: [
    {
      items: [{ id: uuid(108), kind: "bond_formed", actor: { handle: "kabir_ghost", displayName: "Kabir Lantern", costumeId: "bat" }, ref: { kind: "bond", id: uuid(103) }, payload: {}, createdAt: at(), read: false }],
      unread: 1,
      nextCursor: null,
    },
  ],
  WhisperReadResponse: [{ unread: 0 }],
  BlockListResponse: [{ items: [{ handle: "kabir_ghost", blockedAt: at() }] }],
  OkResponse: [{ ok: true }],
  UploadUrlResponse: [{ path: `${uuid(16)}/p.webp`, signedUploadUrl: "http://127.0.0.1:54321/storage/v1/object/upload/sign/polaroids/x", token: "signed-upload-token" }],
  PolaroidResponse: [{ polaroid }],
  WallResponse: [{ items: [polaroid], nextCursor: null }],
  ReactionResponse: [{ reactions: { mine: ["laugh"], list: null } }],
  SummonResponse: [{ summon }],
  SummonListResponse: [{ items: [summon] }],
  SummonResolveResponse: [{ summonId: uuid(104) }],
  RoomCreateResponse: [{ roomId: uuid(109), token: TOKEN, url: "http://localhost:3000/g/AbCdEfGhIjKlMnOpQrStUv", status: "waiting" }],
  RoomJoinResponse: [{ roomId: uuid(109), seat: 1, status: "active", version: 1 }],
  RoomListResponse: [{ items: [{ roomId: uuid(109), kind: "coffin_drop", status: "active", opponent: { handle: "kabir_ghost", costumeId: "bat" }, yourMove: true, expiresAt: at(), updatedAt: at(), e2e: false }] }],
  /** GET /api/rooms/[id] answers with the viewer projection (FR-ENGINE-006). */
  RoomProjection: [
    {
      roomId: uuid(109),
      kind: "coffin_drop",
      mode: "alternating_turns",
      status: "active",
      version: 2,
      e2e: false,
      seats: [
        { seat: 0, handle: "riya_ghost", displayName: "Riya Ghost", costumeId: "pumpkin", isYou: true, joined: true },
        { seat: 1, handle: "kabir_ghost", displayName: "Kabir Lantern", costumeId: "bat", isYou: false, joined: true },
      ],
      yourSeat: 0,
      phase: "play",
      round: 1,
      turnSeat: 0,
      public: { board: [] },
      yours: {},
      theirs: null,
      bondId: uuid(103),
      bonded: true,
      expiresAt: at(),
      updatedAt: at(),
      lastMoveAt: null,
      canClaimForfeit: false,
      canNudge: false,
      winnerSeat: null,
    },
  ],
  /** Every error response (§13.1.4). */
  ErrorBody: [
    { error: { code: "invalid_request", message: "Something in that request wasn't right.", details: [{ path: ["token"], issue: "Required" }] } },
    { error: { code: "rate_limited", message: "Too much static. Try again in a bit." } },
  ],
};

-- 0001: extensions and enums (§12.1). Owner: Dev A.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists ltree with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create type public.node_state      as enum ('received','warmed','summoned','lifted','lapsed','rewound','broken');
create type public.node_edge       as enum ('root','pass','ghost','demo');
create type public.ghost_reply     as enum ('unknown','yes','not_yet','no');
create type public.invite_kind     as enum ('pass','demo','root');
create type public.invite_status   as enum ('open','claimed','revoked','expired');
create type public.ghost_response  as enum ('none','heart','joined','not_now');
create type public.bond_status     as enum ('pending','active','ended');
create type public.bond_origin     as enum ('chain_pass','ghost_link','haunt_invite','handle_request');
create type public.bond_event_kind as enum ('formed','game_move','game_finished','polaroid_tag','reaction',
                                            'summon_vote','summon_confirmed','relight');
create type public.whisper_kind    as enum ('bond_request','bond_formed','your_turn','game_finished','polaroid_tagged',
                                            'reaction','summon_new','summon_confirmed','candle_flickering',
                                            'curse_reminder','ghost_lit');
create type public.reaction_kind   as enum ('candle','laugh','boo');
create type public.summon_kind     as enum ('call','meet','game_night','watch');
create type public.summon_status   as enum ('open','confirmed','cancelled','expired');
create type public.room_kind       as enum ('since_we_last_spoke','remember_when','coffin_drop','trick_or_treat','tracking');
create type public.room_mode       as enum ('sealed_rounds','alternating_turns','realtime');
create type public.room_status     as enum ('waiting','active','finished','abandoned','expired');
create type public.report_reason   as enum ('harassment','unwanted_contact','inappropriate_photo','impersonation','other');
-- derived on read; stored only in bonds.last_band_notified
create type public.candle_state    as enum ('lit','flickering','embers','ghosting');
create type public.avatar_kind       as enum ('costume','photo');
create type public.summon_vote_value as enum ('yes','maybe','no');
create type public.report_target     as enum ('profile','polaroid','room','summon','node');
create type public.report_status     as enum ('open','actioned','dismissed');
-- §12.1 list plus the additions in docs/spec-decisions.md #4
create type public.event_type        as enum ('claimed','root_started','orphan_restart','demo_joined','pass_created',
                                              'warmed','summoned','reached_out','ghost_replied','lapsed','rewound',
                                              'broken','ghost_link_created','ghost_verified','ghost_joined',
                                              'draft_ok','draft_template','search','handle_claimed','haunt_deleted',
                                              'bond_formed','bond_ended','game_started','game_finished',
                                              'polaroid_posted','reaction_added','summon_created',
                                              'summon_confirmed','report_filed',
                                              'tape_opened','bot_game','demo_complete','ghost_heart','ghost_not_now',
                                              'candle_band_up','candle_band_down');

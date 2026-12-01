import { z } from 'zod';

export const teamSchema = z.enum(['messi', 'ronaldo']);
export const roundStatusSchema = z.enum(['IDLE', 'RUNNING', 'PAUSED', 'FINISHED', 'STOPPED']);

export const giftRuleSchema = z.strictObject({
  id: z.string().min(1).max(80),
  team: teamSchema,
  label: z.string().min(1).max(120),
  giftId: z.string().min(1).max(128).nullable(),
  enabled: z.boolean(),
  action: z.enum(['build', 'break']),
  amount: z.number().int().positive().max(1_000_000),
  effectKey: z.string().min(1).max(80),
  soundKey: z.string().min(1).max(80),
  order: z.number().int().nonnegative(),
});

export const audioSchema = z.strictObject({ master: z.number().min(0).max(100).default(70), sfx: z.number().min(0).max(100).default(70), muted: z.boolean().default(false), victory: z.boolean().default(true) });
export type AudioSettings = z.infer<typeof audioSchema>;
const defaultsObjectSchema = z.strictObject({
  audio: audioSchema.default({ master: 70, sfx: 70, muted: false, victory: true }),
  targetBricks: z.number().int().min(1).max(1_000_000),
  initialBricks: z.number().int().nonnegative(),
  autoNext: z.boolean(),
  celebrationMs: z.number().int().nonnegative().max(2_147_483_647),
  visual: z.strictObject({
    brickStepPx: z.number().min(20).max(80),
    cameraMs: z.number().min(0).max(2000),
    singleDropMs: z.number().min(0).max(2000),
    comboStepMs: z.number().min(20).max(500),
    maxBatchMs: z.number().min(100).max(2000),
    maxVisibleBricksPerTeam: z.number().int().min(1).max(20),
    maxParticles: z.number().int().min(0).max(120),
    cameraShake: z.literal(false),
    animateBackground: z.literal(false),
    showGiftLegendOnOverlay: z.literal(false),
  }),
  provider: z.enum(['mock', 'tikfinity']),
  revenueVndPerCoin: z.number().min(0).max(1_000_000).default(115),
  tikfinityUrl: z.literal('ws://127.0.0.1:21213/'),
  rules: z.array(giftRuleSchema),
});
export const defaultsSchema = defaultsObjectSchema.refine((value) => value.initialBricks < value.targetBricks, {
  message: 'initialBricks must be less than targetBricks',
  path: ['initialBricks'],
});

export const bootstrapStatusSchema = z.strictObject({
  application: z.literal('goat-tower-battle'),
  milestone: z.enum(['00', '01', '02', '03B', '04']),
  status: z.literal('ok'),
  nodeVersion: z.string(),
  sqliteVersion: z.string(),
  providerConnected: z.boolean(),
});

export const bootstrapMessageSchema = z.strictObject({
  type: z.literal('bootstrap.status'),
  payload: bootstrapStatusSchema,
});

export type Team = z.infer<typeof teamSchema>;
export type RoundStatus = z.infer<typeof roundStatusSchema>;
export type GiftRule = z.infer<typeof giftRuleSchema>;
export type Defaults = z.infer<typeof defaultsSchema>;
export type BootstrapStatus = z.infer<typeof bootstrapStatusSchema>;
export type BootstrapMessage = z.infer<typeof bootstrapMessageSchema>;

export const sourceSchema = z.enum(['mock', 'tikfinity']);
export const settingsSchema = defaultsObjectSchema.omit({ rules: true }).refine((value) => value.initialBricks < value.targetBricks, {
  message: 'initialBricks must be less than targetBricks', path: ['initialBricks'],
});
export const settingsPatchSchema = defaultsObjectSchema.omit({ rules: true }).partial().extend({
  audio: z.strictObject({ master: z.number().min(0).max(100).optional(), sfx: z.number().min(0).max(100).optional(), muted: z.boolean().optional(), victory: z.boolean().optional() }).optional(),
  visual: defaultsObjectSchema.shape.visual.partial().optional(),
  revenueVndPerCoin: z.number().min(0).max(1_000_000).optional(),
});
export const rulePatchSchema = giftRuleSchema.omit({ id: true }).partial();
export const confirmationSchema = z.strictObject({ confirm: z.literal(true) });
export const pageSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  source: sourceSchema.optional(),
});
const identitySchema = z.string().min(1).max(128).refine((value) => [...value].every((character) => {
  const code = character.charCodeAt(0);
  return code >= 32 && code !== 127;
}), 'Control characters are not allowed');
const eventFields = {
  giftName: z.string().max(120).optional(),
  username: z.string().max(80).optional(),
  providerSessionId: z.string().max(80).optional(),
  id: identitySchema,
  timestamp: z.iso.datetime().transform((value) => new Date(value).toISOString()),
  userId: identitySchema,
  giftId: identitySchema.nullable(),
  ruleId: z.string().min(1).max(80).optional(),
  quantity: z.number().int().min(1).max(1_000_000),
  streak: z.strictObject({
    key: identitySchema.optional(),
    cumulative: z.number().int().min(1).max(1_000_000),
    final: z.boolean(),
    finalTrusted: z.boolean().default(false),
  }).optional(),
  // Trusted connector metadata only. Never supplied by the mock HTTP endpoint.
  coinValue: z.number().int().min(0).max(1_000_000).optional(),
};
export const normalizedEventSchema = z.strictObject({ ...eventFields, source: sourceSchema }).refine(
  (event) => event.source === 'mock' || event.ruleId === undefined,
  { message: 'Live events must resolve rules by giftId', path: ['ruleId'] },
);
export const mockEventSchema = z.strictObject({
  ...eventFields,
  id: identitySchema.optional(),
  timestamp: z.iso.datetime().optional(),
  userId: identitySchema.default('mock-user'),
  giftId: identitySchema.nullable().default(null),
  quantity: z.number().int().min(1).max(1_000_000).default(1),
  coinValue: z.never().optional(),
});
export const roundSchema = z.strictObject({
  id: z.string(), source: sourceSchema, status: roundStatusSchema,
  targetBricks: z.number().int().min(1).max(1_000_000), initialBricks: z.number().int().nonnegative(),
  bricks: z.strictObject({ messi: z.number().int().nonnegative(), ronaldo: z.number().int().nonnegative() }),
  winner: teamSchema.nullable(), startedAt: z.iso.datetime(), endedAt: z.iso.datetime().nullable(), autoNextAt: z.iso.datetime().nullable(),
});
export const emptyCommandSchema = z.strictObject({});
export const configImportSchema = z.strictObject({
  version: z.literal(1), confirm: z.literal(true), settings: settingsSchema, rules: z.array(giftRuleSchema),
});
export { ZodError } from 'zod';
export type Source = z.infer<typeof sourceSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type NormalizedEvent = z.infer<typeof normalizedEventSchema>;
export type MockEventInput = z.input<typeof mockEventSchema>;
export type Round = z.infer<typeof roundSchema>;
export type Page = z.infer<typeof pageSchema>;

export const snapshotSchema = z.strictObject({
  testMode: z.boolean().default(false),
  type: z.literal('game.snapshot'),
  sessionId: z.string().min(1), revision: z.number().int().nonnegative(), roundId: z.string().nullable(),
  state: z.strictObject({
    sessionId: z.string(), revision: z.number().int().nonnegative(), roundId: z.string().nullable(),
    status: roundStatusSchema, round: roundSchema.nullable(), source: sourceSchema,
    wins: z.strictObject({ messi: z.number().int().nonnegative(), ronaldo: z.number().int().nonnegative() }),
  }),
  visual: defaultsObjectSchema.shape.visual,
  audio: defaultsObjectSchema.shape.audio,
}).refine((value) => value.roundId === value.state.roundId && value.roundId === (value.state.round?.id ?? null)
  && value.sessionId === value.state.sessionId && value.revision === value.state.revision, 'Snapshot identity mismatch');
export type GameSnapshot = z.infer<typeof snapshotSchema>;

/** Ephemeral, post-commit presentation only; never replayed in a snapshot. */
export const presentationSchema = z.strictObject({
  type: z.literal('game.presentation'),
  sessionId: z.string().min(1).max(128), revision: z.number().int().nonnegative(),
  roundId: z.string().min(1).max(128), eventId: identitySchema, timestamp: z.iso.datetime(), source: sourceSchema,
  actorTeam: teamSchema, targetTeam: teamSchema, ruleId: giftRuleSchema.shape.id,
  action: giftRuleSchema.shape.action, effectKey: giftRuleSchema.shape.effectKey, soundKey: giftRuleSchema.shape.soundKey,
  quantityDelta: z.number().int().positive().max(1_000_000),
  brickDelta: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0),
  beforeBricks: z.number().int().min(0).max(1_000_000), afterBricks: z.number().int().min(0).max(1_000_000),
  winner: teamSchema.nullable(),
}).refine((v) => v.afterBricks - v.beforeBricks === v.brickDelta
  && (v.action === 'build' ? v.brickDelta > 0 && v.actorTeam === v.targetTeam : v.brickDelta < 0 && v.actorTeam !== v.targetTeam),
'Presentation delta/target mismatch');
export type PresentationEvent = z.infer<typeof presentationSchema>;

export const providerConnectSchema = z.strictObject({
  profile: z.literal('legacy-flat-v1'),
  operatorVersion: z.string().trim().max(80).default(''),
  trustCoins: z.boolean().default(false),
}).refine((v) => !v.trustCoins || v.operatorVersion.length > 0, 'Confirm the installed version before trusting unit coins');
export const providerMapSchema = z.strictObject({ giftId: z.string().regex(/^\d{1,80}$/), ruleId: giftRuleSchema.shape.id });
export const providerSourceSchema = z.strictObject({ source: sourceSchema });

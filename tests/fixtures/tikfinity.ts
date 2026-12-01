/** Synthetic, not captured TikTok data. IDs/names are deliberately invented for isolated offline QA. */
export function fixtureGift(id: string, patch: Record<string, unknown> = {}) {
  return { fixture: true, event: 'gift', data: { msgId: id, userId: 'fixture-user-a', uniqueId: 'fixture_sender',
    giftId: 99000001, giftName: 'Fixture glass (not a real gift)', giftType: 1, groupId: 'fixture-combo',
    repeatCount: 1, repeatEnd: false, timestamp: Date.now(), diamondCount: 2, ...patch } };
}

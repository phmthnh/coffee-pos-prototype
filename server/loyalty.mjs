export const loyaltyTiers = [
  { id:'MEMBER', minimumOrders:0, discountPct:0 },
  { id:'SILVER', minimumOrders:5, discountPct:2 },
  { id:'GOLD', minimumOrders:10, discountPct:5 },
  { id:'DIAMOND', minimumOrders:20, discountPct:10 }
];

export const memberColumns = `m.*, (SELECT COUNT(*) FROM vip_credits c WHERE c.member_id=m.id AND c.total>0
  AND NOT EXISTS(SELECT 1 FROM cafe_refunds r WHERE r.order_id=c.order_id)) AS paid_orders`;

export function publicMember(row) {
  const paidOrders = Number(row.paid_orders);
  const floor = loyaltyTiers.findIndex(tier => tier.id === row.tier);
  const earned = loyaltyTiers.findLastIndex(tier => paidOrders >= tier.minimumOrders);
  const tier = loyaltyTiers[Math.max(0, floor, earned)];
  return { id:row.id, tier:tier.id, discountPct:tier.discountPct };
}

export function memberView(row) {
  if (!row) return row;
  const member = publicMember(row);
  const paidOrders = Number(row.paid_orders);
  const next = loyaltyTiers[loyaltyTiers.findIndex(tier => tier.id === member.tier) + 1];
  return { ...member, floorTier:row.tier, phone:row.phone, name:row.name, paidOrders,
    nextTier:next?.id || null, ordersToNextTier:next ? Math.max(0, next.minimumOrders - paidOrders) : 0,
    points:Number(row.points), totalSpent:Number(row.total_spent) };
}

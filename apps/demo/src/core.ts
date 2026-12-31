export const scenarios = [
  {
    id: 'returns', title: 'Book return', customer: 'Maya Chen',
    prompt: 'I bought a paperback 12 days ago. It’s unread. Can I return it?',
    guideline: '30-day returns',
    rule: 'Accept unread books within 30 days of delivery. Request the order number and offer a prepaid label.',
  },
  {
    id: 'shipping', title: 'Delayed shipment', customer: 'Oliver Reed',
    prompt: 'My tracking hasn’t moved in four days. Can you check on it?',
    guideline: 'Stalled shipments',
    rule: 'After three days without a tracking update, offer a carrier investigation. Never promise a delivery date.',
  },
  {
    id: 'damage', title: 'Damaged book', customer: 'Nora Ellis',
    prompt: 'My hardcover arrived with a torn dust jacket. What can I do?',
    guideline: 'Damaged items',
    rule: 'Offer a free replacement or a full refund for damage. Ask for a photo and order number before processing.',
  },
] as const;

export type Scenario = typeof scenarios[number];
export type Answer = { provider: 'gemini' | 'simulation'; reply: string; reason?: string };
export type Message = {
  id: string; text: string; scenarioId: Scenario['id']; createdAt: number;
  status: 'queued' | 'processing' | 'done';
} & Partial<Answer>;

export function simulate(id: Scenario['id'], reason: string): Answer {
  const replies = {
    returns: 'We accept unread books within 30 days of delivery. If that fits your purchase, please share your order number so we can arrange a prepaid return label.',
    shipping: 'I’m sorry for the delay. If tracking has been unchanged for three days or more, we can ask the carrier to investigate. Could you share your order number?',
    damage: 'I’m sorry your book arrived damaged. We can offer a free replacement or a full refund. Please send a photo of the damage and your order number, and let us know which option you prefer.',
  };
  return { provider: 'simulation', reply: replies[id], reason };
}

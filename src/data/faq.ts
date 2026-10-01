/**
 * Questions people ask before they start a project.
 *
 * Every answer describes what the app and backend actually do today (checked
 * against supabase/migrations, the PayMongo checkout and the order timeline).
 * If a rule changes — the platform fee, the payment methods, how partners are
 * vetted, the refund rule in src/data/legal.ts — change the answer here in the
 * same commit. Money and statuses stay in plain English.
 */

export type FaqBlock = string | { list: string[] };

export interface FaqItem {
  /** Anchor: /#faq-<id> opens and scrolls to this question. */
  id: string;
  q: string;
  a: FaqBlock[];
}

export const FAQ_EMAIL = 'hello@printair.ph';

export const FAQS: FaqItem[] = [
  {
    id: 'how',
    q: 'How does PrintAir work?',
    a: [
      'You describe what you want printed and Philippine print shops quote on it. You compare, choose one, and follow the job until it is delivered.',
      {
        list: [
          'Start a project: pick what you are making — labels, boxes, flyers, signage and more — then answer a few questions about quantity, size, material, finish, deadline and city. Not sure about a spec? Choose “I’m not sure” and partners will recommend one.',
          'Partners who print that kind of job receive it. They can ask you questions before they quote.',
          'Compare quotations side by side: total price, down payment, turnaround, estimated completion, and delivery or pickup — each with the partner’s profile and reviews.',
          'Choose one, settle PrintAir’s platform fee, and your order is confirmed. Track it from production to delivery, then leave a review.',
        ],
      },
      'No artwork yet? Hire a designer through PrintAir first. When you approve the final design, it goes straight into a print project with the file attached.',
    ],
  },
  {
    id: 'cost',
    q: 'How much does printing cost?',
    a: [
      'Posting a project and getting quotations is free, and you are never obliged to accept one. Each printing partner prices your job, so you see the full price before you decide.',
      'The price depends on quantity, size, material, finishing and how soon you need it. Larger runs usually cost less per piece, and a flexible deadline gives partners room to quote lower.',
      {
        list: [
          'Job price — paid directly to the printing partner, on the terms in their quotation (the quote shows any down payment, as a percentage).',
          'PrintAir platform fee — 5% of the quoted price, paid online when you choose a quotation. It is separate from the job price.',
        ],
      },
      'For example, a ₱10,000 quotation means ₱10,000 to the partner and a ₱500 platform fee to PrintAir.',
    ],
  },
  {
    id: 'time',
    q: 'How long does production take?',
    a: [
      'It depends on the product and the quantity, so every quotation states its own turnaround in days and an estimated completion date. Simple jobs like flyers and stickers are usually quicker than custom boxes or large runs.',
      'Set a target date when you create your project so partners plan around it, and compare the estimated completion dates before you choose. Production starts once your order is confirmed; each quote also says whether the partner delivers or the order is for pickup.',
    ],
  },
  {
    id: 'partners',
    q: 'How are printing partners verified?',
    a: [
      'Printing partners are Philippine print and packaging businesses. Here is what you can rely on:',
      {
        list: [
          'Every partner registers with their business name, a contact person and their city, and chooses the kinds of printing they do — you only get quotations from shops that handle your type of job.',
          'Each partner has a public profile with their services, service areas, typical turnaround and portfolio. Open it from any quotation before you choose.',
          'Ratings and reviews come only from customers whose orders were delivered, and our team moderates them.',
          'PrintAir can suspend any partner who does not meet our standards. A suspended partner stops receiving projects.',
        ],
      },
    ],
  },
  {
    id: 'track',
    q: 'How do I track my order?',
    a: [
      'Open My Projects and tap your project. The order timeline shows each stage — Awaiting payment, Confirmed, In production, Ready, Delivered — with the time it happened and any note from your printing partner.',
      'We also email you when your order is confirmed and every time its status changes. Install the PrintAir app to reach your projects in one tap.',
    ],
  },
  {
    id: 'pay',
    q: 'What payment methods are available?',
    a: [
      {
        list: [
          'Platform fee: paid online through PayMongo with GCash, Maya, or a credit or debit card. Card details go to PayMongo; PrintAir never sees or stores them.',
          'Job price: paid to your printing partner directly. Agree the payment method and schedule with them, following the down payment in their quotation.',
        ],
      },
    ],
  },
  {
    id: 'delay',
    q: 'What happens if my order is delayed?',
    a: [
      'First, check the order timeline — your partner’s notes on each stage usually explain where things stand.',
      `If you are past the estimated completion date and have not heard anything, email us at ${FAQ_EMAIL} with your project name. We will follow up with the partner for you.`,
      'If an order is cancelled or cannot be fulfilled, contact us about the platform fee and we will review the request.',
      'After delivery, your review — including whether you would work with them again — helps other customers choose. Partners who repeatedly miss commitments can be suspended.',
    ],
  },
];

/** Plain text of an answer, for search engines (FAQPage structured data). */
export function faqPlainText(item: FaqItem): string {
  return item.a.map((b) => (typeof b === 'string' ? b : b.list.map((l) => `• ${l}`).join(' '))).join(' ');
}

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
  /** Taglish question (shown when the voice is Taglish). Falls back to `q`. */
  qTl?: string;
  /** Taglish answer, same shape as `a`. Falls back to `a`. */
  aTl?: FaqBlock[];
}

export type FaqVoice = 'en' | 'taglish';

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
    qTl: 'Paano gumagana ang PrintAir?',
    aTl: [
      'Sabihin mo kung ano ang gusto mong ipa-print, at magbibigay ng quote ang mga print shop sa Pilipinas. Ikumpara mo, pumili ng isa, at i-follow ang job hanggang ma-deliver.',
      {
        list: [
          'Mag-start ng project: piliin kung ano ang gagawin mo — labels, boxes, flyers, signage at iba pa — tapos sagutin ang ilang tanong tungkol sa quantity, size, material, finish, deadline at city. Hindi sigurado sa isang spec? Piliin ang “Hindi ako sigurado” at magre-recommend ang mga partner.',
          'Matatanggap ito ng mga partner na nagpi-print ng ganitong klaseng job. Puwede silang magtanong sa iyo bago sila mag-quote.',
          'Ikumpara ang quotations nang magkakatabi: total price, down payment, turnaround (tagal ng paggawa), estimated completion, at delivery o pickup — kasama ang profile at reviews ng bawat partner.',
          'Pumili ng isa, bayaran ang platform fee ng PrintAir, at kumpirmado na ang order mo. I-track ito mula production hanggang delivery, tapos mag-iwan ng review.',
        ],
      },
      'Wala ka pang artwork? Kumuha muna ng designer sa PrintAir. Pag in-approve mo ang final design, diretso na itong magiging print project, naka-attach na ang file.',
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
    qTl: 'Magkano ang pagpapa-print?',
    aTl: [
      'Libre ang mag-post ng project at kumuha ng quotations, at hindi ka obligadong tumanggap ng kahit isa. Ang bawat printing partner ang nagpe-presyo ng job mo, kaya makikita mo ang buong presyo bago ka magdesisyon.',
      'Nakadepende ang presyo sa quantity, size, material, finishing at kung gaano kabilis mo kailangan. Kadalasan mas mura per piece ang mas maraming order, at kapag flexible ang deadline, mas may space ang mga partner na mag-quote nang mas mababa.',
      {
        list: [
          'Job price — direktang binabayaran sa printing partner, ayon sa terms ng quotation nila (nakalagay sa quote ang down payment, bilang percentage).',
          'PrintAir platform fee — 5% ng quoted price, binabayaran online pagpili mo ng quotation. Hiwalay ito sa job price.',
        ],
      },
      'Halimbawa, kapag ₱10,000 ang quotation, ₱10,000 ang para sa partner at ₱500 ang platform fee sa PrintAir.',
    ],
  },
  {
    id: 'time',
    q: 'How long does production take?',
    a: [
      'It depends on the product and the quantity, so every quotation states its own turnaround in days and an estimated completion date. Simple jobs like flyers and stickers are usually quicker than custom boxes or large runs.',
      'Set a target date when you create your project so partners plan around it, and compare the estimated completion dates before you choose. Production starts once your order is confirmed; each quote also says whether the partner delivers or the order is for pickup.',
    ],
    qTl: 'Gaano katagal ang production?',
    aTl: [
      'Nakadepende ito sa product at quantity, kaya bawat quotation ay may sariling turnaround (tagal ng paggawa) in days at estimated completion date. Kadalasan mas mabilis ang simpleng jobs gaya ng flyers at stickers kaysa custom boxes o malalaking order.',
      'Maglagay ng target date pag gumawa ka ng project para maplano ito ng mga partner, at ikumpara ang estimated completion dates bago ka pumili. Magsisimula ang production kapag kumpirmado na ang order mo; nakasaad din sa bawat quote kung ide-deliver ng partner o for pickup ang order.',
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
    qTl: 'Paano vine-verify ang printing partners?',
    aTl: [
      'Ang printing partners ay mga print at packaging business sa Pilipinas. Ito ang maaasahan mo:',
      {
        list: [
          'Bawat partner ay nagre-register gamit ang business name, contact person at city nila, at pinipili nila ang klase ng printing na ginagawa nila — makakatanggap ka lang ng quotations mula sa mga shop na kaya ang klase ng job mo.',
          'May public profile ang bawat partner na may services, service areas, karaniwang turnaround at portfolio. Buksan ito mula sa kahit anong quotation bago ka pumili.',
          'Ang ratings at reviews ay galing lang sa mga customer na na-deliver na ang order, at mino-moderate ito ng team namin.',
          'Puwedeng i-suspend ng PrintAir ang kahit sinong partner na hindi pumapasa sa standards namin. Hindi na nakakatanggap ng projects ang partner na naka-suspend.',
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
    qTl: 'Paano ko ita-track ang order ko?',
    aTl: [
      'Buksan ang "Mga project ko" at i-tap ang project mo. Makikita sa order timeline ang bawat stage — Hinihintay ang bayad, Kumpirmado, Ginagawa na, Ready na, Na-deliver na — kasama ang oras kung kailan nangyari at anumang note mula sa printing partner mo.',
      'Ie-email ka rin namin kapag kumpirmado na ang order mo at tuwing nagbabago ang status nito. I-install ang PrintAir app para isang tap lang, nandiyan na ang projects mo.',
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
    qTl: 'Anong payment methods ang puwede?',
    aTl: [
      {
        list: [
          'Platform fee: binabayaran online sa PayMongo gamit ang GCash, Maya, o credit o debit card. Sa PayMongo napupunta ang card details; hindi ito nakikita o sine-save ng PrintAir.',
          'Job price: direktang binabayaran sa printing partner mo. Pag-usapan ninyo ang payment method at schedule, ayon sa down payment sa quotation nila.',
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
    qTl: 'Paano kung ma-delay ang order ko?',
    aTl: [
      'Una, tingnan ang order timeline — kadalasan, ang notes ng partner mo sa bawat stage ang nagpapaliwanag kung nasaan na ang order.',
      `Kung lampas na sa estimated completion date at wala ka pang balita, i-email kami sa ${FAQ_EMAIL} kasama ang pangalan ng project mo. Kami na ang mag-follow up sa partner para sa iyo.`,
      'Kung na-cancel ang order o hindi ito matatapos, kontakin kami tungkol sa platform fee at ire-review namin ang request.',
      'Pagkatapos ng delivery, ang review mo — kasama kung gusto mo ulit silang makatrabaho — ay tumutulong sa ibang customers na pumili. Puwedeng i-suspend ang mga partner na paulit-ulit na hindi tumutupad sa commitments.',
    ],
  },
];

/** The question in the given voice (Taglish falls back to English when missing). */
export function faqQuestion(item: FaqItem, voice: FaqVoice = 'en'): string {
  return voice === 'taglish' ? (item.qTl ?? item.q) : item.q;
}

/** The answer blocks in the given voice (Taglish falls back to English when missing). */
export function faqAnswer(item: FaqItem, voice: FaqVoice = 'en'): FaqBlock[] {
  return voice === 'taglish' ? (item.aTl ?? item.a) : item.a;
}

/** Plain text of an answer, for search engines (FAQPage structured data). */
export function faqPlainText(item: FaqItem, voice: FaqVoice = 'en'): string {
  return faqAnswer(item, voice).map((b) => (typeof b === 'string' ? b : b.list.map((l) => `• ${l}`).join(' '))).join(' ');
}

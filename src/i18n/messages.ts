import { useCallback } from 'react';
import { useVoice } from '@/delight/prefs';

/**
 * Taglish for messages that come from code we do not reword in place: the frozen
 * `src/lib/validation.ts`, the database's RAISE EXCEPTION messages (supabase/migrations) and
 * Supabase Auth. Keys are the exact English text; anything not listed is shown as-is.
 *
 * When a migration or validation message changes upstream, add the new sentence here.
 */
const MESSAGES: Record<string, string> = {
  // ---- src/lib/validation.ts
  'Give your project a title.': 'Lagyan ng title ang project mo.',
  'Give your request a title.': 'Lagyan ng title ang request mo.',
  'Choose a print category.': 'Pumili ng print category.',
  'Choose a design specialty.': 'Pumili ng design specialty.',
  'Add a short description of what you need printed.': 'Ilarawan nang maikli kung ano ang ipapa-print mo.',
  'Add a short description of what you need designed.': 'Ilarawan nang maikli kung ano ang ipapa-design mo.',
  'Add a delivery city.': 'Ilagay ang delivery city.',
  'Quantity must be greater than zero.': 'Dapat mas mataas sa zero ang quantity.',
  'Enter a contact person.': 'Ilagay ang contact person.',
  'Enter your city.': 'Ilagay ang city mo.',
  'Enter your printing business name.': 'Ilagay ang pangalan ng printing business mo.',
  'Enter a price greater than zero.': 'Maglagay ng presyong mas mataas sa zero.',
  'Enter a total price greater than zero.': 'Maglagay ng total price na mas mataas sa zero.',
  'Enter a turnaround of at least one day.': 'Ang turnaround ay dapat hindi bababa sa isang araw.',
  'Enter a down payment between 0 and 100%.': 'Ang down payment ay dapat nasa pagitan ng 0 at 100%.',
  'Enter the down payment you require.': 'Ilagay ang down payment na kailangan mo.',
  'Typical turnaround must be a whole number of days greater than zero.': 'Ang typical turnaround ay dapat buong bilang ng araw na mas mataas sa zero.',
  'The validity date has already passed.': 'Lumipas na ang validity date.',

  // ---- File checks (src/lib)
  'That file is larger than 10MB.': 'Lampas 10MB ang file na iyan.',
  'That file is larger than 25MB. Please compress it or share a link in your notes.': 'Lampas 25MB ang file na iyan. I-compress ito o maglagay ng link sa notes mo.',
  'That file is larger than 50MB.': 'Lampas 50MB ang file na iyan.',
  'Upload a JPG, PNG, WebP, or PDF.': 'Mag-upload ng JPG, PNG, WebP, o PDF.',
  'A file is required.': 'Kailangan ng file.',
  'Not signed in.': 'Hindi ka pa naka-log in.',
  'That already exists.': 'Mayroon na niyan.',

  // ---- Database (RAISE EXCEPTION), the ones people can actually see
  'A city is required for your designer profile.': 'Kailangan ng city sa designer profile mo.',
  'A city is required for your printing business.': 'Kailangan ng city para sa printing business mo.',
  'A designer has already been chosen for this request.': 'May napili nang designer para sa request na ito.',
  'A name is required to create your account.': 'Kailangan ng pangalan para makagawa ng account.',
  'A printing business name is required.': 'Kailangan ang pangalan ng printing business.',
  'A printing partner has already been chosen for this project.': 'May napili nang printing partner para sa project na ito.',
  'A reason is required.': 'Kailangang maglagay ng dahilan.',
  'Add a delivery city before submitting.': 'Ilagay muna ang delivery city bago i-submit.',
  'Add a short description of what you need designed before submitting.': 'Ilarawan muna nang maikli ang ipapa-design mo bago i-submit.',
  'Add a short description of what you need printed before submitting.': 'Ilarawan muna nang maikli ang ipapa-print mo bago i-submit.',
  'Add feedback so the designer knows what to change.': 'Maglagay ng feedback para alam ng designer kung ano ang babaguhin.',
  'Choose a rating from 1 to 5.': 'Pumili ng rating mula 1 hanggang 5.',
  'Only the assigned designer can upload a deliverable for this order.': 'Ang assigned designer lang ang puwedeng mag-upload ng deliverable sa order na ito.',
  'Only the customer can answer a clarification question.': 'Ang customer lang ang puwedeng sumagot sa tanong.',
  'Only the designer can ask a clarification question.': 'Ang designer lang ang puwedeng magtanong.',
  'Only the printing partner can ask a clarification question.': 'Ang printing partner lang ang puwedeng magtanong.',
  'Only the selected designer can update this order.': 'Ang napiling designer lang ang puwedeng mag-update ng order na ito.',
  'Only the selected printing partner can update this project.': 'Ang napiling printing partner lang ang puwedeng mag-update ng project na ito.',
  'Orders cannot be moved back to awaiting payment.': 'Hindi na puwedeng ibalik sa "awaiting payment" ang order.',
  'That deliverable no longer exists.': 'Wala na ang deliverable na iyan.',
  'That design order no longer exists.': 'Wala na ang design order na iyan.',
  'That design request no longer exists.': 'Wala na ang design request na iyan.',
  'That designer no longer exists.': 'Wala na ang designer na iyan.',
  'That project no longer exists.': 'Wala na ang project na iyan.',
  'That proposal is no longer available to choose.': 'Hindi na puwedeng piliin ang proposal na iyan.',
  'That proposal no longer exists.': 'Wala na ang proposal na iyan.',
  'That quotation is no longer available to choose.': 'Hindi na puwedeng piliin ang quotation na iyan.',
  'That quotation no longer exists.': 'Wala na ang quotation na iyan.',
  'This account is suspended. Contact PrintAir support.': 'Naka-suspend ang account na ito. Makipag-ugnayan sa PrintAir support.',
  'This deliverable has already been approved.': 'Na-approve na ang deliverable na ito.',
  'This design request has already been submitted.': 'Na-submit na ang design request na ito.',
  'This design request is no longer accepting proposals.': 'Hindi na tumatanggap ng proposals ang design request na ito.',
  'This order is not awaiting review.': 'Hindi naghihintay ng review ang order na ito.',
  'This order is not in a state that accepts a deliverable.': 'Hindi pa puwedeng mag-upload ng deliverable sa order na ito.',
  'This project has already been submitted.': 'Na-submit na ang project na ito.',
  'This project is no longer accepting quotations.': 'Hindi na tumatanggap ng quotations ang project na ito.',
  'This proposal can no longer be withdrawn.': 'Hindi na puwedeng bawiin ang proposal na ito.',
  'This proposal has already been submitted.': 'Na-submit na ang proposal na ito.',
  'This quotation can no longer be withdrawn.': 'Hindi na puwedeng bawiin ang quotation na ito.',
  'This quotation has already been submitted.': 'Na-submit na ang quotation na ito.',
  'You can leave a review once the order has been delivered.': 'Puwede kang mag-review kapag na-deliver na ang order.',
  'You can leave a review once the project has been delivered.': 'Puwede kang mag-review kapag na-deliver na ang project.',
  'You can no longer cancel this project — a printing partner has already been selected.': 'Hindi na puwedeng i-cancel ang project na ito — may napili nang printing partner.',
  'You can no longer cancel this request — a designer has already been selected.': 'Hindi na puwedeng i-cancel ang request na ito — may napili nang designer.',
  'You can only cancel your own design requests.': 'Sarili mong design requests lang ang puwede mong i-cancel.',
  'You can only cancel your own projects.': 'Sarili mong projects lang ang puwede mong i-cancel.',
  'You can only choose a designer for your own request.': 'Sa sarili mong request ka lang puwedeng pumili ng designer.',
  'You can only choose a printing partner for your own project.': 'Sa sarili mong project ka lang puwedeng pumili ng printing partner.',
  'You can only review deliverables on your own order.': 'Sa sarili mong order ka lang puwedeng mag-review ng deliverables.',
  'You can only review your own orders.': 'Sarili mong orders lang ang puwede mong i-review.',
  'You can only review your own projects.': 'Sarili mong projects lang ang puwede mong i-review.',
  'You can only submit your own design requests.': 'Sarili mong design requests lang ang puwede mong i-submit.',
  'You can only submit your own projects.': 'Sarili mong projects lang ang puwede mong i-submit.',
  'You can only submit your own proposals.': 'Sarili mong proposals lang ang puwede mong i-submit.',
  'You can only submit your own quotations.': 'Sarili mong quotations lang ang puwede mong i-submit.',
  'You can only withdraw your own proposals.': 'Sarili mong proposals lang ang puwede mong bawiin.',
  'You can only withdraw your own quotations.': 'Sarili mong quotations lang ang puwede mong bawiin.',
  'You have already reviewed this order.': 'Na-review mo na ang order na ito.',
  'You have already reviewed this project.': 'Na-review mo na ang project na ito.',
  'You need to be signed in to do that.': 'Kailangan mong mag-log in para magawa iyan.',
  'State whether this deliverable is approved.': 'Sabihin kung approved ang deliverable na ito.',

  // ---- Supabase Auth (exact messages it returns)
  'Invalid login credentials': 'Mali ang email o password.',
  'Email not confirmed': 'Hindi pa kumpirmado ang email mo. Tingnan ang inbox mo para sa confirmation link.',
  'User already registered': 'May account na ang email na ito.',
  'Password should be at least 6 characters.': 'Dapat hindi bababa sa 6 na character ang password.',
  'Password should be at least 6 characters': 'Dapat hindi bababa sa 6 na character ang password.',
  'New password should be different from the old password.': 'Dapat iba ang bagong password sa luma.',
  'Unable to validate email address: invalid format': 'Mukhang mali ang format ng email address.',
  'Failed to fetch': 'Hindi maka-connect. Tingnan ang internet mo at subukan ulit.',
  'Load failed': 'Hindi maka-connect. Tingnan ang internet mo at subukan ulit.',
  'Password should be at least 8 characters.': 'Dapat hindi bababa sa 8 characters ang password.',
  'Password should be at least 8 characters': 'Dapat hindi bababa sa 8 characters ang password.',
  'Signup requires a valid password': 'Kailangan ng valid na password para mag-sign up.',
  'Signups not allowed for this instance': 'Sarado muna ang pag-sign up ngayon. Subukan ulit mamaya.',
  'A user with this email address has already been registered': 'May account na ang email na ito.',
  'Email link is invalid or has expired': 'Invalid o expired na ang link sa email.',
  'Token has expired or is invalid': 'Expired o invalid na ang link. Humingi ng bago.',
  'Auth session missing!': 'Nag-expire ang session mo. Mag-log in ulit.',
};

/** Prefix matches for messages that carry a variable tail. */
const PREFIXES: [string, string][] = [
  ['For security purposes, you can only request this after', 'Para sa seguridad, puwede mo lang itong i-request ulit pagkalipas ng ilang segundo.'],
  ['Email rate limit exceeded', 'Masyadong maraming email request. Subukan ulit mamaya.'],
  ['This order is still awaiting the customer', 'Hinihintay pa ang customer sa order na ito.'],
];

export function translateMessage(message: string, voice: 'en' | 'taglish'): string {
  if (voice !== 'taglish' || !message) return message;
  const exact = MESSAGES[message.trim()];
  if (exact) return exact;
  for (const [prefix, tl] of PREFIXES) if (message.startsWith(prefix)) return tl;
  return message;
}

/** `const sayMsg = useSayMsg(); sayMsg(error)` — for messages that come from lib, the database or auth. */
export function useSayMsg(): (message: string) => string {
  const voice = useVoice();
  return useCallback((message: string) => translateMessage(message, voice), [voice]);
}

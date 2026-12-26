import { ScreenContainer } from '@/components/common/ScreenContainer';
import { LegalDocument, LegalSection } from '@/components/common/LegalDocument';

// Describes how the app works today. Marked as a draft until reviewed by a legal adviser; it deliberately
// makes no promises (refund timelines, liability limits, jurisdiction) that the business has not approved.
const SECTIONS: LegalSection[] = [
  {
    heading: 'Using SPACZ',
    body: 'SPACZ helps you find study halls and book seats at them. The study halls are run by independent partners, not by SPACZ.',
  },
  {
    heading: 'Your account',
    bullets: [
      'You sign in with your email or phone number and a 4-digit PIN. Keep your PIN private.',
      'Your SPACZ ID is permanent. Study halls use it to add you as a member, so share it only with halls you join.',
      'Keep your name and contact details accurate.',
      'You can delete your account from Profile → Delete account.',
    ],
  },
  {
    heading: 'Bookings',
    bullets: [
      'An online booking is confirmed once payment succeeds. Where a hall allows paying at the hall, your seat is held only for the time shown on the booking.',
      'Seats, prices, offers and opening hours are set by each study hall and can change before you book.',
      'Follow the house rules shown on the study hall page.',
    ],
  },
  {
    heading: 'Payments',
    body: 'Payments are processed by Razorpay. SPACZ does not see or store your card or UPI details. Applicable charges and taxes are shown at checkout before you pay.',
  },
  {
    heading: 'Cancellations and refunds',
    body: 'Until when a booking can be cancelled, and whether a refund can be requested, is shown in the app before you cancel. Cancelling a booking does not refund it by itself. If you paid online you can ask for a refund in the app after cancelling; SPACZ reviews each request and decides the amount, never more than what was paid. After a membership transfer only the person who paid can ask. If you paid at the study hall, please contact the hall about a refund.',
  },
  {
    heading: 'ID proof',
    body: 'If you upload an ID document, the study halls you are an active member of, and SPACZ staff who verify it, can view it. It is never shown publicly.',
  },
  {
    heading: 'Changes',
    body: 'These terms may be updated as the service changes. The current version is always available in the app.',
  },
];

export default function TermsScreen() {
  return (
    <ScreenContainer title="Terms and conditions" showBackButton scroll>
      <LegalDocument
        draft
        intro="A plain-language summary of the rules for using the SPACZ app to find and book study halls."
        sections={SECTIONS}
      />
    </ScreenContainer>
  );
}

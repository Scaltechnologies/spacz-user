import { ScreenContainer } from '@/components/common/ScreenContainer';
import { LegalDocument, LegalSection } from '@/components/common/LegalDocument';

// Answers describe the current app. The only published contact channel is the support email
// (Config.supportEmail), shown at the end by LegalDocument; no phone number is listed because none exists.
const FAQS: LegalSection[] = [
  {
    heading: 'How do I book a seat?',
    body: 'Open a study hall, tap "Book a seat", pick your dates and seat, then pay. Your booking appears in My Bookings.',
  },
  {
    heading: 'My payment is pending. What should I do?',
    body: 'Open the booking in My Bookings and tap "Complete payment". If the hall allows paying at the hall, pay there within the time shown on the booking. If money left your account but the booking still shows pending, email us with the booking ID.',
  },
  {
    heading: 'How do I cancel a booking?',
    body: 'Open the booking in My Bookings and tap "Cancel booking". Cancelling does not refund a payment by itself: the app tells you before you cancel whether you can request one. If you paid online, open the cancelled booking to ask for a refund and follow it there. If you paid at the study hall, please contact the hall about a refund.',
  },
  {
    heading: 'What is my SPACZ ID?',
    body: 'A permanent ID that starts with SPZ, shown in Profile and Personal information. Give it to your study hall so they can add you as a member. Tap Copy to copy it.',
  },
  {
    heading: 'Why upload an ID proof, and who sees it?',
    body: 'Study halls use it to confirm who you are. Only halls where you are an active member, and SPACZ staff who verify it, can view it. It is never public. If it is rejected, the reason is shown under the document and you can upload it again.',
  },
  {
    heading: 'How do I change or remove my profile photo?',
    body: 'Go to Profile → Personal information. Tap "Change photo" to pick a new one, check the preview, then tap "Save photo". Tap the bin icon to remove it.',
  },
  {
    heading: 'I forgot my PIN.',
    body: 'On the login screen, tap "Forgot Password?", verify your registered mobile number with the OTP we send you, and choose a new PIN. If your account has no mobile number, email us from the address on your account.',
  },
  {
    heading: 'How do I delete my account?',
    body: 'Go to Profile → Delete account and follow the steps. Your personal details, photo and ID documents are erased.',
  },
];

export default function HelpCenterScreen() {
  return (
    <ScreenContainer title="Help center" showBackButton scroll>
      <LegalDocument intro="Answers to common questions. Can't find yours? Email us at the bottom of this page." sections={FAQS} />
    </ScreenContainer>
  );
}

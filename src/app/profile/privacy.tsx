import { ScreenContainer } from '@/components/common/ScreenContainer';
import { LegalDocument, LegalSection } from '@/components/common/LegalDocument';

// Describes the data the app actually collects and who can see it. Marked as a draft until reviewed by a
// legal adviser; retention periods and regulatory statements are intentionally not stated until approved.
const SECTIONS: LegalSection[] = [
  {
    heading: 'What we collect',
    bullets: [
      'Account details: your name, email and/or phone number, and a PIN (stored only in hashed form).',
      'Profile details you choose to add: photo, date of birth, city, state and the exams you are preparing for.',
      'ID proof you upload, such as Aadhaar, PAN, a driving licence or a student ID.',
      'Bookings and payment records: which hall, seats, dates and amounts. Card and UPI details stay with Razorpay.',
      'Your location, only when you use "Near me", to sort study halls by distance.',
      'Feedback you send us.',
    ],
  },
  {
    heading: 'How we use it',
    bullets: [
      'To create your account and sign you in.',
      'To make, show and manage your bookings and payments.',
      'To let a study hall add you as a member using your SPACZ ID, and to verify your identity.',
      'To send you booking and account notifications.',
    ],
  },
  {
    heading: 'Who can see it',
    bullets: [
      'Study halls you book or join can see your name, SPACZ ID, photo and contact details.',
      'A study hall sees your ID proof only while you are an active member there. Each view is logged.',
      'SPACZ staff can see your ID proof to verify it. Each view is logged.',
      'A study hall searching by SPACZ ID sees only your name, photo, city and the last 4 digits of your phone number.',
      'Your profile photo is served from a hard-to-guess link. Your ID documents never have a public link.',
    ],
  },
  {
    heading: 'Your choices',
    bullets: [
      'Edit or remove your profile details and photo in Personal information.',
      'Replace an ID document from ID proof unless it has already been verified.',
      'Delete your account from Profile → Delete account. This erases your personal details, photo and ID documents.',
    ],
  },
];

export default function PrivacyScreen() {
  return (
    <ScreenContainer title="Privacy policy" showBackButton scroll>
      <LegalDocument draft intro="What SPACZ collects, why, and who can see it." sections={SECTIONS} />
    </ScreenContainer>
  );
}

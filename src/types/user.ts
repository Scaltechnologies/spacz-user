export type StudySlot = 'EARLY_MORNING' | 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT' | 'FLEXIBLE';

/** user-service UserProfileResponse (GET/PUT /api/users/me). */
export interface UserProfile {
  id: number;
  userId: number;
  email: string | null;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  profileImageUrl: string | null;
  dateOfBirth: string | null;
  city: string | null;
  state: string | null;
  bio: string | null;
  educationLevel: string | null;
  preferredCity: string | null;
  preferredStudySlot: StudySlot | null;
  dailyStudyHoursGoal: number | null;
  /** Permanent public SPACZ ID (e.g. SPZ4K7Q2M9), shown to the student so a study hall can add them as a tenant. */
  spaczId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** user-service UpdateUserProfileRequest — a full replacement of the editable fields. */
export type UpdateUserProfileRequest = Omit<UserProfile, 'id' | 'userId' | 'email' | 'spaczId' | 'createdAt' | 'updatedAt'>;

export interface User {
  id: string;
  fullName: string;
  phoneNumber: string | null;
  email: string | null;
  dateOfBirth: string | null;
  city: string | null;
  state: string | null;
  avatarUrl: string | null;
  spaczId: string | null;
  isRegistered: boolean;
  profile: UserProfile;
}

/** Editable fields exposed by the Personal Information screen. */
export interface UserProfilePatch {
  fullName?: string;
  phoneNumber?: string;
  city?: string;
  state?: string;
}

export type DocumentType =
  | 'AADHAAR_FRONT'
  | 'AADHAAR_BACK'
  | 'PAN_CARD'
  | 'DRIVING_LICENCE'
  | 'PASSPORT'
  | 'VOTER_ID'
  | 'COLLEGE_ID';

/** One document slot on My Documents; uploaded = user-service has a file for it. */
export interface DocumentItem {
  type: DocumentType;
  label: string;
  uploaded: boolean;
  uploadedAt: string | null;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | null;
  /** Reviewer's reason, shown when a document is rejected. */
  reviewNote: string | null;
  reviewedAt: string | null;
  /** Shown first on My Documents; optional slots only appear once chosen or uploaded. */
  primary: boolean;
  hint: string;
  /** Authenticated gateway path of the image (never a public URL). */
  fileUrl: string | null;
}

/** user-service FeedbackResponse */
export interface FeedbackItem {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: string;
}

/** user-service UserProgramResponse (exams the student is preparing for). */
export interface UserProgram {
  id: number;
  programId: number;
  programName: string;
}

import { ASPIRING_PROGRAM_CODES, categoriesForProgramCodes } from '@/constants/programs';
import { isMockSession, mockDelay, nullIfNotFound, request } from '@/services/api';
import { mockUser } from '@/services/mock/user.mock';
import { AspiringCategory } from '@/types/common';
import { User } from '@/types/user';

interface AccountResponse {
  id: number;
  email: string | null;
  phone: string | null;
}

interface UserProfileResponse {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  profileImageUrl: string | null;
  dateOfBirth: string | null;
  city: string | null;
  state: string | null;
  bio: string | null;
  educationLevel: string | null;
  preferredCity: string | null;
  preferredStudySlot: string | null;
  dailyStudyHoursGoal: number | null;
}

interface UserProgramResponse {
  programCode: string;
}

interface ProgramResponse {
  id: number;
  code: string;
}

let mockProfile: User = { ...mockUser };

export function splitFullName(fullName: string): { firstName: string; lastName?: string } {
  const [firstName, ...rest] = fullName.trim().split(/\s+/);
  return rest.length ? { firstName, lastName: rest.join(' ') } : { firstName };
}

export async function getProfile(): Promise<User> {
  if (await isMockSession()) return mockDelay({ ...mockProfile });

  const [account, profile, programs] = await Promise.all([
    request<AccountResponse>('/api/auth/me'),
    nullIfNotFound(request<UserProfileResponse>('/api/users/me')),
    nullIfNotFound(request<UserProgramResponse[]>('/api/users/me/programs')),
  ]);

  return {
    id: String(account.id),
    fullName: [profile?.firstName, profile?.lastName].filter(Boolean).join(' '),
    phoneNumber: profile?.phone ?? account.phone ?? '',
    email: account.email ?? profile?.email ?? null,
    dateOfBirth: profile?.dateOfBirth ?? null,
    // The backend has no emergency contact or street address fields yet.
    emergencyContact: null,
    address: null,
    avatarUrl: profile?.profileImageUrl ?? null,
    aspiringFor: categoriesForProgramCodes((programs ?? []).map((item) => item.programCode)),
    isRegistered: true,
  };
}

export async function updateProfile(patch: Partial<User>): Promise<User> {
  if (await isMockSession()) {
    mockProfile = { ...mockProfile, ...patch };
    return mockDelay({ ...mockProfile });
  }

  // PUT replaces every editable field, so start from the saved profile to avoid wiping the rest.
  const current = await request<UserProfileResponse>('/api/users/me');
  const name = patch.fullName ? splitFullName(patch.fullName) : null;

  await request<UserProfileResponse>('/api/users/me', {
    method: 'PUT',
    body: JSON.stringify({
      firstName: name?.firstName ?? current.firstName,
      lastName: name ? (name.lastName ?? null) : current.lastName,
      phone: patch.phoneNumber ?? current.phone,
      profileImageUrl: patch.avatarUrl ?? current.profileImageUrl,
      dateOfBirth: patch.dateOfBirth ?? current.dateOfBirth,
      city: current.city,
      state: current.state,
      bio: current.bio,
      educationLevel: current.educationLevel,
      preferredCity: current.preferredCity,
      preferredStudySlot: current.preferredStudySlot,
      dailyStudyHoursGoal: current.dailyStudyHoursGoal,
    }),
  });

  return getProfile();
}

export async function addAspiringPrograms(categories: AspiringCategory[]): Promise<void> {
  if (categories.length === 0) return;
  const programs = await request<ProgramResponse[]>('/api/programs');
  for (const category of categories) {
    const program = programs.find((item) => item.code === ASPIRING_PROGRAM_CODES[category][0]);
    if (!program) continue;
    await request('/api/users/me/programs', {
      method: 'POST',
      body: JSON.stringify({ programId: program.id }),
    });
  }
}

export interface FeedbackInput {
  rating: number;
  message: string;
}

// No feedback route on the backend yet.
export async function submitFeedback(input: FeedbackInput): Promise<{ submitted: true }> {
  return mockDelay({ submitted: true }, 600);
}

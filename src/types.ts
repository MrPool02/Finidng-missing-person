import { Timestamp } from 'firebase/firestore';

export type PersonType = 'missing' | 'found';
export type Gender = 'male' | 'female' | 'other' | 'unknown';
export type PersonStatus = 'active' | 'matched' | 'resolved';
export type MatchStatus = 'pending' | 'verified' | 'dismissed';

export interface Person {
  id?: string;
  type: PersonType;
  name?: string;
  age?: number;
  gender: Gender;
  description: string;
  imageUrl: string;
  lastSeenLocation: string;
  latitude?: number;
  longitude?: number;
  reporterId: string;
  sourceUrl?: string;
  sourceType: 'manual' | 'media' | 'social';
  status: PersonStatus;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
  lastSeenDate?: Timestamp;
  facialFeatures?: string;
  aiAnalysis?: string;
}

export interface Match {
  id?: string;
  missingPersonId: string;
  foundPersonId: string;
  confidenceScore: number;
  status: MatchStatus;
  aiAnalysis: string;
  createdAt: Timestamp;
  
  // Joined data for UI
  missingPerson?: Person;
  foundPerson?: Person;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'user' | 'authority';
}

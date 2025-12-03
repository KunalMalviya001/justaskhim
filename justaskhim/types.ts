export enum Role {
  USER = 'user',
  MODEL = 'model'
}

export interface Message {
  id: string;
  role: Role;
  text: string;
  timestamp: number;
  intent?: Intent;
}

export enum Intent {
  BIBLICAL = 'biblical',
  EMOTIONAL_SUPPORT = 'emotional_support',
  UNKNOWN = 'unknown'
}
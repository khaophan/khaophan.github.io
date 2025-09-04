export interface EquationCoefficients {
  a: number; // x coefficient
  b: number; // y coefficient
  c: number; // constant
  original: string;
}

export type SolutionType = 'unique' | 'none' | 'infinite';

export interface Solution {
  type: SolutionType;
  x?: number;
  y?: number;
}

type HeaderStep = {
  type: 'header';
  content: string;
};

type TextStep = {
  type: 'text';
  content: string;
};

type EquationStep = {
  type: 'equation';
  left: string;
  right: string;
  label?: string;
};

type EquationStackStep = {
  type: 'equation-stack';
  eq1Left: string;
  eq1Right: string;
  eq1Label: string;
  eq2Left: string;
  eq2Right: string;
  eq2Label: string;
  operator: '+' | '-';
  resultLeft: string;
  resultRight: string;
};


export type SolutionStep = HeaderStep | TextStep | EquationStep | EquationStackStep;

export interface SolvedSystem {
  id?: string; // For history tracking
  solution: Solution;
  steps: SolutionStep[];
  eq1Coeffs: EquationCoefficients;
  eq2Coeffs: EquationCoefficients;
  timestamp?: number;
}


// --- New Types for Auth and History ---

export interface User {
    username: string; // For regular accounts, this is the username. For Google accounts, this is the email.
    passwordHash?: string; // Optional for Google accounts
    googleId?: string; // Unique ID from Google
    name?: string;     // Full name from Google
    picture?: string;  // Profile picture URL from Google
}

export interface HistoryItem extends SolvedSystem {
    id: string;
    timestamp: number;
    userId: string;
}
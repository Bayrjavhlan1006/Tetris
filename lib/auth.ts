export type SessionUser = {
  name: string;
  email: string;
};

type StoredUser = SessionUser & {
  password: string;
};

const USERS_KEY = "tetris_users";
const SESSION_KEY = "tetris_session";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function readUsers(): StoredUser[] {
  if (!isBrowser()) {
    return [];
  }

  const raw = window.localStorage.getItem(USERS_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as StoredUser[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed;
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]): void {
  if (!isBrowser()) {
    return;
  }

  window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getSessionUser(): SessionUser | null {
  if (!isBrowser()) {
    return null;
  }

  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as SessionUser;
    if (!parsed?.email || !parsed?.name) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function setSessionUser(user: SessionUser): void {
  if (!isBrowser()) {
    return;
  }

  window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

export function logoutUser(): void {
  if (!isBrowser()) {
    return;
  }

  window.localStorage.removeItem(SESSION_KEY);
}

export function signupUser(name: string, email: string, password: string): {
  ok: boolean;
  error?: string;
} {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanName || !cleanEmail || !password) {
    return { ok: false, error: "All fields are required." };
  }

  const users = readUsers();
  if (users.some((user) => user.email === cleanEmail)) {
    return { ok: false, error: "Email is already registered." };
  }

  const newUser: StoredUser = {
    name: cleanName,
    email: cleanEmail,
    password,
  };

  writeUsers([...users, newUser]);
  setSessionUser({ name: newUser.name, email: newUser.email });

  return { ok: true };
}

export function loginUser(email: string, password: string): {
  ok: boolean;
  error?: string;
} {
  const cleanEmail = email.trim().toLowerCase();
  const users = readUsers();
  const found = users.find((user) => user.email === cleanEmail);

  if (!found || found.password !== password) {
    return { ok: false, error: "Invalid email or password." };
  }

  setSessionUser({ name: found.name, email: found.email });
  return { ok: true };
}

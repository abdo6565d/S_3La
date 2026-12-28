import { UserAccount } from '../types/auth';

const STORAGE_USERS_KEY = 'steam_users_list_v1';
const STORAGE_CURRENT_USER_KEY = 'steam_current_user_v1';

const DEFAULT_USERS: UserAccount[] = [
  {
    id: 'usr-admin-1',
    username: 'admin',
    name: 'Platform Administrator',
    email: 'admin@steamlab.edu',
    role: 'admin',
    password: 'admin123',
    createdAt: new Date().toISOString()
  },
  {
    id: 'usr-student-1',
    username: 'student',
    name: 'Alex Student',
    email: 'student@steamlab.edu',
    role: 'user',
    password: 'student123',
    createdAt: new Date().toISOString()
  },
  {
    id: 'usr-teacher-1',
    username: 'teacher',
    name: 'Dr. Johnson',
    email: 'johnson@steamlab.edu',
    role: 'admin',
    password: 'teacher123',
    createdAt: new Date().toISOString()
  }
];

export function loadAllUsers(): UserAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_USERS_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(DEFAULT_USERS));
      return DEFAULT_USERS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_USERS;
  } catch (e) {
    console.error("Failed to load users", e);
    return DEFAULT_USERS;
  }
}

export function saveAllUsers(users: UserAccount[]): void {
  try {
    localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(users));
    window.dispatchEvent(new Event('steam_users_changed'));
  } catch (e) {
    console.error("Failed to save users", e);
  }
}

export function loadCurrentUser(): UserAccount | null {
  try {
    const raw = localStorage.getItem(STORAGE_CURRENT_USER_KEY);
    if (!raw) {
      // Default to admin or student if none stored, or null. Let's default to null so user can sign in, or default admin for convenience. Actually, let's default to null or check if users exist.
      return null;
    }
    return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to load current user", e);
    return null;
  }
}

export function saveCurrentUser(user: UserAccount | null): void {
  try {
    if (user) {
      localStorage.setItem(STORAGE_CURRENT_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
    }
    window.dispatchEvent(new Event('steam_current_user_changed'));
  } catch (e) {
    console.error("Failed to save current user", e);
  }
}

export function authenticateUser(usernameOrEmail: string, password?: string): { success: boolean; user?: UserAccount; error?: string } {
  const users = loadAllUsers();
  const trimmed = usernameOrEmail.trim().toLowerCase();
  
  const found = users.find(u => 
    u.username.toLowerCase() === trimmed || u.email.toLowerCase() === trimmed
  );

  if (!found) {
    return { success: false, error: 'User not found. Try "admin" or "student".' };
  }

  if (password !== undefined && found.password && found.password !== password) {
    return { success: false, error: 'Invalid password.' };
  }

  // Strip password when returning current user session
  const { password: _, ...sessionUser } = found;
  saveCurrentUser(sessionUser as UserAccount);
  return { success: true, user: sessionUser as UserAccount };
}

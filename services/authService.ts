// This service simulates a backend using localStorage.
// In a real application, these would be API calls to a server.
// WARNING: This is NOT secure and is for demonstration purposes only.

import type { User, HistoryItem } from '../types';

declare const google: any;

const USERS_KEY = 'solver_users';
const HISTORY_KEY_PREFIX = 'solver_history_';
const SESSION_KEY = 'solver_session';

// --- JWT Decoder Helper ---
// In a real app, use a robust library like 'jwt-decode'.
// This is a simplified version for this environment.
function decodeJwt(token: string): any {
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));

        return JSON.parse(jsonPayload);
    } catch (e) {
        console.error("Failed to decode JWT:", e);
        return null;
    }
}


// --- User Management ---

function getUsers(): User[] {
    const users = localStorage.getItem(USERS_KEY);
    return users ? JSON.parse(users) : [];
}

function saveUsers(users: User[]) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

// A simple hash function for demonstration. 
// In a real app, use a strong library like bcrypt.
async function simpleHash(password: string): Promise<string> {
    // This is a placeholder and NOT secure.
    const reversed = password.split('').reverse().join('');
    return `hashed_${reversed}_${password.length}`;
}

export async function register(username: string, password: string): Promise<User> {
    if (!username || !password) {
        throw new Error('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
    }
    const users = getUsers();
    if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
        throw new Error('ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว');
    }
    
    const passwordHash = await simpleHash(password); // In a real app, this would be async
    const newUser: User = { username, passwordHash };
    
    users.push(newUser);
    saveUsers(users);

    return login(username, password);
}

export async function login(username: string, password: string): Promise<User> {
     if (!username || !password) {
        throw new Error('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
    }
    const users = getUsers();
    const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    
    if (!user || user.googleId) { // Can't log in to Google account with password
        throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    const passwordHash = await simpleHash(password);
    if (user.passwordHash !== passwordHash) {
        throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    return user;
}

export function loginOrRegisterWithGoogle(credential: string): User {
    const decoded = decodeJwt(credential);
    if (!decoded) {
        throw new Error("ข้อมูลยืนยันตัวตนจาก Google ไม่ถูกต้อง");
    }

    const { sub: googleId, email, name, picture } = decoded;

    const users = getUsers();
    let user = users.find(u => u.googleId === googleId);

    if (user) {
        // User exists, update details just in case they changed
        user.name = name;
        user.picture = picture;
    } else {
        // New Google user, check if email is already taken by a regular account
        if (users.find(u => u.username.toLowerCase() === email.toLowerCase() && !u.googleId)) {
            throw new Error(`อีเมล ${email} นี้ถูกใช้สมัครสมาชิกแบบปกติไปแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่าน`);
        }
        // Create new user
        user = {
            username: email, // Use email as the unique username
            googleId,
            name,
            picture,
        };
        users.push(user);
    }

    saveUsers(users);
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    return user;
}


export function logout() {
    // Also sign out from Google for a complete logout experience
    if (typeof google !== 'undefined') {
        google.accounts.id.disableAutoSelect();
    }
    localStorage.removeItem(SESSION_KEY);
}

export function getCurrentUser(): User | null {
    const session = localStorage.getItem(SESSION_KEY);
    return session ? JSON.parse(session) : null;
}

// --- History Management ---

export function getHistory(userId: string): HistoryItem[] {
    const history = localStorage.getItem(`${HISTORY_KEY_PREFIX}${userId}`);
    return history ? JSON.parse(history) : [];
}

export function addHistoryItem(userId: string, item: HistoryItem) {
    const history = getHistory(userId);
    history.push(item);
    localStorage.setItem(`${HISTORY_KEY_PREFIX}${userId}`, JSON.stringify(history));
}

export function clearHistory(userId: string) {
    localStorage.removeItem(`${HISTORY_KEY_PREFIX}${userId}`);
}

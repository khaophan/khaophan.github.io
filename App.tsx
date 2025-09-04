import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { parseEquation, solveSystem } from './services/equationService';
import type { SolvedSystem, SolutionStep, User, HistoryItem } from './types';
import GraphCanvas from './components/GraphCanvas';
import * as authService from './services/authService';

// This is to inform TypeScript that the google object will be available on the window
declare const google: any;

// --- UI Components (defined in-file to adhere to constraints) ---

const Button: React.FC<{onClick: () => void, children: React.ReactNode, variant?: 'primary' | 'secondary' | 'danger', className?: string, type?: 'button' | 'submit' | 'reset'}> = ({ onClick, children, variant = 'primary', className = '', type = 'button' }) => {
    const baseClasses = 'font-bold py-2 px-4 rounded-md w-full transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#1a1b26]';
    const variantClasses = {
        primary: 'bg-[#7aa2f7] hover:bg-[#8ab3f7] text-[#1a1b26] focus:ring-[#7aa2f7]',
        secondary: 'bg-[#2b3044] hover:bg-[#3b4054] text-[#c0caf5] focus:ring-[#7aa2f7]',
        danger: 'bg-[#f7768e] hover:bg-[#f8879f] text-[#1a1b26] focus:ring-[#f7768e]',
    };
    return <button onClick={onClick} type={type} className={`${baseClasses} ${variantClasses[variant]} ${className}`}>{children}</button>;
}

const Input: React.FC<{id: string, type: string, value: string, onChange: (e: React.ChangeEvent<HTMLInputElement>) => void, placeholder: string, label: string}> = ({ id, type, value, onChange, placeholder, label }) => (
    <div>
        <label htmlFor={id} className="block mb-2 text-sm font-medium text-[#a9b1d6]">{label}</label>
        <input
            id={id} type={type} value={value} onChange={onChange}
            placeholder={placeholder}
            className="w-full p-2 bg-[#1e202e] border border-[#3b4054] rounded-md text-[#c0caf5] focus:ring-2 focus:ring-[#7aa2f7] focus:outline-none"
        />
    </div>
);

const Panel: React.FC<{title: string, children: React.ReactNode, className?: string}> = ({ title, children, className }) => (
    <div className={`bg-[#24283b] rounded-lg border border-[#3b4054] flex flex-col ${className}`}>
        <div className="px-4 py-2 border-b border-[#3b4054]">
            <h2 className="font-bold text-sm text-[#c0caf5]">{title}</h2>
        </div>
        <div className="p-4 flex-grow overflow-hidden">
            {children}
        </div>
    </div>
);

const AlignedEquationGroup: React.FC<{children: React.ReactNode}> = ({ children }) => {
    return <div className="flex flex-col">{children}</div>;
};

// --- Main Application ---

const App: React.FC = () => {
    // State
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [view, setView] = useState<'solver' | 'history' | 'profile'>('solver');
    const [showAuthModal, setShowAuthModal] = useState<false | 'login' | 'register'>(false);
    
    // Check for logged in user on mount
    useEffect(() => {
        const user = authService.getCurrentUser();
        if (user) {
            setCurrentUser(user);
        }
    }, []);

    const handleLogout = () => {
        authService.logout();
        setCurrentUser(null);
        setView('solver'); // Go back to solver on logout
    };

    const MainContent: React.FC = () => {
        switch(view) {
            case 'history': return <HistoryView userId={currentUser!.username} />;
            case 'profile': return <ProfileView user={currentUser!} onLogout={handleLogout} />;
            case 'solver':
            default: return <SolverView user={currentUser} onLoginRequest={() => setShowAuthModal('login')} />;
        }
    };

    return (
        <div className="min-h-screen p-4 md:p-8 flex flex-col items-center">
             <header className="w-full max-w-6xl mx-auto flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold text-[#c0caf5]">Equation Solver Pro</h1>
                <nav className="flex items-center gap-4">
                    {currentUser ? (
                        <>
                            <button onClick={() => setView('solver')} className={`px-3 py-1 rounded-md text-sm ${view === 'solver' ? 'text-white bg-[#7aa2f7]' : 'text-[#a9b1d6] hover:bg-[#2b3044]'}`}>ตัวแก้สมการ</button>
                            <button onClick={() => setView('history')} className={`px-3 py-1 rounded-md text-sm ${view === 'history' ? 'text-white bg-[#7aa2f7]' : 'text-[#a9b1d6] hover:bg-[#2b3044]'}`}>ประวัติ</button>
                            <button onClick={() => setView('profile')} className={`px-3 py-1 rounded-md text-sm ${view === 'profile' ? 'text-white bg-[#7aa2f7]' : 'text-[#a9b1d6] hover:bg-[#2b3044]'}`}>โปรไฟล์</button>
                            <Button onClick={handleLogout} variant="secondary" className="w-auto">ออกจากระบบ</Button>
                        </>
                    ) : (
                        <>
                            <Button onClick={() => setShowAuthModal('login')} variant="secondary" className="w-auto">เข้าสู่ระบบ</Button>
                            <Button onClick={() => setShowAuthModal('register')} variant="primary" className="w-auto">สมัครสมาชิก</Button>
                        </>
                    )}
                </nav>
            </header>

            <main className="w-full max-w-6xl mx-auto">
                {currentUser ? <MainContent /> : <LandingView onLoginClick={() => setShowAuthModal('login')} />}
            </main>

            {showAuthModal && (
                <AuthModal
                    mode={showAuthModal}
                    onClose={() => setShowAuthModal(false)}
                    onSuccess={(user) => {
                        setCurrentUser(user);
                        setShowAuthModal(false);
                    }}
                    onSwitchMode={(mode) => setShowAuthModal(mode)}
                />
            )}
        </div>
    );
};

// --- Sub-Views and Components ---

const SolverView: React.FC<{user: User | null; onLoginRequest: () => void}> = ({user, onLoginRequest}) => {
    const [eq1, setEq1] = useState<string>('x + y = 12');
    const [eq2, setEq2] = useState<string>('x - y = -2');
    const [result, setResult] = useState<SolvedSystem | null>(null);
    const [error, setError] = useState<string>('');
    const [showGraph, setShowGraph] = useState<boolean>(false);

    const handleSolve = useCallback(() => {
        if (!user) {
            onLoginRequest();
            return;
        }

        setError('');
        setResult(null);
        setShowGraph(false);

        const eq1Coeffs = parseEquation(eq1);
        if (!eq1Coeffs) {
            setError('รูปแบบสมการที่ 1 ไม่ถูกต้อง (ต้องเป็น ax + by = c)');
            return;
        }

        const eq2Coeffs = parseEquation(eq2);
        if (!eq2Coeffs) {
            setError('รูปแบบสมการที่ 2 ไม่ถูกต้อง (ต้องเป็น ax + by = c)');
            return;
        }

        const solved = solveSystem(eq1Coeffs, eq2Coeffs);
        const solvedWithMeta: SolvedSystem = { ...solved, eq1Coeffs, eq2Coeffs, id: new Date().toISOString(), timestamp: Date.now() };
        setResult(solvedWithMeta);
        
        if (user && solved.solution.type === 'unique') {
            authService.addHistoryItem(user.username, solvedWithMeta as HistoryItem);
        }

    }, [eq1, eq2, user, onLoginRequest]);

    const handleClear = useCallback(() => {
        setEq1('');
        setEq2('');
        setResult(null);
        setError('');
        setShowGraph(false);
    }, []);
    
    const renderStep = (step: SolutionStep, index: number | string) => {
        switch (step.type) {
          case 'header':
            return <h3 key={index} className="font-bold text-gray-100 mt-4 mb-2">{step.content}</h3>;
          case 'text':
            return <p key={index} className="text-gray-300 my-1">{step.content}</p>;
          case 'equation':
            return (
              <div key={index} className="grid grid-cols-[1fr_auto_1fr_auto] gap-x-3 items-center my-1 font-mono text-gray-200">
                <span className="text-right">{step.left}</span>
                <span className="text-center">=</span>
                <span className="text-left">{step.right}</span>
                <span className="text-left text-gray-400">{step.label || ''}</span>
              </div>
            );
          case 'equation-stack':
             return (
                <div key={index} className="font-mono text-gray-200 my-3">
                    <div className="grid grid-cols-[auto_1fr_auto_1fr_auto] gap-x-3 items-center">
                        <div></div>
                        <div className="text-right">{step.eq1Left}</div>
                        <div className="text-center">=</div>
                        <div className="text-left">{step.eq1Right}</div>
                        <div className="text-left text-gray-400">{step.eq1Label}</div>
                        
                        <div className="font-bold text-lg pr-2">{step.operator}</div>
                        <div className="text-right">{step.eq2Left}</div>
                        <div className="text-center">=</div>
                        <div className="text-left">{step.eq2Right}</div>
                        <div className="text-left text-gray-400">{step.eq2Label}</div>
                    </div>
                    <hr className="border-t-2 border-gray-500 my-2"/>
                     <div className="grid grid-cols-[auto_1fr_auto_1fr_auto] gap-x-3 items-center">
                        <div></div>
                        <div className="text-right font-bold">{step.resultLeft}</div>
                        <div className="text-center font-bold">=</div>
                        <div className="text-left font-bold">{step.resultRight}</div>
                        <div></div>
                    </div>
                </div>
             );
          default:
            return null;
        }
    };
    
    const renderResult = () => {
        if (!result) {
            return <p className="text-gray-500 text-center mt-4">กรุณาป้อนสมการและกดปุ่ม "แก้สมการ"</p>;
        }
        const stepGroups: { isEquationGroup: boolean; elements: React.ReactNode[] }[] = [];
        let currentEquationGroup: React.ReactNode[] = [];

        result.steps.forEach((step, index) => {
            if (step.type === 'equation') {
                currentEquationGroup.push(renderStep(step, index));
            } else {
                if (currentEquationGroup.length > 0) {
                    stepGroups.push({ isEquationGroup: true, elements: currentEquationGroup });
                    currentEquationGroup = [];
                }
                stepGroups.push({ isEquationGroup: false, elements: [renderStep(step, index)] });
            }
        });
        if (currentEquationGroup.length > 0) {
            stepGroups.push({ isEquationGroup: true, elements: currentEquationGroup });
        }

        return (
            <div>
                {stepGroups.map((group, groupIndex) =>
                    group.isEquationGroup ? (<AlignedEquationGroup key={groupIndex}>{group.elements}</AlignedEquationGroup>) : (<div key={groupIndex}>{group.elements}</div>)
                )}
                {result.solution.type === 'unique' && (
                    <div className="mt-4">
                        <Button onClick={() => setShowGraph(true)} variant="primary">แสดงกราฟ (View Graph)</Button>
                    </div>
                )}
            </div>
        );
    };

    return (
        <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex flex-col space-y-6">
                    <Panel title="สมการ (Equations)">
                        <div className="space-y-4">
                            <Input id="eq1" type="text" value={eq1} onChange={(e) => setEq1(e.target.value)} placeholder="e.g. 2x + 3y = 8" label="สมการที่ 1" />
                            <Input id="eq2" type="text" value={eq2} onChange={(e) => setEq2(e.target.value)} placeholder="e.g. 5x - y = 3" label="สมการที่ 2" />
                        </div>
                    </Panel>
                    <div className="flex gap-4">
                        <Button onClick={handleSolve} variant="primary">แก้สมการ (Solve)</Button>
                        <Button onClick={handleClear} variant="secondary">ล้างค่า (Clear)</Button>
                    </div>
                    {error && <p className="text-red-400 text-center text-sm pt-1">[ข้อผิดพลาด] {error}</p>}
                </div>

                <Panel title="ผลลัพธ์ (Result)" className="min-h-[300px] md:min-h-[400px]">
                    <div className="h-full overflow-y-auto pr-2 custom-scrollbar">
                        {renderResult()}
                    </div>
                </Panel>
            </div>
            {showGraph && result && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50" onClick={() => setShowGraph(false)}>
                    <div className="w-full h-full max-w-4xl max-h-[85vh] bg-[#24283b] rounded-lg border border-[#3b4054] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between items-center px-4 py-2 border-b border-[#3b4054]">
                            <h2 className="font-bold text-sm text-[#c0caf5]">การแสดงผลกราฟ (Graph Display)</h2>
                            <button onClick={() => setShowGraph(false)} className="text-gray-400 hover:text-white font-bold text-xl">&times;</button>
                        </div>
                        <div className="flex-grow min-h-0 p-4">
                            <GraphCanvas eq1={result.eq1Coeffs} eq2={result.eq2Coeffs} solution={result.solution} />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

const LandingView: React.FC<{onLoginClick: () => void}> = ({onLoginClick}) => (
    <div className="text-center mt-20 p-8 bg-[#24283b] rounded-lg border border-[#3b4054]">
        <h2 className="text-3xl font-bold mb-4 text-white">ยินดีต้อนรับสู่ Equation Solver Pro</h2>
        <p className="text-lg text-[#a9b1d6] mb-8">เครื่องมือที่จะช่วยให้การแก้สมการเชิงเส้นเป็นเรื่องง่าย<br/>กรุณาเข้าสู่ระบบเพื่อบันทึกประวัติการคำนวณของคุณ</p>
        <Button onClick={onLoginClick} className="w-auto" variant="primary">เข้าสู่ระบบ / สมัครสมาชิก</Button>
    </div>
);


const HistoryView: React.FC<{userId: string}> = ({userId}) => {
    const [history, setHistory] = useState<HistoryItem[]>([]);
    useEffect(() => {
        setHistory(authService.getHistory(userId));
    }, [userId]);

    if (history.length === 0) {
        return <Panel title="ประวัติการคำนวณ"><p className="text-center text-gray-500">ไม่มีประวัติการคำนวณ</p></Panel>;
    }
    
    return (
        <Panel title="ประวัติการคำนวณ">
            <div className="space-y-4 h-full overflow-y-auto custom-scrollbar pr-2">
                {history.slice().reverse().map(item => (
                    <div key={item.id} className="p-4 bg-[#1e202e] rounded-md border border-[#3b4054]">
                        <p className="text-sm text-gray-400 mb-2">{new Date(item.timestamp).toLocaleString('th-TH')}</p>
                        <div className="font-mono space-y-1">
                            <p className="text-[#c0caf5]">{item.eq1Coeffs.original}</p>
                            <p className="text-[#c0caf5]">{item.eq2Coeffs.original}</p>
                        </div>
                         <p className="mt-2 font-bold text-[#9ece6a]">คำตอบ: (x, y) = ({item.solution.x?.toFixed(2)}, {item.solution.y?.toFixed(2)})</p>
                    </div>
                ))}
            </div>
        </Panel>
    );
};

const ProfileView: React.FC<{user: User; onLogout: () => void}> = ({ user, onLogout }) => {
     const handleClearHistory = () => {
        if(window.confirm('คุณแน่ใจหรือไม่ว่าต้องการล้างประวัติทั้งหมด? การกระทำนี้ไม่สามารถย้อนกลับได้')) {
            authService.clearHistory(user.username);
            alert('ล้างประวัติเรียบร้อยแล้ว');
            // This is a simple way to force a re-render or navigation
            window.location.reload(); 
        }
    };

    return (
        <Panel title="โปรไฟล์ผู้ใช้">
            <div className="space-y-4 text-center flex flex-col items-center">
                 {user.picture && <img src={user.picture} alt="Profile" className="w-24 h-24 rounded-full mx-auto mb-4 border-2 border-[#7aa2f7]" />}
                <p className="text-lg">ชื่อ: <span className="font-bold text-white">{user.name || user.username}</span></p>
                <p className="text-md text-[#a9b1d6]">{user.googleId ? user.username : 'บัญชีมาตรฐาน'}</p>
                <div className="flex flex-col items-center gap-4 pt-4 w-full">
                  <Button onClick={onLogout} variant="secondary" className="max-w-xs">ออกจากระบบ</Button>
                  <Button onClick={handleClearHistory} variant="danger" className="max-w-xs">ล้างประวัติทั้งหมด</Button>
                </div>
            </div>
        </Panel>
    );
};


const AuthModal: React.FC<{
    mode: 'login' | 'register';
    onClose: () => void;
    onSuccess: (user: User) => void;
    onSwitchMode: (mode: 'login' | 'register') => void;
}> = ({ mode, onClose, onSuccess, onSwitchMode }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const googleButtonRef = useRef<HTMLDivElement>(null);

    const title = mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        try {
            let user: User | null = null;
            if (mode === 'login') {
                user = await authService.login(username, password);
            } else {
                user = await authService.register(username, password);
            }
            if(user) onSuccess(user);
        } catch (err: any) {
            setError(err.message);
        }
    };
    
    const handleGoogleCredentialResponse = useCallback((response: any) => {
        setError('');
        try {
            const user = authService.loginOrRegisterWithGoogle(response.credential);
            onSuccess(user);
        } catch (err: any) {
            setError(err.message);
        }
    }, [onSuccess]);

    useEffect(() => {
        if (typeof google === 'undefined' || !googleButtonRef.current) {
          // Google script not loaded yet, or ref not available
          return;
        }
    
        google.accounts.id.initialize({
          client_id: '924566821817-fpfu187ll3s3v2ecgl31g8rrm98i05jk.apps.googleusercontent.com',
          callback: handleGoogleCredentialResponse
        });
    
        google.accounts.id.renderButton(
          googleButtonRef.current,
          { theme: "outline", size: "large", type: "standard", text: "signin_with", width: "308" } 
        );
        
        // google.accounts.id.prompt(); // Optional: show one-tap login prompt
    
      }, [handleGoogleCredentialResponse]);


    const switchText = mode === 'login' 
        ? "ยังไม่มีบัญชี? สมัครสมาชิก" 
        : "มีบัญชีอยู่แล้ว? เข้าสู่ระบบ";

    const handleSwitch = () => {
        setError('');
        setUsername('');
        setPassword('');
        onSwitchMode(mode === 'login' ? 'register' : 'login');
    }

    return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50" onClick={onClose}>
            <div className="w-full max-w-md bg-[#24283b] rounded-lg border border-[#3b4054] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center px-4 py-3 border-b border-[#3b4054]">
                    <h2 className="font-bold text-lg text-[#c0caf5]">{title}</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white font-bold text-2xl">&times;</button>
                </div>
                <div className="p-6">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <Input id="username" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" label="ชื่อผู้ใช้" />
                        <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" label="รหัสผ่าน" />
                        {error && <p className="text-red-400 text-center text-sm">{error}</p>}
                        <div className="pt-2">
                           <Button onClick={() => {}} type="submit" variant="primary">{title}</Button>
                        </div>
                    </form>
                    
                    <div className="relative flex py-4 items-center">
                        <div className="flex-grow border-t border-[#3b4054]"></div>
                        <span className="flex-shrink mx-4 text-xs text-[#a9b1d6]">OR</span>
                        <div className="flex-grow border-t border-[#3b4054]"></div>
                    </div>

                    <div ref={googleButtonRef} className="flex justify-center"></div>

                    <div className="text-center mt-4">
                        <button onClick={handleSwitch} className="text-sm text-[#7aa2f7] hover:underline">
                            {switchText}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default App;
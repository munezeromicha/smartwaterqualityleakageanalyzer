import { createContext, useContext, useState, ReactNode } from 'react';

interface AuthContextType {
  session: null;
  user: null;
  loading: boolean;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session] = useState<null>(null);
  const [user] = useState<null>(null);
  const [loading] = useState(false);

  const signUp = async (email: string, password: string, displayName?: string) => {
    void email;
    void password;
    void displayName;
  };

  const signIn = async (email: string, password: string) => {
    void email;
    void password;
  };

  const signOut = async () => {
    return;
  };

  return (
    <AuthContext.Provider value={{ session, user, loading, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
